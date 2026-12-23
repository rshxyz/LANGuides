# LANBrowsing · Existing profiles

## Search provider

**DuckDuckGo search and New Tab** use the editable provider in the selected profile. The Python helper sets both. The managed policy keeps `https://duckduckgo.com:443` in `CookiesAllowedForUrls`. Search suggestions remain off.

If the preview skips `default_search_provider_data`, preview with `--create-missing-parents` and check **all** proposed sections before applying that option. Alternatively, choose DuckDuckGo at **chrome://settings/search**. Another run of the helper sets DuckDuckGo again.

Check **chrome://policy** for any old LANBrowsing `DefaultSearchProvider*` rules. Remove those overrides when replacing the LANBrowsing policy, then verify the active provider in **chrome://settings/search**. Chrome can retain an inactive managed entry. Choose the editable entry if both appear. A new tab contacts DuckDuckGo and can show Chrome’s local fallback offline.

## Preview and apply

Use Python 3.9 or later as the profile owner, without sudo. Create the profile in Chrome first. Get the Profile Path from **chrome://version**. Use **Menu → Exit** to quit the browser completely and leave it closed while applying changes.

Run from a private, writable directory where you want the backups saved. These examples assume the helper is in that directory. You can also call it by its absolute path. Use the folder name shown by --list, which may differ from the display name.

```sh
python3 apply-profile.py --list
python3 apply-profile.py --profile "Profile 1"
python3 apply-profile.py --profile "Profile 1" --apply
```

By default the helper updates existing values and adds missing keys inside existing sections. If a parent section is missing, it lists the skipped setting and the missing section, then continues. For example, it can add `payment_card_benefits` inside `autofill`. If `autofill` is missing, it skips that setting. A section containing an unexpected type still stops the run before any write.

**Optional** · Preview creation of missing sections with the first command. Run the second only if you want to create all the listed sections in the selected files.

```sh
python3 apply-profile.py --profile "Profile 1" --create-missing-parents
python3 apply-profile.py --profile "Profile 1" --create-missing-parents --apply
```

For an exact profile path, including a custom browser data directory, use the following form.

```sh
python3 apply-profile.py "$HOME/.config/google-chrome/Default"
python3 apply-profile.py "$HOME/.config/google-chrome/Default" --apply
```

The helper checks 27 values in the selected profile’s **Preferences** and five values in its parent’s **Local State**. The five shared changes affect every profile there. They turn off the inactive-tab indicator, performance alerts and the on-device model preference. Search in Chrome and its global shortcut are on, matching Trivalent. These two settings are skipped together if `omnibox_everywhere` is missing. The helper preserves any custom shortcut binding. Use --profile-only or --local-state-only to restrict changes. Run the helper separately for each new profile.

## Backups and recovery

Before writing changes, --apply saves and verifies byte-for-byte copies of **both** original files in a unique **LANBrowsing-backup-…** folder under the current working directory. It prints the full backup path before updating either file. This also applies when changing just one file. The folder is private to the user, with mode 0700, and the files use 0600. Keep the backups out of shared and synced locations. Do not redistribute them with this package.

Preview and no-change runs create no backup. Each changed file is replaced atomically. If a second replacement fails, the helper tries to restore the first. A power loss between writes could still require manual recovery.

To restore, exit the browser completely. Preserve any later edits first. Copy the saved **Preferences** back into that same profile directory and **Local State** back into its parent. Restore only the files you want to revert. Restoring Local State affects all sibling profiles. To undo policy changes, restore the separately backed-up managed policy. The Python helper never edits policies.

If the data directory is locked after a forced exit, reopen the browser and exit it normally before retrying. A repeat preview may still list skipped settings. If only skipped settings remain, the helper leaves both files untouched and creates no backup.
