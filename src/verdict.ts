/**
 * The deterministic verdict rules (README section "Verdict rules").
 *
 * No LLM judge, no network, no randomness. The same claim + inventory
 * always gives the same verdicts. Rules, in order:
 *
 * 1. Family mismatch -> UNAFFECTED (Grover only halves symmetric keys,
 *    so symmetric assets stay UNAFFECTED with a note).
 * 2. Claim without numeric bounds -> MONITOR (INSUFFICIENT-EVIDENCE).
 *    Never upgrade a verdict without numbers.
 * 3. Bounds present -> compare with the asset parameters:
 *    below on every axis -> NOT-REACHED (in margin);
 *    touches on any axis -> AT-RISK, CONDITIONAL on the claim verifying.
 * 4. ROTATE-NOW only when the claim is peer-reviewed or independently
 *    reproduced AND its bounds touch the asset parameters.
 *    Title-only / preprint / published can never yield ROTATE-NOW.
 * 5. Mosca HNDL is independent of the claim: X + Y > Z -> HNDL-EXPOSED
 *    for key-exchange (confidentiality) assets. Signatures are
 *    prospective only and never HNDL-EXPOSED.
 */
import {
  DEFAULT_YEARS_TO_CRQC,
  ROTATE_NOW_STATUSES,
  SCHEMES,
  VERDICT_ORDER,
  type Asset,
  type AssetResult,
  type Claim,
  type EvaluationReport,
  type Family,
  type Inventory,
  type SchemeInfo,
  type Verdict,
} from "./types.js";

export const CRQC_NOTE =
  "no cryptographically relevant quantum computer demonstrated as of 2026-12-01";

/** Which asset families a claim family can reach. */
function familyMatches(claimFamily: Family, assetFamily: Family): boolean {
  if (claimFamily === assetFamily) return true;
  // An integral-lattice result covers module lattices too: the paper's
  // discrete Gaussian sampler works on the dual of any integral lattice,
  // and module lattices are built from integral lattices.
  if (claimFamily === "integral-lattice" && assetFamily === "module-lattice") {
    return true;
  }
  return false;
}

function worst(a: Verdict, b: Verdict): Verdict {
  return VERDICT_ORDER.indexOf(a) >= VERDICT_ORDER.indexOf(b) ? a : b;
}

interface Mosca {
  x: number;
  y: number;
  z: number;
  exposed: boolean;
  applies: boolean;
}

function moscaFor(asset: Asset, z: number): Mosca {
  const applies = asset.use === "key-exchange";
  const exposed = applies && asset.shelfLifeYears + asset.migrationYears > z;
  return {
    x: asset.shelfLifeYears,
    y: asset.migrationYears,
    z,
    exposed,
    applies,
  };
}

function claimVerdict(
  claim: Claim,
  asset: Asset,
  info: SchemeInfo,
): { verdict: Verdict; reason: string } {
  // Rule 1: family mismatch -> UNAFFECTED.
  if (!familyMatches(claim.family, info.family)) {
    return {
      verdict: "UNAFFECTED",
      reason: `claim targets ${claim.family}; asset is ${info.family} (${asset.scheme}) - different problem family, the claim does not apply.`,
    };
  }

  // Rule 1, Grover carve-out: a symmetric claim only halves key bits.
  if (claim.family === "symmetric") {
    const eff =
      info.keySizeBits === null
        ? "?"
        : String(Math.floor(info.keySizeBits / 2));
    return {
      verdict: "UNAFFECTED",
      reason:
        `Grover-style claim halves effective symmetric strength ` +
        `(${asset.scheme} -> ~${eff}-bit effective); no rotation ` +
        `recommended by this tool. Re-key to a longer key if the threat model changes.`,
    };
  }

  // Rule 2: no numeric bounds -> MONITOR, never upgrade without numbers.
  if (info.family === "module-lattice" || info.family === "integral-lattice") {
    if (claim.rankBound === null || claim.degreeBound === null) {
      const missing: string[] = [];
      if (claim.rankBound === null) missing.push("rank");
      if (claim.degreeBound === null) missing.push("degree");
      const stated = claim.rankBoundText ?? claim.degreeBoundText;
      const notes =
        claim.notes !== undefined && claim.notes.length > 0
          ? ` Claim notes: ${claim.notes.join(" ")}`
          : "";
      return {
        verdict: "MONITOR",
        reason:
          `INSUFFICIENT-EVIDENCE: claim states no absolute numeric ${missing.join(" and ")} bound` +
          (stated ? ` (stated only as: ${stated})` : "") +
          `. Cannot compare with ${asset.scheme} (rank ${String(info.rank)}, degree ${String(info.degree)}). ` +
          `Watch for a version of the claim that states numbers.${notes}`,
      };
    }
    // Rule 3: compare both axes.
    const rankOk = info.rank !== null && claim.rankBound < info.rank;
    const degreeOk = info.degree !== null && claim.degreeBound < info.degree;
    if (rankOk && degreeOk) {
      const rankMargin = (info.rank ?? 0) - claim.rankBound;
      const degreeMargin = (info.degree ?? 0) - claim.degreeBound;
      return {
        verdict: "NOT-REACHED",
        reason:
          `claim reaches rank ${claim.rankBound} and degree ${claim.degreeBound}; ` +
          `${asset.scheme} runs rank ${String(info.rank)} and degree ${String(info.degree)} ` +
          `(margin rank +${rankMargin}, degree +${degreeMargin}).`,
      };
    }
    // Bounds touch the asset parameters.
    if (ROTATE_NOW_STATUSES.includes(claim.status)) {
      const quantumNote = claim.quantum
        ? ` Quantum attack: needs a quantum computer; ${CRQC_NOTE}.`
        : ` Classical attack: no quantum computer needed.`;
      return {
        verdict: "ROTATE-NOW",
        reason:
          `claim is ${claim.status} and its bounds reach ${asset.scheme} ` +
          `(rank ${claim.rankBound} vs ${String(info.rank)}, degree ${claim.degreeBound} vs ${String(info.degree)}).${quantumNote}`,
      };
    }
    return {
      verdict: "AT-RISK",
      reason:
        `claim bounds reach ${asset.scheme} ` +
        `(rank ${claim.rankBound} vs ${String(info.rank)}, degree ${claim.degreeBound} vs ${String(info.degree)}), ` +
        `CONDITIONAL on the claim verifying - status is ${claim.status} (${claim.confidence}), not yet ${ROTATE_NOW_STATUSES.join(" or ")}.`,
    };
  }

  if (info.family === "factoring" || info.family === "elliptic-curve") {
    if (claim.keySizeBound === null) {
      return {
        verdict: "MONITOR",
        reason:
          `INSUFFICIENT-EVIDENCE: claim states no key-size bound; ` +
          `cannot compare with ${asset.scheme} (${String(info.keySizeBits)} bits).`,
      };
    }
    if (info.keySizeBits !== null && claim.keySizeBound < info.keySizeBits) {
      return {
        verdict: "NOT-REACHED",
        reason:
          `claim reaches ${claim.keySizeBound}-bit keys; ${asset.scheme} uses ${info.keySizeBits}-bit keys ` +
          `(margin +${info.keySizeBits - claim.keySizeBound} bits).`,
      };
    }
    if (ROTATE_NOW_STATUSES.includes(claim.status)) {
      const quantumNote = claim.quantum
        ? ` Quantum attack: needs a quantum computer; ${CRQC_NOTE}.`
        : ` Classical attack: no quantum computer needed.`;
      return {
        verdict: "ROTATE-NOW",
        reason:
          `claim is ${claim.status} and reaches ${claim.keySizeBound}-bit keys, ` +
          `which covers ${asset.scheme} (${String(info.keySizeBits)} bits).${quantumNote}`,
      };
    }
    return {
      verdict: "AT-RISK",
      reason:
        `claim reaches ${claim.keySizeBound}-bit keys, which covers ${asset.scheme} (${String(info.keySizeBits)} bits), ` +
        `CONDITIONAL on the claim verifying - status is ${claim.status} (${claim.confidence}).`,
    };
  }

  // hash-based and unstructured-lattice assets: no numeric axis in v0.1.0.
  return {
    verdict: "MONITOR",
    reason:
      `family matches (${info.family}) but v0.1.0 has no numeric reach axis ` +
      `for ${asset.scheme}; the claim cannot be placed above MONITOR without a quantified bound.`,
  };
}

export function evaluateClaim(
  claim: Claim,
  inventory: Inventory,
): EvaluationReport {
  const z = inventory.yearsToCrqc ?? DEFAULT_YEARS_TO_CRQC;
  const results: AssetResult[] = inventory.assets.map((asset) => {
    const info = SCHEMES[asset.scheme];
    if (!info) {
      throw new Error(`unknown scheme "${asset.scheme}"`);
    }
    const mosca = moscaFor(asset, z);
    const { verdict, reason } = claimVerdict(claim, asset, info);
    let finalVerdict = verdict;
    let finalReason = reason;
    if (mosca.exposed) {
      if (finalVerdict === "ROTATE-NOW") {
        finalReason += ` Also HNDL-EXPOSED: ${mosca.x}+${mosca.y}=${mosca.x + mosca.y} > Z=${mosca.z}.`;
      } else {
        finalVerdict = "HNDL-EXPOSED";
        finalReason =
          `HNDL-EXPOSED (Mosca): shelf life ${mosca.x}y + migration ${mosca.y}y = ` +
          `${mosca.x + mosca.y}y > ${mosca.z}y to CRQC. Data recorded today can be decrypted later. ` +
          `Claim verdict was ${verdict}: ${reason}`;
      }
    } else if (!mosca.applies) {
      finalReason += ` Mosca: not applicable (signature assets are prospective only).`;
    }
    return {
      assetId: asset.id,
      scheme: asset.scheme,
      verdict: finalVerdict,
      reason: finalReason,
      mosca,
    };
  });
  let overall: Verdict = "UNAFFECTED";
  for (const r of results) overall = worst(overall, r.verdict);
  return {
    tool: "breakclaim",
    version: "0.1.0",
    claimId: claim.id,
    claimTitle: claim.title,
    claimStatus: claim.status,
    claimConfidence: claim.confidence,
    yearsToCrqc: z,
    overall,
    results,
  };
}

/** Exit code for a report: 0 clean, 1 action needed. */
export function exitCodeFor(report: EvaluationReport): number {
  return report.overall === "UNAFFECTED" || report.overall === "NOT-REACHED"
    ? 0
    : 1;
}
