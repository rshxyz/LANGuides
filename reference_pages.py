"""Render the editable secureblue Markdown and reviewed Liquid site templates."""
from functools import cache
from html import unescape
from pathlib import Path
import re
from urllib.parse import urlsplit

from liquid import DictLoader, Environment, StrictUndefined
from markdown import Markdown

EDITION = ' <small class="edition">LANBlue</small>'
ORIGINAL = "<!-- secureblue -->"


@cache
def templates():
    """Resolve only explicitly selected local template files."""
    path = Path(__file__).resolve().parent / "reference"
    files = {"page.html": (path / "_layouts/page.html").read_text()}
    for name in ("meta", "header", "hero", "footer", "alert"):
        files[name + ".html"] = (path / "_includes" / (name + ".html")).read_text()
    for source in files.values():
        check_markers(source)
    return Environment(loader=DictLoader(files), undefined=StrictUndefined)


def base_url(source):
    header = source.split("---", 2)[1]
    url = re.search(r"^permalink: (/[a-z0-9/-]+)$", header, re.M)[1]
    if not re.fullmatch(r"/(faq|post-install|articles(?:/[a-z0-9-]+)?)", url):
        raise ValueError(f"Unexpected reference URL {url}")
    return url


def output_url(url):
    if url.count("/") == 1:
        return url[1:] + "/index.html"
    return url[1:] + ".html"


def rewrite_url(link, routes):
    target = urlsplit(link)
    if target.scheme or target.netloc or not target.path.startswith("/"):
        return link
    if target.path.startswith("/assets/"):
        return ".." + link
    if target.path not in routes:
        return "https://secureblue.dev" + link
    return "../" + routes[target.path] + link[len(target.path):]


def heading(match):
    level, title, anchor = match.groups()
    label = re.fullmatch(r"\[(.*)\]\(#[^)]+\)", title)
    if label:
        title = label[1]
    return f"{level} {title} {{#{anchor}}}"


def alert(match):
    kind, text = match.groups()
    if kind not in ("note", "tip", "important", "warning", "caution"):
        raise ValueError(f"Unknown alert type {kind}")
    return templates().get_template("alert.html").render(
        include={"type": kind, "content": text}).strip()


def check_markers(source):
    if re.search(r"^(?:<{7}|>{7}|[|]{7})(?: |$)", source, re.M):
        raise ValueError("Unresolved merge conflict in Markdown")


def remove_contents(text):
    """Omit duplicate jump lists while retaining the post-install priority groups."""
    match = re.search(r"^## [^\n]*\{#table-of-contents\}\n(.*?)(?=^## )", text, re.M | re.S)
    if not match:
        return text
    group, priorities = None, {}
    for line in match[1].splitlines():
        if not line.strip() or line == "<hr>":
            continue
        if not line.lstrip().startswith("- "):
            raise ValueError("Check unexpected content in the upstream contents list")
        if line in ("- Essential", "- Recommended"):
            group = line[2:]
        elif group:
            for anchor in re.findall(r"\]\(#([\w-]+)\)", line):
                priorities[anchor] = group
    body = text[:match.start()] + text[match.end():]
    if priorities:
        previous = None
        def label(heading):
            nonlocal previous
            current = priorities[heading[1]]
            if current == previous:
                return heading[0]
            previous = current
            return f'<p class="priority">{current}</p>\n\n' + heading[0]
        body = re.sub(r"^## .+?\{#([\w-]+)\}$", label, body, flags=re.M)
    return body


def render(source, routes):
    check_markers(source)
    text = source.split("---", 2)[2].strip()
    text = re.sub(r"<!--(?! (?:LANBlue|secureblue) -->).*?-->", "", text, flags=re.S)
    text = text.replace("\\'", "'")
    text = re.sub(r"^(#+) (.+)\n\{:\s*#([\w-]+)\s*\}", heading, text, flags=re.M)
    text = re.sub(r"\{% include alert.html type='([a-z]+)' content='(.*)' %\}", alert, text)
    text = remove_contents(text)
    # Normalize two-space nested lists for Python-Markdown.
    text = re.sub(r"^  (?=- |[0-9]+[.] )", "    ", text, flags=re.M)
    # Some numbered Steam instructions use inline triple backticks.
    text = re.sub(r"^```(.+?)```$", r"<br/>`\1`", text, flags=re.M)
    if "{%" in text or "{{" in text:
        raise ValueError("Unrecognized upstream template directive")
    md = Markdown(extensions=["attr_list", "fenced_code", "tables", "sane_lists", "toc"])
    html = md.convert(text)
    html = re.sub(r'(href|src)="(/[^"]*)"', lambda m: f'{m[1]}="{rewrite_url(m[2], routes)}"', html)
    html = html.replace('<img ', '<img loading="lazy" ')
    # Tips mark their own section. A marker immediately after a heading
    # labels any other editorial rewrite, independent of the heading ID.
    html = re.sub(r'(</h[1-4]>)\s*(?:<!-- LANBlue -->|(?=<blockquote>\s*<p><strong>LANBlue tip</strong>))',
                  lambda m: EDITION + m[1] + "\n", html)
    html = html.replace("<strong>LANBlue tip</strong>", "<strong>Tip</strong>")
    if "<!-- LANBlue -->" in html:
        raise ValueError("Place the LANBlue marker immediately below a heading")
    title, = md.toc_tokens
    title["edited"] = EDITION in html.partition("</h1>")[0]
    return title, html


def sections(html, url):
    """Include each question, heading and unsectioned article in the search index."""
    heads = list(re.finditer(r'<h([1-4]) id="([^"]+)">(.*?)</h\1>', html, re.S))
    parent = ""
    for i, item in enumerate(heads):
        level, anchor, title = item.groups()
        if anchor == 'table-of-contents':
            continue
        stop = heads[i + 1].start() if i+1 < len(heads) else len(html)
        body = html[item.end():stop].partition(ORIGINAL)[0]
        if level == "1" and len(heads) > 1 and not body.strip():
            continue
        label = unescape(re.sub(r'<[^>]+>', '', title.replace(EDITION, "")))
        if level == "3":
            parent = label
        elif level == "4" and parent:
            label = parent + " · " + label
        else:
            parent = ""
        yield url + '#' + anchor, label, body


def references(folder):
    result = {}
    for path in sorted(Path(folder).rglob("*.md")):
        source = path.read_text()
        url = base_url(source)
        if url in result:
            raise ValueError(f"Duplicate permalink {url}")
        result[url] = (path, source)
    return result
