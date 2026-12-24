# Persistent Chrome Browser

Home Assistant OS app for up to five independent, headful Google Chrome Stable browsers. Each instance has its own persistent profile, authenticated VNC/noVNC desktop, and CDP endpoint for automation clients. Chrome 137 or later is required.

## Install

1. In Home Assistant, open **Settings → Apps → Install apps → ⋮ → Repositories**.
2. Add this repository URL, open **Persistent Chrome Browser**, and select **Install**.
3. In **Configuration**, set an eight-character printable ASCII `vnc_password`. VNC accepts at most eight password characters.
4. Review or edit the `instances` list, then start the app.
5. Open the per-instance noVNC URL below and sign into sites manually. Profiles are stored at `/data/profiles/<name>`.

The first install can take several minutes: Home Assistant builds the image on your system and downloads Chrome, system packages, and the pinned Stagehand SDK. Time depends on your hardware and connection. Later starts reuse the built image.

Default instances:

| Instance | noVNC desktop | VNC | CDP |
| --- | --- | --- | --- |
| YouTube | `http://<home-assistant-host>:6081/vnc.html` | `<host>:5901` | `http://<host>:9222` |
| Patreon | `http://<home-assistant-host>:6082/vnc.html` | `<host>:5902` | `http://<host>:9223` |

The full configuration reference, security details, and troubleshooting steps are in [DOCS.md](DOCS.md).

## Stagehand v4

The image pins `@browserbasehq/stagehand` **4.5.0** and exports its official extension archive using `getExtensionArchive()` to `/usr/share/stagehand/extension.zip`. The extension is installed separately into each Chrome profile through the SDK's CDP extension-debugging flow. Chrome starts with `--enable-unsafe-extension-debugging`; this setup does not depend on `--load-extension`.

Install Stagehand 4.5.0 in your Node.js 20+ automation project. The app does not require a Browserbase account or subscription. Stagehand still needs credentials for whichever model provider you choose; these are configured in the automation client, separately from this app.

Example using the YouTube instance. Supply an instruction appropriate to the site you have open:

```js
import { localBrowser, Stagehand } from "@browserbasehq/stagehand";
import { z } from "zod";

const browser = await localBrowser.connect({ cdpUrl: "http://homeassistant.local:9222" });
const stagehand = await Stagehand.create({
  browser,
  model: { modelName: "openai/gpt-4.1-mini", apiKey: process.env.OPENAI_API_KEY },
});

try {
  const { data: actions } = await stagehand.observe("Find the search box");
  console.log(actions);
  const { data: result } = await stagehand.extract(
    "Describe the page currently displayed",
    z.object({ summary: z.string() }),
  );
  console.log(result);
  await stagehand.act("Search for browser automation");
} finally {
  await stagehand.close();
  await browser.disconnect();
}
```

Connect to Patreon with `cdpUrl: "http://homeassistant.local:9223"`. Keep one active Stagehand client per instance. `browser.disconnect()` detaches while leaving Chrome, tabs, and profile running; reconnect later with `localBrowser.connect()`. Do not use `browser.close()` for an app-managed browser. If the client cannot reach Chrome's loopback debugger URL embedded in `/json/version`, pass an `extensionCdpUrl` that is reachable from inside Chrome, such as `ws://127.0.0.1:20099/devtools/browser/<browser-id>`; see [DOCS.md](DOCS.md) for how to find it.

## Security

CDP is unauthenticated and grants extensive control over the browser, including authenticated sessions. VNC/noVNC use legacy password protection, and traffic is unencrypted. Restrict all these ports to trusted network clients or use a VPN/encrypted tunnel. Never expose CDP, VNC, or noVNC to the public internet or through an unauthenticated tunnel. See [DOCS.md](DOCS.md#security-and-limitations) for the Chrome sandbox capability and other limits.

Authentication persistence has not been verified on real Home Assistant OS hardware.

## License

The original code and documentation in this repository are licensed under the [MIT License](LICENSE). Third-party software and assets retain their own licenses.
