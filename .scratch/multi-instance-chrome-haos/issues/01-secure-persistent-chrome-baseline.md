# 01: Build a secure, persistent Chrome add-on baseline

**What to build:** A user can install and start the HAOS add-on with one headful official Chrome Stable browser, open its authenticated noVNC desktop, connect to its CDP endpoint, and retain its profile under `/data` across add-on restarts.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The amd64 add-on builds from a Debian-based image with official Google Chrome Stable, Xvfb, a lightweight window manager, x11vnc, noVNC, and the requested font families.
- [ ] Chrome runs as a dedicated non-root user with its profile under `/data`; startup preserves browser authentication data and preferences.
- [ ] VNC and noVNC require the configured shared password, and CDP is reachable by trusted Home Assistant network clients without public exposure.
- [ ] CDP `/json/version`, `/json/list`, and WebSocket connections work through the exposed endpoint.
- [ ] Chrome shuts down gracefully before its display is stopped, with useful lifecycle logs and a basic health check.
