# LANBrowsing v3 · Verification and scope

The public copy substitutes reserved `.example` domains for four site exceptions in the files and tables. The scope of each rule is unchanged. The examples illustrate the syntax and do not identify the sites used in a test. DuckDuckGo remains the configured search provider.

The presentation uses the recorded browser runs below. The release checks compare the recommendations with the packaged files and verify the offline interface. The v3 label identifies this presentation. The Versions tested section lists the browser builds.

The selector shows four configurations from the eight Chrome tests in `Chrome-input-checks.csv`. The Python helper preview uses the two template inputs together because they contain the same target values as the script. A run on an existing profile can skip settings with missing parent sections.

Chrome 159.0.8154.58 on AlmaLinux 10.3 ran in temporary offline data directories. We tested all eight combinations of policy, initial preferences and Local State. Chrome read the template on a forced first run. We closed Chrome and reopened it without forcing first run. The original inspection used 116 policies when management was enabled, with RemoteDebuggingAllowed omitted to permit local inspection. The full deployment file retains that policy. An internal diagnostic switch was enabled in the isolated test environment only.

All 27 profile and 5 shared targets matched the supplied values on disk at first close and after restart. Chrome added metadata to the search provider. Both search controls registered true with and without the Local State template. The template stores the two values explicitly. These checks verify storage and registration. They do not establish whether a particular Linux desktop offers the separate search window or registers a global hotkey.

We checked the newly managed fields separately from the underlying personal keys. A personal key can still show its default when the browser uses a different policy field. Chrome-input-checks.csv records the measured inputs and outputs.

We checked the changed fields in the eight configurations. The wider registered, file and cache inventories retain the comparison snapshots from the listed browser builds. Files created and generated values can vary. The other browsers’ reference columns describe their own defaults. The helper tests on their backup copies are separate. No personal browser files are distributed.

## DuckDuckGo verification

Chrome 159.0.8154.58 ran offline on a disposable AlmaLinux 10.3 VM. All eight combinations were tested at first launch and restart. With the profile template supplied, Chrome selected DuckDuckGo and requested `https://duckduckgo.com/chrome_newtab`. Without that input, the test profiles used Google. The shared Local State settings do not select a provider.

We also applied the Python helper to existing Chrome test profiles with and without managed policy. Where the provider section was absent, the ordinary run skipped it. The run with `--create-missing-parents` applied it. Both launches reported an editable DuckDuckGo entry and the expected search template. Another preview found no changes. Chrome added its own provider metadata.

The test profile moving away from managed DuckDuckGo retained an inactive managed entry. The active one was editable. The helper uses the built-in provider and leaves Chrome’s search database alone. A separate check of desktop Chrome with all 117 policies in place confirmed requests for the DuckDuckGo New Tab page at startup and when opening a second tab. Headless startup alone with the full policy did not reproduce those requests. The desktop check used regular Chrome under Wayland.

No live search was submitted. The offline tests confirm the selected provider, search template, New Tab request and local fallback. They do not establish live response content, sign-in persistence or support in other browsers. The profile JSON is specific to the Chrome build tested. Check the provider again after browser upgrades.

## Shared settings tested across browsers

The four-browser test covers the common 26 profile and 5 shared settings. The DuckDuckGo provider was tested separately in Google Chrome.

See **Verification.csv** and [About LANBrowsing](https://rshxyz.github.io/LANGuides/lanbrowsing.html#about). We backed up the installed browser files on each machine, tested offline working copies and checked all eight originals again. The files in the deployment package contain no profile data. The synthetic helper restart checks used no added policy.

The default run skipped 8 settings in the Chrome copy, 9 in Brave Origin, 10 in Helium and 8 in Trivalent. The skipped settings depend on each file’s contents. **Verification.csv** lists the results. With `--create-missing-parents --apply`, all four copies matched all 31 values on disk.

For a separate restart test we placed only the 31 targeted values into fresh offline directories and launched each browser twice.

| Browser | Profile values retained after exit | Shared values retained |
|---|---:|---:|
| Google Chrome 159.0.8154.58 | 26/26 | 5/5 |
| Brave Origin 1.101.63 | 26/26 | 5/5 |
| Helium 0.23.1.1 | 25/26 | 5/5 |
| Trivalent 159.0.8154.58-449237 | 26/26 | 5/5 |

Helium removed webkit.webprefs.encrypted_media_enabled on exit. The other browsers retained all 31 values. These tests checked stored settings, without testing protected playback or every feature. The deployment target is Google Chrome.

The 117-entry policy file loaded a local page in Chrome. The inspector run omitted RemoteDebuggingAllowed so that Chrome could report its settings. All 116 inspected values matched at mandatory level, including OriginKeyedProcessesEnabled. A separate clean-exit test restored both local test tabs, cleared cookies and local storage at the ordinary site and retained them at the exempt site.

## OriginKeyedProcessesEnabled

[Chromium’s definition](https://raw.githubusercontent.com/chromium/chromium/main/components/policy/resources/templates/policy_definitions/Miscellaneous/OriginKeyedProcessesEnabled.yaml) lists recommended mode only. In Google Chrome 159.0.8154.58 on AlmaLinux, both managed and recommended values affected renderer isolation. With either level set to true, a frame on another port of the same host had its own renderer. With false or no policy it shared the parent renderer. This held with and without the other LANBrowsing policies. The package uses the tested mandatory level. Explicit browser flags can take priority over either level.

[Google policy entry](https://chromeenterprise.google/policies/origin-keyed-processes-enabled/) · [Chrome 159 runtime check](https://github.com/chromium/chromium/blob/159.0.8154.58/chrome/browser/chrome_content_browser_client.cc#L2604-L2625)

### Other browser builds

Origin-isolation-forks.csv contains 30 additional offline runs. Each run used an isolated, fresh data directory and the installed Linux browser binary, with the inspector enabled and the browser sandbox disabled inside the outer sandbox. The policy experiment measured renderer separation, not sandbox strength. Renderer IDs are specific to each run. The other LANBrowsing rules were supplied as a test condition. The package targets Google Chrome and does not certify all other policies on these browsers.

Brave Origin and Helium on AlmaLinux behaved like Chrome in this test. Trivalent on secureblue accepted both policy levels. The comparison tables show the explicit policy override. The separate runtime test below describes what happened without an override. Both origin-keyed processes and Strict Origin Isolation were on without policy. Setting the policy to false turned off origin-keyed mode. Strict Origin Isolation stayed on and the frame on another port remained separate.

[Trivalent strict origin isolation default](https://github.com/secureblue/Trivalent/blob/3e4f72881417323d8f839ae96fd293d8fa8652a1/patches/third_party/vanadium/0134-Enable-strict-origin-isolation-by-default.patch) · [Trivalent origin-keyed default](https://github.com/secureblue/Trivalent/blob/3e4f72881417323d8f839ae96fd293d8fa8652a1/patches/third_party/vanadium/0251-Enable-origin-keyed-process-isolation-by-default.patch)

[Google Linux policy setup](https://support.google.com/chrome/a/answer/9027408?hl=en) · [Session restore](https://github.com/chromium/chromium/blob/159.0.8154.58/components/policy/resources/templates/policy_definitions/Startup/RestoreOnStartup.yaml) · [Safe Browsing](https://support.google.com/chrome/answer/9890866?hl=en)

## Matching Trivalent source

The Trivalent RPM and its source RPM both identify release **159.0.8154.58-449237**. The [x86_64 release](https://github.com/secureblue/Trivalent/tree/159.0.8154.58-449237-x86_64) resolves to commit `3e4f72881417323d8f839ae96fd293d8fa8652a1`. All 75 Trivalent patches and 48 imported patches under `patches/` were checked against that tree by file path and SHA-256. The separate Vanadium source comparison uses 159.0.8154.58.0. The check establishes the source version and patch contents. It does not reproduce the binary build.

[Patch T74](https://github.com/secureblue/Trivalent/blob/3e4f72881417323d8f839ae96fd293d8fa8652a1/patches/trivalent/ui/hide-useless-prefs.patch) hides the option to block JavaScript optimization on unfamiliar sites in Settings. [Patch T47](https://github.com/secureblue/Trivalent/blob/3e4f72881417323d8f839ae96fd293d8fa8652a1/patches/trivalent/security/adjust-jit-controls.patch) changes JIT behavior.

## What the five comparison rows measure

Each Linux build ran twice with a temporary profile and external networking blocked. These headless checks used English settings and skipped first-run dialogs. The Chrome managed run omitted `RemoteDebuggingAllowed` so the test could inspect the browser. The separate eight Chrome input tests cover the search template. The source versions and first-run caveats matter when interpreting results.

| Measurement | Chrome | Chrome with managed policy | Trivalent | Brave Origin | Helium |
| --- | --- | --- | --- | --- | --- |
| Active search engine in Settings | Google | Google | Google | Google | DuckDuckGo |
| Audio service sandbox mode requested | none | audio | none | none | none |
| Ordinary page JIT | Allow | Block | Block | Allow | Allow |
| AI suggestions registry code | 0 | 1 | 2 | 0 | 0 |
| Retired Privacy Sandbox prompt policy | Unset | Off, deprecated | Unset | Unset | Unset |

- **Search** came from the engine marked as default by the Settings page. An empty provider record alone cannot tell you which engine is active. The LANBrowsing profile template selected DuckDuckGo after restart with and without managed policy. Users can change providers. Locale and [Trivalent’s search choice dialog](https://github.com/secureblue/Trivalent/blob/3e4f72881417323d8f839ae96fd293d8fa8652a1/patches/trivalent/search-selection.patch) can affect later choices.
- **Audio** came from the audio process launch argument `--service-sandbox-type`. The test container isolated the browser from external networks and used the browser’s no-sandbox test switch. This verifies the requested launch mode only. It cannot establish actual process isolation. Changing just the audio policy to true in a temporary Trivalent run changed the request to audio. Chromium [checks policy directly](https://github.com/chromium/chromium/blob/159.0.8154.58/chrome/browser/media/audio_service_util.cc#L40-L47) and uses the [Linux feature default](https://github.com/chromium/chromium/blob/159.0.8154.58/content/public/common/content_features.cc#L158-L164) when unset.
- **JIT** was checked on a local HTTP page using renderer launch flags and WebAssembly availability. Chrome with managed policy and stock Trivalent launched renderers with `--jitless`. A temporary Trivalent optimizer allow rule restored WebAssembly on that page. Trivalent’s registered JIT field still reads Allow (1). The preference inventory preserves that field. These results do not test individual sites or equate the two browsers’ exception logic.
- **AI suggestions** compares registered numbers. [Trivalent’s AI patch](https://github.com/secureblue/Trivalent/blob/3e4f72881417323d8f839ae96fd293d8fa8652a1/patches/trivalent/privacy/disable-ai-features-and-components-by-default.patch) registers the [general registry’s disabled code](https://github.com/chromium/chromium/blob/159.0.8154.58/components/optimization_guide/core/feature_registry/enterprise_policy_registry.h) of 2 for [this preference](https://github.com/chromium/chromium/blob/159.0.8154.58/components/optimization_guide/core/feature_registry/feature_registration.cc#L281-L288). Chrome’s [policy-specific enum](https://github.com/chromium/chromium/blob/159.0.8154.58/components/optimization_guide/core/feature_registry/feature_registration.h#L52-L62) uses 1 for disabled. Different numbers do not imply that one browser offers an AI feature that the other blocks.
- **Privacy Sandbox prompt** compares policy entries. Chrome reported the explicit false entry as deprecated. The other installations had no policy override. [Chrome 159’s definition](https://github.com/chromium/chromium/blob/159.0.8154.58/components/policy/resources/templates/policy_definitions/PrivacySandbox/PrivacySandboxPromptEnabled.yaml) says the prompt can no longer be configured.

A missing preference in another browser still means that the measured field was absent. A partial match means related fields differ. The separate policy trial that Chrome reported as unknown on Linux remains recorded as a trial result.
