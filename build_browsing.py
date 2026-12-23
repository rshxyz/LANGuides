"""Assemble LANBrowsing from the reviewed v3 data and an explicit list of public files."""
import json
from pathlib import Path
from shutil import copyfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

SOURCE = Path(__file__).resolve().parent / "lanbrowsing"


def build_browsing(out, site_menu):
    assets = out / "lanbrowsing"
    assets.mkdir(exist_ok=True)
    page = (SOURCE / "page.html").read_text()
    (out / "lanbrowsing.html").write_text(page.replace("{{ site_menu }}", site_menu))
    for name in ("style.css", "app.js"):
        copyfile(SOURCE / name, assets / name)

    # Never sweep the containing folder into a download. Use fixed metadata so
    # local paths, ownership and timestamps cannot leak through the archive.
    starter = SOURCE / "starter"
    public = {}
    for name in (SOURCE / "starter-files.txt").read_text().splitlines():
        path = starter / name
        if (name in public or path.is_symlink() or not path.is_file()
                or not path.resolve().is_relative_to(starter.resolve()) or path.relative_to(starter).as_posix() != name):
            raise ValueError(f"Invalid starter file: {name}")
        public[name] = path.read_text(encoding="utf-8")

    with ZipFile(assets / "Browser-starter-files.zip", "w") as archive:
        for name, body in public.items():
            entry = ZipInfo(name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, body, compress_type=ZIP_DEFLATED)

    # The previews, individual downloads and ZIP all use the same files.
    data = json.loads((SOURCE / "data.json").read_text())
    data["helper"] = public["apply-profile.py"]
    data["cacheResults"] = (SOURCE / "cache-results.csv").read_text()
    for file in data["files"]:
        file["content"] = public[file.pop("source")]

    # Classic scripts work offline in browsers that prohibit fetch on file URLs.
    values = {"D": data, "advice": json.loads((SOURCE / "advice.json").read_text()),
              "patchReport": json.loads((SOURCE / "patches.json").read_text())}
    with (assets / "data.js").open("w", encoding="utf-8") as script:
        for key, value in values.items():
            encoded = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
            script.write(f"const {key}={encoded};\n")
