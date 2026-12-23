# Persistent Chrome Browser

A Home Assistant OS add-on for up to five headful, persistent Google Chrome Stable instances, each with its own profile, authenticated VNC/noVNC desktop, and local-network CDP endpoint. Chrome 137 or later is required.

Install this repository in Home Assistant, install **Persistent Chrome Browser**, set an eight-character VNC password, then start the add-on. The default YouTube and Patreon instances open at:

- YouTube: noVNC `http://<home-assistant-host>:6081/vnc.html`, VNC `<home-assistant-host>:5901`, CDP `http://<home-assistant-host>:9222`
- Patreon: noVNC `http://<home-assistant-host>:6082/vnc.html`, VNC `<home-assistant-host>:5902`, CDP `http://<home-assistant-host>:9223`

Configure one to five entries under the add-on's `instances` option. Each entry needs a unique lowercase name, HTTP(S) startup URL, virtual display number, and unique CDP, VNC, and noVNC ports. `extra_args` is a list of Chrome flag tokens; flags that change managed profile/debugger settings, disable security, or hide the regular browser UI are rejected before startup. Browser profiles are stored separately under `/data/profiles/<name>`.

Ports 5901–5905, 6081–6085, and 9222–9226 are predeclared for five instances. The add-on requests the broad `SYS_ADMIN` Linux capability so Chrome can keep its sandbox enabled inside the container. CDP is unauthenticated and grants control of the signed-in browser session. VNC/noVNC and CDP connections are unencrypted; keep these ports on a trusted network or use a VPN/encrypted tunnel, and never forward them to the public internet. See [DOCS.md](DOCS.md) for configuration, security, and troubleshooting details.
