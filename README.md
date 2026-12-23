# Persistent Chrome Browser

## Stagehand v4

The image pins `@browserbasehq/stagehand` 4.5.0 during its build and exports the SDK's official extension archive to `/usr/share/stagehand/extension.zip`, with the unpacked files at `/usr/share/stagehand/extension`. Each Chrome instance enables `--enable-unsafe-extension-debugging` and allows only the Stagehand extension's local CDP origin; its supervisor uses the pinned SDK's `localBrowser.connect()` flow to install and verify the extension in that instance before health checks pass. Chrome 137+ no longer supports relying on `--load-extension` in official Stable builds. The extension is installed independently into each profile without replacing profile data.

Connect from a Node.js 20+ client with the pinned or newer Stagehand v4 SDK. Keep one active Stagehand client per browser instance. Call `browser.disconnect()` to detach and reconnect later; do not call `browser.close()` for an add-on-owned Chrome process.

```js
import { localBrowser, Stagehand } from "@browserbasehq/stagehand";

const browser = await localBrowser.connect({ cdpUrl: "http://homeassistant.local:9222" });
const stagehand = await Stagehand.create({ browser, model: { modelName: "openai/gpt-4.1-mini", apiKey: process.env.OPENAI_API_KEY } });
const [page] = await browser.context.pages();
console.log(await page.title());
await stagehand.close();
await browser.disconnect();
```

The endpoint is unauthenticated CDP and must remain on a trusted network. If the Stagehand client reaches Chrome through a different address from the one Chrome itself can reach, set `extensionCdpUrl` to the browser-local WebSocket URL described in DOCS.md. No Browserbase account is used or required.

A Home Assistant OS add-on for up to five headful, persistent Google Chrome Stable instances, each with its own profile, authenticated VNC/noVNC desktop, and local-network CDP endpoint. Chrome 137 or later is required.

Install this repository in Home Assistant, install **Persistent Chrome Browser**, set an eight-character VNC password, then start the add-on. The default YouTube and Patreon instances open at:

- YouTube: noVNC `http://<home-assistant-host>:6081/vnc.html`, VNC `<home-assistant-host>:5901`, CDP `http://<home-assistant-host>:9222`
- Patreon: noVNC `http://<home-assistant-host>:6082/vnc.html`, VNC `<home-assistant-host>:5902`, CDP `http://<home-assistant-host>:9223`

Configure one to five entries under the add-on's `instances` option. Each entry needs a unique lowercase name, HTTP(S) startup URL, virtual display number, and unique CDP, VNC, and noVNC ports. `extra_args` is a list of Chrome flag tokens; flags that change managed profile/debugger settings, disable security, or hide the regular browser UI are rejected before startup. Browser profiles are stored separately under `/data/profiles/<name>`.

Ports 5901–5905, 6081–6085, and 9222–9226 are predeclared for five instances. The add-on requests the broad `SYS_ADMIN` Linux capability so Chrome can keep its sandbox enabled inside the container. CDP is unauthenticated and grants control of the signed-in browser session. VNC/noVNC and CDP connections are unencrypted; keep these ports on a trusted network or use a VPN/encrypted tunnel, and never forward them to the public internet. See [DOCS.md](DOCS.md) for configuration, security, and troubleshooting details.
