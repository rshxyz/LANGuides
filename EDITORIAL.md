# Writing for LANBlue

Help desktop users who are new to Linux finish a task on secureblue and understand enough to make the next choice themselves.

Start with a question a person might type into search. Give them the smallest example that answers it. Explain the part they can change. Show what success looks like.

## How to organize a guide

Put the three most useful questions first. Use these parts where they help. A short QoL fix can fit in a few paragraphs.

| Part | What the reader needs |
| --- | --- |
| 1. Defaults | What already works on a fresh installation? What needs setup? |
| 2. Goal | What will change, for whom and for how long? |
| 3. Instructions | Give the terminal command first, followed by the graphical steps. Say when to choose one or when both are needed. |
| 4. Check | Name a result the reader can see. Share the check when both methods give the same result. |
| 5. Undo | Explain how to restore the previous setting and what the reversal affects. |
| 6. Troubleshooting | Cover a remaining failure only if it needs a different action. |
| 7. Sources | Credit the original and link to the relevant instructions or code. |

## How much explanation is enough?

**Start with a real example.** In [installing an app from Flathub](docs/articles/flatpak.html#how-do-i-install-apps-from-flathub), use GIMP in both methods. Once readers see where its ID goes, explain how to substitute another ID or supply a list.

**Explain one useful distinction at a time.** Flathub controls which apps your account can install. Bazaar filters what you see in search. Those two sentences explain why changing the search filter alone cannot expand the catalog.

**Put known quirks in the steps.** After a catalog change, tell Bazaar users to press `Ctrl+R` and wait for the refresh. That saves them a failed search and a trip to troubleshooting.

**Be precise about alternatives.** In [Virtual machines](docs/qol/virtual-machines.html#how-do-i-add-the-qemukvm-user-session), the terminal commands make the user session the only automatic connection. The graphical steps preserve Autoconnect for unrelated connections. Explain that difference before the reader chooses.

## Editing pass

- Use common words and short, active sentences. Give each step one main action. Keep menu names, app IDs and error text exact.
- Use the same name for the same thing. Define a technical term where someone first needs it.
- Write a warning before a command that can remove apps, overwrite data or reduce protection. State the scope and duration.
- Use a clearly explained placeholder when copying an example could change the wrong app or account.
- Label LANBlue tips and experiments clearly.
- Read each task from its direct link. Can a new user pick a method, follow it and tell when to stop?

## Choosing sources

Use secureblue’s documentation, presets and scripts for secureblue defaults. For command syntax and application behavior, link to the project’s own manual or source at the version you checked. Use Fedora’s packages, patches and documentation for Fedora-specific behavior. Fall back to another distribution’s manual only when a primary source is unavailable and the relevant behavior matches.

Check the installed version and local manual when possible. A user’s saved settings can differ from a fresh install.

## Optional instructions for an LLM

Write the **For LLM use** prompt so it works when copied into an empty conversation. State the outcome, assumptions, choices that affect the procedure, what to preserve and how to check the result. Separate independent tasks. Include exact settings and commands. Leave page links, editing instructions and test history out of it.

Use the [VM guide](content/qol/virtual-machines.md) as an example. The copy button reads the single code block inside the expandable section. Check that it agrees with the human instructions.

## Inspiration

[Andrej Karpathy’s post on clearer explanations](https://x.com/karpathy/status/2105819303471976479) suggests a lighter use of [Simplified Technical English](https://www.asd-ste100.org/assets/files/ASD-STE100_ISSUE9.pdf). His [discussion of teaching with small examples](https://www.dwarkesh.com/p/andrej-karpathy) informs the order of the steps. LANBlue keeps the plain language and worked examples while allowing a conversational voice and exact software labels.
