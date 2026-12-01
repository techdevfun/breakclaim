import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(import.meta.url), "..", "..");
const CLI = join(ROOT, "dist", "cli.js");

function run(args, cwd) {
  return spawnSync(process.execPath, [CLI, ...args], {
    cwd,
    encoding: "utf8",
  });
}

function scratch() {
  return mkdtempSync(join(tmpdir(), "breakclaim-e2e-"));
}

test("e2e: init scaffolds breakclaim.json + sample claim; second init refuses", () => {
  const dir = scratch();
  const r = run(["init", dir], ROOT);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(dir, "breakclaim.json")));
  assert.ok(existsSync(join(dir, "claims", "anthropic-2026-11-30.json")));
  const again = run(["init", dir], ROOT);
  assert.equal(again.status, 2);
  assert.match(again.stderr, /already exists/);
});

test("e2e: evaluate anthropic claim exits 1 with MONITOR + HNDL-EXPOSED", () => {
  const r = run(
    [
      "evaluate",
      "claims/anthropic-2026-11-30.json",
      "--inventory",
      "examples/inventory.json",
    ],
    ROOT,
  );
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /MONITOR/);
  assert.match(r.stdout, /HNDL-EXPOSED/);
  assert.match(r.stdout, /Overall: HNDL-EXPOSED/);
  assert.match(r.stdout, /not practical/);
});

test("e2e: evaluate --json parses and reports the same overall verdict", () => {
  const r = run(
    [
      "evaluate",
      "claims/anthropic-2026-11-30.json",
      "--inventory",
      "examples/inventory.json",
      "--json",
    ],
    ROOT,
  );
  assert.equal(r.status, 1);
  const report = JSON.parse(r.stdout);
  assert.equal(report.overall, "HNDL-EXPOSED");
  assert.equal(report.claimId, "anthropic-2026-11-30");
  assert.equal(report.results.length, 3);
});

test("e2e: check in an init dir exits 1 with one line", () => {
  const dir = scratch();
  run(["init", dir], ROOT);
  const r = run(["check"], dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /^breakclaim check: HNDL-EXPOSED/);
  assert.equal(r.stdout.trim().split("\n").length, 1);
});

test("e2e: rank-2 synthetic claim splits ML-KEM-512 AT-RISK vs ML-KEM-768 NOT-REACHED", () => {
  const r = run(
    [
      "evaluate",
      "claims/synthetic-mlkem512-rank2.json",
      "--inventory",
      "examples/inventory-full.json",
    ],
    ROOT,
  );
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /tls-legacy\s+ML-KEM-512\s+AT-RISK/);
  assert.match(r.stdout, /tls-main\s+ML-KEM-768\s+NOT-REACHED/);
});

test("e2e: peer-reviewed RSA-1024 claim yields ROTATE-NOW for RSA-1024 only", () => {
  const r = run(
    [
      "evaluate",
      "claims/synthetic-rsa1024-classical.json",
      "--inventory",
      "examples/inventory-full.json",
    ],
    ROOT,
  );
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /vpn-old\s+RSA-1024\s+ROTATE-NOW/);
  assert.match(r.stdout, /code-signing\s+RSA-2048\s+NOT-REACHED/);
});

test("e2e: diff detects a new claim as a regression and the same claim as clean", () => {
  const dir = scratch();
  run(["init", dir], ROOT);
  const basePath = join(dir, "baseline.json");
  const base = run(
    [
      "evaluate",
      join(ROOT, "claims", "synthetic-title-only-lattice.json"),
      "--inventory",
      join(ROOT, "examples", "inventory.json"),
      "--json",
    ],
    dir,
  );
  assert.equal(base.status, 1);
  writeFileSync(basePath, base.stdout);
  // Same claim again: no regression.
  const same = run(["diff", "--baseline", basePath], dir);
  assert.equal(same.status, 1, same.stdout + same.stderr);
  // The default claim in this dir is the anthropic one, which differs
  // from the title-only baseline: claim-changed regression, exit 1.
  assert.match(same.stdout, /claim-changed/);
  // A baseline of the current claim is clean.
  const cur = run(
    [
      "evaluate",
      "claims/anthropic-2026-11-30.json",
      "--inventory",
      "breakclaim.json",
      "--json",
    ],
    dir,
  );
  writeFileSync(basePath, cur.stdout);
  const clean = run(["diff", "--baseline", basePath], dir);
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  assert.match(clean.stdout, /No regression/);
});

test("e2e: explain topics print the locked facts", () => {
  const mosca = run(["explain", "mosca"], ROOT);
  assert.equal(mosca.status, 0);
  assert.match(mosca.stdout, /X \+ Y > Z/);
  const mlkem = run(["explain", "mlkem"], ROOT);
  assert.match(mlkem.stdout, /ML-KEM-768\s+k=3/);
  assert.match(mlkem.stdout, /q=3329/);
  const cirg = run(["explain", "cirg"], ROOT);
  assert.match(cirg.stdout, /2\^1000/);
  const bad = run(["explain", "nope"], ROOT);
  assert.equal(bad.status, 2);
});

test("e2e: bad claim file exits 2 with a named field", () => {
  const dir = scratch();
  const badPath = join(dir, "bad.json");
  writeFileSync(badPath, JSON.stringify({ id: "x" }));
  const r = run(
    [
      "evaluate",
      badPath,
      "--inventory",
      join(ROOT, "examples", "inventory.json"),
    ],
    ROOT,
  );
  assert.equal(r.status, 2);
  assert.match(r.stderr, /field "title"/);
});

test("e2e: --help and --version work", () => {
  assert.equal(run(["--help"], ROOT).status, 0);
  const v = run(["--version"], ROOT);
  assert.equal(v.status, 0);
  assert.match(v.stdout, /breakclaim 0\.1\.0/);
});

test("e2e: the worked README example runs verbatim", () => {
  // README "Quick start", run literally: init from the repo root, then
  // evaluate from inside the scaffold with the relative CLI path.
  const dir = join(ROOT, "my-crypto-e2e-tmp");
  try {
    const init = run(["init", "my-crypto-e2e-tmp"], ROOT);
    assert.equal(init.status, 0, init.stderr);
    const out = run(
      [
        "evaluate",
        "claims/anthropic-2026-11-30.json",
        "--inventory",
        "breakclaim.json",
      ],
      dir,
    );
    // The README path is ../dist/cli.js; spawn it exactly that way.
    const verbatim = spawnSync(
      process.execPath,
      [
        "../dist/cli.js",
        "evaluate",
        "claims/anthropic-2026-11-30.json",
        "--inventory",
        "breakclaim.json",
      ],
      { cwd: dir, encoding: "utf8" },
    );
    assert.equal(verbatim.status, 1);
    assert.match(verbatim.stdout, /Overall: HNDL-EXPOSED/);
    assert.match(out.stdout, /Overall: HNDL-EXPOSED/);
  } finally {
    execFileSync("rm", ["-rf", dir]);
  }
});
