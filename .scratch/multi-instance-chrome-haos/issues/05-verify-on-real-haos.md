# 05: Verify the add-on on real HAOS

**What to build:** An HAOS user can install the add-on and independently use two persistent browsers through noVNC, CDP, and Stagehand, with observed acceptance results and limitations recorded.

**Blocked by:** 03: Integrate Stagehand v4 with persistent browsers.

**Status:** needs-triage

- [ ] Install and start on amd64 HAOS; access and navigate YouTube and Patreon independently through authenticated noVNC and CDP.
- [ ] Manually sign in to YouTube and Patreon in separate instances, restart the add-on, and record whether each authentication session persists, including with the Stagehand extension installed.
- [ ] Verify profile and cookie isolation between instances.
- [ ] For both instances, use Stagehand v4 to run `observe()`, `extract()`, and `act()`, disconnect without terminating Chrome, reconnect, and verify the current browser state remains available.
- [ ] Verify Stagehand still works after restarting the add-on and that no Browserbase subscription is required.
- [ ] Verify graceful shutdown, independent recovery after a Chrome crash, correct Chinese text rendering, and startup with only one configured browser instance.
- [ ] Record observed results and limitations; claim persistence only if it was observed on HAOS.
