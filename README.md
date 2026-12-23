# LANGuides

[**Open LANGuides**](https://rshxyz.github.io/LANGuides/) · [LANBlue](https://rshxyz.github.io/LANGuides/lanblue.html) · [LANBrowsing](https://rshxyz.github.io/LANGuides/lanbrowsing.html)

**LANBlue** is an independent desktop guide to secureblue. Start with the [FAQ](https://rshxyz.github.io/LANGuides/faq/), [Articles](https://rshxyz.github.io/LANGuides/articles/) or [Quality of life](https://rshxyz.github.io/LANGuides/qol/).

**LANBrowsing** compares Google Chrome on Linux with Trivalent, Brave Origin and Helium. Review the [installation instructions](lanbrowsing/starter/README.md) and [test limits](lanbrowsing/starter/Verification.md) before using the files. The managed policy applies to all Chrome profiles and **turns off Safe Browsing**. Replace or remove the reserved `.example` entries. DuckDuckGo is the configured search provider and has a site-data exception.

To read the guides offline, extract the repository and open [docs/index.html](docs/index.html). Keep the rest of `docs/` alongside it. Selecting a guide does not install anything. LANBlue search and LANBrowsing comparisons and downloads work offline.

Select **LANGuides** in the top bar to return home or choose a guide to switch sections. Each guide has its own navigation underneath. The monitor, sun and moon buttons select the system, light and dark themes. Your choice applies across the site.

## LANBlue

The source dates and OS build on each LANBlue page identify the basis of the guide. Some procedures depend on your hardware, prior settings or desktop.

For contributors, [Writing for LANBlue](EDITORIAL.md) covers the article structure and examples. [LANBlue page design](DESIGN.md) covers layout, navigation and review.

| Section | Editable reference | LANBlue guides |
| --- | --- | --- |
| Post-install | [All steps](reference/content/POST-INSTALL.md) | — |
| FAQ | [All questions](reference/content/FAQ.md) | [Flatpak](docs/faq/index.html#flatpak) and [virtual machines](docs/faq/index.html#libvirt) tips |
| Articles | [Article index](reference/content/articles/ARTICLES.md) | [Flatpak, Flathub and Bazaar](content/articles/flatpak.md) |
| QoL | [QoL directory](content/qol/index.md) | [SSH access](content/qol/ssh.md) and [Virtual machines](content/qol/virtual-machines.md) |

## What LANBlue shows

LANBlue starts with local guides and edited FAQ answers. **Include secureblue reference** adds the [Post-install checklist](docs/post-install/index.html), unchanged articles and all FAQ questions to navigation, listings and search. The choice travels with links inside LANBlue. Opening the guide from LANGuides starts with local content again. Direct links to reference topics still open the requested answer or article.

I started LANBlue to share fixes and quality-of-life tweaks because I couldn’t submit reports about secureblue’s documentation. Codex, an AI coding agent, wrote the guides, built the site and ran tests such as the [browser cache experiment](docs/lanbrowsing.html#cache-test). The secureblue originals remain credited to their authors.

[Flatpak LANBlue](docs/articles/flatpak.html) opens the LANBlue guide. Choose **secureblue original** to read the full reviewed article offline. Each edited answer or step has its own switch. The original reflects the source date in the footer.

The **LANBlue** label identifies edited or added content in both views. Choosing **secureblue original** hides the label on that heading until you switch back. Search uses the LANBlue text wherever a choice exists. Guides in `content/` get the label automatically.

## Where to make an edit

**Landing page** · Edit [guides.html](guides.html). All pages share the [top bar](reference/_includes/header.html), [menu styles](menu.css) and [theme controls](theme.js). The existing section directories stay at the root of `docs/` so published bookmarks still work.

**LANBrowsing** · Edit the [page](lanbrowsing/page.html), [styles](lanbrowsing/style.css) and [script](lanbrowsing/app.js). The reviewed measurements, explanations and patch records are in `data.json`, `advice.json` and `patches.json` under `lanbrowsing/`. The [starter file list](lanbrowsing/starter-files.txt) defines the public ZIP. Review every entry, including browser measurements and examples. The builder reads the same setup files for previews and individual downloads. Keep personal profiles, keys, logs and backups outside the repository.

### LANBlue content

**Rewrite an article** by keeping the reviewed Markdown in `reference/content/articles/` and writing the LANBlue guide in `content/articles/`. Match the article permalink and title. For example, [the secureblue Flatpak source](reference/content/articles/FLATPAK.md) has permalink `/articles/flatpak`, so [the guide](content/articles/flatpak.md) is named `flatpak.md`. Both start with `# Flatpak`. The build combines them on one page.

**Rewrite one answer or step** in `reference/content/`. Keep its heading, ID and original text. Insert the LANBlue text above the original using this pattern.

```markdown
### [Example question](#example)
{: #example}

<!-- LANBlue -->

The revised answer.

<!-- secureblue -->

The reviewed secureblue answer.
```

Put each marker on its own line. Use this pattern for H2, H3 or H4 headings. The next heading starts a separate section. Mark any changed subsections individually. Keep the original wording in sync with the reviewed source when accepting updates.

**Add a tip** by putting a blockquote beginning with `> **LANBlue tip**` immediately after the heading and optional ID. Leave a blank line before the unchanged answer. The switch shows or hides the tip and both views share the answer. See the [VM question](docs/faq/index.html#libvirt).

**Add a new section** with just `<!-- LANBlue -->` below its heading and ID, then the new text. Include the heading in the source contents list where applicable. For a Post-install step, place its link under Essential or Recommended.

**Write a separate guide** in `content/` for a walkthrough or a longer explanation. Use one H1, a short introduction and one H2 per question. Each H2 becomes a search result. Link the guide from the relevant reference page. Use relative Markdown links between guides. In the reference pages, use upstream paths for other references and relative output links for LANBlue guides.

**Compare a proposed rewrite** of a standalone guide by matching its path and title under `previews/`. The draft appears under **Recommended**. **Current** stays in search. When adopting the rewrite, move it into `content/` and rebuild. The guide then opens directly without a version switch.

## Navigation

Use the chain icon beside a main section or FAQ question to copy a direct link. When browsing offline, the link points to the file on your computer. For a public link, copy it from the hosted site.

List each article once in [the article directory](reference/content/articles/ARTICLES.md) using `- [Title](link) - Description`. The LANBlue index and Articles share this list. Use the secureblue permalink for every article with an upstream source, including `/articles/flatpak`. Use relative HTML paths for LANBlue-only articles. Each article has a return link at both ends.

List each [QoL guide](content/qol/index.md) once using the same format with a relative Markdown link, such as `[SSH access](ssh.md)`. This list supplies both the LANBlue index and the [QoL directory](docs/qol/index.html). Each guide links back to QoL at both ends.

LANBlue adapts the secureblue Liquid page and fragments in `reference/_layouts/` and `reference/_includes/`. The Python build renders these files locally. The upstream CSS lives in `reference/assets/main.css`. The build replaces embedded web font declarations with system fonts, adjusts asset links for offline use and supports the appearance switch. LANBlue specific styles are in `style.css`. The book icon and manifest are in `assets/`.

The generator omits the upstream contents lists and keeps the Post-install priority groups. The FAQ has a question filter.

## Preview and test

Use a Python environment with the packages in `requirements.txt`.

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python build.py
.venv/bin/python -m unittest discover -s tests
```

Rebuild after each edit. Open `docs/index.html`, follow both links and check the return links. In LANBlue, find `virtqemud-sock` in the default view, then enable **Include secureblue reference** and look for `VeraCrypt`. The build validates local links, anchors and images. The tests check the generated output against a clean build. Resolve any obsolete output files when moving or removing a page.

## Updating from secureblue

For a read-only check on a secureblue desktop, run the following from this folder.

```bash
python3 check_sources.py --diff --installed
```

The checker compares regular files across the live branches of [secureblue.dev](https://github.com/secureblue/secureblue.dev) and [secureblue](https://github.com/secureblue/secureblue) with the two reviewed revisions in [sources.json](sources.json). It uses public source archives on demand. Internet access and availability of those revisions are required. The checker leaves the working tree unchanged.

- `--diff` prints text differences. Added and removed paths are included, even outside the three sections.
- `--installed` also compares selected shipped helpers, presets and user tmpfiles under `/usr`. Omit it elsewhere. It cannot tell whether a service is running, an account has overrides or an instruction works on every system.
- Exit **0** means no differences or missing references were detected in the checks run. **1** means review is needed. **2** means the check was incomplete.

To prepare an update, choose a **new folder outside LANBlue**. For example, use a temporary directory.

```bash
review=$(mktemp -d)
python3 check_sources.py --installed --prepare "$review/lanblue"
```

The review folder contains both repositories as plain files, `review.txt`, `revisions.json` and a proposed version of `reference/`. The proposed files include the four sections’ shared layout, templates, stylesheet and relevant images. A three-way merge uses the previously reviewed website, the current LANBlue edits and the latest website. GNU `diff3` combines independent text changes. If both sides rewrite the same paragraph, review the marked alternatives and keep the correct explanation. A removed upstream page stays in the proposal for a decision. Review binary conflicts against the original asset separately.

Compare `proposed/` with `reference/`. Follow the [review checklist](AGENTS.md#updating-from-secureblue) to apply changes and verify the site. The checker leaves LANBlue and `sources.json` untouched. The review folder is disposable.

When replacing screenshots or diagrams, check for capture times, window titles and account identifiers, including in PNGs embedded in SVGs. Remove unnecessary metadata from the source assets before rebuilding. Preserve credits and license notices.

## Hosting and credits

GitHub Pages publishes `/docs` from the `main` branch at `/LANGuides/`. Rebuild the site and include the updated `docs/` files when publishing edits. Relative links and `.nojekyll` keep the same build usable online and offline.

**Before committing locally**, copy your GitHub `noreply` address from [email settings](https://github.com/settings/emails). In LANGuides, [set the email for this repository only](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address#setting-your-email-address-for-a-single-repository) with `git config --local user.email "YOUR_NOREPLY_ADDRESS"`, replacing the placeholder. Run `git var GIT_AUTHOR_IDENT` and `git var GIT_COMMITTER_IDENT` locally. Verify both show the `noreply` address and a name you want public.

LANBlue adapts the [secureblue website and documentation](https://github.com/secureblue/secureblue.dev) by The Secureblue Authors under [Apache 2.0](LICENSE.txt). The [GrapheneOS license notice](LICENSE.GrapheneOS.txt) covers layout and SSH configuration material. The VM device checklist adapts Tavi’s [Divested Computing article](https://divested.dev/pages/blog-2026-08-27-stripped_machines) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See [credits](NOTICE.txt) for the changes and sources. LANBlue is unaffiliated with secureblue.
