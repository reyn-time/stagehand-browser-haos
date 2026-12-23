const assert = require("node:assert/strict");
const test = require("node:test");
const { validateOptions } = require("../rootfs/usr/local/bin/instance-config");

const defaults = [
  { name: "youtube", startup_url: "https://www.youtube.com/", display: 99, cdp_port: 9222, vnc_port: 5901, novnc_port: 6081, extra_args: [] },
  { name: "patreon", startup_url: "https://www.patreon.com/", display: 100, cdp_port: 9223, vnc_port: 5902, novnc_port: 6082, extra_args: [] },
];

function options(instances = defaults) {
  return { vnc_password: "Smoke!42", instances };
}

test("validates and preserves the default independent browser instances", () => {
  assert.deepEqual(validateOptions(options()), defaults);
});

test("accepts one configured browser instance", () => {
  assert.deepEqual(validateOptions(options([defaults[0]])), [defaults[0]]);
});

test("rejects duplicate names, displays, and ports before startup", () => {
  for (const change of [
    (items) => { items[1].name = items[0].name; },
    (items) => { items[1].display = items[0].display; },
    (items) => { items[1].cdp_port = items[0].cdp_port; },
  ]) {
    const invalid = structuredClone(defaults);
    change(invalid);
    assert.throws(() => validateOptions(options(invalid)), /duplicate/i);
  }
});

test("rejects invalid names, URLs, ports, instance counts, and managed or unsafe Chrome flags", () => {
  const invalid = [
    (i) => { i[0].name = "../youtube"; },
    (i) => { i[0].startup_url = "file:///etc/passwd"; },
    (i) => { i[0].cdp_port = 9222.5; },
    (i) => { i[0].cdp_port = 18888; },
    (i) => { i[0].extra_args = ["--user-data-dir=/tmp/other"]; },
    (i) => { i[0].extra_args = ["--no-sandbox"]; },
    (i) => { i[0].extra_args = ["--enable-unsafe-extension-debugging"]; },
    (i) => { i[0].extra_args = ["--remote-allow-origins=*"]; },
    (i) => { i[0].extra_args = ["--kiosk"]; },
  ];
  for (const mutate of invalid) {
    const instances = structuredClone(defaults);
    mutate(instances);
    assert.throws(() => validateOptions(options(instances)));
  }
  assert.throws(() => validateOptions(options(Array.from({ length: 6 }, (_, n) => ({
    ...defaults[0], name: `browser${n}`, display: 99 + n, cdp_port: 9222 + n,
    vnc_port: 5901 + n, novnc_port: 6081 + n,
  })))), /five/i);
});
