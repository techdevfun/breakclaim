/**
 * Strict validation for claim and inventory files.
 * Every failure names the field, so a bad input is a 2-minute fix,
 * not a guessing game. Exit code 2 on any validation error.
 */
import { readFileSync } from "node:fs";
import {
  SCHEMES,
  STATUS_ORDER,
  type Asset,
  type Claim,
  type Family,
  type Inventory,
} from "./types.js";

const FAMILIES: Family[] = [
  "module-lattice",
  "integral-lattice",
  "unstructured-lattice",
  "factoring",
  "elliptic-curve",
  "symmetric",
  "hash-based",
];

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputError";
  }
}

export function readJsonFile(path: string): unknown {
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    throw new InputError(`cannot read file: ${path}`);
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new InputError(`invalid JSON in file: ${path}`);
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function reqString(
  obj: Record<string, unknown>,
  field: string,
  where: string,
): string {
  const v = obj[field];
  if (typeof v !== "string" || v.length === 0) {
    throw new InputError(
      `${where}: field "${field}" must be a non-empty string`,
    );
  }
  return v;
}

function optString(
  obj: Record<string, unknown>,
  field: string,
  where: string,
): string | undefined {
  const v = obj[field];
  if (v === undefined) return undefined;
  if (typeof v !== "string") {
    throw new InputError(`${where}: field "${field}" must be a string`);
  }
  return v;
}

function optNumber(
  obj: Record<string, unknown>,
  field: string,
  where: string,
): number | null {
  const v = obj[field];
  if (v === undefined || v === null) return null;
  if (typeof v !== "number" || !Number.isFinite(v)) {
    throw new InputError(`${where}: field "${field}" must be a number or null`);
  }
  return v;
}

export function parseClaim(data: unknown, where = "claim"): Claim {
  if (!isRecord(data))
    throw new InputError(`${where}: top level must be an object`);
  const id = reqString(data, "id", where);
  const title = reqString(data, "title", where);
  const statusRaw = reqString(data, "status", where);
  if (!STATUS_ORDER.includes(statusRaw as Claim["status"])) {
    throw new InputError(
      `${where}: field "status" must be one of ${STATUS_ORDER.join(", ")}`,
    );
  }
  const familyRaw = reqString(data, "family", where);
  if (!FAMILIES.includes(familyRaw as Family)) {
    throw new InputError(
      `${where}: field "family" must be one of ${FAMILIES.join(", ")}`,
    );
  }
  const quantum = data["quantum"];
  if (typeof quantum !== "boolean") {
    throw new InputError(`${where}: field "quantum" must be a boolean`);
  }
  const source = reqString(data, "source", where);
  const sourceDate = reqString(data, "sourceDate", where);
  const readDate = reqString(data, "readDate", where);
  const confidenceRaw = reqString(data, "confidence", where);
  if (
    confidenceRaw !== "unverified" &&
    confidenceRaw !== "independent-reproduction" &&
    confidenceRaw !== "peer-reviewed"
  ) {
    throw new InputError(
      `${where}: field "confidence" must be unverified, independent-reproduction, or peer-reviewed`,
    );
  }
  const notes = data["notes"];
  if (notes !== undefined && !Array.isArray(notes)) {
    throw new InputError(`${where}: field "notes" must be an array of strings`);
  }
  const synthetic = data["synthetic"];
  if (synthetic !== undefined && typeof synthetic !== "boolean") {
    throw new InputError(`${where}: field "synthetic" must be a boolean`);
  }
  return {
    id,
    title,
    status: statusRaw as Claim["status"],
    family: familyRaw as Family,
    ring: optString(data, "ring", where),
    quantum,
    complexity: optString(data, "complexity", where),
    rankBound: optNumber(data, "rankBound", where),
    rankBoundText: optString(data, "rankBoundText", where),
    degreeBound: optNumber(data, "degreeBound", where),
    degreeBoundText: optString(data, "degreeBoundText", where),
    keySizeBound: optNumber(data, "keySizeBound", where),
    source,
    sourceDate,
    readDate,
    confidence: confidenceRaw as Claim["confidence"],
    notes: notes as string[] | undefined,
    synthetic: synthetic as boolean | undefined,
  };
}

export function parseAsset(data: unknown, where: string): Asset {
  if (!isRecord(data))
    throw new InputError(`${where}: asset must be an object`);
  const id = reqString(data, "id", where);
  const scheme = reqString(data, "scheme", where);
  if (!SCHEMES[scheme]) {
    throw new InputError(
      `${where}: unknown scheme "${scheme}" (run "breakclaim explain mlkem" for the known list)`,
    );
  }
  const use = reqString(data, "use", where);
  if (use !== "key-exchange" && use !== "signature") {
    throw new InputError(
      `${where}: field "use" must be key-exchange or signature`,
    );
  }
  const shelf = data["shelfLifeYears"];
  const migration = data["migrationYears"];
  if (typeof shelf !== "number" || shelf < 0) {
    throw new InputError(
      `${where}: field "shelfLifeYears" must be a number >= 0`,
    );
  }
  if (typeof migration !== "number" || migration < 0) {
    throw new InputError(
      `${where}: field "migrationYears" must be a number >= 0`,
    );
  }
  return {
    id,
    scheme,
    use: use as Asset["use"],
    shelfLifeYears: shelf,
    migrationYears: migration,
    notes: optString(data, "notes", where),
  };
}

export function parseInventory(data: unknown, where = "inventory"): Inventory {
  if (!isRecord(data)) {
    throw new InputError(`${where}: top level must be an object`);
  }
  // breakclaim.json wraps the inventory in an "inventory" object; a bare
  // inventory file lists "assets" at the top level. Accept both.
  const body: Record<string, unknown> = isRecord(data["inventory"])
    ? (data["inventory"] as Record<string, unknown>)
    : data;
  const assetsRaw = body["assets"];
  if (!Array.isArray(assetsRaw) || assetsRaw.length === 0) {
    throw new InputError(`${where}: field "assets" must be a non-empty array`);
  }
  const assets = assetsRaw.map((a, i) =>
    parseAsset(a, `${where}.assets[${i}]`),
  );
  const seen = new Set<string>();
  for (const a of assets) {
    if (seen.has(a.id)) {
      throw new InputError(`${where}: duplicate asset id "${a.id}"`);
    }
    seen.add(a.id);
  }
  const zRaw = data["yearsToCrqc"] ?? body["yearsToCrqc"];
  let yearsToCrqc: number | undefined;
  if (zRaw !== undefined) {
    if (typeof zRaw !== "number" || zRaw <= 0) {
      throw new InputError(
        `${where}: field "yearsToCrqc" must be a number > 0`,
      );
    }
    yearsToCrqc = zRaw;
  }
  const out: Inventory = { version: 1, assets };
  const name = optString(data, "name", where) ?? optString(body, "name", where);
  if (name !== undefined) out.name = name;
  if (yearsToCrqc !== undefined) out.yearsToCrqc = yearsToCrqc;
  return out;
}

export function loadClaim(path: string): Claim {
  return parseClaim(readJsonFile(path), path);
}

export function loadInventory(path: string): Inventory {
  return parseInventory(readJsonFile(path), path);
}
