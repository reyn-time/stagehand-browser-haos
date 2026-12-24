const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const supervisor = path.resolve(__dirname, "../rootfs/usr/local/bin/chrome-supervisor.js");

test("restarts only its own crashed browser process and stops cleanly", async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "chrome-supervisor-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const marker = path.join(directory, "launch-count");
  const fakeChrome = path.join(directory, "fake-chrome.cjs");
  fs.writeFileSync(fakeChrome, `
    const fs = require("node:fs");
    const marker = process.env.MARKER;
    const count = Number(fs.existsSync(marker) ? fs.readFileSync(marker, "utf8") : 0) + 1;
    fs.writeFileSync(marker, String(count));
    if (count === 1) process.exit(17);
    setInterval(() => {}, 1000);
  `);

  const child = spawn(process.execPath, [supervisor, "--", process.execPath, fakeChrome, "https://example.com/"], {
    env: { ...process.env, MARKER: marker, RESTART_DELAY_MS: "30", MAX_RESTART_DELAY_MS: "100", CHROME_PROCESS_GROUP: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline && (!fs.existsSync(marker) || Number(fs.readFileSync(marker, "utf8")) < 2)) {
    if (child.exitCode !== null) break;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  assert.ok(fs.existsSync(marker), `Chrome was not launched: ${output}`);
  assert.equal(Number(fs.readFileSync(marker, "utf8")), 2, output);

  child.kill("SIGTERM");
  const status = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Supervisor did not stop: ${output}`)), 1500);
    child.once("exit", (code, signal) => {
      clearTimeout(timeout);
      resolve({ code, signal });
    });
  });
  assert.ok(status.signal === "SIGTERM" || status.code === 0,
    `Supervisor did not stop cleanly: exit code ${status.code}, signal ${status.signal}`);
});
