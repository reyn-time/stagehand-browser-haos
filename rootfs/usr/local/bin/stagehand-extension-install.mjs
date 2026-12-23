import { localBrowser } from "@browserbasehq/stagehand";
import { writeFile } from "node:fs/promises";

const cdpUrl = process.argv[2];
const readyFile = process.argv[3];
if (!cdpUrl || !readyFile) throw new Error("Usage: stagehand-extension-install.mjs <browser-cdp-url> <ready-file>");

const deadline = Date.now() + 120_000;
let lastError;
while (Date.now() < deadline) {
  try {
    const browser = await localBrowser.connect({ cdpUrl });
    await browser.disconnect();
    await writeFile(readyFile, "installed\n", { mode: 0o600 });
    process.stdout.write("Stagehand extension installed and verified through localBrowser.connect()\n");
    process.exit(0);
  } catch (error) {
    lastError = error;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

throw new Error(`Could not install the Stagehand extension before timeout: ${lastError?.message || "CDP unavailable"}`);
