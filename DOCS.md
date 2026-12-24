# Persistent Chrome Browser

## Stagehand v4

The Docker build installs the exact `@browserbasehq/stagehand` 4.5.0 package, calls its `getExtensionArchive()`, and extracts the returned archive to `/usr/share/stagehand/extension`. Chrome Stable 137+ rejects the historical `--load-extension` startup approach, so each managed Chrome process enables `--enable-unsafe-extension-debugging` and allowlists the pinned Stagehand extension's origin for its browser-local CDP WebSocket. Before the instance becomes healthy, its supervisor uses the pinned SDK's `localBrowser.connect()` against Chrome's loopback CDP endpoint; the SDK installs/discovers the unpacked extension using Chrome's extension debugging protocol, then disconnects. This runs independently for each instance and is retried after Chrome restarts. The allowlist is limited to the Stagehand extension origin; the public CDP proxy remains unauthenticated and must stay on a trusted network. Extension state is kept per browser profile by Chrome and does not overwrite profile files.

## Install and connect an automation client

Install Node.js 20+ and the exact tested SDK version in the automation project. Install Zod for typed extraction:

```sh
npm install @browserbasehq/stagehand@4.5.0 zod
```

The app itself uses the same pinned SDK version, 4.5.0, to create the extension archive and install it in each configured browser. The app needs Chrome 137 or later for Stagehand v4's disconnect lifecycle. No Browserbase subscription is required. Local browser calls do require a separately configured model provider and its API key; this example uses OpenAI.

Connect to one instance and exercise observe, extract, and act:

```js
import { localBrowser, Stagehand } from "@browserbasehq/stagehand";
import { z } from "zod";

const browser = await localBrowser.connect({
  cdpUrl: "http://homeassistant.local:9222",
  // Optional when the extension needs Chrome's loopback endpoint directly:
  // extensionCdpUrl: "ws://127.0.0.1:20099/devtools/browser/<browser-id>",
});
const stagehand = await Stagehand.create({ browser,
  model: { modelName: "openai/gpt-4.1-mini", apiKey: process.env.OPENAI_API_KEY },
});
try {
  const { data: actions } = await stagehand.observe("Find the search box");
  console.log(actions);
  const { data: details } = await stagehand.extract(
    "Summarize the page currently displayed",
    z.object({ summary: z.string() }),
  );
  console.log(details);
  await stagehand.act("Search for browser automation");
} finally {
  await stagehand.close();
  await browser.disconnect();
}
```

For the Patreon instance, change the CDP URL to `http://homeassistant.local:9223`. Keep one active Stagehand client per instance; a second active client is rejected. `browser.disconnect()` detaches without stopping Chrome; `browser.close()` must not be used to stop an app-managed browser. Reconnect with `localBrowser.connect()` and create a new Stagehand instance. The CDP endpoint has no authentication and controls the signed-in browser, so restrict it to trusted clients.

## Installation and configuration

1. Add this repository in Home Assistant under **Settings → Apps → Install apps → ⋮ → Repositories**.
2. Install **Persistent Chrome Browser** and set an eight-character printable ASCII `vnc_password` in its Configuration tab.
3. Keep the default `instances` list for YouTube and Patreon, or replace it with one to five entries. Use unique names, display numbers, and ports. Allowed port slots are CDP 9222–9226, VNC 5901–5905, and noVNC 6081–6085. Each `extra_args` entry must be one Chrome flag token; managed profile, debugger, security, and UI flags are rejected.
4. Start the app. Open `http://<host>:6081/vnc.html` and `http://<host>:6082/vnc.html` (or the configured noVNC ports) and sign into sites manually.

The first install builds the image on the Home Assistant host. It downloads system packages, Google Chrome Stable, and the pinned Stagehand SDK, so it can take several minutes depending on the host's performance and internet connection. Later starts reuse the built image.

### Startup log messages

Chrome runs in a minimal container without a system D-Bus service or audio device. Chrome may log D-Bus connection errors and ALSA `No such file or directory` messages for those unavailable services; these are expected and do not prevent the browser from starting. `Created TensorFlow Lite XNNPACK delegate for CPU` is an informational message. `WebGL1 blocklisted` means GPU-backed WebGL is unavailable in that environment; ordinary browsing works, while pages that require WebGL may not render correctly. `DevTools listening` and `Stagehand extension installed and verified through localBrowser.connect()` indicate that Chrome and the Stagehand extension started.

Single-instance example:

```yaml
instances:
  - name: youtube
    startup_url: https://www.youtube.com/
    display: 99
    cdp_port: 9222
    vnc_port: 5901
    novnc_port: 6081
    extra_args: []
```

Two-instance example (the defaults):

```yaml
instances:
  - name: youtube
    startup_url: https://www.youtube.com/
    display: 99
    cdp_port: 9222
    vnc_port: 5901
    novnc_port: 6081
    extra_args: []
  - name: patreon
    startup_url: https://www.patreon.com/
    display: 100
    cdp_port: 9223
    vnc_port: 5902
    novnc_port: 6082
    extra_args: []
```

For three to five instances, copy an entry and choose another unique name, display, and port from each allowed slot range. Profiles are independent at `/data/profiles/<name>`; the app's `/data` mapping is the persistent storage boundary.

## Configure instances

Set an eight-character printable ASCII VNC password in the app's Configuration tab. The VNC protocol uses only eight password characters. All configured desktops use this password.

The defaults are two isolated browsers:

| Instance | Startup URL | noVNC | VNC | CDP |
| --- | --- | --- | --- | --- |
| YouTube | `https://www.youtube.com/` | `http://<host>:6081/vnc.html` | `<host>:5901` | `http://<host>:9222` |
| Patreon | `https://www.patreon.com/` | `http://<host>:6082/vnc.html` | `<host>:5902` | `http://<host>:9223` |

Each instance has a unique name, startup URL, X display number, CDP port, VNC port, noVNC port, and optional `extra_args` list. Configure one to five instances. Names must start with a lowercase letter or digit and contain only lowercase letters, digits, `_`, or `-`. Ports must be unique across all instances and use the predeclared slots: CDP 9222–9226, VNC 5901–5905, and noVNC 6081–6085. Display numbers must also be unique. The app validates every instance and argument before starting any service.

Example for a single instance:

```yaml
instances:
  - name: youtube
    startup_url: https://www.youtube.com/
    display: 99
    cdp_port: 9222
    vnc_port: 5901
    novnc_port: 6081
    extra_args: []
```

Chrome runs in its own process supervisor per instance. A crash restarts that instance with a bounded backoff; other browser instances continue running. Each Chrome process uses `/data/profiles/<name>`. Chrome manages its normal singleton profile lock; the supervisor removes a stale singleton symlink only when it can confirm that the symlink names a dead PID on the current container hostname. Unknown or active locks are preserved.

Chrome listens for CDP on a per-instance loopback port inside the container. The CDP proxy exposes each configured CDP port and rewrites `/json/version` and `/json/list` debugger WebSocket URLs to the address used by the client. WebSocket upgrades are forwarded to Chrome.

## Security and limitations

VNC and noVNC require the configured password, but this is legacy VNC authentication: the password file is only obfuscated, not encrypted, and the VNC connection itself is unencrypted. The noVNC page is served over plain HTTP, so its password and desktop traffic are not protected in transit. Keep ports 5901 and 6081 on a trusted network; use a VPN or a separately configured encrypted tunnel when connecting across untrusted networks. Do not expose them directly to the public internet.

CDP has no authentication and gives clients extensive control over Chrome, including authenticated sites. The proxy removes the WebSocket `Origin` header because Node clients send synthetic origins that Chrome rejects; this means CDP relies on trusted-network restrictions rather than browser-origin checks. Restrict access to trusted Home Assistant network clients. Do not expose CDP to the public internet or an unauthenticated tunnel.

Chrome runs as a non-root user with its sandbox enabled. The app requests the `SYS_ADMIN` Linux capability because Chrome's setuid sandbox must create namespaces and the container's default capability set does not permit that. This is a broad capability that increases the impact of a container compromise; Home Assistant may also lower the app security rating for it. The request does not disable Chrome's sandbox. The app rejects extra flags that override managed display/profile/CDP settings, disable security features, or hide the browser UI, including `--no-sandbox`, `--disable-web-security`, `--kiosk`, and `--incognito`. The app does not rewrite Chrome preferences or delete profile data. Browser state lives in `/data/profiles/<name>`.

Sign-in persistence has not yet been verified on a real Home Assistant OS host.

## Developer checks

Run `npm run check` on Windows for the Node unit tests and JavaScript syntax checks. On Linux, `make check` also checks shell syntax. Run `make smoke` with Docker available to build the amd64 image and exercise CDP, VNC password authentication, noVNC, health, restart, the persistent `/data` mount, and orderly shutdown. GitHub Actions runs the Linux checks and Home Assistant add-on configuration linter on pushes and pull requests. The container smoke test does not replace installation and sign-in checks on a real Home Assistant OS host.
