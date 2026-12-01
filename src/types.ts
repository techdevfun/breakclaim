/**
 * Shared types and the locked reference data breakclaim reasons about.
 *
 * Every number in REFERENCE below carries its source and the date it was
 * verified (2026-12-01). The CLI never fetches these at runtime: evaluate,
 * check, and diff are 100% local.
 */

export const TOOL_VERSION = "0.1.0";

/** Cryptographic family a claim or an asset belongs to. */
export type Family =
  | "module-lattice"
  | "integral-lattice"
  | "unstructured-lattice"
  | "factoring"
  | "elliptic-curve"
  | "symmetric"
  | "hash-based";

/** How far a claim has travelled toward being trusted. */
export type ClaimStatus =
  | "title-only"
  | "preprint"
  | "published"
  | "peer-reviewed"
  | "independent-reproduction";

/** A break claim: what the paper (or rumour) actually says. */
export interface Claim {
  id: string;
  title: string;
  status: ClaimStatus;
  family: Family;
  /** Ring the claim covers, when the claim is about lattices. */
  ring?: string;
  /** True when the claimed algorithm needs a quantum computer. */
  quantum: boolean;
  /** Complexity exactly as the source states it, e.g. "quasi-polynomial". */
  complexity?: string;
  /**
   * Highest module rank the claim reaches, as a plain number.
   * Null when the source states the bound only asymptotically (for example
   * "polylogarithmic in n") or not at all. Never guessed.
   */
  rankBound: number | null;
  /** The asymptotic / textual rank bound, when rankBound is null. */
  rankBoundText?: string;
  /**
   * Highest ring degree the claim reaches, as a plain number.
   * Null when the source states no absolute degree bound.
   */
  degreeBound: number | null;
  /** The asymptotic / textual degree bound, when degreeBound is null. */
  degreeBoundText?: string;
  /**
   * Largest key size (bits) the claim reaches, for factoring and
   * elliptic-curve claims. Null for lattice/symmetric claims.
   */
  keySizeBound: number | null;
  source: string;
  sourceDate: string;
  /** Date the claim text was read and recorded, ISO YYYY-MM-DD. */
  readDate: string;
  /** "unverified" until an independent reproduction or peer review exists. */
  confidence: "unverified" | "independent-reproduction" | "peer-reviewed";
  notes?: string[];
  /** True for fixtures invented to exercise the verdict rules. */
  synthetic?: boolean;
}

/** One deployed crypto asset from the operator's inventory. */
export interface Asset {
  id: string;
  scheme: string;
  /** What the asset protects: key exchange (confidentiality) or signing. */
  use: "key-exchange" | "signature";
  /** Years the data must stay secret (Mosca X). */
  shelfLifeYears: number;
  /** Years a migration to PQC would take (Mosca Y). */
  migrationYears: number;
  notes?: string;
}

/** An inventory file: assets plus the Mosca planning horizon. */
export interface Inventory {
  version: 1;
  name?: string;
  /** Years until a cryptographically relevant quantum computer (Mosca Z). */
  yearsToCrqc?: number;
  assets: Asset[];
}

/** A breakclaim.json file: inventory plus CLI defaults. */
export interface BreakclaimConfig extends Inventory {
  defaultClaim?: string;
}

export type Verdict =
  | "UNAFFECTED"
  | "NOT-REACHED"
  | "MONITOR"
  | "AT-RISK"
  | "HNDL-EXPOSED"
  | "ROTATE-NOW";

/** Worst-first ordering. Higher index = worse. */
export const VERDICT_ORDER: Verdict[] = [
  "UNAFFECTED",
  "NOT-REACHED",
  "MONITOR",
  "AT-RISK",
  "HNDL-EXPOSED",
  "ROTATE-NOW",
];

export interface AssetResult {
  assetId: string;
  scheme: string;
  verdict: Verdict;
  reason: string;
  mosca: {
    x: number;
    y: number;
    z: number;
    exposed: boolean;
    applies: boolean;
  };
}

export interface EvaluationReport {
  tool: "breakclaim";
  version: string;
  claimId: string;
  claimTitle: string;
  claimStatus: ClaimStatus;
  claimConfidence: Claim["confidence"];
  yearsToCrqc: number;
  overall: Verdict;
  results: AssetResult[];
}

/** One known scheme: family, parameters, and the standard behind it. */
export interface SchemeInfo {
  scheme: string;
  family: Family;
  /** Module rank k for lattice schemes; null otherwise. */
  rank: number | null;
  /** Ring degree n for lattice schemes; null otherwise. */
  degree: number | null;
  /** Key size in bits for factoring / curve / symmetric schemes. */
  keySizeBits: number | null;
  standard: string;
}

/**
 * Locked scheme table. Sources: FIPS 203 (13 Aug 2024) for ML-KEM,
 * FIPS 204 for ML-DSA, FIPS 186-5 for RSA/ECDSA sizes, NIST IR 8547
 * (final, Oct 2026) for the deprecation timeline. Verified 2026-12-01.
 */
export const SCHEMES: Record<string, SchemeInfo> = {
  "ML-KEM-512": {
    scheme: "ML-KEM-512",
    family: "module-lattice",
    rank: 2,
    degree: 256,
    keySizeBits: null,
    standard: "FIPS 203, category 1 (AES-128)",
  },
  "ML-KEM-768": {
    scheme: "ML-KEM-768",
    family: "module-lattice",
    rank: 3,
    degree: 256,
    keySizeBits: null,
    standard: "FIPS 203, category 3 (AES-192), NIST recommended default",
  },
  "ML-KEM-1024": {
    scheme: "ML-KEM-1024",
    family: "module-lattice",
    rank: 4,
    degree: 256,
    keySizeBits: null,
    standard: "FIPS 203, category 5 (AES-256)",
  },
  "ML-DSA-44": {
    scheme: "ML-DSA-44",
    family: "module-lattice",
    rank: 4,
    degree: 256,
    keySizeBits: null,
    standard: "FIPS 204, category 1",
  },
  "ML-DSA-65": {
    scheme: "ML-DSA-65",
    family: "module-lattice",
    rank: 6,
    degree: 256,
    keySizeBits: null,
    standard: "FIPS 204, category 3",
  },
  "ML-DSA-87": {
    scheme: "ML-DSA-87",
    family: "module-lattice",
    rank: 8,
    degree: 256,
    keySizeBits: null,
    standard: "FIPS 204, category 5",
  },
  "Falcon-512": {
    scheme: "Falcon-512",
    family: "module-lattice",
    rank: 2,
    degree: 512,
    keySizeBits: null,
    standard: "FIPS 206, NTRU lattice, rank-2 module",
  },
  "Falcon-1024": {
    scheme: "Falcon-1024",
    family: "module-lattice",
    rank: 2,
    degree: 1024,
    keySizeBits: null,
    standard: "FIPS 206, NTRU lattice, rank-2 module",
  },
  "RSA-1024": {
    scheme: "RSA-1024",
    family: "factoring",
    rank: null,
    degree: null,
    keySizeBits: 1024,
    standard: "FIPS 186-5 (deprecated)",
  },
  "RSA-2048": {
    scheme: "RSA-2048",
    family: "factoring",
    rank: null,
    degree: null,
    keySizeBits: 2048,
    standard: "FIPS 186-5",
  },
  "RSA-3072": {
    scheme: "RSA-3072",
    family: "factoring",
    rank: null,
    degree: null,
    keySizeBits: 3072,
    standard: "FIPS 186-5",
  },
  "RSA-4096": {
    scheme: "RSA-4096",
    family: "factoring",
    rank: null,
    degree: null,
    keySizeBits: 4096,
    standard: "FIPS 186-5",
  },
  X25519: {
    scheme: "X25519",
    family: "elliptic-curve",
    rank: null,
    degree: null,
    keySizeBits: 256,
    standard: "RFC 7748",
  },
  "P-256": {
    scheme: "P-256",
    family: "elliptic-curve",
    rank: null,
    degree: null,
    keySizeBits: 256,
    standard: "FIPS 186-5",
  },
  "P-384": {
    scheme: "P-384",
    family: "elliptic-curve",
    rank: null,
    degree: null,
    keySizeBits: 384,
    standard: "FIPS 186-5",
  },
  "AES-128": {
    scheme: "AES-128",
    family: "symmetric",
    rank: null,
    degree: null,
    keySizeBits: 128,
    standard: "FIPS 197",
  },
  "AES-192": {
    scheme: "AES-192",
    family: "symmetric",
    rank: null,
    degree: null,
    keySizeBits: 192,
    standard: "FIPS 197",
  },
  "AES-256": {
    scheme: "AES-256",
    family: "symmetric",
    rank: null,
    degree: null,
    keySizeBits: 256,
    standard: "FIPS 197",
  },
  "SLH-DSA-128s": {
    scheme: "SLH-DSA-128s",
    family: "hash-based",
    rank: null,
    degree: null,
    keySizeBits: null,
    standard: "FIPS 205, category 1",
  },
};

/** FIPS 203 parameter sets, exactly as the standard states them. */
export const FIPS_203_TABLE = [
  { set: "ML-KEM-512", k: 2, n: 256, q: 3329, category: 1, equiv: "AES-128" },
  { set: "ML-KEM-768", k: 3, n: 256, q: 3329, category: 3, equiv: "AES-192" },
  { set: "ML-KEM-1024", k: 4, n: 256, q: 3329, category: 5, equiv: "AES-256" },
] as const;

/** Default Mosca horizon Z: 15 years (GRI 2025 band, 51-70% within 15y). */
export const DEFAULT_YEARS_TO_CRQC = 15;

/** Statuses that may ever produce ROTATE-NOW. */
export const ROTATE_NOW_STATUSES: ClaimStatus[] = [
  "peer-reviewed",
  "independent-reproduction",
];

/** Status order for baseline diffs (title-only -> preprint -> published -> ...). */
export const STATUS_ORDER: ClaimStatus[] = [
  "title-only",
  "preprint",
  "published",
  "peer-reviewed",
  "independent-reproduction",
];
