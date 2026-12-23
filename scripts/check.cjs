"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const testFiles = fs.readdirSync(path.join(root, "tests"))
  .filter((file) => file.endsWith(".test.cjs"))
  .map((file) => path.join(root, "tests", file));
const syntaxFiles = [
  ...fs.readdirSync(path.join(root, "rootfs", "usr", "local", "bin"))
    .filter((file) => file.endsWith(".js") || file.endsWith(".mjs"))
    .map((file) => path.join(root, "rootfs", "usr", "local", "bin", file)),
  ...fs.readdirSync(path.join(root, "tests"))
    .filter((file) => file.endsWith(".cjs") || file.endsWith(".mjs"))
    .map((file) => path.join(root, "tests", file)),
];

function run(args) {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (testFiles.length === 0) throw new Error("No Node test files were found under tests/");
run(["--test", ...testFiles]);
for (const file of syntaxFiles) run(["--check", file]);
process.stdout.write("Node tests and JavaScript syntax checks passed. Shell syntax checks run in Linux CI.\n");
