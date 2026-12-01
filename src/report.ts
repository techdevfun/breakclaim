/**
 * Human-readable rendering: the verdict table and the one-line CI gate.
 */
import type { EvaluationReport } from "./types.js";

function pad(s: string, n: number): string {
  return s.length >= n ? s : s + " ".repeat(n - s.length);
}

export function renderTable(report: EvaluationReport): string {
  const lines: string[] = [];
  lines.push(`Claim: ${report.claimTitle}`);
  lines.push(
    `Status: ${report.claimStatus} (confidence: ${report.claimConfidence})`,
  );
  lines.push(
    `Mosca horizon Z: ${report.yearsToCrqc} years to CRQC (configurable in breakclaim.json)`,
  );
  lines.push("");
  const idW = Math.max(10, ...report.results.map((r) => r.assetId.length));
  const schemeW = Math.max(10, ...report.results.map((r) => r.scheme.length));
  const verdictW = Math.max(8, ...report.results.map((r) => r.verdict.length));
  lines.push(
    `${pad("ASSET", idW)}  ${pad("SCHEME", schemeW)}  ${pad("VERDICT", verdictW)}  MOSCA`,
  );
  lines.push(
    `${"-".repeat(idW)}  ${"-".repeat(schemeW)}  ${"-".repeat(verdictW)}  -----`,
  );
  for (const r of report.results) {
    const m = r.mosca.applies
      ? `${r.mosca.x}+${r.mosca.y}=${r.mosca.x + r.mosca.y} vs Z=${r.mosca.z}${r.mosca.exposed ? " EXPOSED" : ""}`
      : "n/a (signature)";
    lines.push(
      `${pad(r.assetId, idW)}  ${pad(r.scheme, schemeW)}  ${pad(r.verdict, verdictW)}  ${m}`,
    );
  }
  lines.push("");
  for (const r of report.results) {
    lines.push(`- ${r.assetId} (${r.scheme}): ${r.reason}`);
  }
  lines.push("");
  lines.push(`Overall: ${report.overall}`);
  return lines.join("\n");
}

export function renderCheckLine(report: EvaluationReport): string {
  const counts = new Map<string, number>();
  for (const r of report.results) {
    counts.set(r.verdict, (counts.get(r.verdict) ?? 0) + 1);
  }
  const parts = [...counts.entries()].map(([v, n]) => `${n} ${v}`).join(", ");
  return `breakclaim check: ${report.overall} (${parts}) - claim ${report.claimId} [${report.claimStatus}]`;
}
