# Changelog

## 0.2.0

- Configure one to five independently supervised Chrome instances with isolated persistent profiles and desktop/CDP ports.
- Start YouTube and Patreon instances by default and require Chrome 137 or later.
- Validate all instance names, displays, ports, startup URLs, and Chrome arguments before starting services.
- Grant Chrome the `SYS_ADMIN` capability it needs to keep the setuid sandbox enabled in the container.
- Fix VNC password-file creation and CDP WebSocket forwarding; verify profile data survives container restart.

## 0.1.0

- Initial single-instance persistent Chrome add-on baseline.
