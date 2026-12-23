# 03: Integrate Stagehand v4 with persistent browsers

**What to build:** Stagehand v4 clients can attach to each add-on-owned Chrome instance, use the official Stagehand extension for browser automation, then disconnect and reconnect without stopping Chrome or losing browser state.

**Blocked by:** 02: Configure isolated browser instances.

**Status:** resolved

- [x] The image pins an exact `@browserbasehq/stagehand` version 4.4 or later and exports its official extension archive with `getExtensionArchive()` during the Docker build into a stable container directory.
- [x] The extension is installed independently in every configured official Chrome Stable instance using a verified mechanism; installation does not rely on unverified `--load-extension` behavior or rewrite/replace profile authentication data.
- [x] Chrome starts with `--enable-unsafe-extension-debugging`; the container smoke test verifies Stagehand v4.5.0's `localBrowser.connect()` installer succeeds against each browser's local CDP endpoint.
- [x] Stagehand clients can use `localBrowser.connect()` with the external CDP URL and `extensionCdpUrl` when the extension needs a different browser-local endpoint.
- [x] One Stagehand client can attach to an instance at a time; a second concurrent client is rejected without interfering with the active session.
- [x] `browser.disconnect()` detaches the client while Chrome, tabs, and profile stay available for a later `localBrowser.connect()`.
- [x] The integration requires no Browserbase account or subscription.

## Comments

- Implemented in commits `c3fd004` and `4d15e1e`: exact Stagehand 4.5.0 build dependency, official archive export/extraction, per-instance extension install through the Stagehand SDK, and a narrow Chrome CDP origin allowlist.
- Verified with an amd64 Docker image build and `tests/container-smoke.cjs`: extension installation completes for both default instances and the single-instance configuration; public CDP, VNC/noVNC, restart, and profile-volume checks pass. `npm run check` passes (7 tests).
- Follow-up coverage in `tests/stagehand-lifecycle-smoke.mjs` verifies external `localBrowser.connect()` with `extensionCdpUrl`, rejection of a concurrent client, and disconnect/reconnect while CDP remains available. The container smoke test runs this against both default browsers and the single-instance configuration.
- Installer failures now log connection diagnostics periodically and fail after 45 seconds; the smoke test surfaces those installer logs immediately instead of waiting out its full timeout.
