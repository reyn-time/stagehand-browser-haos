# Persistent Chrome Browser

## Configure

Set the required VNC password and optional startup URL in the add-on Configuration tab. VNC authentication accepts exactly eight printable ASCII characters. The VNC protocol uses only the first eight password characters; this add-on requires exactly eight to avoid suggesting that longer passwords add protection. The password is not written to the add-on log.

## Connect

- noVNC desktop: `http://<home-assistant-host>:6081/vnc.html`
- VNC: `<home-assistant-host>:5901`
- CDP: `http://<home-assistant-host>:9222`

Chrome listens for CDP on loopback inside the container. The CDP proxy exposes the endpoint on the add-on network and rewrites debugger WebSocket URLs to the address used by the client. `/json/version`, `/json/list`, and WebSocket upgrades pass through the proxy.

## Security and limitations

VNC and noVNC require the configured password, but this is legacy VNC authentication: the password file is only obfuscated, not encrypted, and the VNC connection itself is unencrypted. The noVNC page is served over plain HTTP, so its password and desktop traffic are not protected in transit. Keep ports 5901 and 6081 on a trusted network; use a VPN or a separately configured encrypted tunnel when connecting across untrusted networks. Do not expose them directly to the public internet.

CDP has no authentication and gives clients extensive control over Chrome, including authenticated sites. Restrict access to trusted Home Assistant network clients. Do not expose CDP to the public internet or an unauthenticated tunnel.

Chrome runs as a non-root user with its sandbox enabled. The add-on does not add `--no-sandbox`; container or host policy may prevent Chrome's sandbox from starting. In that case, review the Home Assistant/Docker security policy rather than disabling the browser sandbox by default. Add-on startup never edits Chrome preferences or deletes profile data. Browser state lives in `/data/profiles/default`.

Sign-in persistence has not yet been verified on a real Home Assistant OS host.

## Developer checks

Run `make check` for the Node unit tests and shell syntax checks. Run `make smoke` with Docker available to build the amd64 image and exercise CDP, noVNC, health, restart, the persistent `/data` mount, and orderly shutdown. GitHub Actions runs these checks and the Home Assistant add-on configuration linter on pushes and pull requests. The container smoke test does not replace installation and sign-in checks on a real Home Assistant OS host.
