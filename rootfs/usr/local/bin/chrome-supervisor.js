#!/usr/bin/env node
"use strict";

const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

function clearProvenStaleProfileLock(profileDirectory) {
  if (!profileDirectory) return false;
  const lockPath = path.join(profileDirectory, "SingletonLock");
  let target;
  try { target = fs.readlinkSync(lockPath); } catch { return false; }
  const match = target.match(/^(.+)-(\d+)$/);
  // Only remove a lock when this container can prove it belongs to a dead local PID.
  if (!match || match[1] !== os.hostname()) return false;
  try {
    process.kill(Number(match[2]), 0);
    return false;
  } catch (error) {
    if (error.code !== "ESRCH") return false;
  }
  try {
    fs.unlinkSync(lockPath);
    process.stdout.write("Removed a stale Chrome profile lock for a process confirmed stopped\n");
    return true;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return false;
  }
}

const separator = process.argv.indexOf("--");
if (separator < 0 || !process.argv[separator + 1]) {
  process.stderr.write("Usage: chrome-supervisor.js -- <chrome-executable> [arguments...]\n");
  process.exit(2);
}
const executable = process.argv[separator + 1];
const args = process.argv.slice(separator + 2);
const profileArgument = args.find((argument) => argument.startsWith("--user-data-dir="));
const profileDirectory = profileArgument?.slice("--user-data-dir=".length);
const initialDelay = Number(process.env.RESTART_DELAY_MS || 2000);
const maximumDelay = Number(process.env.MAX_RESTART_DELAY_MS || 30000);
let stopping = false;
let activeChild;
let pendingTimer;

function stopChild(signal) {
  if (!activeChild || activeChild.exitCode !== null || activeChild.signalCode !== null) return;
  try {
    if (process.env.CHROME_PROCESS_GROUP === "0") activeChild.kill(signal);
    else process.kill(-activeChild.pid, signal);
  } catch (error) {
    if (error.code !== "ESRCH") process.stderr.write(`Could not signal Chrome process group: ${error.message}\n`);
  }
}

function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  clearTimeout(pendingTimer);
  stopChild(signal);
  if (activeChild && activeChild.exitCode === null && activeChild.signalCode === null) {
    const forceKill = setTimeout(() => stopChild("SIGKILL"), 25000);
    forceKill.unref();
  }
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

let delay = initialDelay;
async function run() {
  while (!stopping) {
    const startedAt = Date.now();
    clearProvenStaleProfileLock(profileDirectory);
    process.stdout.write("Launching managed Chrome instance\n");
    const child = spawn(executable, args, {
      env: process.env, stdio: "inherit", detached: process.env.CHROME_PROCESS_GROUP !== "0",
    });
    activeChild = child;
    const result = await new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", (code, signal) => resolve({ code, signal }));
    }).catch((error) => {
      process.stderr.write(`Could not launch Chrome: ${error.message}\n`);
      return { code: 127, signal: null };
    });
    activeChild = undefined;
    if (stopping) break;
    const uptime = Date.now() - startedAt;
    if (uptime >= 60000) delay = initialDelay;
    process.stderr.write(`Chrome exited (${result.signal || result.code}); restarting in ${delay}ms\n`);
    await new Promise((resolve) => {
      pendingTimer = setTimeout(resolve, delay);
    });
    pendingTimer = undefined;
    delay = Math.min(Math.max(initialDelay, delay * 2), maximumDelay);
  }
}

run().catch((error) => {
  process.stderr.write(`Chrome supervisor failed: ${error.stack || error}\n`);
  process.exitCode = 1;
});

module.exports = { clearProvenStaleProfileLock };
