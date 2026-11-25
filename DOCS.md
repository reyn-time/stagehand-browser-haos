# Persistent Chrome Browser

## Configure

Set the required VNC password and optional startup URL in the add-on Configuration tab. VNC authentication supports exactly eight printable ASCII characters; the VNC protocol uses an eight-character password. The password is not written to the add-on log.

## Connect

- noVNC desktop: `http://<home-assistant-host>:6081/vnc.html`
- VNC: `<home-assistant-host>:5901`
- CDP: `http://<home-assistant-host>:9222`

Chrome listens for CDP on loopback inside the container. The CDP proxy exposes the endpoint on the add-on network and rewrites debugger WebSocket URLs to the address used by the client. `/json/version`, `/json/list`, and WebSocket upgrades pass through the proxy.

## Security and limitations

VNC and noVNC require the configured password. CDP has no authentication and gives clients extensive control over Chrome, including authenticated sites. Restrict access to trusted Home Assistant network clients. Do not expose CDP to the public internet or an unauthenticated tunnel.

Chrome runs as a non-root user with its sandbox enabled. The add-on does not add `--no-sandbox`; container or host policy may prevent Chrome's sandbox from starting. In that case, review the Home Assistant/Docker security policy rather than disabling the browser sandbox by default. Add-on startup never edits Chrome preferences or deletes profile data. Browser state lives in `/data/profiles/default`.

Sign-in persistence has not yet been verified on a real Home Assistant OS host.
