# Persistent Chrome Browser

A Home Assistant OS add-on for a headful, persistent Google Chrome Stable browser with authenticated VNC/noVNC and a local-network CDP endpoint. This baseline supports one browser instance; multi-instance and Stagehand v4 support are tracked separately.

Install this repository in Home Assistant, install **Persistent Chrome Browser**, set an eight-character VNC password, then start the add-on. Open `http://<home-assistant-host>:6081/vnc.html` and enter the password to use Chrome. VNC and noVNC use unencrypted connections; use them only on a trusted network or through a VPN/encrypted tunnel.

The CDP endpoint is `http://<home-assistant-host>:9222`. CDP is unauthenticated and grants control of the signed-in browser session. Keep this port on a trusted network and do not forward it to the public internet.
