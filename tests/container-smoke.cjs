const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const net = require("node:net");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const image = process.argv[2] || "persistent-chrome:local";
const name = `persistent-chrome-smoke-${process.pid}`;
const singleName = `${name}-single`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "persistent-chrome-smoke-"));
const singleDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "persistent-chrome-single-smoke-"));
// The add-on drops to the chrome user; make the bind-mounted data root traversable like HAOS /data.
fs.chmodSync(dataDir, 0o755);
fs.chmodSync(singleDataDir, 0o755);
const marker = "profile-volume-survives-restart";
fs.writeFileSync(path.join(dataDir, "options.json"), JSON.stringify({
  vnc_password: "Smoke!42",
  startup_url: "https://www.google.com/",
}));
fs.writeFileSync(path.join(dataDir, "smoke-marker"), marker);

function docker(args, { allowFailure = false } = {}) {
  const result = spawnSync("docker", args, { encoding: "utf8", timeout: 180_000 });
  if (!allowFailure && result.status !== 0) {
    throw new Error(`docker ${args.join(" ")} failed:\n${result.stderr || result.stdout}`);
  }
  return result.stdout.trim();
}

function removeSmokeDirectory(directory) {
  const permissions = spawnSync("docker", ["run", "--rm", "--user", "0", "--volume", `${directory}:/cleanup`,
    image, "sh", "-c", "chmod -R a+rwX /cleanup"], { encoding: "utf8", timeout: 30_000 });
  if (permissions.status !== 0) {
    process.stderr.write(`Could not make smoke-test data removable: ${permissions.stderr || permissions.error || "unknown error"}\n`);
    return;
  }
  fs.rmSync(directory, { recursive: true, force: true });
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function mappedPort(containerPort, containerName = name) {
  const deadline = Date.now() + 15_000;
  let lastResult = "Docker has not assigned the published host port yet";
  while (Date.now() < deadline) {
    const result = spawnSync("docker", ["port", containerName, `${containerPort}/tcp`], {
      encoding: "utf8", timeout: 180_000,
    });
    lastResult = result.stderr || result.stdout || lastResult;
    if (result.status === 0) {
      const match = result.stdout.trim().split(/\r?\n/).map((line) => line.match(/:(\d+)$/)).find(Boolean);
      if (match) return Number(match[1]);
    }
    await delay(250);
  }
  throw new Error(`Docker did not publish port ${containerPort} for ${containerName}: ${lastResult.trim()}`);
}

async function waitFor(url) {
  const deadline = Date.now() + 150_000;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (response.ok) return response;
      lastError = new Error(`${url} returned HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await delay(1000);
  }
  throw new Error(`Timed out waiting for ${url}: ${lastError}`);
}

async function waitForHealthy(containerName = name) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    const status = docker(["inspect", "--format", "{{.State.Health.Status}}", containerName]);
    if (status === "healthy") return;
    if (status === "unhealthy") throw new Error("Container health check reports unhealthy");
    await delay(1000);
  }
  throw new Error("Container did not become healthy");
}

async function waitForStagehandInstall(containerName = name) {
  const deadline = Date.now() + 150_000;
  while (Date.now() < deadline) {
    const logs = docker(["logs", containerName]);
    if ((logs.match(/Stagehand extension installed and verified through localBrowser.connect\(\)/g) || []).length >=
      (containerName === name ? 2 : 1)) return;
    if (logs.includes("Could not install the Stagehand extension before timeout:")) {
      throw new Error(`Stagehand extension installer failed for ${containerName}: ${stagehandLogTail(logs)}`);
    }
    await delay(1000);
  }
  throw new Error(`Stagehand extension installer did not complete for ${containerName}: ${stagehandLogTail(docker(["logs", containerName]))}`);
}

function stagehandLogTail(logs) {
  return logs.split(/\r?\n/).filter((line) => /stagehand|remote-allow-origins|extension/i.test(line)).slice(-12).join("\n");
}

function verifyStagehandLifecycle(containerName, hostPort, chromeCdpPort) {
  const localVersion = JSON.parse(docker(["exec", containerName, "node", "-e",
    `fetch('http://127.0.0.1:${chromeCdpPort}/json/version').then((response) => response.json()).then((value) => process.stdout.write(JSON.stringify(value)))`]));
  docker(["cp", path.join(__dirname, "stagehand-lifecycle-smoke.mjs"), `${containerName}:/usr/local/bin/stagehand-lifecycle-smoke.mjs`]);
  const output = docker(["exec", containerName, "node", "/usr/local/bin/stagehand-lifecycle-smoke.mjs",
    `http://host.docker.internal:${hostPort}`, localVersion.webSocketDebuggerUrl]);
  assert.match(output, /external connect, concurrent-client rejection, disconnect, and reconnect passed/i);
}

async function verifyCdp(port, containerName = name) {
  const endpoint = `http://127.0.0.1:${port}`;
  let versionResponse;
  try {
    versionResponse = await waitFor(`${endpoint}/json/version`);
  } catch (error) {
    const logs = docker(["logs", containerName], { allowFailure: true });
    throw new Error(`${error.message}\nContainer ${containerName} logs:\n${logs || "(no container logs)"}`);
  }
  const version = await versionResponse.json();
  assert.match(version.Browser, /^Chrome\//, "CDP endpoint did not report Chrome");
  assert.match(version.webSocketDebuggerUrl, /^ws:\/\//);

  const socket = new WebSocket(version.webSocketDebuggerUrl);
  const result = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("CDP Browser.getVersion timed out")), 10_000);
    socket.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error("CDP WebSocket connection failed"));
    }, { once: true });
    socket.addEventListener("open", () => socket.send(JSON.stringify({ id: 1, method: "Browser.getVersion" })));
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id === 1) {
        clearTimeout(timer);
        resolve(message.result);
      }
    });
  });
  assert.match(result.product, /^Chrome\//);
  socket.close();
}

function reverseBits(value) {
  let reversed = 0;
  for (let bit = 0; bit < 8; bit += 1) reversed = (reversed << 1) | ((value >> bit) & 1);
  return reversed;
}

async function authenticateVnc(port, password) {
  const socket = net.createConnection({ host: "127.0.0.1", port });
  socket.setTimeout(10_000);
  await new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("error", reject);
  });
  const chunks = socket[Symbol.asyncIterator]();
  let buffered = Buffer.alloc(0);
  async function readExact(size) {
    while (buffered.length < size) {
      const next = await chunks.next();
      if (next.done) throw new Error("VNC server closed during authentication");
      buffered = Buffer.concat([buffered, next.value]);
    }
    const value = buffered.subarray(0, size);
    buffered = buffered.subarray(size);
    return value;
  }

  try {
    const version = await readExact(12);
    assert.match(version.toString("ascii"), /^RFB 003\.008\n$/);
    socket.write(version);
    const securityCount = (await readExact(1))[0];
    const securityTypes = await readExact(securityCount);
    if (!securityTypes.includes(2)) throw new Error("VNC server did not offer password authentication");
    socket.write(Buffer.from([2]));
    const challenge = await readExact(16);

    const passwordBytes = Buffer.alloc(8);
    Buffer.from(password, "ascii").copy(passwordBytes, 0, 0, 8);
    const key = Buffer.from([...passwordBytes].map(reverseBits));
    const tripleDesKey = Buffer.concat([key, key, key]);
    const cipher = crypto.createCipheriv("des-ede3", tripleDesKey, null);
    cipher.setAutoPadding(false);
    socket.write(Buffer.concat([cipher.update(challenge), cipher.final()]));
    return (await readExact(4)).readUInt32BE(0) === 0;
  } finally {
    socket.destroy();
  }
}

(async () => {
  try {
    docker(["run", "--detach", "--init", "--name", name, "--cap-add", "SYS_ADMIN",
      "--publish", "127.0.0.1::5901", "--publish", "127.0.0.1::5902",
      "--publish", "127.0.0.1::6081", "--publish", "127.0.0.1::6082",
      "--publish", "127.0.0.1::9222", "--publish", "127.0.0.1::9223",
      "--volume", `${dataDir}:/data`, image]);
    let cdpPorts = await Promise.all([mappedPort(9222), mappedPort(9223)]);
    const vncPorts = await Promise.all([mappedPort(5901), mappedPort(5902)]);
    const noVncPorts = await Promise.all([mappedPort(6081), mappedPort(6082)]);

    await Promise.all(cdpPorts.map((port) => verifyCdp(port)));
    await waitForStagehandInstall();
    verifyStagehandLifecycle(name, cdpPorts[0], 20099);
    verifyStagehandLifecycle(name, cdpPorts[1], 20100);
    assert.deepEqual(await Promise.all(vncPorts.map((port) => authenticateVnc(port, "Smoke!42"))), [true, true],
      "Configured VNC password did not authenticate to both browser desktops");
    assert.equal(await authenticateVnc(vncPorts[0], "Wrong!42"), false,
      "VNC accepted an incorrect password");
    for (const noVncPort of noVncPorts) {
      const noVnc = await waitFor(`http://127.0.0.1:${noVncPort}/vnc.html`);
      assert.match(await noVnc.text(), /noVNC/i);
    }
    assert.notEqual(
      docker(["exec", name, "sh", "-c", "stat -c %d /data/profiles/youtube"]),
      "",
      "The YouTube profile directory was not created",
    );
    assert.notEqual(
      docker(["exec", name, "sh", "-c", "stat -c %d /data/profiles/patreon"]),
      "",
      "The Patreon profile directory was not created",
    );
    assert.match(docker(["exec", name, "test", "-s", "/usr/share/stagehand/extension/manifest.json"]), /^$/,
      "The Stagehand extension archive was not extracted in the image");
    const chromeCommandLines = docker(["exec", name, "sh", "-c", "for p in /proc/[0-9]*/cmdline; do tr '\\0' ' ' < \"$p\" 2>/dev/null; done"]);
    assert.ok((chromeCommandLines.match(/--enable-unsafe-extension-debugging/g) || []).length >= 2,
      "Both Chrome instances must enable extension debugging for Stagehand");
    assert.ok((chromeCommandLines.match(/--remote-allow-origins=chrome-extension:\/\/ofckgpmjgdloahhmhomceohmbhnkccgo/g) || []).length >= 2,
      "Both Chrome instances must allow the Stagehand extension's local CDP origin");
    docker(["exec", name, "sh", "-c", "printf '%s' profile-survives-restart > /data/profiles/youtube/smoke-marker"]);
    await waitForHealthy();

    docker(["restart", name]);
    assert.equal(fs.readFileSync(path.join(dataDir, "smoke-marker"), "utf8"), marker,
      "The persistent /data mount was lost across restart");
    cdpPorts = await Promise.all([mappedPort(9222), mappedPort(9223)]);
    assert.equal(
      docker(["exec", name, "cat", "/data/profiles/youtube/smoke-marker"]),
      "profile-survives-restart",
      "The Chrome profile data was lost across container restart",
    );
    await Promise.all(cdpPorts.map((port) => verifyCdp(port)));

    docker(["stop", "--time", "40", name]);
    const logs = docker(["logs", name]);
    assert.match(logs, /Shutdown complete/, "The add-on did not finish its shutdown handler");

    fs.writeFileSync(path.join(singleDataDir, "options.json"), JSON.stringify({
      vnc_password: "Smoke!42",
      instances: [{
        name: "single", startup_url: "https://www.youtube.com/", display: 103,
        cdp_port: 9224, vnc_port: 5905, novnc_port: 6085, extra_args: [],
      }],
    }));
    docker(["run", "--detach", "--init", "--name", singleName, "--cap-add", "SYS_ADMIN",
      "--publish", "127.0.0.1::5905", "--publish", "127.0.0.1::6085", "--publish", "127.0.0.1::9224",
      "--volume", `${singleDataDir}:/data`, image]);
    const [singleCdpPort, singleNoVncPort] = await Promise.all([
      mappedPort(9224, singleName), mappedPort(6085, singleName),
    ]);
    const singleVncPort = await mappedPort(5905, singleName);
    await verifyCdp(singleCdpPort, singleName);
    await waitForStagehandInstall(singleName);
    verifyStagehandLifecycle(singleName, singleCdpPort, 20103);
    assert.equal(await authenticateVnc(singleVncPort, "Smoke!42"), true,
      "Configured VNC password did not authenticate to the single browser desktop");
    assert.match(await (await waitFor(`http://127.0.0.1:${singleNoVncPort}/vnc.html`)).text(), /noVNC/i);
    await waitForHealthy(singleName);
    docker(["stop", "--time", "40", singleName]);
    assert.match(docker(["logs", singleName]), /Shutdown complete/,
      "The single-instance add-on did not finish its shutdown handler");

    process.stdout.write("Container smoke checks passed (Stagehand extension install/archive/flag and connect/concurrency/disconnect/reconnect, two instances, one instance, CDP, noVNC, health, restart, persistent /data, shutdown).\n");
  } finally {
    docker(["rm", "--force", name], { allowFailure: true });
    docker(["rm", "--force", singleName], { allowFailure: true });
    removeSmokeDirectory(dataDir);
    removeSmokeDirectory(singleDataDir);
  }
})().catch((error) => {
  process.stderr.write(`${error.stack || error}\n`);
  process.exitCode = 1;
});
