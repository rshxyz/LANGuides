"""Build a static, offline-readable LANGuides site in docs/ for GitHub Pages."""
from datetime import date
from html import escape, unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import shutil
from urllib.parse import urljoin, urlsplit

from markdown import Markdown

import reference_pages as refs
from build_browsing import build_browsing

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "docs"
CONTENT = ROOT / "content"
SECTIONS = {
    "post-install": "Post-install",
    "faq": "FAQ",
    "articles": "Articles",
    "qol": "QoL",
}


def provenance():
    info = json.loads((ROOT / "sources.json").read_text())
    def source(repo, label):
        sha = info["reviewed"][repo]
        if not re.fullmatch(r"[a-f0-9]{40}", sha):
            raise ValueError(f"Invalid revision for {repo}")
        return f'<a href="https://github.com/secureblue/{repo}/tree/{sha}">{escape(label)}</a>'

    docs_date = date.fromisoformat(info["docs_date"]).strftime("%d %b %Y").lstrip("0")
    checked = date.fromisoformat(info["checked_on"]).strftime("%d %b %Y").lstrip("0")
    return (f'<p class="provenance"><span>Based on {source("secureblue.dev", "docs from " + docs_date)}</span>'
            f' <span>{source("secureblue", "OS sources")} checked {checked}</span>'
            f' <span>Local system {escape(info["system"])}</span></p>')


def section_link(anchor, heading):
    """A normal fragment link also supports opening in a new tab or copying without JS."""
    label = unescape(re.sub(r"<[^>]+>", "", heading)).strip()
    return (f'<a class="section-link" href="#{escape(anchor)}" '
            f'aria-label="Copy link to {escape(label)}" title="Copy link to this section">'
            '<svg aria-hidden="true"><use href="#link-icon"/></svg></a>')


def site_menu(root, active, section=False):
    """Use the same guide switcher and appearance controls at every depth."""
    items = [
        ("guides", "LANGuides", "index.html"),
        ("lanblue", "LANBlue", "lanblue.html"),
        ("lanbrowsing", "LANBrowsing", "lanbrowsing.html"),
    ]
    return refs.templates().get_template("header.html").render(
        root=root, items=items, active=active, section=section).strip()


def page(title, body, links, current=None, local=False, reference_only=False):
    hub = current == "guides"
    root = "../" if current in SECTIONS else ""
    # FAQ questions sit one level below their groups. Keep deeper anchors without icons.
    levels = "23" if current == "faq" else "2"
    body = re.sub(
        rf'(<h([{levels}]) id="([^"]+)">)(.*?)(</h\2>)',
        lambda m: m[1] + m[4] + section_link(m[3], m[4]) + m[5], body, flags=re.S)
    if 'class="section-link"' in body:
        # Keep the icon in the document so browsers can render it from file://.
        body += """<svg width="0" height="0" aria-hidden="true" class="icon-defs">
<symbol id="link-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
<path d="M10 6.5 13.5 3A5.3 5.3 0 0 1 21 10.5L17.5 14M6.5 10 3 13.5A5.3 5.3 0 0 0 10.5 21l3.5-3.5M8 16l8-8"/>
</symbol></svg>"""
        body += f'\n<script src="{root}section-links.js"></script>'

    sections = [] if hub else [dict(key=key, label=label, path=links[key])
                              for key, label in SECTIONS.items()]
    tab_title = f"{title} LANBlue" if local else f"{title} | LANBlue"
    if current == "articles" and not local and title != "Articles":
        tab_title = f"{title} reference | LANBlue"
    metadata = {
        "title": tab_title if current else "LANBlue | Unofficial secureblue desktop guide",
        "description": f"{title}. Independent desktop documentation for secureblue.",
        "permalink": "/" + (current or ""),
    }
    if hub:
        metadata.update(title="LANGuides | Linux desktop and browser guides",
                        description="Set up secureblue and compare browser settings for Chrome on Linux.")
    html = refs.templates().get_template("page.html").render(
        page=metadata, root=root, sections=sections, reference_only=reference_only,
        site_menu=site_menu(root, "guides" if hub else "lanblue", section=current in SECTIONS),
        site="LANGuides" if hub else "LANBlue", hub=hub,
        provenance="" if hub else provenance(), content=body).strip() + "\n"
    return re.sub(r"(?m)^[ \t]+$", "", html)


def article_body(html, parent, label, local=False):
    back = f'<a class="back" href="{parent}">← Back to {escape(label)}</a>'
    if local:
        html = html.replace("</h1>", refs.EDITION + "</h1>", 1)
    return f"""<div class="reader-bar">{back}</div>
<article>{html}</article>
<div class="reader-bar bottom">{back}<a href="#top">Back to top ↑</a></div>"""


def entry(target, label, text, local=False):
    terms = unescape(re.sub(r'<[^>]+>', ' ', text))
    keywords = escape(" ".join((label + " " + terms).lower().split()))
    if local:
        keywords += " lanblue"
    tag = refs.EDITION if local else ""
    return (f'<li data-terms="{keywords}"><a href="{escape(target)}">'
            f'<span>{escape(label)}{tag}</span></a></li>')


def versions(anchor, local, original=None, *, preview=False):
    """A native, independent choice for one heading. Shared text follows both views."""
    name = f"version-{anchor}"
    choices = ([("original", "Current"), ("lanblue", "Recommended")] if preview else
               [("lanblue", "LANBlue"), ("original", "secureblue original")])
    controls = "\n".join(
        f'<label><input type="radio" name="{name}" value="{value}"'
        + (f' id="{label.lower()}"' if preview else "")
        + f' autocomplete="off"{" checked" if i == 0 else ""}>{label}</label>'
        for i, (value, label) in enumerate(choices)
    )
    html = f"""<div class="versions" role="radiogroup" aria-labelledby="{anchor}">
{controls}
</div>
<div class="lanblue-copy">{local}</div>"""
    if original is not None:
        html += f'\n<div class="original-copy">{original}</div>'
    return html


def section_versions(html):
    """Leave the heading, its anchor and any following subsections in place."""
    def replace(match):
        heading, anchor, body = match.groups()
        local, separator, original = body.partition(refs.ORIGINAL)
        if separator:
            if not local.strip() or not original.strip():
                raise ValueError(f"Both versions need text under #{anchor}")
            return heading + versions(anchor, local.strip(), original.strip()) + "\n"
        # An added tip leaves the full upstream answer intact in both views.
        if re.match(r"<blockquote>\s*<p><strong>Tip</strong>", body):
            tip, end, shared = body.partition("</blockquote>")
            if shared.strip():
                return heading + versions(anchor, tip + end) + shared
        return match[0]

    pattern = (r'(<h[2-4] id="([^"]+)">[^\n]*?' + re.escape(refs.EDITION)
               + r'</h[2-4]>)\s*(.*?)(?=^<h[1-6] |^<p class="priority">|^<hr>\n<h2 |\Z)')
    html = re.sub(pattern, replace, html, flags=re.M | re.S)
    if refs.ORIGINAL in html:
        raise ValueError("Place one secureblue divider inside a LANBlue section")
    return html


def guide_markup(path):
    source = path.read_text()
    refs.check_markers(source)
    source = re.sub(r'<!--.*?-->', '', source, flags=re.S)
    md = Markdown(extensions=["toc", "fenced_code", "tables", "md_in_html"])
    html = md.convert(source)
    html = re.sub(r'href="((?:[.\w-]+/)*[\w-]+)\.md(?=[#"])', r'href="\1.html', html)
    html = html.replace('href="../../LICENSE.txt"', 'href="../LICENSE.txt"')
    html = html.replace('src="../../assets/', 'src="../assets/')
    title, = md.toc_tokens
    return title, html


def render_guide(path, links, originals):
    key = path.parent.name
    title, html = guide_markup(path)
    intro, *parts = re.split(r'<h2 id="[^"]+">', html.partition('<hr')[0])
    entries = []
    url = f"{key}/{path.stem}.html"
    for i, (q, text) in enumerate(zip(title["children"], parts, strict=True)):
        terms = title["name"] + " " + (intro if i == 0 else "") + text
        entries.append(entry(url + "#" + q["id"], q["name"], terms, local=True))
    if not entries:
        raise ValueError(f"Missing questions in {path}")
    heading, _, guide = html.partition("</h1>")
    preview = ROOT / "previews" / path.relative_to(CONTENT)
    if preview.is_file():
        if url in originals:
            raise ValueError(f"Guide already has a secureblue version: {path}")
        draft_title, draft = guide_markup(preview)
        if draft_title["name"] != title["name"] or not draft_title["children"]:
            raise ValueError(f"Match the guide title and include questions in {preview}")
        # Preserve the current guide's search entries and anchors during review.
        draft = draft.partition("</h1>")[2]
        draft = re.sub(r'\b(id="|href="#)', r'\1recommended-', draft)
        body = versions(title["id"], draft, guide, preview=True)
    elif url in originals:
        permalink, original = originals[url]
        source_heading, _, source_body = original.partition("</h1>")
        if heading != source_heading or refs.EDITION in original or refs.ORIGINAL in original:
            raise ValueError(f"Keep the original article and matching H1 for {url}")
        credit = (f'<hr><p><a href="https://secureblue.dev{permalink}">Original article</a> '
                  'by The Secureblue Authors under <a href="../LICENSE.txt">Apache 2.0</a>.</p>')
        body = versions(title["id"], guide, source_body + credit)
    else:
        # Standalone guides share the same typography as paired LANBlue articles.
        body = f'<div class="lanblue-copy">{guide}</div>'
    html = heading + "</h1>" + body
    body = article_body(html, "../" + links[key], SECTIONS[key], local=True)
    (OUT / url).write_text(page(title["name"], body, links, key, local=True))
    return url, title["name"], entries


def catalog(html, guides, key="articles"):
    """Share a directory's links and descriptions with the home page."""
    rows, preview, seen = [], [], set()
    pattern = r'<li><a href="([^"]+)">(.+?)</a> - (.*?)</li>'
    for href, name, summary in re.findall(pattern, html, re.S):
        path = urljoin(key + "/", href)
        if path in seen:
            raise ValueError(f"Duplicate {SECTIONS[key]} entry: {path}")
        seen.add(path)
        local = path in guides
        mark = refs.EDITION if local else ""
        rows.append(f'<li><a href="{href}">{name}{mark}</a> - {summary}</li>')
        preview.append(f'<li><a href="{path}">{name}{mark}</a> - {summary}</li>')
    if not rows or len(rows) != html.count("<li>") or html.count("<ul>") != 1:
        raise ValueError(f"Each {SECTIONS[key]} entry needs a link and description")
    if key == "qol" and seen != guides:
        raise ValueError(f"Check content/qol/index.md for missing or unknown guides: {sorted(seen ^ guides)}")
    start, _, rest = html.partition("<ul>")
    return start + '<ul class="catalog">' + "".join(rows) + '</ul>' + rest.partition("</ul>")[2], preview


def format_faq(html):
    """Keep every answer readable with scripts disabled and support live filtering."""
    intro, *groups = re.split(r'(?=<h2 id=")', html)
    result = [intro, """<input type="search" id="filter" aria-label="Filter FAQ" placeholder="Filter questions" hidden>
<p id="no-answers" role="status" hidden>No matching questions. <span class="local-only">Try including the secureblue reference.</span></p>"""]
    for group in groups:
        title, *answers = re.split(r'(?=<h3 id=")', group.removesuffix("<hr>\n"))
        if not answers:
            raise ValueError("Expected questions in each FAQ group")
        result.append('<div class="faq-group">' + title)
        result.extend('<div class="answer">' + answer + '</div>' for answer in answers)
        result.append('</div>')
    return "".join(result)


def render_references(records, routes, links, guides):
    search = {key: [] for key in SECTIONS}
    catalogs = {key: [] for key in SECTIONS}
    edited = {routes[u] for u, (meta, _) in records.items() if meta["edited"]}
    for u, (title, html) in records.items():
        key = u.split("/")[1]
        url = routes[u]
        parent, label = "../lanblue.html", "LANBlue"
        if u.startswith("/articles/"):
            parent, label = "../" + links["articles"], "Articles"
        if u == "/articles":
            html, catalogs[key] = catalog(html, guides | edited)
        else:
            marked = set(re.findall(r'<h[1-4] id="([^"]+)">[^\n]*?<small class="edition">', html))
            for target, name, text in refs.sections(html, url):
                if key == "articles" and name != title["name"]:
                    name = title["name"] + " · " + name
                local = url in edited or target.split("#", 1)[1] in marked
                search[key].append(entry(target, name, text, local=local))
                if local and key in ("faq", "post-install"):
                    catalogs[key].append(f'<li><a href="{target}">{escape(name)}{refs.EDITION}</a></li>')
        html = section_versions(html)
        if u == "/faq":
            html = format_faq(html)
        html += f"""<hr><p>LANBlue adapted this page from <a href="https://secureblue.dev{u}">the original</a> by
The Secureblue Authors under <a href="../LICENSE.txt">Apache 2.0</a>.</p>"""
        body = article_body(html, parent, label)
        (OUT / url).write_text(page(title["name"], body, links, key, local=url in edited,
                                    reference_only=refs.EDITION not in html))
    return search, catalogs


def section(key, guides, extras, links, catalogs):
    name = "Quality of life" if key == "qol" else SECTIONS[key]
    entries = [item for _, _, questions in guides for item in questions] + extras
    preview = list(catalogs[key])
    if key in ("faq", "post-install"):
        preview.extend(f'<li><a href="{path}">{escape(title)}{refs.EDITION}</a></li>'
                       for path, title, _ in guides)
    return f"""<section id="{key}">
<h2><a href="{links[key]}">{name}</a>{section_link(key, name)}</h2>
<ul class="preview">{''.join(preview)}</ul>
<ul class="results" hidden>{''.join(entries)}</ul>
</section>"""


def home(sections):
    return f"""<label id="search" hidden>
<input type="search" aria-label="Search LANBlue" placeholder="Search guides and questions"></label>
<div class="sections">{''.join(sections)}</div>
<p hidden id="empty" role="status">No matches. <span class="local-only">Try including the secureblue reference.</span></p>"""


def site_css(source):
    """Keep upstream CSS reviewable. Use system fonts and relative offline assets."""
    refs.check_markers(source)
    css = re.sub(r"(?ms)^/\* latin \*/\s*@font-face\s*\{.*?^\}\s*", "", source)
    css = css.replace('font-family: Roboto, sans-serif;', 'font-family: system-ui, sans-serif;')
    css = css.replace('font-family: "Roboto Mono", monospace;', 'font-family: ui-monospace, monospace;')
    css = css.replace('url("/assets/', 'url("./').replace('#secureblue ', '#lanblue ')
    # menu.css supplies the shared header on both guides.
    css = re.sub(r"(?m)^#site-menu[^{}]*\{[^{}]*\}\s*", "", css)
    # Reuse the same dark rules for the system preference and manual switch.
    pattern = r"(?ms)^@media \(prefers-color-scheme: dark\) \{(.*?)^\}"
    def themes(match):
        rules = match[1]
        return ('@media (prefers-color-scheme: dark) {\n:root:not([data-theme="light"]) {'
                + rules + '}}\n:root[data-theme="dark"] {' + rules + '}')
    css, count = re.subn(pattern, themes, css)
    if count != 1 or "@font-face" in css or ".woff" in css:
        raise ValueError("Review changes to upstream themes or fonts")
    return ("/* LANBlue adapted secureblue's main.css for offline paths, system fonts and manual themes. */\n"
            + css)


class Links(HTMLParser):
    def __init__(self, html, *, browsing=False):
        self.browsing = browsing
        self.scripts = {prefix + name for prefix in ("", "../")
                        for name in ("theme.js", "search.js", "section-links.js")}
        if browsing:
            self.scripts.update(("lanbrowsing/app.js", "lanbrowsing/data.js"))
        super().__init__()
        self.ids, self.links = set(), []
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        # LANBrowsing switches views using fragment names as well as element IDs.
        if self.browsing and tag == "button" and (route := dict(attrs).get("data-view")):
            self.ids.add(route)
            if route == "configuration-audit":
                self.ids.add(route + "/local")
        if tag in ("iframe", "object", "embed", "base") or (
                tag == "script" and (len(attrs) != 1 or attrs[0][0] != "src" or
                                     attrs[0][1] not in self.scripts)):
            raise ValueError(f"Unexpected active element {tag}")
        for name, value in attrs:
            if name.startswith("on") or (name == "src" and urlsplit(value).scheme):
                raise ValueError(f"Unexpected attribute {name} on {tag}")
            if name == "id":
                if value in self.ids:
                    raise ValueError(f"Duplicate ID {value}")
                self.ids.add(value)
            if name in ("href", "src"):
                self.links.append(value)


def validate():
    pages = {p: Links(p.read_text(), browsing=p == OUT / "lanbrowsing.html")
             for p in OUT.rglob("*.html")}
    for page_path, parsed in pages.items():
        for href in parsed.links:
            url = urlsplit(href)
            if url.scheme in ("https", "http", "mailto"):
                continue
            dest = (page_path.parent / url.path).resolve() if url.path else page_path
            if (url.netloc or url.scheme or url.path.startswith("/") or not dest.is_relative_to(OUT)
                    or not dest.is_file() or (url.fragment and url.fragment not in pages[dest].ids)):
                raise ValueError(f"Broken link from {page_path}: {href}")


def build():
    refs.templates.cache_clear()
    qol_index = CONTENT / "qol/index.md"
    files = sorted(p for p in CONTENT.rglob("*.md") if p != qol_index)
    references = refs.references(ROOT / "reference" / "content")
    routes = {u: refs.output_url(u) for u in references}
    records = {u: refs.render(source, routes) for u, (_, source) in references.items()}
    groups = {key: [p for p in files if p.parent == CONTENT / key] for key in SECTIONS}
    if sum(map(len, groups.values())) != len(files):
        raise ValueError("Place each guide directly in its section folder")
    links = {key: routes["/" + key] for key in ("post-install", "faq", "articles")}
    links["qol"] = "qol/index.html"
    guides = {f"{p.parent.name}/{p.stem}.html" for p in files}
    if len(set(routes.values())) != len(routes):
        raise ValueError("Reference output paths must be unique")
    # Matching article paths share one page. Index the guide and retain the source offline.
    originals = {}
    for permalink, url in routes.items():
        if url in guides:
            if not permalink.startswith("/articles/"):
                raise ValueError(f"Guide collides with a section index: {url}")
            originals[url] = (permalink, records.pop(permalink)[1])
    labels = {
        "post-install": "Full post-install checklist",
        "faq": f'Full FAQ · {records["/faq"][1].count("<h3 ")} questions',
    }
    OUT.mkdir(exist_ok=True)
    for filename in ("menu.css", "style.css", "search.js", "theme.js", "section-links.js", "LICENSE.txt", "LICENSE.GrapheneOS.txt", "NOTICE.txt"):
        shutil.copyfile(ROOT / filename, OUT / filename)
    shutil.copytree(ROOT / "assets", OUT / "assets", dirs_exist_ok=True)
    (OUT / ".nojekyll").touch()
    assets = ROOT / "reference" / "assets"
    shutil.copytree(assets, OUT / "assets", dirs_exist_ok=True, ignore=shutil.ignore_patterns("main.css", "fonts"))
    (OUT / "assets/main.css").write_text(site_css((assets / "main.css").read_text()))
    for key in groups:
        (OUT / key).mkdir(exist_ok=True)
    extras, catalogs = render_references(records, routes, links, guides)
    title, html = guide_markup(qol_index)
    html, qol = catalog(html, {url for url in guides if url.startswith("qol/")}, "qol")
    body = article_body(html, "../lanblue.html", "LANBlue")
    (OUT / links["qol"]).write_text(page(title["name"], body, links, "qol"))
    catalogs["qol"] = qol
    for key, label in labels.items():
        catalogs[key].append(f'<li><a href="{links[key]}">{label}</a></li>')
    sections = []
    for key, paths in groups.items():
        section_guides = [render_guide(path, links, originals) for path in paths]
        sections.append(section(key, section_guides, extras[key], links, catalogs))
    (OUT / "lanblue.html").write_text(page("Help with secureblue", home(sections), links))
    (OUT / "index.html").write_text(page("LANGuides", (ROOT / "guides.html").read_text(), {}, "guides"))
    build_browsing(OUT, site_menu("", "lanbrowsing"))
    validate()
    print(f"Built {len(guides)} guides and {len(records)} reference pages. "
          f"Paired articles: {len(originals)}. Verified local links in {OUT}")


if __name__ == "__main__":
    build()
