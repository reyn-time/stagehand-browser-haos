# Changelog

## 0.4.2

- Forward instance worker errors from the privilege-drop command to the add-on log.

## 0.4.1

- Update the app manifest to the current Home Assistant schema and remove default-valued settings.
- Make the Chrome supervisor shutdown test pass on both Unix and Windows signal semantics.
- Include container startup logs when the CDP smoke check fails.

## 0.4.0

- Add Home Assistant repository installation and one/multiple instance configuration guidance.
- Document the pinned Stagehand 4.5.0 client install, model-provider requirements, and observe/extract/act connection example.
- Clarify debugger URL handling, session control risks, trusted-network restrictions, and the unverified real-HAOS persistence status.

## 0.3.0

- Pin Stagehand v4.5.0 in the image build and export its extension archive to a stable path.
- Install the extension independently in each Chrome profile through Stagehand's CDP connection flow.
- Enable Chrome extension debugging and document Stagehand connect/disconnect usage.
- Extend container smoke coverage for extension installation, the archive, and Chrome startup flag.

## 0.2.0

- Configure one to five independently supervised Chrome instances with isolated persistent profiles and desktop/CDP ports.
- Start YouTube and Patreon instances by default and require Chrome 137 or later.
- Validate all instance names, displays, ports, startup URLs, and Chrome arguments before starting services.
- Grant Chrome the `SYS_ADMIN` capability it needs to keep the setuid sandbox enabled in the container.
- Fix VNC password-file creation and CDP WebSocket forwarding; verify profile data survives container restart.
- Verify successful and rejected VNC password handshakes in the container smoke test.
- Add `npm run check` for Windows-friendly Node tests and syntax checks.

## 0.1.0

- Initial single-instance persistent Chrome add-on baseline.
