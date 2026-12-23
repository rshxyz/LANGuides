"""Offline tests for upstream review and the generated website."""
import base64
from contextlib import redirect_stdout
from html import unescape
import io
import json
from pathlib import Path
import re
import shlex
import tarfile
import tempfile
import unittest
from unittest.mock import patch

import build
import check_sources as checks
import reference_pages as refs


class SourceChecks(unittest.TestCase):
    def test_guides_omit_maintenance_comments(self):
        for folder in (build.CONTENT, build.ROOT / "previews"):
            for path in folder.rglob("*.md"):
                self.assertNotRegex(path.read_text(), r"(?i)<!--\s*maintenance notes\b", str(path))

    def test_screenshot_and_diagram_metadata(self):
        # Catch fields stripped from the reviewed assets, including the diagram's inline PNG.
        metadata = re.compile(
            rb"(?:tEXt|iTXt|zTXt)(Software|Creation Time|logicalX|logicalY|windowTitle|XML:com.adobe.xmp)\x00")
        for folder in (checks.ROOT / "reference/assets", checks.ROOT / "assets"):
            for path in folder.rglob("*"):
                if path.suffix.lower() == ".png":
                    images = [path.read_bytes()]
                elif path.suffix.lower() == ".svg":
                    embedded = re.findall(rb"data:image/png;base64,([a-zA-Z0-9+/=\s]+)", path.read_bytes())
                    images = [base64.b64decode(data) for data in embedded]
                else:
                    continue
                for image in images:
                    self.assertFalse(metadata.search(image), f"Review PNG metadata in {path.name}")

    def test_repository_comparison_is_not_limited_to_the_guides(self):
        before = {"content/old.md": b"a", "any/path": b"old", "keep": b"x"}
        current = {"content/new.md": b"b", "any/path": b"new", "keep": b"x"}
        self.assertCountEqual(list(checks.changes(before, current)), [
            ("ADDED", "content/new.md"), ("REMOVED", "content/old.md"), ("CHANGED", "any/path")])

    def test_installed_files(self):
        path = "files/system/desktop/usr/libexec/secureblue/sample"
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            local = root / "usr/libexec/secureblue/sample"
            local.parent.mkdir(parents=True)
            self.assertEqual(list(checks.installed_checks({path: b"a"}, root)), [("ABSENT LOCALLY", path)])
            local.write_bytes(b"a")
            self.assertEqual(list(checks.installed_checks({path: b"a"}, root)), [])
            self.assertEqual(list(checks.installed_checks({path: b"b"}, root)),
                             [("INSTALLED VERSION DIFFERS", path)])

    def test_non_overlapping_changes(self):
        base = b"One\nTwo\nThree\n"
        ours = base.replace(b"One", b"LANBlue")
        new = base.replace(b"Three", b"Secureblue")
        self.assertEqual(checks.reconcile(base, ours, new), (b"LANBlue\nTwo\nSecureblue\n", "MERGED"))
        self.assertEqual(checks.reconcile(base, ours, base), (ours, "KEEP"))
        self.assertEqual(checks.reconcile(base, base, new), (new, "UPDATE"))
        self.assertEqual(checks.reconcile(base, new, new), (new, "KEEP"))

    def test_overlapping_changes_block_render(self):
        data, status = checks.reconcile(b"A\n", b"B\n", b"C\n")
        self.assertEqual(status, "CONFLICT")
        for label in (b"<<<<<<< LANBlue", b"||||||| previous secureblue", b">>>>>>> new secureblue"):
            self.assertIn(label, data)
        with self.assertRaisesRegex(ValueError, "Unresolved merge"):
            refs.render(data.decode(), {})

    def test_removal_missing_new_file_and_binary(self):
        self.assertEqual(checks.reconcile(b"a", b"b", None), (b"b", "REVIEW REMOVAL"))
        self.assertEqual(checks.reconcile(b"a", None, b"a"), (b"a", "RESTORE MISSING"))
        self.assertEqual(checks.reconcile(None, None, b"new"), (b"new", "ADD"))
        self.assertEqual(checks.reconcile(None, b"local", b"new"), (b"local", "CONFLICT"))
        self.assertEqual(checks.reconcile(b"a", b"local", b"\0new"), (b"local", "CONFLICT"))

    def test_proposal_is_separate(self):
        before = {"content/FAQ.md": b"one\ntwo\nthree\n",
                  "content/POST-INSTALL.md": b"setup", "content/articles/ARTICLES.md": b"index"}
        current = {**before, "content/FAQ.md": b"one\ntwo\nnew\n",
                   "content/articles/NEW.md": b"![new](/assets/one.png)",
                   "assets/one.png": b"abc", "assets/other.png": b"skip",
                   "_includes/header.html": b"template", "assets/main.css": b"styles",
                   "assets/fonts/a.woff2": b"skip", "assets/icons/favicon.svg": b"skip"}
        local = checks.selected(before)
        local["content/FAQ.md"] = b"local\ntwo\nthree\n" + checks.MARK
        original = local.copy()
        repos = {"secureblue.dev": current, "secureblue": {"file": b"text"}}
        with tempfile.TemporaryDirectory() as td, redirect_stdout(io.StringIO()):
            folder = Path(td) / "review"
            self.assertTrue(checks.stage(folder, before, repos, {}, local, ["CHANGED  secureblue/file"]))
            self.assertEqual((folder / "proposed/content/FAQ.md").read_bytes(),
                             b"local\ntwo\nnew\n" + checks.MARK)
            self.assertEqual((folder / "secureblue.dev/content/FAQ.md").read_bytes(), current["content/FAQ.md"])
            self.assertTrue((folder / "proposed/content/articles/NEW.md").is_file())
            self.assertTrue((folder / "proposed/assets/one.png").is_file())
            self.assertFalse((folder / "proposed/assets/other.png").exists())
            self.assertTrue((folder / "proposed/_includes/header.html").is_file())
            self.assertTrue((folder / "proposed/assets/main.css").is_file())
            self.assertFalse((folder / "proposed/assets/fonts").exists())
            self.assertFalse((folder / "proposed/assets/icons").exists())
            self.assertIn("CHANGED  secureblue/file", (folder / "review.txt").read_text())
            self.assertEqual(original, local)
            with self.assertRaises(FileExistsError):
                checks.stage(folder, before, repos, {}, local)
            with self.assertRaises(ValueError):
                checks.stage(checks.ROOT / "reference", before, repos, {}, local)

    def test_rejects_unsafe_archive_paths(self):
        raw = io.BytesIO()
        with tarfile.open(fileobj=raw, mode="w:gz") as archive:
            archive.addfile(tarfile.TarInfo("root/../../outside"))
        with patch.object(checks, "get", return_value=raw.getvalue()):
            with self.assertRaisesRegex(ValueError, "Invalid archive path"):
                checks.archive("secureblue.dev", "a"*40)


def lanblue_pages():
    return [p for p in build.OUT.rglob("*.html")
            if p.parent != build.OUT or p.name == "lanblue.html"]


class SiteTests(unittest.TestCase):
    def test_rebuild_matches_local_site(self):
        with tempfile.TemporaryDirectory() as td:
            target = Path(td) / "docs"
            with patch.object(build, "OUT", target):
                build.build()
            def files(folder):
                return {p.relative_to(folder): p.read_bytes() for p in folder.rglob("*") if p.is_file()}
            generated = files(target)
            self.assertEqual(generated.keys(), files(build.OUT).keys())
            for name, data in generated.items():
                self.assertTrue(data == (build.OUT / name).read_bytes(), f"Rebuild {name}")
                if name.suffix == ".html":
                    self.assertNotIn(b"Maintenance notes", data)
                    self.assertNotIn(b"<!--", data)
            self.assertTrue((target / ".nojekyll").is_file())
            home = (target / "lanblue.html").read_text()
            for key in ("post-install", "faq", "articles", "qol"):
                self.assertIn(f'href="{key}/', home)
            self.assertIn('href="qol/virtual-machines.html', home)
            self.assertIn('href="articles/flatpak.html', home)
            self.assertIn("virtqemud-sock", home)

    def test_theme_controls_on_every_page(self):
        for page in build.OUT.rglob("*.html"):
            html = page.read_text()
            root = "" if page.parent == build.OUT else "../"
            script = f'<script src="{root}theme.js"></script>'
            self.assertLess(html.index(script), html.index('<link rel="stylesheet"'))
            self.assertEqual(html.count('role="radiogroup" aria-label="Color theme"'), 1)
            self.assertEqual(re.findall(r'type="radio" name="theme" value="(\w+)"', html),
                             ["system", "light", "dark"])
        with self.assertRaises(ValueError):
            build.Links('<script src="extra.js"></script>')

    def test_reference_coverage_and_attribution(self):
        home = (build.OUT / "lanblue.html").read_text()
        pages = refs.references(build.ROOT / "reference/content")
        labels = json.loads((build.ROOT / "sources.json").read_text())
        for page in lanblue_pages():
            text = page.read_text()
            for value in (labels["system"], *labels["reviewed"].values()):
                self.assertIn(value, text)
            self.assertIn('class="provenance"', text)
        for u, (p, source) in pages.items():
            target = refs.output_url(u)
            html = (build.OUT / target).read_text()
            self.assertEqual(source.count("{% include alert."), html.count('class="alert '), p)
            self.assertNotIn("{%", html)
            self.assertIn("The Secureblue Authors", html)
            for anchor in re.findall(r"^\{:\s*#([\w-]+)", source, re.M):
                if anchor != "table-of-contents":
                    self.assertIn(f'id="{anchor}"', html)
            if u != "/articles":
                self.assertIn(f'href="{target}#', home)
        faq = (build.OUT / "faq/index.html").read_text()
        questions = re.findall(r'<h3 id="([^"]+)">', faq)
        expected = re.findall(r"^### .+\n\{:\s*#([\w-]+)", pages["/faq"][1], re.M)
        self.assertTrue(expected)
        self.assertCountEqual(questions, expected)
        self.assertIn(f"Full FAQ · {len(questions)} questions", home)
        for anchor in questions:
            self.assertIn(f'href="faq/index.html#{anchor}"', home)
            self.assertIn(f'<div class="answer"><h3 id="{anchor}">', faq)
        self.assertIn('../qol/virtual-machines.html', faq)
        self.assertIn('../articles/flatpak.html#how-do-i-install-apps-from-flathub', faq)
        self.assertIn('../articles/flatpak.html#how-do-i-enable-the-full-flathub-catalog', faq)
        post = (build.OUT / "post-install/index.html").read_text()
        topics = set(re.findall(r'<h2 id="([^"]+)">', post)) - {"table-of-contents"}
        expected = set(re.findall(r"^## .+\n\{:\s*#([\w-]+)", pages["/post-install"][1], re.M))
        self.assertTrue(topics)
        self.assertEqual(topics, expected - {"table-of-contents"})
        for anchor in topics:
            self.assertIn(f'href="post-install/index.html#{anchor}"', home)
        index = (build.OUT / "articles/index.html").read_text()
        urls = {u for u in pages if u.startswith("/articles/")}
        self.assertTrue(urls)
        local_articles = list((build.CONTENT / "articles").glob("*.md"))
        paths = {refs.output_url(u) for u in urls} | {f"articles/{p.stem}.html" for p in local_articles}
        home_articles = home.partition('<section id="articles">')[2].partition('</ul>')[0]
        directory = index.partition('<ul class="catalog">')[2].partition('</ul>')[0]
        for listing, prefix in ((directory, "../"), (home_articles, "")):
            self.assertEqual(listing.count('<li>'), len(paths))
            for path in paths:
                self.assertEqual(listing.count(f'href="{prefix}{path}"'), 1)
            self.assertIn(f'articles/flatpak.html">Flatpak{refs.EDITION}</a>', listing)
        self.assertIn('How do I run virtual machines?' + refs.EDITION, faq)
        self.assertIn('<h2 id="secureboot">Enroll Secure Boot key<a class="section-link"', post)
        self.assertIn('<h2 id="usbguard">Setup USBGuard<a class="section-link"', post)
        self.assertIn('class="priority">Essential', post)
        self.assertIn('class="priority">Recommended', post)

    def test_flatpak_has_one_entry_and_complete_original(self):
        home = (build.OUT / "lanblue.html").read_text()
        self.assertEqual(list((build.OUT / "articles").glob("flatpak*.html")),
                         [build.OUT / "articles/flatpak.html"])
        for section in ("post-install", "faq"):
            page = (build.OUT / section / "index.html").read_text()
            self.assertIn('href="../articles/flatpak.html">Flatpak article</a>', page)
        page = (build.OUT / "articles/flatpak.html").read_text()
        self.assertEqual(page.count("<h1 "), 1)
        self.assertEqual(page.count('class="versions"'), 1)
        self.assertIn('aria-labelledby="flatpak"', page)
        self.assertIn('name="version-flatpak" value="lanblue" autocomplete="off" checked', page)
        self.assertIn('name="version-flatpak" value="original" autocomplete="off">secureblue original', page)
        guide, _, original = page.partition('<div class="original-copy">')
        self.assertIn("how-do-i-install-apps-from-flathub", guide)
        source = (build.ROOT / "reference/content/articles/FLATPAK.md").read_text()
        body = refs.render(source, {})[1].partition("</h1>")[2]
        self.assertTrue(body.strip())
        self.assertIn(body, original)
        self.assertIn("The Secureblue Authors", original)
        self.assertIn("https://secureblue.dev/articles/flatpak", original)
        self.assertNotIn("bubblewrap under the hood", home.lower())
        questions = re.findall(r'<h2 id="([^"]+)"', guide)
        self.assertTrue(questions)
        self.assertCountEqual(re.findall(r'href="articles/flatpak.html#([^"]+)"', home), questions)
        duplicate = '<li><a href="../articles/flatpak.html">Flatpak</a> - Guide</li>'
        with self.assertRaisesRegex(ValueError, "Duplicate Articles entry"):
            build.catalog("<ul>" + duplicate * 2 + "</ul>", set())

    def test_section_links_only_on_main_sections_and_faq_questions(self):
        for path in lanblue_pages():
            html = path.read_text()
            root = "" if path.parent == build.OUT else "../"
            headings = re.findall(r'<h2 id="([^"]+)">(.*?)</h2>', html, re.S)
            if path == build.OUT / "faq/index.html":
                headings += re.findall(r'<h3 id="([^"]+)">(.*?)</h3>', html, re.S)
            if not root:
                headings = re.findall(r'<section id="([^"]+)">\s*<h2>(.*?)</h2>', html, re.S)
                self.assertEqual(len(headings), 4)
            self.assertEqual(html.count(f'<script src="{root}section-links.js"></script>'), int(bool(headings)))
            self.assertEqual(html.count('<use href="#link-icon"/>'), len(headings))
            self.assertEqual(html.count('class="section-link"'), len(headings), path)
            for anchor, heading in headings:
                self.assertIn(f'class="section-link" href="#{anchor}" aria-label="Copy link to ', heading)

    def test_flatpak_defaults_and_terminal_steps_are_visible_first(self):
        page = (build.OUT / "articles/flatpak.html").read_text()
        controls = page.partition('class="versions"')[2].partition("</div>")[0]
        self.assertEqual(re.findall(r'value="(\w+)"', controls), ["lanblue", "original"])
        self.assertEqual(controls.count(" checked"), 1)
        current = page.partition('<div class="lanblue-copy">')[2].partition('<div class="original-copy">')[0]
        self.assertTrue(current.lstrip().startswith('<h2 id="what-does-secureblue-enable-by-default">'))
        self.assertNotIn("<details", current)
        self.assertNotIn("<summary", current)
        self.assertIn("The Secureblue Authors", current)
        for setting in ("App installation", "Flathub catalog", "Bazaar search", "Memory hardening", "Permission lockdown"):
            self.assertIn(f"<td>{setting}</td>", current.partition("</table>")[0])
        self.assertIn('href="../faq/index.html#system-flatpaks"', current)
        self.assertIn('<h3 id="install-from-the-terminal">Install from the terminal</h3>', current)
        self.assertIn('href="#install-from-the-terminal"', current)
        install = current.split('id="how-do-i-install-apps-from-flathub">')[1].split("<h2 ")[0]
        terminal = install.index("flatpak install --user flathub")
        graphical = install.index('id="install-with-bazaar"')
        check = install.index('id="check-installed-apps"')
        self.assertLess(terminal, graphical)
        self.assertLess(graphical, check)
        self.assertIn("flatpak list --app --columns=application,installation", install[check:])
        self.assertLess(current.index("flatpak override --user --unshare=network"), current.index('id="in-flatseal"'))
        self.assertLess(current.index("ujust set-flathub-unfiltered on"), current.index("Ctrl+R"))
        for warning, command in (("This can uninstall apps", "ujust set-flathub-unfiltered off"),
                                 ("Some apps will stop working", "ujust flatpak-permissions-lockdown"),
                                 ("overwrites any previous backup", "ujust flatpak-reset-global-overrides")):
            self.assertLess(current.index(warning), current.index(command))

    def test_flatpak_allocator_workaround_is_scoped_and_reversible(self):
        page = (build.OUT / "articles/flatpak.html").read_text()
        allocator = page.split('id="what-if-an-app-reports-a-fatal-allocator-error">')[1].split("<h2 ")[0]
        commands = re.findall(r"<pre><code>(.*?)\n</code></pre>", allocator, re.S)
        self.assertEqual(commands, [
            "flatpak run --unset-env=LD_PRELOAD APP_ID",
            "flatpak override --user --env=LD_PRELOAD= APP_ID",
            "ujust harden-flatpak APP_ID",
        ])
        self.assertLess(allocator.index("reduces protection"), allocator.index(commands[0]))
        self.assertLess(allocator.index(commands[1]), allocator.index("Environment → Variables"))
        self.assertIn("LD_PRELOAD=", allocator)
        self.assertIn('href="../faq/index.html#standard-malloc"', allocator)

    def test_reference_sections_without_standalone_guides(self):
        home = (build.OUT / "lanblue.html").read_text()
        for section in ("faq", "post-install"):
            folder = build.OUT / section
            self.assertEqual(list(folder.glob("*.html")), [folder / "index.html"])
            preview = home.partition(f'<section id="{section}">')[2].partition('</ul>')[0]
            self.assertIn(f'<li><a href="{section}/index.html">', preview)
            edited = re.findall(r'<li><a href="[^"]+#([^"]+)">[^<]*<small class="edition">', preview)
            self.assertEqual(edited, ["flatpak", "libvirt"] if section == "faq" else [])
            self.assertEqual(preview.count('<li>'), len(edited) + 1)
        post = (build.OUT / "post-install/index.html").read_text()
        self.assertNotIn(refs.EDITION, post)
        self.assertNotIn('class="versions"', post)

    def test_reference_scope_on_lanblue_pages(self):
        for page in lanblue_pages():
            html = page.read_text()
            with self.subTest(page=page):
                self.assertEqual(html.count('search.js"></script>'), 1)
                self.assertRegex(html, r'href="(?:\.\./)?post-install/index.html" data-reference')
                original = page.parent.name == "post-install" or (
                    page.parent.name == "articles" and page.name not in ("index.html", "flatpak.html"))
                self.assertEqual('class="reference-label"' in html, original)
                self.assertEqual('id="include-reference"' in html, not original)
                self.assertNotRegex(html, r'id="include-reference"[^>]*checked')

    def test_versions_of_tips_share_the_original_answer(self):
        page = (build.OUT / "faq/index.html").read_text()
        self.assertEqual(page.count('class="versions"'), 2)
        for anchor in ("flatpak", "libvirt"):
            tip = page.partition(f'aria-labelledby="{anchor}"')[2].partition('<div class="lanblue-copy">')[2]
            self.assertTrue(tip.startswith("<blockquote>"))
            self.assertTrue(tip.partition("</blockquote></div>")[2].lstrip().startswith("<p>"))
            self.assertEqual(page.count(f'name="version-{anchor}"'), 2)

    def test_section_rewrites_and_new_entries(self):
        source = """---
permalink: /faq
---
# FAQ

## Group

### Existing
{: #one}

<!-- LANBlue -->

Rewritten **answer**.

<!-- secureblue -->

Original answer with a [link](#two).

### Added
{: #two}

<!-- LANBlue -->

New answer.

### Unchanged
{: #three}

As before.
"""
        _, html = refs.render(source, {})
        indexed = list(refs.sections(html, "faq/index.html"))
        self.assertIn("Rewritten", indexed[1][2])
        self.assertNotIn("Original answer", indexed[1][2])
        page = build.format_faq(build.section_versions(html))
        self.assertEqual(page.count('class="answer"'), 3)
        self.assertEqual(page.count('class="versions"'), 1)
        self.assertIn('aria-labelledby="one"', page)
        self.assertIn('<div class="lanblue-copy"><p>Rewritten <strong>answer</strong>.</p></div>', page)
        self.assertIn('<div class="original-copy"><p>Original answer with a <a href="#two">link</a>.</p></div>', page)
        self.assertIn('<h3 id="two">Added' + refs.EDITION, page)
        self.assertIn('<h3 id="three">Unchanged</h3>', page)
        self.assertNotIn("<!--", page)
        with self.assertRaisesRegex(ValueError, "divider"):
            build.section_versions(html.replace(refs.EDITION, ""))
        with self.assertRaisesRegex(ValueError, "Both versions"):
            build.section_versions(html.replace("<p>Rewritten <strong>answer</strong>.</p>", ""))

    def test_branded_navigation_assets_and_fonts(self):
        for page in lanblue_pages():
            html = page.read_text()
            self.assertIn('property="og:site_name" content="LANBlue"', html)
            self.assertIn('id="site-menu"', html)
            self.assertIn("assets/icons/favicon.svg", html)
            self.assertIn("NOTICE.txt", html)
            self.assertNotIn("og:url", html)
            self.assertNotIn("{{", html)
            menu = html.partition('<nav id="blue-menu"')[2].partition("</nav>")[0]
            self.assertEqual(re.findall(r'<a[^>]+>(?:<img [^>]+>)?([^<]+)</a>', menu),
                             ["LANBlue", "Post-install", "FAQ", "Articles", "QoL"])
            self.assertEqual(menu.count('aria-current="page"'), 1)
        stylesheet = (build.OUT / "assets/main.css").read_text()
        self.assertIn("#site-menu", (build.OUT / "menu.css").read_text())
        self.assertIn("system-ui", stylesheet)
        self.assertNotIn("@font-face", stylesheet)
        self.assertNotIn("Roboto", stylesheet)
        self.assertFalse(list(build.OUT.rglob("*.woff*")))
        for filename in re.findall(r'url\("([^"]+)"\)', stylesheet):
            self.assertTrue(filename.startswith("./"))
            self.assertTrue((build.OUT / "assets" / filename).is_file())
        manifest = json.loads((build.OUT / "assets/manifest.webmanifest").read_text())
        self.assertEqual(manifest["name"], "LANGuides")
        self.assertTrue((build.OUT / "assets" / manifest["icons"][0]["src"]).is_file())

    def test_label_edited_pages_and_sections_without_changing_anchors(self):
        source = """---
permalink: /articles/sample
---
# Title

<!-- LANBlue -->

## One
{: #sample}

<!-- LANBlue -->

Revised.

## Two
{: #other}

Unchanged.
"""
        title, html = refs.render(source, {})
        self.assertTrue(title["edited"])
        self.assertEqual(html.count(refs.EDITION), 2)
        self.assertIn('<h2 id="sample">One' + refs.EDITION, html)
        self.assertIn('<h2 id="other">Two</h2>', html)
        self.assertNotIn("<!--", html)

    def test_compact_pages_and_return_links(self):
        for path in build.OUT.glob("*/*.html"):
            html = path.read_text()
            for obsolete in ('On this page', 'table-of-contents', 'class="layout"', 'class="tools"'):
                self.assertNotIn(obsolete, html, path)
            self.assertEqual(html.count("<nav "), 2, path)
            section = path.parent.name
            if path.name == "index.html":
                link = 'class="back" href="../lanblue.html">← Back to LANBlue'
            else:
                link = f'class="back" href="../{section}/index.html">← Back to {build.SECTIONS[section]}'
            self.assertIn(link, html.partition("<article>")[0], path)
            self.assertIn(link, html.partition("</article>")[2], path)
            self.assertIn('href="#top"', html)

    def test_qol_navigation_and_search(self):
        home = (build.OUT / "lanblue.html").read_text()
        self.assertIn('href="qol/index.html">QoL</a>', home)
        self.assertIn('href="qol/index.html">Quality of life</a>', home)
        index = (build.OUT / "qol/index.html").read_text()
        self.assertIn('<h1 id="quality-of-life">Quality of life</h1>', index)
        directory = index.partition('<ul class="catalog">')[2].partition('</ul>')[0]
        preview = home.partition('<section id="qol">')[2].partition('<ul class="preview">')[2].partition('</ul>')[0]
        self.assertEqual(directory.replace('href="', 'href="qol/'), preview)
        guides = {p.stem for p in (build.CONTENT / "qol").glob("*.md")} - {"index"}
        self.assertTrue({"ssh", "virtual-machines"} <= guides)
        self.assertEqual(directory.count("<li>"), len(guides))
        self.assertEqual(directory.count(refs.EDITION), len(guides))
        for slug in guides:
            link = f"qol/{slug}.html"
            self.assertEqual(directory.count(f'href="{slug}.html"'), 1)
            html = (build.OUT / link).read_text()
            self.assertIn('href="../qol/index.html" aria-current="page">QoL</a>', html)
            questions = re.findall(r'<h2 id="(?!recommended-)([^"]+)"', html)
            self.assertTrue(questions)
            self.assertEqual(re.findall(rf'href="{re.escape(link)}#([^"]+)"', home), questions)
        for term in ("sshd", "virtqemud-sock", "serial-getty", "attack surface"):
            self.assertIn(term, home)

    def test_qol_catalog_checks_coverage(self):
        row = '<li><a href="ssh.html">SSH access</a> - Connect to a computer.</li>'
        with self.assertRaisesRegex(ValueError, "missing or unknown guides"):
            build.catalog(f"<ul>{row}</ul>", {"qol/ssh.html", "qol/other.html"}, "qol")
        with self.assertRaisesRegex(ValueError, "Duplicate QoL entry"):
            build.catalog(f"<ul>{row}{row}</ul>", {"qol/ssh.html"}, "qol")

    def test_qol_sources_and_vm_defaults(self):
        vm = (build.OUT / "qol/virtual-machines.html").read_text()
        defaults = vm.split('<div class="lanblue-copy">')[1].split('<h2 id="how-do-i-add-')[0]
        self.assertIn('<h2 id="what-does-secureblue-enable-by-default">', defaults)
        self.assertIn('<div class="table-container">', defaults)
        for setting in ("VM tools", "User session", "System session"):
            self.assertIn(f"<td>{setting}</td>", defaults)
        self.assertIn("35-secureblue-libvirt-daemons.preset", defaults)
        for path in ("man/virt-manager.rst", "man/virt-install.rst", "virtManager/engine.py"):
            self.assertIn("github.com/virt-manager/virt-manager/blob/v5.1.0/" + path, vm)
        self.assertIn("GNOME/glib/blob/2.90.2/docs/reference/gio/gsettings.rst", vm)
        ssh = (build.OUT / "qol/ssh.html").read_text()
        self.assertEqual(ssh.count("https://passt.top/passt/tree/passt.1"), 1)
        self.assertIn("openssh/openssh-portable/blob/V_10_6_P1/contrib/ssh-copy-id.1", ssh)
        self.assertNotIn("manpages.debian.org", vm + ssh)

    def test_vm_session_setup_prevents_system_autoconnect_in_both_methods(self):
        html = (build.OUT / "qol/virtual-machines.html").read_text()
        article = html.partition('<h2 id="how-do-i-add-the-qemukvm-user-session"')[2].partition("<h2 ")[0]
        self.assertNotIn("<details", article)
        self.assertNotIn("<img", article)
        self.assertIn("only connection that opens automatically", article.partition("<pre>")[0])
        commands = re.findall(r"<pre><code>(.*?)\n</code></pre>", article, re.S)
        self.assertEqual([unescape(cmd) for cmd in commands], [
            "gsettings set org.virt-manager.virt-manager.connections autoconnect "
            "\"['qemu:///session']\"\nvirt-manager --connect qemu:///session"])
        gui = article.partition("</pre>")[2]
        self.assertIn("clear <strong>Autoconnect</strong>", gui)
        self.assertIn("leave <strong>Autoconnect</strong> checked", gui)
        self.assertLess(gui.index('id="check-the-connection"'), gui.index('id="change-what-opens-at-startup"'))

    def test_vm_template_and_serial_access(self):
        html = (build.OUT / "qol/virtual-machines.html").read_text()
        self.assertIn("https://divested.dev/pages/blog-2026-08-27-stripped_machines", html)
        self.assertIn("CC BY-SA 4.0", html)
        self.assertIn('href="ssh.html"', html)
        template, = [unescape(c) for c in re.findall(r"<pre><code>(.*?)</code></pre>", html, re.S)
                     if c.startswith("virt-install ")]
        for arg in ("--connect qemu:///session", "--sound none", "--redirdev none",
                    "gl.enable=no", "accel3d=no", "--network passt", "--osinfo silverblue-unknown"):
            self.assertIn(arg, template)
        self.assertRegex(template, r'--cdrom "\$HOME/Downloads/secureblue-silverblue-main-hardened-\d{8}\.iso"')
        self.assertTrue(all(line.count("--") == 1 for line in template.splitlines()[1:]))
        self.assertIn("serial-getty@ttyS0.service", html)
        self.assertIn("virsh --connect qemu:///session console lab", html)
        self.assertIn("run0 systemctl disable --now serial-getty@ttyS0.service\n</code></pre>", html)

    def test_guide_preview_preserves_current_search_and_links(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            for subdir in ("content", "previews", "docs"):
                (root / subdir / "qol").mkdir(parents=True)
            guide = root / "content/qol/sample.md"
            guide.write_text("# Sample\n\n## Setup\n\n[Start](#setup)")
            (root / "previews/qol/sample.md").write_text("# Sample\n\n## Setup\n\n[Try draft](#setup)")
            with patch.multiple(build, ROOT=root, CONTENT=root / "content", OUT=root / "docs"), \
                    patch.object(build, "page", side_effect=lambda title, body, *a, **kw: body):
                url, _, entries = build.render_guide(guide, {"qol": "qol/index.html"}, {})
            html = (root / "docs" / url).read_text()
        self.assertIn('id="current" autocomplete="off" checked>Current', html)
        self.assertIn('id="recommended" autocomplete="off">Recommended', html)
        self.assertIn('href="#recommended-setup">Try draft', html)
        self.assertIn('href="#setup">Start', html)
        self.assertEqual(len(entries), 1)
        self.assertIn('href="qol/sample.html#setup"', entries[0])
        self.assertNotIn('try draft', entries[0])

    def test_ssh_is_current_and_searchable(self):
        html = (build.OUT / "qol/ssh.html").read_text()
        home = (build.OUT / "lanblue.html").read_text()
        self.assertEqual(html.count('<h1 '), 1)
        self.assertNotIn('class="versions"', html)
        self.assertNotIn('sshd_config.d/', html)
        self.assertIn('href="#how-do-i-ssh-into-a-user-session-vm"', html)
        self.assertIn('href="qol/ssh.html#how-do-i-copy-my-key-and-sign-in"', home)
        self.assertIn("ssh-copy-id", home)
        self.assertNotIn('qol/ssh.html#recommended-', home)
        self.assertIn('<div class="table-container">', html)
        self.assertNotIn("nano ", html)
        self.assertNotIn("cat ~/.ssh/", html)
        self.assertIn("Local computer (client)", html)
        self.assertIn("Remote computer (server)", html)
        self.assertIn('href="#configure-your-local-computer"', html)
        self.assertIn('href="#allow-ssh-through-the-remote-computers-firewall"', html)

    def test_self_contained_llm_instructions(self):
        home = (build.OUT / "lanblue.html").read_text()
        for slug in ("ssh", "virtual-machines"):
            page = (build.OUT / f"qol/{slug}.html").read_text()
            guide, rest = page.split('<details class="llm-instructions">')
            panel, tail = rest.split('</details>')
            self.assertIn('<summary id="for-llm-use">For LLM use</summary>', panel)
            self.assertNotIn("For LLM use", tail + home)
            self.assertNotIn('href=', panel)
            prompt, = re.findall(r"<pre><code>(.*?)</code></pre>", unescape(panel), re.S)
            self.assertNotIn(prompt.splitlines()[0].lower(), home.lower())
            blocks = re.findall(r"<pre><code>(.*?)</code></pre>", unescape(guide), re.S)
            if slug == "ssh":
                self.assertIn("fingerprint", prompt)
                self.assertIn("Ctrl+C", prompt)
                self.assertLess(prompt.index("ssh demo 'whoami && hostname'"),
                                prompt.index("systemctl unmask sshd.service"))
                # Keep both configuration files and the setup commands verbatim.
                blocks = [c for c in blocks if c.startswith((
                    "mkdir -p", "ssh-keygen -lf", "# secureblue-demo", "run0 ssh-keygen",
                    "# AllowUsers", "run0 chmod", "run0 timeout", "ssh-copy-id",
                    "run0 systemctl unmask", "virt-xml --connect")) or "--add-rich-rule" in c]
            else:
                self.assertIn("qemu:///system", prompt)
                self.assertIn("preserve unrelated", prompt)
            self.assertTrue(blocks)
            for command in blocks:
                self.assertIn(command.strip(), prompt)

    def ssh_walkthrough(self):
        page = (build.OUT / "qol/ssh.html").read_text()
        return unescape(page.split('<details class="llm-instructions">')[0])

    def test_ssh_inline_configs_match_downloads(self):
        guide = self.ssh_walkthrough()
        blocks = re.findall(r"<pre><code>(.*?)</code></pre>", guide, re.S)
        for name in ("sshd_config", "ssh_config"):
            self.assertIn(f'href="../assets/ssh/{name}" download="{name}"', guide)
            download = (build.OUT / "assets/ssh" / name).read_text()
            settings = download.partition("\n# Adapted by LANBlue")[0]
            self.assertIn(settings, blocks)

    def test_ssh_dedicated_client_key(self):
        guide = self.ssh_walkthrough()
        before, setup = guide.split('id="configure-your-local-computer"')
        identity, = re.findall(r"^    IdentityFile (.+)$", setup, re.M)
        self.assertEqual(identity, "~/.ssh/secureblue-demo")
        commands = re.findall(r"<pre><code>(.*?)</code></pre>", before, re.S)
        create, check = commands
        self.assertIn("overwrite", before.partition(create)[0])
        self.assertIn("passphrase", before.partition(create)[0])
        self.assertEqual(shlex.split(create.replace("\\\n", "")), [
            "mkdir", "-p", "-m", "700", "~/.ssh", "&&",
            "ssh-keygen", "-t", "mldsa44-ed25519", "-f", identity, "-C", "demo@secureblue-demo"])
        self.assertEqual(check.strip(), f"ssh-keygen -lf {identity}.pub")
        self.assertIn("<code>(MLDSA44-ED25519)</code>", before.partition(check)[2])
        self.assertIn(f"ssh-copy-id -i {identity}.pub", setup)
        self.assertIn("<code>demo@secureblue-demo</code>", setup)
        self.assertNotIn("mkdir -p", setup)

    def test_ssh_local_settings_and_fresh_remote(self):
        guide = self.ssh_walkthrough()
        local, remote = guide.split('id="create-a-host-key-on-the-remote-computer"')
        before, setup = local.split('id="configure-your-local-computer"')
        self.assertIn("fresh secureblue install", before)
        self.assertIn("<code>secureblue-demo</code>", before)
        self.assertIn("<code>secureblue-demo</code>", remote)
        self.assertNotIn("run0", local)
        for command in re.findall(r"<pre><code>(.*?)</code></pre>", guide, re.S):
            self.assertNotIn("/etc/ssh/ssh_config", command)
        self.assertLess(setup.index("vim ~/.ssh/config"), setup.index("Host demo\n"))
        self.assertLess(setup.index("IdentityFile ~/.ssh/secureblue-demo"), setup.index("ssh -G demo"))
        self.assertIn("remove only the <code>Host demo</code> block", remote)
        self.assertEqual(remote.count("ssh-keygen -t"), 1)
        self.assertIn("ssh-keygen -t mldsa44-ed25519 -N '' -f /etc/ssh/ssh_host_mldsa44_ed25519_key", remote)
        path = "/etc/ssh/sshd_config"
        steps = [f"cp -p --update=none {path} {path}.bak.default",
                 f"run0edit --editor /usr/bin/vim {path}.new", "AuthenticationMethods publickey",
                 f"sshd -t -f {path}.new", f"mv -Z {path}.new {path}", "timeout 10m",
                 f"cp -p {path}.bak.default {path}"]
        positions = [remote.index(step) for step in steps]
        self.assertEqual(positions, sorted(positions))

    def test_ssh_temporary_password_login(self):
        guide = self.ssh_walkthrough()
        blocks = re.findall(r"<pre><code>(.*?)</code></pre>", guide, re.S)
        temporary, = [c for c in blocks if c.startswith("run0 timeout 10m /usr/bin/sshd -4 -D -e")]
        self.assertLess(guide.index("--add-rich-rule"), guide.index(temporary))
        self.assertNotIn('href="#enable-key-only-login-on-the-remote-computer"', guide)
        for option in ("AuthenticationMethods=publickey password", "PasswordAuthentication=yes",
                       "MaxAuthTries=6"):
            self.assertIn(option, temporary)
        identity, = re.findall(r"^    IdentityFile (.+)$", guide, re.M)
        copy_command, = [c for c in blocks if c.startswith("ssh-copy-id ")]
        self.assertEqual(shlex.split(copy_command.replace("\\\n", "")), [
            "ssh-copy-id", "-i", identity + ".pub", "-o", "PreferredAuthentications=password",
            "-o", "PasswordAuthentication=yes", "demo"])
        self.assertEqual([c for c in blocks if "PasswordAuthentication=yes" in c],
                         [temporary, copy_command])
        self.assertEqual(guide.count("PreferredAuthentications=password"), 1)
        self.assertIn("ssh demo\n", blocks)
        copy = guide.index(copy_command)
        verify = guide.index("ssh demo 'whoami && hostname'")
        self.assertLess(guide.index(temporary), copy)
        self.assertLess(copy, verify)
        self.assertLess(verify, guide.index("Ctrl+C"))
        self.assertLess(guide.index("Ctrl+C"), guide.index("systemctl unmask sshd.service"))

    def test_ssh_key_only_setup_and_scoped_firewall(self):
        html = self.ssh_walkthrough()
        server = (build.OUT / "assets/ssh/sshd_config").read_text()
        client = (build.OUT / "assets/ssh/ssh_config").read_text()
        for config in (server, client):
            self.assertNotRegex(config, r"(?im)^\s*Include\s")
            self.assertIn("Copyright (c) 2014-2026 GrapheneOS", config)
        self.assertIn("UsePAM yes", server)
        self.assertIn("Subsystem sftp /usr/libexec/openssh/sftp-server", server)
        self.assertTrue(client.startswith("# secureblue-demo\nHost demo\n"))
        self.assertIn("    HostName 192.0.2.50", client)
        for setting in ("IdentitiesOnly yes", "PreferredAuthentications publickey",
                        "ForwardAgent no", "ForwardX11 no", "ClearAllForwardings yes",
                        "UpdateHostKeys no"):
            self.assertIn("    " + setting, client.splitlines())
        self.assertNotIn("UpdateHostKeys yes", client)
        blocks = re.findall(r"<pre><code>(.*?)</code></pre>", html, re.S)
        self.assertIn("# AllowUsers demo", server.splitlines())
        self.assertNotRegex(server, r"(?im)^\s*AllowUsers\s")
        self.assertIn("    User demo", client.splitlines())
        for opt in ("HostKeyAlgorithms", "PubkeyAcceptedAlgorithms", "KexAlgorithms", "Ciphers"):
            value, = re.findall(rf"^{opt} (.+)$", server, re.M)
            self.assertIn(f"    {opt} {value}\n", client)
        for opt in ("AuthenticationMethods publickey", "PasswordAuthentication no",
                    "KbdInteractiveAuthentication no", "PermitRootLogin no", "MaxAuthTries 1"):
            self.assertIn(opt, server.splitlines())
        self.assertLess(html.index("sshd -t"), html.index("enable --now sshd.service"))
        self.assertIn("systemctl mask sshd.service", html)
        add, remove = [c for c in blocks if "rule='" in c]
        self.assertIn('source address="192.0.2.20/32"', add)
        self.assertEqual(add.split("rule='")[1].split("'")[0], remove.split("rule='")[1].split("'")[0])
        for rule, op in ((add, "add"), (remove, "remove")):
            self.assertEqual(rule.count(f"--{op}-rich-rule"), 2)
            self.assertIn("--permanent", rule)
        self.assertIn("portForward=127.0.0.1:2222:22", html)
        self.assertNotIn("--add-service=ssh", html)

    def test_unknown_upstream_markup_needs_review(self):
        with self.assertRaisesRegex(ValueError, "template directive"):
            refs.render("---\n---\n# Title\n{% include new.html %}", {})
        with self.assertRaises(ValueError):
            build.Links('<img onerror="bad()" src="local.png">')

    def test_invalid_fragment_fails(self):
        with tempfile.TemporaryDirectory() as td:
            out = Path(td)
            (out / "index.html").write_text('<a href="#missing">example</a>')
            with patch.object(build, "OUT", out), self.assertRaises(ValueError):
                build.validate()


if __name__ == "__main__":
    unittest.main()
