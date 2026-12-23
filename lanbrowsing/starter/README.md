# LANBrowsing Settings · v3 · Google Chrome on Linux

## Install

The public examples use reserved domains for JIT, optimization and two site-data exceptions. Replace or remove entries ending in `.example` before use. DuckDuckGo is the active search provider and has a real site-data exception.

Use **chrome-159-managed.json** and **apply-profile.py**. Chrome loads the 117 policy entries for all profiles. Eight entries were marked deprecated in the tested build. The helper targets 27 editable settings in the selected profile’s **Preferences** file and 5 in **Local State**, shared across the data directory. The recommendation tables identify who applies each value.

Chrome reads the [initial preferences template](https://support.google.com/chrome/a/answer/187948?hl=en) when it creates the first profile in a fresh data directory. In the tested build, later profiles skipped this file. The Local State template is suitable before first launch. Replacing an existing Local State file risks losing unrelated browser data. Both templates are optional and match the helper’s target values.

Run the helper once per profile. It skips missing parent sections by default and lists the affected keys for review. The instructions below cover optional creation and backups.

**Search in Chrome** and **Global search shortcut** are on, matching Trivalent. The helper preserves any saved shortcut binding.

The managed file covers startup, bookmark bar, spelling, translation, PDF handling, JavaScript, JIT, optimization, site data, background apps, graphics acceleration, Secure DNS and other controls. See the three recommendation CSVs for the exact values. Policy-review.csv traces settings to their destination, including two bookmark fields covered by a single policy.

## Compare configurations

**Managed profile** and **Python helper** start checked. Select either one on its own, or clear both for Chrome defaults. The same selection follows you through **LANBrowsing**, **User review**, **Site settings audit**, **Configuration audit** and **All settings**.

**Python helper · Preferences** applies to the selected profile. **Python helper · Local State** applies to every profile in the same data directory. The preview shows all helper targets. Check the script output for skipped settings before using `--create-missing-parents`. Managed policies take precedence over editable values.

In **All settings**, use **All measured settings** at the end of the comparison row to switch views. Brave-specific paths are hidden by default. The count to the right of **Show Brave paths** or **Hide Brave paths** tells you how many paths the button affects.

The source dropdown follows the selected LANBrowsing configuration. Changing the browser picker changes which values are compared with Trivalent. A source with no entries in the selected configuration is omitted. Recommendation tabs and setup files always use the complete configuration.

## Reading the files

The browser folders under `files/` contain comparison snapshots of selected values. They do not establish which files a vendor shipped. Only the templates in `files/recommended/` are LANBrowsing setup examples. The managed JSON in the recommendations directory of the full archive is a copy of the install file.

`Chrome-input-checks.csv` records eight runs with three independent inputs. The HTML shows four configurations because the Python helper targets both templates together. `Files-created.csv` includes all four configurations, including managed-only and helper-only runs. The HTML export shows the currently selected configuration alongside the other browsers.

## Audit the settings

Choose **LANBrowsing** or **Chrome** to compare with Trivalent. Use **All**, **Same** or **Different** below the browser picker, then narrow the results with search and filters.

In **Site settings audit**, toggle **Missing** to see controls LANBrowsing leaves to Chrome. **Configuration audit** opens on **All settings**. Below the browser picker, toggle **Absent in LANBrowsing** to see where Trivalent and Chrome have different defaults and LANBrowsing leaves the setting unchanged. The count follows your other filters. Export CSV includes all matches for the selected configuration, including results on later pages. The packaged `Configuration-audit.csv` contains both scopes with both inputs enabled. Use the scope and path together to identify a setting.

On **LANBrowsing**, the six About topics stay visible. Select a heading to link directly to that topic. **Jump to table** takes you to **Browser comparison**. Use the **Managed profile** and **Python helper** checkboxes just above the comparison controls to choose the configuration. Below the comparison table, **HTTP cache issue with /dev/null** compares both browsers. Two full-width examples follow, one for Trivalent and one for Chrome. **Download cache results CSV** includes both browsers. The **Trivalent and Vanadium Patch Audit** follows with the patch comparison visible by default.

**DuckDuckGo search and New Tab** use the editable provider in the selected profile. The Python helper sets both. The managed policy keeps `https://duckduckgo.com:443` in `CookiesAllowedForUrls`. Search suggestions remain off.

If the preview skips `default_search_provider_data`, preview with `--create-missing-parents` and check **all** proposed sections before applying that option. Alternatively, choose DuckDuckGo at **chrome://settings/search**. Another run of the helper sets DuckDuckGo again.

Check **chrome://policy** for any old LANBrowsing `DefaultSearchProvider*` rules. Remove those overrides when replacing the LANBrowsing policy, then verify the active provider in **chrome://settings/search**. Chrome can retain an inactive managed entry. Choose the editable entry if both appear. A new tab contacts DuckDuckGo and can show Chrome’s local fallback offline.

## 1. Install the managed policy

Back up the old LANBrowsing configuration outside Chrome’s folders. Retire any previous LANBrowsing recommended JSON and initial_preferences template. Preserve unrelated policies and check for duplicate keys. The commands below replace the managed file of the same name.

```sh
sudo install -d -m 0755 -o root -g root /etc/opt/chrome/policies/managed
sudo install -m 0644 -o root -g root chrome-159-managed.json /etc/opt/chrome/policies/managed/
```

Restart Chrome and check **chrome://policy**. Chrome launched with all 117 entries. The inspection covered 116. We left out `RemoteDebuggingAllowed` to allow inspection. The managed file includes OriginKeyedProcessesEnabled. [Chromium’s policy definition](https://raw.githubusercontent.com/chromium/chromium/main/components/policy/resources/templates/policy_definitions/Miscellaneous/OriginKeyedProcessesEnabled.yaml) lists recommended mode only. The tested Chrome 159 build also applied mandatory mode. Verify this again after browser updates.

**Before deployment**, review [Safe Browsing](https://support.google.com/chrome/answer/9890866?hl=en) and the value of `SafeBrowsingProtectionLevel`. The selected value 0 disables Chrome’s Safe Browsing warnings about phishing, malware and dangerous downloads. The managed lists allow bank.example for JIT, vault.example for the optimizer, and shop.example, video.example and DuckDuckGo for persistent site data. The cookie rules may also allow those sites to use cookies when embedded elsewhere. Edit the policy JSON to change the managed exceptions.

## 2. Preview and apply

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

## 3. Backups and recovery

Before writing changes, --apply saves and verifies byte-for-byte copies of **both** original files in a unique **LANBrowsing-backup-…** folder under the current working directory. It prints the full backup path before updating either file. This also applies when changing just one file. The folder is private to the user, with mode 0700, and the files use 0600. Keep the backups out of shared and synced locations. Do not redistribute them with this package.

Preview and no-change runs create no backup. Each changed file is replaced atomically. If a second replacement fails, the helper tries to restore the first. A power loss between writes could still require manual recovery.

To restore, exit the browser completely. Preserve any later edits first. Copy the saved **Preferences** back into that same profile directory and **Local State** back into its parent. Restore only the files you want to revert. Restoring Local State affects all sibling profiles. To undo policy changes, restore the separately backed-up managed policy. The Python helper never edits policies.

If the data directory is locked after a forced exit, reopen the browser and exit it normally before retrying. A repeat preview may still list skipped settings. If only skipped settings remain, the helper leaves both files untouched and creates no backup.


See Verification.csv for the test results.
