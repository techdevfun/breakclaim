/**
 * Baseline diff: compare a fresh evaluation against a saved report.
 *
 * A regression is any of:
 * - an asset verdict got worse,
 * - the claim id changed (a new claim appeared),
 * - the claim status advanced (title-only -> preprint -> published -> ...).
 * Exit 1 on regression, 0 otherwise.
 */
import {
  STATUS_ORDER,
  VERDICT_ORDER,
  type EvaluationReport,
  type Verdict,
} from "./types.js";
import { InputError, readJsonFile } from "./validate.js";

export interface DiffFinding {
  kind:
    "verdict-worse" | "claim-changed" | "claim-status-advanced" | "asset-new";
  detail: string;
}

export interface DiffReport {
  baselineClaimId: string;
  currentClaimId: string;
  regression: boolean;
  findings: DiffFinding[];
}

function isReport(v: unknown): v is EvaluationReport {
  if (typeof v !== "object" || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r["claimId"] === "string" &&
    Array.isArray(r["results"]) &&
    typeof r["overall"] === "string"
  );
}

export function loadBaseline(path: string): EvaluationReport {
  const data = readJsonFile(path);
  if (!isReport(data)) {
    throw new InputError(
      `baseline file ${path} is not a breakclaim evaluation report (run evaluate --json first)`,
    );
  }
  return data;
}

export function diffAgainstBaseline(
  baseline: EvaluationReport,
  current: EvaluationReport,
): DiffReport {
  const findings: DiffFinding[] = [];
  if (baseline.claimId !== current.claimId) {
    findings.push({
      kind: "claim-changed",
      detail: `new claim ${current.claimId} (baseline was ${baseline.claimId}) - evaluate the new claim before trusting the old verdicts.`,
    });
  }
  const baseStatus = STATUS_ORDER.indexOf(baseline.claimStatus);
  const curStatus = STATUS_ORDER.indexOf(current.claimStatus);
  if (baseline.claimId === current.claimId && curStatus > baseStatus) {
    findings.push({
      kind: "claim-status-advanced",
      detail: `claim ${current.claimId} advanced from ${baseline.claimStatus} to ${current.claimStatus} - re-check whether ROTATE-NOW now applies.`,
    });
  }
  const baseById = new Map<string, Verdict>();
  for (const r of baseline.results)
    baseById.set(r.assetId, r.verdict as Verdict);
  for (const r of current.results) {
    const prev = baseById.get(r.assetId);
    if (prev === undefined) {
      findings.push({
        kind: "asset-new",
        detail: `new asset ${r.assetId} (${r.scheme}) with verdict ${r.verdict}.`,
      });
      continue;
    }
    if (VERDICT_ORDER.indexOf(r.verdict) > VERDICT_ORDER.indexOf(prev)) {
      findings.push({
        kind: "verdict-worse",
        detail: `asset ${r.assetId} worsened: ${prev} -> ${r.verdict}.`,
      });
    }
  }
  return {
    baselineClaimId: baseline.claimId,
    currentClaimId: current.claimId,
    regression: findings.length > 0,
    findings,
  };
}

export function renderDiff(diff: DiffReport): string {
  const lines: string[] = [];
  lines.push(
    `Baseline claim: ${diff.baselineClaimId} -> current claim: ${diff.currentClaimId}`,
  );
  if (!diff.regression) {
    lines.push(
      "No regression: no verdict got worse, no new claim, no status advance.",
    );
    return lines.join("\n");
  }
  lines.push(`Regression: ${diff.findings.length} finding(s):`);
  for (const f of diff.findings) {
    lines.push(`- [${f.kind}] ${f.detail}`);
  }
  return lines.join("\n");
}
