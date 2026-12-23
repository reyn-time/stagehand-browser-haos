# 01: Build a secure, persistent Chrome add-on baseline

**What to build:** A user can install and start the HAOS add-on with one headful official Chrome Stable browser, open its authenticated noVNC desktop, connect to its CDP endpoint, and retain its profile under `/data` across add-on restarts.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] The amd64 add-on builds from a Debian-based image with official Google Chrome Stable, Xvfb, a lightweight window manager, x11vnc, noVNC, and the requested font families.
- [x] Chrome runs as a dedicated non-root user with its profile under `/data`; startup preserves browser authentication data and preferences.
- [x] VNC and noVNC require the configured shared password, and CDP is reachable by trusted Home Assistant network clients without public exposure.
- [x] CDP `/json/version`, `/json/list`, and WebSocket connections work through the exposed endpoint.
- [x] Chrome shuts down gracefully before its display is stopped, with useful lifecycle logs and a basic health check.

The amd64 image builds and all 7 unit tests pass. The Docker smoke test passes with Chrome's sandbox enabled when the add-on requests `SYS_ADMIN`. The test covers CDP HTTP and WebSocket, noVNC, health, profile data across restart, and orderly shutdown. During verification, the smoke test caught and fixed VNC password-file creation and CDP WebSocket Origin handling. Real HAOS sign-in persistence is tracked separately in issue 05.
