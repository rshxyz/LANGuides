#!/usr/bin/env python3
"""Preview or apply LANBrowsing settings to one closed browser profile."""
import argparse
import json
import os
import stat
import tempfile
from pathlib import Path

PREFERENCES = {
    "autofill.payment_card_benefits": False,
    "autofill.payment_cvc_storage": False,
    "automated_password_change_enabled": False,
    "credentials_enable_autosignin": False,
    "custom_handlers.enabled": False,
    "default_search_provider_data.template_url_data": {
        "short_name": "DuckDuckGo",
        "keyword": "duckduckgo.com",
        "url": "https://duckduckgo.com/?q={searchTerms}",
        "new_tab_url": "https://duckduckgo.com/chrome_newtab",
        "prepopulate_id": 92,
        "safe_for_autoreplace": True,
    },
    "download_bubble.partial_view_enabled": True,
    "enable_a_ping": False,
    "enable_do_not_track": False,
    "media_router.media_remoting.enabled": False,
    "optimization_guide.contextual_cueing_setting_state": 2,
    "privacy_sandbox.first_party_sets_enabled": False,
    "profile.default_content_setting_values.anti_abuse": 2,
    "profile.default_content_setting_values.ar": 2,
    "profile.default_content_setting_values.auto_picture_in_picture": 2,
    "profile.default_content_setting_values.background_sync": 2,
    "profile.default_content_setting_values.captured_surface_control": 2,
    "profile.default_content_setting_values.midi_sysex": 2,
    "profile.default_content_setting_values.nfc_devices": 2,
    "profile.default_content_setting_values.payment_handler": 2,
    "profile.default_content_setting_values.sound": 1,
    "profile.default_content_setting_values.storage_access": 2,
    "profile.default_content_setting_values.vr": 2,
    "profile.default_content_setting_values.web_app_installation": 2,
    "profile.default_content_setting_values.webid_api": 2,
    "safety_hub.unused_site_permissions_revocation.enabled": True,
    "webkit.webprefs.encrypted_media_enabled": False,
}

# Shared by every profile in the same browser data directory.
LOCAL_STATE = {
    "omnibox_everywhere.enabled": True,
    "omnibox_everywhere.hotkey_enabled": True,

    "optimization_guide.on_device_foundational_model_user_settings": False,
    "performance_tuning.discard_ring_treatment.enabled": False,
    "performance_tuning.intervention_notification.enabled": False,
}


def unique(pairs):
    data = dict(pairs)
    if len(data) != len(pairs):
        raise ValueError("Duplicate JSON key")
    return data


def read(path):
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or info.st_nlink != 1:
        raise ValueError(f"Expected a regular file owned by you at {path}")
    return path.read_bytes()


def closed(root):
    locks = ("SingletonLock", "SingletonSocket", "SingletonCookie")
    if any(os.path.lexists(root / lock) for lock in locks):
        raise ValueError("Browser data is locked. Exit the browser completely and try again.")


def update(data, settings, create, skipped):
    if not isinstance(data, dict):
        raise ValueError("Expected a JSON object")
    changed = False
    for key, value in settings.items():
        *parents, field = key.split(".")
        node = data
        for depth, part in enumerate(parents, 1):
            if part not in node:
                section = ".".join(parents[:depth])
                if not create:
                    print(f"  Skipped {key} → {json.dumps(value)} (missing section {section})")
                    skipped.append(key)
                    break
                print(f"  Create section {section}")
                node[part] = {}
            node = node[part]
            if not isinstance(node, dict):
                raise ValueError(f"Unexpected structure at {key}")
        else:
            old = node.get(field)
            # Chrome adds profile-specific fields to the provider after launch.
            if isinstance(value, dict) and isinstance(old, dict):
                if all(old.get(k) == v for k, v in value.items()):
                    continue
            elif isinstance(old, (list, dict)) or (isinstance(value, dict) and field in node):
                raise ValueError(f"Unexpected container at {key}")
            if type(old) is not type(value) or old != value:
                print(f"  {key} → {json.dumps(value)}")
                node[field] = value
                changed = True
    if changed:
        return json.dumps(data, separators=(",", ":"), allow_nan=False).encode()


def write_new(path, data):
    with path.open("xb") as file:
        file.write(data)
        file.flush()
        os.fsync(file.fileno())


def replace(root, path, before, after):
    with tempfile.TemporaryDirectory(dir=path.parent) as folder:
        staged = Path(folder) / path.name
        write_new(staged, after)
        closed(root)
        if read(path) != before:
            raise ValueError(f"{path} changed. Preview again.")
        os.replace(staged, path)


def commit(root, original, updates):
    closed(root)
    backup = Path(tempfile.mkdtemp(prefix="LANBrowsing-backup-", dir=Path.cwd()))
    for path, data in original.items():
        copy = backup / path.name
        write_new(copy, data)
        if copy.read_bytes() != data or read(path) != data:
            raise ValueError(f"Cannot verify the backup of {path}")
    print("Private backup of both files in", backup, flush=True)

    written = []
    try:
        for path, data in updates.items():
            replace(root, path, original[path], data)
            written.append(path)
    except (OSError, ValueError, KeyboardInterrupt):
        for path in reversed(written):
            replace(root, path, updates[path], original[path])
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument("path", type=Path, nargs="?", help="Exact Profile Path from chrome://version")
    target.add_argument("--profile", help="Registered folder name, e.g. Default or Profile 1")
    target.add_argument("--list", action="store_true", help="List profile folders and exit")
    parser.add_argument("--user-data-dir", type=Path, help="Data directory for --list or --profile")
    parser.add_argument("--apply", action="store_true", help="Back up both files here and write changes")
    parser.add_argument("--create-missing-parents", action="store_true",
                        help="Create missing JSON sections. By default, skip only the affected settings.")
    scope = parser.add_mutually_exclusive_group()
    scope.add_argument("--profile-only", action="store_true", help="Change only Preferences")
    scope.add_argument("--local-state-only", action="store_true", help="Change only shared Local State")
    args = parser.parse_args()
    if os.geteuid() == 0:
        parser.error("Run as the profile owner without sudo.")
    if args.list and (args.apply or args.profile_only or args.local_state_only or args.create_missing_parents):
        parser.error("Use --list alone or with --user-data-dir.")
    if args.path and args.user_data_dir:
        parser.error("An exact profile path already specifies the data directory.")

    directory = args.user_data_dir or Path.home() / ".config/google-chrome"
    root = (args.path.parent if args.path else directory).expanduser().resolve(strict=True)
    state = root / "Local State"
    state_bytes = read(state)
    local = json.loads(state_bytes, object_pairs_hook=unique)
    profiles = local["profile"]["info_cache"]
    if args.list:
        for folder, info in sorted(profiles.items()):
            print(folder, "—", info.get("name", ""))
        return

    key = args.path.name if args.path else args.profile
    if key not in profiles or "/" in key or key in ("", ".", "..", "Guest Profile", "System Profile"):
        parser.error("Select a regular profile folder shown by --list.")
    profile = root / key
    if profile.is_symlink() or profile.stat().st_uid != os.getuid():
        parser.error("Select a profile directory owned by you.")
    closed(root)
    pref = profile / "Preferences"
    original = {pref: read(pref), state: state_bytes}
    print("Selected profile", profile)
    changes = {}
    skipped = []
    if not args.local_state_only:
        print("Preferences")
        prefs = json.loads(original[pref], object_pairs_hook=unique)
        changes[pref] = update(prefs, PREFERENCES, args.create_missing_parents, skipped)
    if not args.profile_only:
        print("Local State shared by every profile in", root)
        changes[state] = update(local, LOCAL_STATE, args.create_missing_parents, skipped)
    updates = {path: data for path, data in changes.items() if data is not None}
    if skipped:
        print(f"Settings skipped — {len(skipped)}. Review the missing sections before using --create-missing-parents.")
    if not updates:
        print("No eligible changes. No files changed." if skipped else "Already matches. No files changed.")
    elif not args.apply:
        print("Preview only. Add --apply to save the eligible changes.")
    else:
        commit(root, original, updates)
        print("Updated", ", ".join(path.name for path in updates))


if __name__ == "__main__":
    os.umask(0o077)  # Private backups and browser files
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        raise SystemExit(f"Could not apply settings. {error}")
