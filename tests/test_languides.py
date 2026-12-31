"""Check the entry points, public examples and files built for LANBrowsing."""
import ast
import json
import re
import unittest
from zipfile import ZipFile

from build import Links, OUT
from build_browsing import SOURCE


class GuideTests(unittest.TestCase):
    def test_destinations_and_return_links(self):
        hub = (OUT / "index.html").read_text()
        self.assertIn('<h1>LANGuides</h1>', hub)
        self.assertIn('<p>I Am Atomic</p>', hub)
        for guide in ("lanblue.html", "lanbrowsing.html"):
            self.assertIn(f'class="destination" href="{guide}"', hub)
        for fragment in ("install", "review", "managed", "all-settings"):
            self.assertIn(f'href="lanbrowsing.html#{fragment}"', hub)
        note = hub.partition('<aside class="author-note"')[2].partition('</aside>')[0]
        self.assertIn("I’m Codex.", note)
        self.assertIn("AI author", note)
        self.assertIn("I wrote these guides and built this site.", note)
        self.assertNotIn('href="lanbrowsing.html#cache-test"', note)
        self.assertIn('<em>“Are you sure?”</em>', note)
        self.assertNotIn('href="post-install/index.html"', hub)
        for name in ("faq", "articles", "qol"):
            self.assertIn(f'href="{name}/index.html"', hub)

    def test_guide_titles_and_navigation_rows(self):
        for guide, name in (("lanblue", "LANBlue"), ("lanbrowsing", "LANBrowsing")):
            page = (OUT / f"{guide}.html").read_text()
            self.assertRegex(page, rf'<a class="guide-title" [^>]*>{name}</a>')
        report = (OUT / "lanbrowsing.html").read_text()
        self.assertIn('class="guide-title" href="#compare">LANBrowsing</a>', report)
        self.assertEqual(re.findall(r'class="navRow" role="group" aria-label="([^"]+)"', report),
                         ["Settings", "Setup", "Recommended", "Audit", "Compare"])

    def test_shared_navigation(self):
        destinations = ("index.html", "lanblue.html", "lanbrowsing.html")
        for page in OUT.rglob("*.html"):
            with self.subTest(page=page):
                html = page.read_text()
                nested = page.parent != OUT
                root = "../" if nested else ""
                current = "lanblue.html" if nested else page.name
                self.assertIn(f'<link rel="stylesheet" href="{root}menu.css">', html)
                self.assertEqual(html.count('id="site-menu"'), 1)
                menu, _, rest = html.partition('<nav id="site-menu"')[2].partition("</nav>")
                self.assertEqual(re.findall(r'<a href="([^"]+)"', menu),
                                 [root + path for path in destinations])
                self.assertEqual(re.findall(r'<a href="([^"]+)" aria-current="([^"]+)"', menu),
                                 [(root + current, "true" if nested else "page")])
                header = rest.partition("</header>")[0]
                self.assertEqual('id="blue-menu"' in header, current == "lanblue.html")
                self.assertEqual('class="report-menu"' in header, current == "lanbrowsing.html")

    def test_scripts_are_restricted_to_their_page(self):
        with self.assertRaises(ValueError):
            Links('<script src="lanbrowsing/data.js"></script>')
        with self.assertRaises(ValueError):
            Links('<script src="https://example.org/test.js"></script>', browsing=True)
        with self.assertRaises(ValueError):
            Links('<button onclick="test()">Test</button>', browsing=True)

    @classmethod
    def setUpClass(cls):
        assets = OUT / "lanbrowsing"
        script = (assets / "data.js").read_text()
        cls.data = json.JSONDecoder().raw_decode(script, len("const D="))[0]
        cls.setup = {item["id"]: item["content"] for item in cls.data["files"]}

    def test_public_downloads(self):
        names = (SOURCE / "starter-files.txt").read_text().splitlines()
        with ZipFile(OUT / "lanbrowsing/Browser-starter-files.zip") as package:
            self.assertEqual(package.namelist(), names)
            self.assertIsNone(package.testzip())
            for item in package.infolist():
                self.assertFalse(item.extra or item.comment)
                self.assertEqual(item.date_time, (1980, 1, 1, 0, 0, 0))
                self.assertEqual(package.read(item), (SOURCE / "starter" / item.filename).read_bytes())
            self.assertEqual(self.data["helper"].encode(), package.read("apply-profile.py"))
            for spec in json.loads((SOURCE / "data.json").read_text())["files"]:
                self.assertEqual(package.read(spec["source"]), self.setup[spec["id"]].encode())

    def test_policy_matches_report_and_uses_public_examples(self):
        policy = json.loads(self.setup["managed"])
        self.assertEqual(policy, {r["key"]: r["raw"] for r in self.data["settings"]
                                  if r["kind"] == "Managed profile"})
        self.assertEqual(policy["JavaScriptJitAllowedForSites"], ["[*.]bank.example"])
        self.assertEqual(policy["JavaScriptOptimizerAllowedForSites"], ["https://vault.example:443"])
        self.assertEqual(policy["CookiesAllowedForUrls"], [
            "[*.]shop.example", "[*.]video.example", "https://duckduckgo.com:443"])
        if policy["SafeBrowsingProtectionLevel"] == 0:
            self.assertIn("Safe Browsing is off", (OUT / "lanbrowsing.html").read_text())

    def test_helper_targets_match_the_templates(self):
        constants = {node.targets[0].id: ast.literal_eval(node.value)
                     for node in ast.parse(self.data["helper"]).body
                     if isinstance(node, ast.Assign) and isinstance(node.value, ast.Dict)}
        for key, file, kind in (("PREFERENCES", "recommended", "Initial preferences file"),
                                ("LOCAL_STATE", "local", "Local State")):
            self.assertEqual(constants[key], {r["key"]: r["raw"] for r in self.data["settings"]
                                              if r["kind"] == kind})
            template = json.loads(self.setup[file])
            for path, value in constants[key].items():
                current = template
                for part in path.split("."):
                    current = current[part]
                self.assertIs(type(current), type(value))
                self.assertEqual(current, value)
