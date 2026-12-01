#!/usr/bin/env node
/**
 * breakclaim: does this crypto-break claim reach your parameters?
 *
 * A headline that says "lattice is broken" is not a rotation order.
 * Evaluate the claim against the crypto you actually run, get a
 * verdict per asset, and gate your CI on it. 100% local: evaluate,
 * check, and diff never touch the network.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { diffAgainstBaseline, loadBaseline, renderDiff } from "./diff.js";
import { EXPLAIN_TOPICS, explainText } from "./explain.js";
import { renderCheckLine, renderTable } from "./report.js";
import { TOOL_VERSION } from "./types.js";
import type { EvaluationReport } from "./types.js";
import { InputError, loadClaim, loadInventory } from "./validate.js";
import { evaluateClaim, exitCodeFor } from "./verdict.js";

const HELP = `breakclaim ${TOOL_VERSION} - does this crypto-break claim reach your parameters?

Evaluates a break claim against the crypto you actually run. It does
not read papers for you and it never rotates anything: it turns a claim
into a verdict per asset, so a headline cannot rotate you by itself.

Usage:
  breakclaim init [dir]             Scaffold breakclaim.json + claims/ sample
  breakclaim evaluate <claim.json> --inventory <file>
                                    Verdict per asset + overall (exit 0/1/2)
  breakclaim check                  One-line CI gate from breakclaim.json
  breakclaim diff --baseline <file> Regression vs a saved evaluate report
  breakclaim explain [topic]        claim, mosca, mlkem, cnsa, cirg (or all)

Options:
  --json             evaluate/check/diff: print the machine-readable report
  --inventory <file> evaluate: inventory file (breakclaim.json also works)

Exit codes: 0 = clean (all UNAFFECTED/NOT-REACHED), 1 = action needed
(MONITOR/AT-RISK/HNDL-EXPOSED/ROTATE-NOW) or regression, 2 = input error.

Install from source (npm publish pending owner decision):
  git clone https://github.com/techdevfun/breakclaim.git
  cd breakclaim && npm install && npm run build
  node dist/cli.js init my-crypto
`;

const SAMPLE_CONFIG = `{
  "version": 1,
  "name": "example inventory - replace with your assets",
  "yearsToCrqc": 15,
  "defaultClaim": "claims/anthropic-2026-11-30.json",
  "assets": [
    {
      "id": "tls-main",
      "scheme": "ML-KEM-768",
      "use": "key-exchange",
      "shelfLifeYears": 7,
      "migrationYears": 5,
      "notes": "Public TLS, hybrid X25519MLKEM768. Shelf life 7y, migration 5y."
    },
    {
      "id": "code-signing",
      "scheme": "RSA-2048",
      "use": "signature",
      "shelfLifeYears": 10,
      "migrationYears": 3,
      "notes": "Release signing. Signatures are prospective only for Mosca."
    },
    {
      "id": "vpn-gateway",
      "scheme": "X25519",
      "use": "key-exchange",
      "shelfLifeYears": 12,
      "migrationYears": 4,
      "notes": "Site-to-site VPN. 12 + 4 = 16 > Z = 15: HNDL-EXPOSED."
    }
  ]
}
`;

const SAMPLE_CLAIM = `{
  "id": "anthropic-2026-11-30",
  "title": "Galactic quasi-polynomial quantum algorithms for integral and module lattices",
  "status": "published",
  "family": "module-lattice",
  "ring": "power-of-two cyclotomic",
  "quantum": true,
  "complexity": "quasi-polynomial in ring degree n: n^(poly(k) * log n)",
  "rankBound": null,
  "rankBoundText": "polylogarithmic rank: d <= log^O(1) n; no absolute numeric rank bound stated for n = 256",
  "degreeBound": null,
  "degreeBoundText": "power-of-two cyclotomic rings of degree n (asymptotic variable); paper instantiates at n = 256 with a rank-5 filtration for ML-KEM-512",
  "keySizeBound": null,
  "source": "https://www.vibemathlab.com/guide/ml-kem-module-lwe-quantum-attack-technical",
  "sourceDate": "2026-11-30",
  "readDate": "2026-12-01",
  "confidence": "unverified",
  "notes": [
    "Paper itself: algorithms are 'not practical for the parameter sets of ML-KEM and ML-DSA'.",
    "CIRG (2026-11-30): even 2^1000 quantum operations fall far below the attack cost for ML-KEM-512 and ML-DSA-44.",
    "Claims are not yet independently verified and not peer reviewed.",
    "Does not concern RSA: no factoring claim is made."
  ]
}
`;

function fail(message: string): never {
  console.error(`breakclaim: ${message}`);
  process.exit(2);
}

function printReport(report: EvaluationReport, asJson: boolean): void {
  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(renderTable(report));
  }
}

function cmdInit(dir: string): void {
  const root = dir || ".";
  const claimsDir = join(root, "claims");
  if (existsSync(join(root, "breakclaim.json"))) {
    fail(`breakclaim.json already exists in ${root} - refusing to overwrite`);
  }
  mkdirSync(claimsDir, { recursive: true });
  writeFileSync(join(root, "breakclaim.json"), SAMPLE_CONFIG);
  writeFileSync(join(claimsDir, "anthropic-2026-11-30.json"), SAMPLE_CLAIM);
  console.log(`Created ${join(root, "breakclaim.json")}`);
  console.log(`Created ${join(claimsDir, "anthropic-2026-11-30.json")}`);
  console.log(
    "Next: breakclaim evaluate claims/anthropic-2026-11-30.json --inventory breakclaim.json",
  );
}

function parseFlags(args: string[]): {
  positional: string[];
  json: boolean;
  inventory?: string;
  baseline?: string;
} {
  const positional: string[] = [];
  let json = false;
  let inventory: string | undefined;
  let baseline: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--json") json = true;
    else if (a === "--inventory") {
      inventory = args[++i];
      if (inventory === undefined) fail("--inventory needs a file path");
    } else if (a === "--baseline") {
      baseline = args[++i];
      if (baseline === undefined) fail("--baseline needs a file path");
    } else if (a !== undefined && a.startsWith("--")) {
      fail(`unknown option: ${a}`);
    } else if (a !== undefined) {
      positional.push(a);
    }
  }
  return { positional, json, inventory, baseline };
}

function cmdEvaluate(args: string[]): void {
  const { positional, json, inventory } = parseFlags(args);
  const claimPath = positional[0];
  if (claimPath === undefined) {
    fail(
      "evaluate needs a claim file: breakclaim evaluate <claim.json> --inventory <file>",
    );
  }
  if (inventory === undefined) {
    fail("evaluate needs --inventory <file>");
  }
  let report: EvaluationReport;
  try {
    report = evaluateClaim(loadClaim(claimPath), loadInventory(inventory));
  } catch (e) {
    if (e instanceof InputError) fail(e.message);
    throw e;
  }
  printReport(report, json);
  process.exit(exitCodeFor(report));
}

function cmdCheck(args: string[]): void {
  const { json } = parseFlags(args);
  const configPath = "breakclaim.json";
  if (!existsSync(configPath)) {
    fail(
      "no breakclaim.json in the current directory - run 'breakclaim init' first",
    );
  }
  let report: EvaluationReport;
  try {
    const inventory = loadInventory(configPath);
    const raw = JSON.parse(readFileSync(configPath, "utf8")) as Record<
      string,
      unknown
    >;
    const defaultClaim = raw["defaultClaim"];
    if (typeof defaultClaim !== "string") {
      fail(
        "breakclaim.json has no defaultClaim - pass a claim to evaluate instead",
      );
    }
    report = evaluateClaim(loadClaim(defaultClaim), inventory);
  } catch (e) {
    if (e instanceof InputError) fail(e.message);
    throw e;
  }
  if (json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(renderCheckLine(report));
  }
  process.exit(exitCodeFor(report));
}

function cmdDiff(args: string[]): void {
  const { positional, json, baseline, inventory } = parseFlags(args);
  if (baseline === undefined) {
    fail("diff needs --baseline <file> (a saved evaluate --json report)");
  }
  let baselineReport: EvaluationReport;
  let current: EvaluationReport;
  try {
    baselineReport = loadBaseline(baseline);
    const claimPath = positional[0] ?? "claims/anthropic-2026-11-30.json";
    const inventoryPath = inventory ?? "breakclaim.json";
    current = evaluateClaim(loadClaim(claimPath), loadInventory(inventoryPath));
  } catch (e) {
    if (e instanceof InputError) fail(e.message);
    throw e;
  }
  const diff = diffAgainstBaseline(baselineReport, current);
  if (json) {
    console.log(JSON.stringify({ ...diff, current }, null, 2));
  } else {
    console.log(renderDiff(diff));
  }
  process.exit(diff.regression ? 1 : 0);
}

function cmdExplain(args: string[]): void {
  const { positional } = parseFlags(args);
  const topic = positional[0];
  if (
    topic !== undefined &&
    !(EXPLAIN_TOPICS as readonly string[]).includes(topic)
  ) {
    fail(`unknown topic "${topic}" (topics: ${EXPLAIN_TOPICS.join(", ")})`);
  }
  try {
    console.log(explainText(topic));
  } catch (e) {
    if (e instanceof Error) fail(e.message);
    throw e;
  }
}

function main(): void {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === undefined || cmd === "--help" || cmd === "-h") {
    console.log(HELP);
    return;
  }
  if (cmd === "--version" || cmd === "-V") {
    console.log(`breakclaim ${TOOL_VERSION}`);
    return;
  }
  try {
    switch (cmd) {
      case "init":
        cmdInit(rest[0] ?? ".");
        break;
      case "evaluate":
        cmdEvaluate(rest);
        break;
      case "check":
        cmdCheck(rest);
        break;
      case "diff":
        cmdDiff(rest);
        break;
      case "explain":
        cmdExplain(rest);
        break;
      default:
        fail(`unknown command: ${cmd}\n${HELP}`);
    }
  } catch (e) {
    if (e instanceof InputError) fail(e.message);
    if (e instanceof Error) fail(e.message);
    throw e;
  }
}

main();
