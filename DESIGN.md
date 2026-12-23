# LANBlue page design

Readers should be able to find a task, see the available methods and return to where they started. Keep the page useful on a phone, in a desktop browser and as a local file.

## Reading order

| Page element | Purpose |
| --- | --- |
| Header | LANBlue, Post-install, FAQ, Articles, QoL and the appearance controls. |
| Return link | Go back to the parent page without scrolling. |
| Page title | Use one title per topic. Show the version switch when an original exists. |
| Opening | Give the useful defaults or the shortest route to the task. |
| Question | Make each standalone guide question searchable. Show copy-link icons on main sections and individual FAQ questions. Keep subsection IDs for direct links and leave their headings free of icons. |
| Instructions | Group the terminal and graphical methods under that question. Stack them in reading order and keep the steps visible. |
| Result and recovery | Keep the expected outcome and undo instructions close to the action. |
| Page end | Include credit, a return link, Back to top, source dates and the OS build. |

## Choose a format that helps the reader

- **One sentence** works for a simple choice or a single setting.
- **A command block** goes directly below the explanation or warning. Keep commands separate when the reader needs to check a result between them.
- **Numbered steps** show an order. Use bold for the controls to select, such as **Main Menu → Refresh**.
- **A table** helps compare defaults or choices. The [Flatpak defaults](docs/articles/flatpak.html#what-does-secureblue-enable-by-default) fit in two columns.
- **A diagram** earns its space when it explains a relationship more clearly than text. Keep a short procedure like [setting up a user session](docs/qol/virtual-machines.html#how-do-i-add-the-qemukvm-user-session) in text.

## Shared layout

Keep a single reading column, system fonts, compact spacing, and light, dark and system themes. Use the main navigation, search and section links. Leave out sidebars and repeated contents lists. Keep the walkthrough visible. An optional [For LLM use](EDITORIAL.md#optional-instructions-for-an-llm) section after the credits stays collapsed unless the reader opens it or follows its direct link.

Give each topic one directory entry. Where LANBlue rewrites a topic, show the LANBlue version first and keep the reviewed secureblue original available offline. Reserve LANBlue labels for changes to the content.

## Before a layout change is ready

Open the page at phone and desktop widths in both light and dark mode. Check heading wraps, command blocks, tables and keyboard focus. Follow a search result, copy a section link and reopen it. Test the original switch and both return links where present.

The [README](README.md#navigation) explains how the shared templates, [stylesheet](style.css) and [builder](build.py) fit together. Keep article-specific instructions in Markdown.
