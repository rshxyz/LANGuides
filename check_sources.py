"""Check both Secureblue repositories. Stage a separate review only with --prepare."""
import argparse
import difflib
from functools import cache
import io
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import tarfile
import tempfile
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
REPOS = ("secureblue.dev", "secureblue")
MARK = b"\n<!-- LANBlue adaptation of The Secureblue Authors' documentation (Apache-2.0). Layout, links and editorial notes are maintained independently. -->\n"


def get(url):
    with urlopen(Request(url, headers={"User-Agent": "LANBlue-docs"}), timeout=30) as response:
        return response.read()


def commit(repo, ref):
    data = json.loads(get(f"https://api.github.com/repos/secureblue/{repo}/commits/{ref}"))
    return data["sha"], data["commit"]["committer"]["date"][:10]


@cache
def archive(repo, sha):
    """Read regular files as data. Never extract tar paths, links or permissions."""
    if repo not in REPOS or not re.fullmatch("[a-f0-9]{40}", sha):
        raise ValueError("Unexpected repository or revision")
    raw = get(f"https://codeload.github.com/secureblue/{repo}/tar.gz/{sha}")
    result = {}
    with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as source:
        for item in source:
            if not item.isfile():
                continue
            path = PurePosixPath(item.name)
            if path.is_absolute() or ".." in path.parts or len(path.parts) < 2:
                raise ValueError(f"Invalid archive path: {item.name}")
            name = "/".join(path.parts[1:])
            if name in result:
                raise ValueError(f"Duplicate path: {name}")
            result[name] = source.extractfile(item).read()
    if not result:
        raise ValueError(f"Empty archive for {repo}")
    return result


# Limit the site import to the shared UI. LANBlue supplies its own identity
# and excludes deployment settings, distribution branding and unrelated pages.
SITE_FILES = {
    "_layouts/page.html",
    "_includes/header.html", "_includes/meta.html", "_includes/footer.html",
    "_includes/hero.html", "_includes/alert.html",
    "assets/main.css", "assets/some-random-laptop.svg",
    "assets/arrow-drop-down-light.svg", "assets/arrow-drop-down-dark.svg",
}


def selected(files):
    """Keep the shared website, articles, FAQ, post-install page and illustrations."""
    result = {}
    for name, data in files.items():
        if name in ("content/POST-INSTALL.md", "content/FAQ.md") or (
            name.startswith("content/articles/") and name.endswith(".md")
        ):
            result[name] = data + MARK
    if not {"content/POST-INSTALL.md", "content/FAQ.md", "content/articles/ARTICLES.md"} <= result.keys():
        raise ValueError("Expected documentation paths changed. Review the new structure first.")
    for data in list(result.values()):
        for path in re.findall(r'/(assets/[\w./-]+)', data.decode()):
            if path and path in files:
                result[path] = files[path]
    for name, data in files.items():
        if name in SITE_FILES:
            result[name] = data
    return result


def changes(old, new):
    for name in sorted(old.keys() | new.keys()):
        if old.get(name) != new.get(name):
            yield ("ADDED" if name not in old else "REMOVED" if name not in new else "CHANGED"), name


def print_diff(name, old, new):
    try:
        a, b = old.decode(), new.decode()
    except UnicodeDecodeError:
        return
    if "\0" not in a + b:
        print("\n".join(difflib.unified_diff(
            a.splitlines(), b.splitlines(), "reviewed/" + name, "live/" + name, lineterm=""
        )))


def installed_checks(files, root=Path("/")):
    for name, data in sorted(files.items()):
        match = re.fullmatch(
            r"files/system/(?:desktop/)?(usr/(?:libexec/secureblue|lib/systemd/system-preset|share/user-tmpfiles.d)/.+)",
            name)
        if match:
            path = root / match[1]
            if not path.is_file():
                yield "ABSENT LOCALLY", name
            elif path.read_bytes() != data:
                yield "INSTALLED VERSION DIFFERS", name


def reconcile(base, ours, theirs):
    """Return the candidate and an explicit review status. Never silently drop an edit."""
    if ours is None and base is not None and theirs == base:
        return theirs, "RESTORE MISSING"
    if ours == theirs or base == theirs:
        return ours, "KEEP"
    if ours == base and theirs is not None:
        return theirs, "ADD" if base is None else "UPDATE"
    if theirs is None:
        return ours, "REVIEW REMOVAL"
    if base is None or ours is None or any(b"\0" in s for s in (base, ours, theirs)):
        return ours, "CONFLICT"
    with tempfile.TemporaryDirectory() as tmp:
        filenames = []
        for name, data in (("ours", ours), ("base", base), ("theirs", theirs)):
            path = Path(tmp) / name
            path.write_bytes(data)
            filenames.append(path)
        run = subprocess.run(
            ["diff3", "-m", "-L", "LANBlue", "-L", "previous secureblue", "-L", "new secureblue", *filenames],
            capture_output=True, check=False)
        if run.returncode not in (0, 1):
            raise ValueError(run.stderr.decode(errors="replace"))
        return run.stdout, "CONFLICT" if run.returncode else "MERGED"


def write_files(folder, files):
    for name, data in files.items():
        path = folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)


def stage(dest, before, current, metadata, local, differences=()):
    """Export upstream inputs and a proposed reference tree, separate from the project."""
    dest = dest.resolve()
    if dest.is_relative_to(ROOT):
        raise ValueError("Choose a fresh directory outside LANBlue")
    old = selected(before)
    new = selected(current["secureblue.dev"])
    dest.mkdir(parents=True, exist_ok=False)
    for repo, files in current.items():
        write_files(dest / repo, files)
    candidates, report = {}, []
    for name in sorted(old.keys() | new.keys() | local.keys()):
        merged, action = reconcile(old.get(name), local.get(name), new.get(name))
        if merged is not None:
            candidates[name] = merged
        if action != "KEEP":
            report.append(f"{action}  {name}")
    write_files(dest / "proposed", candidates)
    lines = ["Reference edits", *(report or ["No reference changes."]), "",
             "Repository and system checks", *(differences or ["No differences."])]
    (dest / "review.txt").write_text("\n".join(lines) + "\n")
    (dest / "revisions.json").write_text(json.dumps(metadata, indent=2) + "\n")
    print(f"Review folder: {dest}")
    for line in report:
        print(line)
    return bool(report)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--diff", action="store_true", help="include text changes")
    parser.add_argument("--installed", action="store_true", help="also check shipped helpers in /usr")
    parser.add_argument("--prepare", type=Path, metavar="NEW_FOLDER", help="stage copies and merge candidates outside LANBlue")
    args = parser.parse_args()
    config = json.loads((ROOT / "sources.json").read_text())
    old, current, latest = {}, {}, {}
    differences = []
    for repo in REPOS:
        previous = config["reviewed"][repo]
        sha, stamp = commit(repo, "live")
        latest[repo] = dict(revision=sha, date=stamp)
        old[repo], current[repo] = archive(repo, previous), archive(repo, sha)
        print(f"{repo}  {sha}  {stamp}  ({len(current[repo])} regular files)")
        for reason, name in changes(old[repo], current[repo]):
            differences.append(f"{reason}  {repo}/{name}")
            print("  " + differences[-1])
            if args.diff:
                print_diff(name, old[repo].get(name, b""), current[repo].get(name, b""))
    if args.installed:
        for reason, name in installed_checks(current["secureblue"]):
            differences.append(f"{reason}  {name}")
            print("  " + differences[-1])
    local = {p.relative_to(ROOT / "reference").as_posix(): p.read_bytes()
             for p in (ROOT / "reference").rglob("*") if p.is_file()}
    for name in sorted(selected(old["secureblue.dev"]).keys() - local.keys()):
        differences.append(f"MISSING LOCAL REFERENCE  {name}")
        print("  " + differences[-1])
    needs_review = bool(differences)
    if args.prepare:
        needs_review |= stage(args.prepare, old["secureblue.dev"], current, latest, local, differences)
    print("Review required." if needs_review else "No upstream file changes or missing references detected.")
    return int(needs_review)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, KeyError, TypeError, tarfile.TarError) as exc:
        print(f"Check incomplete: {exc}", file=sys.stderr)
        sys.exit(2)
