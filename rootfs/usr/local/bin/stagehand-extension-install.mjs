import { localBrowser } from "@browserbasehq/stagehand";
import { writeFile } from "node:fs/promises";

const cdpUrl = process.argv[2];
const readyFile = process.argv[3];
if (!cdpUrl || !readyFile) throw new Error("Usage: stagehand-extension-install.mjs <browser-cdp-url> <ready-file>");

const deadline = Date.now() + 45_000;
let lastError;
let attempts = 0;
while (Date.now() < deadline) {
  attempts += 1;
  try {
    const browser = await localBrowser.connect({ cdpUrl });
    await browser.disconnect();
    await writeFile(readyFile, "installed\n", { mode: 0o600 });
    process.stdout.write("Stagehand extension installed and verified through localBrowser.connect()\n");
    process.exit(0);
  } catch (error) {
    lastError = error;
    if (attempts === 1 || attempts % 10 === 0) {
      process.stderr.write(`Stagehand extension connection attempt ${attempts} failed: ${error.message}\n`);
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

throw new Error(`Could not install the Stagehand extension before timeout: ${lastError?.message || "CDP unavailable"}`);
