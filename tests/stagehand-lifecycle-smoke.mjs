import assert from "node:assert/strict";
import { localBrowser } from "@browserbasehq/stagehand";

const cdpUrl = process.argv[2];
const extensionCdpUrl = process.argv[3];
assert.ok(cdpUrl, "Pass the externally published HTTP CDP URL");
assert.ok(extensionCdpUrl, "Pass Chrome's browser-local CDP WebSocket URL");

const options = { cdpUrl, extensionCdpUrl };
const first = await localBrowser.connect(options);
let secondRejected = false;
try {
  const second = await localBrowser.connect(options);
  await second.disconnect();
} catch {
  secondRejected = true;
}
assert.ok(secondRejected, "A second Stagehand client must be rejected while the first is active");

await first.disconnect();
const stillRunning = await fetch(cdpUrl + "/json/version");
assert.equal(stillRunning.status, 200, "Disconnect must leave add-on-owned Chrome running");

const reconnected = await localBrowser.connect(options);
await reconnected.disconnect();
const remainsRunning = await fetch(cdpUrl + "/json/version");
assert.equal(remainsRunning.status, 200, "Reconnect and disconnect must preserve Chrome");
process.stdout.write("Stagehand external connect, concurrent-client rejection, disconnect, and reconnect passed.\n");
