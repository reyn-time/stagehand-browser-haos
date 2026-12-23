# 04: Document setup and automation connections

**What to build:** Users can install and configure the add-on, securely access each desktop, connect n8n and Stagehand clients, and understand the security implications and operational limits.

**Blocked by:** 03: Integrate Stagehand v4 with persistent browsers.

**Status:** resolved

- [x] The repository includes installation/configuration guidance, README, DOCS, changelog, and examples for one and multiple instances.
- [x] Stagehand examples show connections to each CDP endpoint, `observe()`, `extract()`, and `act()`, and handling of WebSocket debugger URLs that reference localhost.
- [x] Stagehand guidance shows `localBrowser.connect()` and `browser.disconnect()` for attaching and detaching without shutting down the persistent browser, including the one-client-per-instance constraint.
- [x] Documentation states the exact pinned SDK/extension compatibility and Chrome 137 minimum, explains how no Browserbase subscription is needed, and lists separate model-provider requirements.
- [x] Documentation explains the CDP control it grants over authenticated sessions, trusted-network restrictions, VNC/noVNC password protection, and the prohibition on public or unauthenticated tunnel exposure.
- [x] Sandbox-related exceptions and architectural limitations are documented; no authentication-persistence result is claimed without real HAOS verification.

## Comments

- Implemented documentation and release metadata in commit `4bafe0e` (`Document setup and Stagehand automation`). The Node check passes (7 tests); no real HAOS authentication-persistence claim is made.
