#!/usr/bin/env node
"use strict";

const fs = require("node:fs");

const defaults = [
  { name: "youtube", startup_url: "https://www.youtube.com/", display: 99, cdp_port: 9222, vnc_port: 5901, novnc_port: 6081, extra_args: [] },
  { name: "patreon", startup_url: "https://www.patreon.com/", display: 100, cdp_port: 9223, vnc_port: 5902, novnc_port: 6082, extra_args: [] },
];

const managedFlags = [
  /^--enable-unsafe-extension-debugging(?:=|$)/i,
  /^--remote-allow-origins(?:=|$)/i,
  /^--(?:user-data-dir|profile-directory|remote-debugging-(?:address|port|pipe)|display)(?:=|$)/i,
  /^--(?:no-sandbox|disable-web-security|disable-site-isolation-trials|disable-features|ignore-certificate-errors(?:-spki-list)?|allow-insecure-localhost|allow-running-insecure-content|disable-extensions)(?:=|$)/i,
  /^--(?:kiosk|incognito|app(?:-|=|$)|start-fullscreen|no-startup-window|headless)(?:=|$)/i,
];

function validateOptions(options) {
  if (!options || typeof options !== "object" || Array.isArray(options)) throw new Error("Options must be an object");
  if (typeof options.vnc_password !== "string" || !/^[!-~]{8}$/.test(options.vnc_password)) {
    throw new Error("The VNC password must contain exactly 8 printable ASCII characters");
  }
  const instances = options.instances === undefined ? defaults : options.instances;
  if (!Array.isArray(instances) || instances.length < 1 || instances.length > 5) {
    throw new Error("Configure between one and five browser instances");
  }
  const names = new Set();
  const displays = new Set();
  const ports = new Set();
  const validated = instances.map((instance, index) => {
    if (!instance || typeof instance !== "object" || Array.isArray(instance)) throw new Error(`Instance ${index + 1} must be an object`);
    const { name, startup_url: startupUrl, display, cdp_port: cdpPort, vnc_port: vncPort, novnc_port: novncPort } = instance;
    if (typeof name !== "string" || !/^[a-z0-9][a-z0-9_-]{0,31}$/.test(name)) throw new Error(`Instance ${index + 1} has an invalid name`);
    if (names.has(name)) throw new Error(`Duplicate instance name: ${name}`);
    names.add(name);
    if (typeof startupUrl !== "string") throw new Error(`${name} requires a startup URL`);
    let parsedUrl;
    try { parsedUrl = new URL(startupUrl); } catch { throw new Error(`${name} has an invalid startup URL`); }
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error(`${name} startup URL must use HTTP or HTTPS`);
    if (!Number.isInteger(display) || display < 1 || display > 199) throw new Error(`${name} display must be an integer from 1 through 199`);
    if (displays.has(display)) throw new Error(`Duplicate display: ${display}`);
    displays.add(display);
    for (const [label, port, minimum] of [["CDP", cdpPort, 9222], ["VNC", vncPort, 5901], ["noVNC", novncPort, 6081]]) {
      if (!Number.isInteger(port) || port < minimum || port > minimum + 4) {
        throw new Error(`${name} ${label} port must use one of the five predeclared ports ${minimum} through ${minimum + 4}`);
      }
      if (ports.has(port)) throw new Error(`Duplicate port: ${port}`);
      ports.add(port);
    }
    const extraArgs = instance.extra_args === undefined ? [] : instance.extra_args;
    if (!Array.isArray(extraArgs) || extraArgs.some((arg) => typeof arg !== "string" || !/^--[a-z0-9][a-z0-9-]*(?:=[^\s]*)?$/i.test(arg))) {
      throw new Error(`${name} extra_args must be a list of Chrome flag tokens`);
    }
    for (const argument of extraArgs) {
      if (managedFlags.some((pattern) => pattern.test(argument))) throw new Error(`${name} uses a managed or unsafe Chrome flag: ${argument.split("=", 1)[0]}`);
    }
    return { name, startup_url: parsedUrl.href, display, cdp_port: cdpPort, vnc_port: vncPort, novnc_port: novncPort, extra_args: extraArgs };
  });
  return validated;
}

if (require.main === module) {
  try {
    const options = JSON.parse(fs.readFileSync(process.argv[2] || "/data/options.json", "utf8"));
    process.stdout.write(`${JSON.stringify(validateOptions(options))}\n`);
  } catch (error) {
    process.stderr.write(`Invalid add-on options: ${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { defaults, validateOptions };
