# 02: Configure isolated browser instances

**What to build:** A user can configure one to five independent browsers, each with its own persistent session and remote desktop/CDP endpoints; a problem in one browser does not stop the others.

**Blocked by:** 01: Build a secure, persistent Chrome add-on baseline.

**Status:** resolved

- [x] The add-on options support up to five instances with unique names, startup URLs, displays, Chrome processes, `/data/profiles/<name>` profiles, CDP ports, VNC ports, noVNC ports, and additional Chrome arguments.
- [x] The YouTube and Patreon instances start by default on CDP ports 9222 and 9223, VNC ports 5901 and 5902, and noVNC ports 6081 and 6082; their startup URLs open their respective sites.
- [x] The add-on manifest predeclares enough optional port mappings for five instances.
- [x] Validation rejects invalid names, duplicate or invalid port assignments, and arguments that override managed display/profile/CDP settings or disable required security/browser UI behavior; all validation completes before any process starts.
- [x] Each instance is supervised independently and recovers from a Chrome crash without interrupting other instances; stale profile locks are handled without deleting active locks.
- [x] Chrome Stable meets the Stagehand v4 disconnect lifecycle minimum of version 137 or later.
- [x] Starting with only one configured instance works.

The validator, per-instance supervisors, manifest and unit tests cover the configuration requirements. The amd64 image builds, all 7 unit tests pass, and the Docker smoke test passes with both default instances and a single configured instance. Chrome's sandbox remains enabled using the requested `SYS_ADMIN` capability.
