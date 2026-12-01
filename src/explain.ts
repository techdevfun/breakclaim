/**
 * explain: the reference text behind every verdict.
 * All facts carry a source and a verification date (2026-12-01).
 */
import { FIPS_203_TABLE } from "./types.js";

export const EXPLAIN_TOPICS = [
  "claim",
  "mosca",
  "mlkem",
  "cnsa",
  "cirg",
] as const;
export type ExplainTopic = (typeof EXPLAIN_TOPICS)[number];

const CLAIM = `How to read a break claim
-------------------------
A claim is a structured statement of what a paper (or rumour) says it can
do: the problem family, the rank and degree bounds it reaches, the key
sizes it reaches, the complexity, and how far it has travelled toward
being trusted (title-only, preprint, published, peer-reviewed,
independent-reproduction).

What breakclaim checks, in order:
  1. Family: does the claim target the same problem family as your asset?
     A lattice claim says nothing about RSA-2048 or X25519.
  2. Bounds: does the claim state absolute numeric bounds? A claim that
     states its bound only asymptotically (for example "polylogarithmic
     rank in n") cannot be compared with a fixed parameter set, so the
     asset stays at MONITOR. Bounds are never guessed.
  3. Reach: are the stated bounds below your parameters (NOT-REACHED),
     or do they touch them (AT-RISK, conditional on the claim verifying)?
  4. Trust: ROTATE-NOW needs a peer-reviewed claim or an independent
     reproduction. A published-but-unverified claim can never rotate you.

Example: the Anthropic lattice claim of 2026-11-30 states its rank bound
only asymptotically ("polylogarithmic rank over power-of-two cyclotomic
rings"), so ML-KEM-768 is MONITOR, not NOT-REACHED. The paper itself
says its algorithms are "not practical for the parameter sets of ML-KEM
and ML-DSA", and CIRG estimates even 2^1000 quantum operations fall far
below its cost for ML-KEM-512. See "breakclaim explain cirg".

Sources: Anthropic, "Galactic quasi-polynomial quantum algorithms for
integral and module lattices", published 2026-11-30 (283 pp.); vibemathlab
explainer, updated 2026-11-30 18:45 PT; CIRG statement, 2026-11-30.
Claims are not yet independently verified and not peer reviewed.
Read and recorded 2026-12-01.`;

const MOSCA = `Mosca: harvest now, decrypt later (X + Y > Z)
------------------------------------------------
Mosca's rule, from "Quantum Threat Timeline" (Mosca, 2015, updated in
the Global Risk Institute reports):

  X = shelf life: years the data must stay secret
  Y = migration time: years to move the system to post-quantum crypto
  Z = years until a cryptographically relevant quantum computer (CRQC)

If X + Y > Z, an attacker can record your encrypted traffic today and
decrypt it once a CRQC exists. The asset is HNDL-EXPOSED, whatever any
single break claim says. Mosca is computed per asset, independent of
any claim.

Defaults in breakclaim: Z = 15 years. That is a planning assumption
from the Global Risk Institute 2025 band (51-70% probability of a CRQC
within 15 years; 28-49% within 10 years), not a prediction. Override it
in breakclaim.json ("yearsToCrqc") and the output prints the Z in use.

Scope: Mosca applies to key-exchange / confidentiality assets (TLS,
VPN, encrypted backups). Signature assets are prospective only: a
future CRQC cannot retroactively forge a signature on a document that
was already verified, so signatures never get HNDL-EXPOSED here.

CRQC status: no cryptographically relevant quantum computer has been
demonstrated as of 2026-12-01. Estimates for RSA-2048: Gidney (Google,
May 2025), under 1 million noisy qubits in under a week; Google
Quantum AI (Mar 2026), about 1,200 logical qubits and under 500,000
physical qubits in minutes for 256-bit ECC.

Sources: Mosca 2015; Global Risk Institute "Quantum Threat Timeline
Report 2025"; Gidney 2025; Google Quantum AI 2026. Verified 2026-12-01.`;

function mlkemTable(): string {
  const rows = FIPS_203_TABLE.map(
    (r) =>
      `  ${r.set}  k=${r.k}  n=${r.n}  q=${r.q}  category ${r.category} (as hard as ${r.equiv} key search)`,
  ).join("\n");
  return `ML-KEM parameters (FIPS 203, 13 Aug 2024)
--------------------------------------
ML-KEM rests on Module-LWE over the ring R_q = Z_q[x]/(x^n+1) with
n = 256 and q = 3329 fixed for all three parameter sets. Security
grows by raising the module rank k, never by raising n:

${rows}

NIST recommends ML-KEM-768 as the default. The fixed n = 256 is the
point that matters for break claims: an algorithm whose speedup is
asymptotic in n (the ring degree) does not move along the axis the
standard uses. The Anthropic paper of 2026-11-30 says exactly this:
its algorithms are "not practical for the parameter sets of ML-KEM
and ML-DSA".

ML-DSA (FIPS 204) uses the same ring shape with n = 256 and
q = 8380417: ML-DSA-44 (4x4), ML-DSA-65 (6x5), ML-DSA-87 (8x7).

Sources: NIST FIPS 203 (13 Aug 2024), Tables 2 and 3; FIPS 204;
vibemathlab explainer, updated 2026-11-30 18:45 PT. Verified 2026-12-01.`;
}

const CNSA = `CNSA 2.0 and NIST IR 8547 deadlines
------------------------------------
CNSA 2.0 (NSA, Sep 2022; FAQ v2.2, Oct 2026) sets the migration
schedule for US national security systems, widely used as the
reference timeline:

  Software/firmware signing: prefer 2025, exclusive 2030
  Web browsers / cloud services: prefer 2025, exclusive 2033
  Networking equipment: prefer 2026, exclusive 2030
  Operating systems: prefer 2027, exclusive 2033
  New acquisitions: PQC-compliant from 01/01/2027
  Phase-out of quantum-vulnerable algorithms: 31/12/2030
  Mandated use of CNSA 2.0 algorithms: 31/12/2031
  Full transition (NSM-10): 2035

NIST IR 8547 (final, Oct 2026) says the same for federal systems in
general: deprecate quantum-vulnerable public-key algorithms after
2030, disallow after 2035. Executive Order 14412 (Jun 2026) requires
PQC key establishment for federal high-value assets by 2030 and PQC
signatures by 2031.

What this means for breakclaim users: the deadlines above are the
clock your migration years (Mosca Y) are measured against. A claim
that is MONITOR today still has to be re-checked when its status
advances; "breakclaim diff --baseline" catches that.

Sources: NSA CNSA 2.0 (Sep 2022) and FAQ v2.2 (Oct 2026); NIST IR
8547 (final, Oct 2026); EO 14412 (Jun 2026). Verified 2026-12-01.`;

const CIRG = `CIRG: how a break claim gets checked
------------------------------------
CIRG, the Cryptography Incident Review Group, is an independent group
of 21 university and industry cryptographers. It exists to coordinate
the disclosure of a cryptographic break: the discoverer shares the
result with the group first, the group assesses it, and the assessment
is published alongside the papers. CIRG is not part of Anthropic.

Timeline for the Anthropic lattice claim:
  2026-11-16: Anthropic shares the results with several CIRG members
  2026-11-30: Anthropic publishes four papers (283 + 114 + 95 + 49
              pages) and a Lean 4 formalization on GitHub
  2026-11-30: CIRG publishes its first assessment the same day

What CIRG said: the attack is quasi-polynomial in theory but its cost
at the standards' sizes is "galactic" - even 2^1000 quantum operations
would be far below its cost for ML-KEM-512 and ML-DSA-44, the smallest
parameter sets. CIRG and Anthropic both advise continuing the PQC
migration, using the highest available security levels and
crypto-agile, hybrid deployments.

Status as of 2026-12-01: the papers are published, claimed, not yet
independently verified, and not peer reviewed. A Lean 4 formalization
exists; whether the Lean statements match the papers is for the
reader to judge. No one outside Anthropic has yet said in public that
they checked the proofs.

Sources: CIRG statement, 2026-11-30 (cirg.org); Anthropic formal-math
repository (github.com/anthropics/formal-math, lattices); vibemathlab
news, updated 2026-11-30 18:45 PT. Verified 2026-12-01.`;

const TEXTS: Record<ExplainTopic, string> = {
  claim: CLAIM,
  mosca: MOSCA,
  mlkem: mlkemTable(),
  cnsa: CNSA,
  cirg: CIRG,
};

export function explainText(topic?: string): string {
  if (topic === undefined) {
    return (
      "Topics: claim, mosca, mlkem, cnsa, cirg\n" +
      "Run: breakclaim explain <topic>\n\n" +
      "  claim  how to read a break claim (bounds, trust, ROTATE-NOW)\n" +
      "  mosca  harvest-now-decrypt-later: X + Y > Z, per asset\n" +
      "  mlkem  FIPS 203 parameter table (k, n, q, categories)\n" +
      "  cnsa   CNSA 2.0 and NIST IR 8547 deadlines\n" +
      "  cirg   how a break claim gets checked (CIRG, 2026-11-30)"
    );
  }
  const key = topic.toLowerCase() as ExplainTopic;
  const text = TEXTS[key];
  if (text === undefined) {
    throw new Error(
      `unknown topic "${topic}" (topics: ${EXPLAIN_TOPICS.join(", ")})`,
    );
  }
  return text;
}
