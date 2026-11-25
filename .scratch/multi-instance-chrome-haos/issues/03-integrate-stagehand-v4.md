# 03: Integrate Stagehand v4 with persistent browsers

**What to build:** Stagehand v4 clients can attach to each add-on-owned Chrome instance, use the official Stagehand extension for browser automation, then disconnect and reconnect without stopping Chrome or losing browser state.

**Blocked by:** 02: Configure isolated browser instances.

**Status:** needs-triage

- [ ] The image pins an exact `@browserbasehq/stagehand` version 4.4 or later and exports its official extension archive with `getExtensionArchive()` during the Docker build into a stable container directory.
- [ ] The extension is installed independently in every configured official Chrome Stable instance using a verified mechanism; installation does not rely on unverified `--load-extension` behavior or rewrite/replace profile authentication data.
- [ ] Chrome starts with `--enable-unsafe-extension-debugging`; Stagehand can discover and attach to the extension service worker and establish its browser-local CDP connection.
- [ ] Stagehand clients can use `localBrowser.connect()` with the external CDP URL and `extensionCdpUrl` when the extension needs a different browser-local endpoint.
- [ ] One Stagehand client can attach to an instance at a time; a second concurrent client is rejected without interfering with the active session.
- [ ] `browser.disconnect()` detaches the client while Chrome, tabs, and profile stay available for a later `localBrowser.connect()`.
- [ ] The integration requires no Browserbase account or subscription.
