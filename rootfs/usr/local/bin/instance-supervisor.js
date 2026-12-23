#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { createCdpProxy } = require("./cdp-proxy");

const instance = JSON.parse(process.argv[2] || "null");
const passwordFile = process.argv[3] || "/run/persistent-chrome/vnc.pass";
if (!instance || !instance.name) throw new Error("An instance configuration is required");
const display = `:${instance.display}`;
const chromeCdpPort = 20000 + instance.display;
const runtimeDirectory = `/run/persistent-chrome/${instance.name}`;
const profileDirectory = `/data/profiles/${instance.name}`;
const xauthority = path.join(runtimeDirectory, "Xauthority");
const children = new Map();
let chromeSupervisor;
let stopping = false;
let proxy;

function log(message) { process.stdout.write(`[${instance.name}] ${message}\n`); }

function startProcess(label, executable, args, env = process.env) {
  const child = spawn(executable, args, { env, stdio: "ignore" });
  children.set(label, child);
  child.once("exit", (code, signal) => {
    if (!stopping) {
      process.stderr.write(`[${instance.name}] ${label} exited (${signal || code})\n`);
      process.exitCode = 1;
      shutdown("SIGTERM");
    }
  });
  return child;
}

async function waitForDisplay(env) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const check = spawn("xdpyinfo", ["-display", display], { env, stdio: "ignore" });
    const [code] = await once(check, "exit");
    if (code === 0) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Xvfb did not become ready on ${display}`);
}

function shutdown(signal = "SIGTERM") {
  if (stopping) return;
  stopping = true;
  if (chromeSupervisor && chromeSupervisor.exitCode === null) chromeSupervisor.kill(signal);
  if (proxy) proxy.close();
  for (const label of ["noVNC", "VNC", "window manager", "Xvfb"]) {
    const child = children.get(label);
    if (child && child.exitCode === null) child.kill(signal);
  }
  setTimeout(() => {
    for (const child of [chromeSupervisor, ...children.values()]) {
      if (child && child.exitCode === null) child.kill("SIGKILL");
    }
  }, 26000).unref();
}

process.on("SIGTERM", () => shutdown());
process.on("SIGINT", () => shutdown("SIGINT"));

async function main() {
  fs.mkdirSync(runtimeDirectory, { recursive: true, mode: 0o700 });
  fs.mkdirSync(profileDirectory, { recursive: true, mode: 0o700 });
  fs.chmodSync(profileDirectory, 0o700);
  fs.writeFileSync(xauthority, "", { mode: 0o600 });
  const cookie = spawn("mcookie", [], { stdio: ["ignore", "pipe", "inherit"] });
  let cookieValue = "";
  cookie.stdout.setEncoding("utf8");
  cookie.stdout.on("data", (chunk) => { cookieValue += chunk; });
  const [cookieCode] = await once(cookie, "exit");
  if (cookieCode !== 0 || !cookieValue.trim()) throw new Error("Could not create X display authentication");
  const xauth = spawn("xauth", ["-f", xauthority, "add", display, "MIT-MAGIC-COOKIE-1", cookieValue.trim()], { stdio: "ignore" });
  const [xauthCode] = await once(xauth, "exit");
  if (xauthCode !== 0) throw new Error("Could not configure X display authentication");

  const env = { ...process.env, HOME: "/home/chrome", DISPLAY: display, XAUTHORITY: xauthority };
  log(`Starting Xvfb on ${display}`);
  startProcess("Xvfb", "Xvfb", [display, "-screen", "0", "1280x800x24", "-nolisten", "tcp", "-auth", xauthority], env);
  await waitForDisplay(env);
  startProcess("window manager", "openbox", ["--sm-disable"], env);
  startProcess("VNC", "x11vnc", ["-display", display, "-auth", xauthority, "-rfbauth", passwordFile,
    "-rfbport", String(instance.vnc_port), "-listen", "0.0.0.0", "-forever", "-shared", "-noxdamage", "-quiet"], env);
  startProcess("noVNC", "websockify", ["--web=/usr/share/novnc", String(instance.novnc_port), `127.0.0.1:${instance.vnc_port}`], env);
  proxy = createCdpProxy({ upstreamPort: chromeCdpPort, listenHost: "0.0.0.0", listenPort: instance.cdp_port });
  proxy.on("error", (error) => { process.stderr.write(`[${instance.name}] CDP proxy failed: ${error.message}\n`); shutdown(); });
  await new Promise((resolve, reject) => {
    proxy.once("listening", resolve);
    proxy.once("error", reject);
  });

  const chromeArgs = [
    `--user-data-dir=${profileDirectory}`,
    "--remote-debugging-address=127.0.0.1",
    `--remote-debugging-port=${chromeCdpPort}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-dev-shm-usage",
    "--enable-unsafe-extension-debugging",
    "--remote-allow-origins=chrome-extension://ofckgpmjgdloahhmhomceohmbhnkccgo",
    "--window-size=1280,800",
    ...instance.extra_args,
    instance.startup_url,
  ];
  log("Starting Chrome with the persistent instance profile");
  const extensionReadyFile = path.join(runtimeDirectory, "stagehand-extension-ready");
  fs.rmSync(extensionReadyFile, { force: true });
  chromeSupervisor = spawn("node", ["/usr/local/bin/chrome-supervisor.js", "--", "/opt/google/chrome/google-chrome", ...chromeArgs], {
    env, stdio: "inherit",
  });
  const extensionInstall = spawn("node", ["/usr/local/bin/stagehand-extension-install.mjs", `http://127.0.0.1:${chromeCdpPort}`, extensionReadyFile], {
    env, stdio: "inherit",
  });
  children.set("Stagehand extension installer", extensionInstall);
  extensionInstall.once("exit", (code) => {
    children.delete("Stagehand extension installer");
    if (code !== 0 && !stopping) {
      process.stderr.write(`[${instance.name}] Stagehand extension installation failed (${code})\n`);
      process.exitCode = 1;
      shutdown();
    }
  });
  chromeSupervisor.once("exit", (code, signal) => {
    if (!stopping) {
      process.stderr.write(`[${instance.name}] Chrome supervisor exited (${signal || code})\n`);
      process.exitCode = 1;
      shutdown();
    }
  });
  await once(chromeSupervisor, "exit");
  if (!stopping) process.exitCode = 1;
}

main().catch((error) => {
  process.stderr.write(`[${instance.name}] ERROR: ${error.message}\n`);
  process.exitCode = 1;
  shutdown();
});
