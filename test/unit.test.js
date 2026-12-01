import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { FIPS_203_TABLE, SCHEMES } from "../dist/types.js";
import { parseClaim, parseInventory, InputError } from "../dist/validate.js";
import { evaluateClaim, exitCodeFor } from "../dist/verdict.js";
import { explainText } from "../dist/explain.js";
import { diffAgainstBaseline } from "../dist/diff.js";

const ROOT = join(fileURLToPath(import.meta.url), "..", "..");

function loadJson(rel) {
  return JSON.parse(readFileSync(join(ROOT, rel), "utf8"));
}

function claim(overrides) {
  return {
    id: "test-claim",
    title: "Test claim",
    status: "published",
    family: "module-lattice",
    quantum: true,
    rankBound: null,
    degreeBound: null,
    keySizeBound: null,
    source: "test",
    sourceDate: "2026-12-01",
    readDate: "2026-12-01",
    confidence: "unverified",
    ...overrides,
  };
}

function inventory(assets, yearsToCrqc = 15) {
  return { version: 1, yearsToCrqc, assets };
}

function asset(id, scheme, use, shelf, migration) {
  return { id, scheme, use, shelfLifeYears: shelf, migrationYears: migration };
}

function verdictOf(report, assetId) {
  return report.results.find((r) => r.assetId === assetId).verdict;
}

// --- Locked reference data (R2) ---

test("FIPS 203 table: k, n, q locked per parameter set", () => {
  assert.deepEqual(
    FIPS_203_TABLE.map((r) => [r.set, r.k, r.n, r.q, r.category]),
    [
      ["ML-KEM-512", 2, 256, 3329, 1],
      ["ML-KEM-768", 3, 256, 3329, 3],
      ["ML-KEM-1024", 4, 256, 3329, 5],
    ],
  );
});

test("scheme table: ML-KEM-768 is the NIST recommended default", () => {
  assert.match(SCHEMES["ML-KEM-768"].standard, /recommended default/);
  assert.equal(SCHEMES["ML-KEM-768"].rank, 3);
  assert.equal(SCHEMES["ML-KEM-768"].degree, 256);
  assert.equal(SCHEMES["ML-DSA-44"].rank, 4);
  assert.equal(SCHEMES["RSA-2048"].family, "factoring");
  assert.equal(SCHEMES["X25519"].family, "elliptic-curve");
});

// --- Launch claim: Anthropic 2026-11-30 ---

test("anthropic fixture: bounds are null, asymptotic text recorded, never invented", () => {
  const c = loadJson("claims/anthropic-2026-11-30.json");
  const parsed = parseClaim(c);
  assert.equal(parsed.rankBound, null);
  assert.equal(parsed.degreeBound, null);
  assert.match(parsed.rankBoundText, /polylogarithmic/);
  assert.equal(parsed.status, "published");
  assert.equal(parsed.confidence, "unverified");
  assert.equal(parsed.readDate, "2026-12-01");
});

test("anthropic claim vs init inventory: ML-KEM-768 MONITOR, RSA/X25519 UNAFFECTED, VPN HNDL-EXPOSED", () => {
  const c = parseClaim(loadJson("claims/anthropic-2026-11-30.json"));
  const inv = parseInventory(loadJson("examples/inventory.json"));
  const report = evaluateClaim(c, inv);
  assert.equal(verdictOf(report, "tls-main"), "MONITOR");
  assert.equal(verdictOf(report, "code-signing"), "UNAFFECTED");
  assert.equal(verdictOf(report, "vpn-gateway"), "HNDL-EXPOSED");
  assert.equal(report.overall, "HNDL-EXPOSED");
  assert.equal(exitCodeFor(report), 1);
  const tls = report.results.find((r) => r.assetId === "tls-main");
  assert.match(tls.reason, /INSUFFICIENT-EVIDENCE/);
  assert.match(tls.reason, /not practical/);
});

// --- Verdict matrix: rank-2 synthetic claim (R2) ---

test("rank-2 claim: ML-KEM-512 AT-RISK, ML-KEM-768 NOT-REACHED (margin k=1)", () => {
  const c = parseClaim(loadJson("claims/synthetic-mlkem512-rank2.json"));
  const inv = inventory([
    asset("k512", "ML-KEM-512", "key-exchange", 1, 1),
    asset("k768", "ML-KEM-768", "key-exchange", 1, 1),
    asset("rsa", "RSA-2048", "signature", 1, 1),
  ]);
  const report = evaluateClaim(c, inv);
  assert.equal(verdictOf(report, "k512"), "AT-RISK");
  assert.equal(verdictOf(report, "k768"), "NOT-REACHED");
  assert.equal(verdictOf(report, "rsa"), "UNAFFECTED");
  const k512 = report.results.find((r) => r.assetId === "k512");
  assert.match(k512.reason, /CONDITIONAL on the claim verifying/);
  const k768 = report.results.find((r) => r.assetId === "k768");
  assert.match(k768.reason, /margin rank \+1/);
});

// --- Verdict matrix: factoring ---

test("peer-reviewed classical RSA-1024 claim: RSA-1024 ROTATE-NOW, RSA-2048 NOT-REACHED", () => {
  const c = parseClaim(loadJson("claims/synthetic-rsa1024-classical.json"));
  const inv = inventory([
    asset("r1024", "RSA-1024", "key-exchange", 1, 1),
    asset("r2048", "RSA-2048", "key-exchange", 1, 1),
  ]);
  const report = evaluateClaim(c, inv);
  assert.equal(verdictOf(report, "r1024"), "ROTATE-NOW");
  assert.equal(verdictOf(report, "r2048"), "NOT-REACHED");
  assert.equal(report.overall, "ROTATE-NOW");
  assert.equal(exitCodeFor(report), 1);
});

test("same RSA claim as preprint: AT-RISK, never ROTATE-NOW", () => {
  const c = claim({
    id: "rsa-preprint",
    family: "factoring",
    quantum: false,
    status: "preprint",
    keySizeBound: 1024,
  });
  const inv = inventory([asset("r1024", "RSA-1024", "key-exchange", 1, 1)]);
  assert.equal(verdictOf(evaluateClaim(c, inv), "r1024"), "AT-RISK");
});

test("title-only lattice claim: MONITOR ceiling for lattice assets", () => {
  const c = parseClaim(loadJson("claims/synthetic-title-only-lattice.json"));
  const inv = inventory([
    asset("k768", "ML-KEM-768", "key-exchange", 1, 1),
    asset("rsa", "RSA-2048", "signature", 1, 1),
  ]);
  const report = evaluateClaim(c, inv);
  assert.equal(verdictOf(report, "k768"), "MONITOR");
  assert.equal(verdictOf(report, "rsa"), "UNAFFECTED");
});

// --- Grover carve-out ---

test("Grover AES-128: symmetric assets UNAFFECTED with the halve note", () => {
  const c = parseClaim(loadJson("claims/synthetic-grover-aes128.json"));
  const inv = inventory([
    asset("a128", "AES-128", "key-exchange", 1, 1),
    asset("a256", "AES-256", "key-exchange", 1, 1),
  ]);
  const report = evaluateClaim(c, inv);
  assert.equal(verdictOf(report, "a128"), "UNAFFECTED");
  assert.equal(verdictOf(report, "a256"), "UNAFFECTED");
  assert.equal(report.overall, "UNAFFECTED");
  assert.equal(exitCodeFor(report), 0);
  const a128 = report.results.find((r) => r.assetId === "a128");
  assert.match(a128.reason, /halves effective/);
});

// --- Mosca ---

test("Mosca: X+Y=Z exactly is not exposed; Z+1 is", () => {
  const c = claim({ family: "factoring", keySizeBound: 512 });
  const inv = inventory([
    asset("edge", "RSA-2048", "key-exchange", 10, 5),
    asset("over", "RSA-2048", "key-exchange", 11, 5),
  ]);
  const report = evaluateClaim(c, inv);
  assert.equal(verdictOf(report, "edge"), "NOT-REACHED");
  assert.equal(verdictOf(report, "over"), "HNDL-EXPOSED");
});

test("Mosca: signature assets are prospective only, never HNDL-EXPOSED", () => {
  const c = claim({ family: "factoring", keySizeBound: 512 });
  const inv = inventory([asset("sig", "RSA-2048", "signature", 20, 10)]);
  const report = evaluateClaim(c, inv);
  assert.equal(verdictOf(report, "sig"), "NOT-REACHED");
  assert.match(report.results[0].reason, /prospective only/);
});

test("Mosca: custom Z from the inventory overrides the 15-year default", () => {
  const c = parseClaim(loadJson("claims/anthropic-2026-11-30.json"));
  const inv = inventory([asset("vpn", "X25519", "key-exchange", 12, 4)], 20);
  const report = evaluateClaim(c, inv);
  assert.equal(verdictOf(report, "vpn"), "UNAFFECTED");
  assert.equal(report.yearsToCrqc, 20);
  assert.equal(exitCodeFor(report), 0);
});

// --- Validation ---

test("validation: unknown scheme rejected with the scheme name", () => {
  assert.throws(
    () =>
      parseInventory({
        version: 1,
        assets: [asset("x", "KYBER-999", "key-exchange", 1, 1)],
      }),
    (e) => e instanceof InputError && /unknown scheme/.test(e.message),
  );
});

test("validation: claim missing a required field rejected", () => {
  const bad = claim({});
  delete bad.title;
  assert.throws(() => parseClaim(bad), InputError);
});

test("validation: duplicate asset id rejected", () => {
  assert.throws(
    () =>
      parseInventory({
        version: 1,
        assets: [
          asset("dup", "RSA-2048", "key-exchange", 1, 1),
          asset("dup", "RSA-2048", "key-exchange", 1, 1),
        ],
      }),
    /duplicate asset id/,
  );
});

test("validation: bad claim status rejected", () => {
  assert.throws(() => parseClaim(claim({ status: "rumour" })), /status/);
});

// --- Diff ---

test("diff: worsened verdict, new claim, and status advance are regressions", () => {
  const base = evaluateClaim(
    claim({ id: "c1", status: "title-only", family: "module-lattice" }),
    inventory([asset("k768", "ML-KEM-768", "key-exchange", 1, 1)]),
  );
  const worse = evaluateClaim(
    claim({
      id: "c1",
      status: "preprint",
      family: "module-lattice",
      rankBound: 3,
      degreeBound: 256,
    }),
    inventory([asset("k768", "ML-KEM-768", "key-exchange", 1, 1)]),
  );
  const d = diffAgainstBaseline(base, worse);
  assert.equal(d.regression, true);
  assert.ok(d.findings.some((f) => f.kind === "verdict-worse"));
  assert.ok(d.findings.some((f) => f.kind === "claim-status-advanced"));
});

test("diff: identical evaluation is not a regression", () => {
  const c = parseClaim(loadJson("claims/anthropic-2026-11-30.json"));
  const inv = parseInventory(loadJson("examples/inventory.json"));
  const report = evaluateClaim(c, inv);
  const d = diffAgainstBaseline(report, evaluateClaim(c, inv));
  assert.equal(d.regression, false);
  assert.equal(d.findings.length, 0);
});

test("diff: a new claim id is a regression", () => {
  const inv = parseInventory(loadJson("examples/inventory.json"));
  const base = evaluateClaim(
    parseClaim(loadJson("claims/synthetic-title-only-lattice.json")),
    inv,
  );
  const cur = evaluateClaim(
    parseClaim(loadJson("claims/anthropic-2026-11-30.json")),
    inv,
  );
  const d = diffAgainstBaseline(base, cur);
  assert.equal(d.regression, true);
  assert.ok(d.findings.some((f) => f.kind === "claim-changed"));
});

// --- Explain ---

test("explain: all five topics render with sources and dates", () => {
  assert.match(explainText("mosca"), /X \+ Y > Z/);
  assert.match(explainText("mosca"), /Global Risk Institute 2025/);
  assert.match(explainText("mlkem"), /ML-KEM-768/);
  assert.match(explainText("mlkem"), /3329/);
  assert.match(explainText("cnsa"), /31\/12\/2031/);
  assert.match(explainText("cirg"), /2\^1000/);
  assert.match(explainText("claim"), /ROTATE-NOW/);
  assert.match(explainText(), /Topics: claim, mosca, mlkem, cnsa, cirg/);
  assert.throws(() => explainText("nope"), /unknown topic/);
});
