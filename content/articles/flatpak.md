# Flatpak

## What does secureblue enable by default?

| Setting | On a fresh install |
| --- | --- |
| App installation | [Your account only](../faq/index.html#system-flatpaks). System-wide installs are disabled. |
| Flathub catalog | Verified apps only |
| Bazaar search | **Verified Results Only** is on |
| Memory hardening | On for Flatpak apps |
| Permission lockdown | Off. Permissions vary by app. |

## How do I install apps from Flathub?

On a fresh secureblue installation, you can install verified apps such as [GIMP](https://flathub.org/apps/org.gimp.GIMP) right away. The [verified badge](https://docs.flathub.org/docs/for-users/verification) means the developer confirmed ownership of the app ID.

Choose one method below. Review the requested permissions before you confirm.

### Install from the terminal

The `--user` option installs GIMP for your account.

```
flatpak install --user flathub org.gimp.GIMP
```

For another app, replace `org.gimp.GIMP` with the ID on its [Flathub](https://flathub.org/) page. To install several apps, separate the IDs with spaces. For example, use `org.gimp.GIMP com.vscodium.codium` for GIMP and VSCodium.

### Install with Bazaar

In **Bazaar**, search for **GIMP**. Open its listing and choose **Install**.

### Check installed apps

After either method, open GIMP from the app menu. To check who can use it, run this command.

```
flatpak list --app --columns=application,installation
```

Look for `org.gimp.GIMP` in the first column and `user` in the second. Apps marked `system` are available to everyone on the computer.

## How do I enable the full Flathub catalog?

Your Flathub catalog controls which apps you can install. Bazaar filters which of those apps you see in search. Changing the search filter alone won’t give you the full catalog.

### Allow unverified apps

This enables unverified apps **for your entire account**. A third party may have packaged the app without the developer’s approval. Check who maintains it and what access it requests.

```
ujust set-flathub-unfiltered on
```

You can now [install the app from the terminal](#install-from-the-terminal) using its Flathub ID.

### Show unverified apps in Bazaar

Once the full catalog is enabled, refresh Bazaar so it picks up the change.

1. In **Bazaar**, open **Main Menu → Preferences → Content Filters**.
2. Make sure **Verified Results Only** is off. Close Preferences.
3. Press `Ctrl+R` (**Main Menu → Refresh**) and wait for the refresh to finish.
4. Search for the app and choose **Install**.

secureblue [hides some browsers in Bazaar](https://github.com/secureblue/secureblue/blob/live/files/system/desktop/etc/bazaar/blocklist.yaml), including Firefox, even with the full catalog.

### Switch back to verified apps only

**This can uninstall apps.** Review the list of unverified apps before confirming removal. If you decline, the full catalog stays enabled.

```
ujust set-flathub-unfiltered off
```

To hide unverified results in Bazaar while keeping the full catalog and installed apps, turn **Verified Results Only** back on in Bazaar instead.

## How do I limit one app’s permissions?

### From the terminal

Check the app’s current permissions. Replace `APP_ID` with its Flathub ID.

```
flatpak info --show-permissions APP_ID
```

For example, to block network access for a media player you use only for local files, run this command and restart the app. Streaming will stop.

```
flatpak override --user --unshare=network APP_ID
```

To give that app network access again, run this command and restart it.

```
flatpak override --user --share=network APP_ID
```

### In Flatseal

Open **Flatseal**, select the app and turn off **Network** under **Share**. Restart the app to apply the change. Turn the switch back on to allow streaming again.

## What if an app reports a fatal allocator error?

secureblue uses `hardened_malloc` to make some memory errors harder to exploit. **Turning it off reduces protection for that app.** Only try this with an app you trust. Quit the app first and replace `APP_ID` with its Flathub ID.

### Test one launch from the terminal

```
flatpak run --unset-env=LD_PRELOAD APP_ID
```

The next normal launch uses your saved settings. If the app still fails, leave hardening enabled.

### Make the change permanent for one app

If the test worked, quit the app and run this once. Keep the `=` after `LD_PRELOAD` empty. The change applies every time you open this app, including from the app menu.

```
flatpak override --user --env=LD_PRELOAD= APP_ID
```

### Make the same change in Flatseal

1. Open **Flatseal** and select the affected app. Leave **All Applications** alone.
2. Under **Environment → Variables**, remove the entry that starts with `LD_PRELOAD=`.
3. Reopen the app from the app menu.

### Restore memory hardening

To [restore hardening for that app](../faq/index.html#standard-malloc) after either permanent change, run this command and restart the app.

```
ujust harden-flatpak APP_ID
```

## Should I turn on permission lockdown?

Use **Flatseal** for individual apps. Choose lockdown to restrict all Flatpak apps in your account and grant access back as needed.

### Enable lockdown

**Some apps will stop working.** Lockdown blocks network access, audio, broad home folder access and [KVM](https://docs.flatpak.org/en/latest/sandbox-permissions.html#device-access) by default. Per-app exceptions still apply, so Bazaar keeps its network access.

```
ujust flatpak-permissions-lockdown
```

Use Flatseal to restore the permissions each app needs.

### Undo lockdown and restore memory hardening

**Resetting clears all global Flatpak overrides for your account**, including custom settings and memory hardening. Per-app settings and your Flathub catalog stay intact.

The reset saves your current overrides to `~/.local/share/flatpak/overrides/global.save`. **It overwrites any previous backup there.** Copy that file elsewhere first if you need it.

```
ujust flatpak-reset-global-overrides
```

Restore memory hardening, then reapply any other global settings you need.

```
ujust harden-flatpak
```

---

LANBlue adapted the [Flatpak article](https://secureblue.dev/articles/flatpak) and [software FAQ](https://secureblue.dev/faq#software) by The Secureblue Authors under [Apache 2.0](../../LICENSE.txt) for secureblue Silverblue 45.
