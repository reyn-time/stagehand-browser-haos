# 04: Document setup and automation connections

**What to build:** Users can install and configure the add-on, securely access each desktop, connect n8n and Stagehand clients, and understand the security implications and operational limits.

**Blocked by:** 03: Integrate Stagehand v4 with persistent browsers.

**Status:** needs-triage

- [ ] The repository includes installation/configuration guidance, README, DOCS, changelog, and examples for one and multiple instances.
- [ ] n8n and Stagehand examples show how to connect to each CDP endpoint, perform `observe()`, `extract()`, and `act()`, and handle WebSocket debugger URLs that reference localhost.
- [ ] Stagehand guidance shows `localBrowser.connect()` and `browser.disconnect()` for attaching and detaching without shutting down the persistent browser, including the one-client-per-instance constraint.
- [ ] Documentation states the exact pinned SDK/extension compatibility and Chrome 137 minimum, explains how no Browserbase subscription is needed, and lists any separate model-provider requirements.
- [ ] Documentation explains the CDP control it grants over authenticated sessions, trusted-network restrictions, VNC/noVNC password protection, and the prohibition on public or unauthenticated tunnel exposure.
- [ ] Any sandbox-related exceptions and architectural limitations are documented; no authentication-persistence result is claimed without real HAOS verification.
