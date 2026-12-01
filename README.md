# breakclaim

Does this crypto-break claim reach your parameters? Evaluate the claim
against your deployed crypto before you rotate.

A headline that says "lattice is broken" is not a rotation order.
breakclaim turns a break claim into a verdict per asset - ML-KEM-768,
RSA-2048, X25519, whatever you actually run - plus a Mosca
harvest-now-decrypt-later check and a CI gate. No network, no LLM judge,
no crypto performed: deterministic rules on numbers the claim states.

![demo](demo/breakclaim-demo.gif)

## Quick start

Install from source (npm publish pending owner decision):

```sh
git clone https://github.com/techdevfun/breakclaim.git
cd breakclaim && npm install && npm run build
node dist/cli.js init my-crypto
cd my-crypto
node ../dist/cli.js evaluate claims/anthropic-2026-11-30.json --inventory breakclaim.json
```

Expected output (exit code 1 - one asset needs attention):

```text
Claim: Galactic quasi-polynomial quantum algorithms for integral and module lattices
Status: published (confidence: unverified)
Mosca horizon Z: 15 years to CRQC (configurable in breakclaim.json)

ASSET         SCHEME      VERDICT       MOSCA
------------  ----------  ------------  -----
tls-main      ML-KEM-768  MONITOR       7+5=12 vs Z=15
code-signing  RSA-2048    UNAFFECTED    n/a (signature)
vpn-gateway   X25519      HNDL-EXPOSED  12+4=16 vs Z=15 EXPOSED

- tls-main (ML-KEM-768): INSUFFICIENT-EVIDENCE: claim states no absolute
  numeric rank and degree bound (stated only as: polylogarithmic rank:
  d <= log^O(1) n; no absolute numeric rank bound stated for n = 256).
  Cannot compare with ML-KEM-768 (rank 3, degree 256). Watch for a
  version of the claim that states numbers. Claim notes: Paper itself:
  algorithms are 'not practical for the parameter sets of ML-KEM and
  ML-DSA'. CIRG (2026-11-30): even 2^1000 quantum operations fall far
  below the attack cost for ML-KEM-512 and ML-DSA-44. Claims are not yet
  independently verified and not peer reviewed. Does not concern RSA: no
  factoring claim is made.
- code-signing (RSA-2048): claim targets module-lattice; asset is
  factoring (RSA-2048) - different problem family, the claim does not apply.
- vpn-gateway (X25519): HNDL-EXPOSED (Mosca): shelf life 12y + migration
  4y = 16y > 15y to CRQC. Data recorded today can be decrypted later.

Overall: HNDL-EXPOSED
```

The headline said lattice is broken. The tool says: ML-KEM-768 is
MONITOR (the paper states its bound only asymptotically and says itself
it is not practical at standardized sizes), RSA-2048 is untouched, and
the one real action is the VPN gateway, which is HNDL-EXPOSED under
Mosca whatever the claim says.

## Commands

```sh
breakclaim init [dir]             Scaffold breakclaim.json + claims/ sample
breakclaim evaluate <claim.json> --inventory <file>
                                  Verdict per asset + overall (exit 0/1/2)
breakclaim check                  One-line CI gate from breakclaim.json
breakclaim diff --baseline <file> Regression vs a saved evaluate report
breakclaim explain [topic]        claim, mosca, mlkem, cnsa, cirg (or all)
```

Every command that reads input accepts `--json` for machine-readable
output. `evaluate`, `check`, and `diff` never touch the network.

Exit codes: `0` = clean (every asset UNAFFECTED or NOT-REACHED),
`1` = action needed (MONITOR, AT-RISK, HNDL-EXPOSED, ROTATE-NOW) or
regression, `2` = input error (bad claim, bad inventory, unknown scheme).

## Verdict rules (deterministic, no LLM judge)

Worst first: UNAFFECTED < NOT-REACHED < MONITOR < AT-RISK <
HNDL-EXPOSED < ROTATE-NOW. Overall verdict = worst asset.

1. **Family mismatch -> UNAFFECTED.** A lattice claim says nothing
   about RSA-2048, X25519, or AES-256. Grover only halves symmetric
   strength, so symmetric assets stay UNAFFECTED with a note.
2. **Claim without numeric bounds -> MONITOR.** A claim that states
   its bound only asymptotically (for example "polylogarithmic rank")
   cannot be compared with a fixed parameter set. Bounds are never
   guessed, and a verdict is never upgraded without numbers.
   Title-only claims can reach MONITOR at most.
3. **Bounds present -> compare with the asset.** Below on every axis
   (rank and degree for lattices, key size for factoring/curves) ->
   NOT-REACHED, with the margin printed. Touches on any axis ->
   AT-RISK, always marked CONDITIONAL on the claim verifying.
4. **ROTATE-NOW only when** the claim is peer-reviewed or
   independently reproduced AND its bounds touch the asset AND the
   attack model is feasible. A quantum attack carries the note "needs
   a quantum computer; no CRQC demonstrated as of 2026-12-01".
   Title-only, preprint, and published claims can never yield
   ROTATE-NOW.
5. **Mosca HNDL is independent of the claim.** X + Y > Z ->
   HNDL-EXPOSED for key-exchange (confidentiality) assets, where X is
   shelf life in years, Y is migration time in years, and Z is years
   to a cryptographically relevant quantum computer (default 15, from
   the Global Risk Institute 2025 band: 51-70% within 15 years).
   Signature assets are prospective only and never HNDL-EXPOSED.

## The launch claim: Anthropic, 2026-11-30

On 2026-11-30 Anthropic published four theoretical papers on lattice
cryptography (283 + 114 + 95 + 49 pages) and a Lean 4 formalization,
discovered by an internal research Claude model. The lead paper,
"Galactic quasi-polynomial quantum algorithms for integral and module
lattices", claims a quantum algorithm for module lattices of
polylogarithmic rank over power-of-two cyclotomic rings, solving random
search Module-LWE in time quasi-polynomial in the ring degree n.

What breakclaim records in `claims/anthropic-2026-11-30.json` (read
2026-12-01 from the vibemathlab explainer, updated 2026-11-30 18:45 PT):

- rank bound: **null** - stated only as "polylogarithmic rank:
  d <= log^O(1) n"; no absolute numeric rank bound stated for n = 256
- degree bound: **null** - power-of-two cyclotomic rings of degree n
  (asymptotic variable); the paper instantiates at n = 256 with a
  rank-5 filtration for ML-KEM-512
- complexity: quasi-polynomial in n: n^(poly(k) * log n)
- status: published; confidence: unverified (not yet independently
  verified, not peer reviewed)
- the paper itself says its algorithms are "not practical for the
  parameter sets of ML-KEM and ML-DSA"; CIRG (21 cryptographers,
  statement 2026-11-30) estimates even 2^1000 quantum operations fall
  far below the attack cost for ML-KEM-512 and ML-DSA-44

The fixture records only what the published material states. If a
later version of the paper states absolute bounds, update the fixture
and let `breakclaim diff` catch the change.

## ML-KEM parameters (FIPS 203, 13 Aug 2024)

| Set | Module rank k | n | q | Category |
| --- | --- | --- | --- | --- |
| ML-KEM-512 | 2 | 256 | 3329 | 1 (AES-128) |
| ML-KEM-768 | 3 | 256 | 3329 | 3 (AES-192) |
| ML-KEM-1024 | 4 | 256 | 3329 | 5 (AES-256) |

n = 256 and q = 3329 are fixed for all three sets; security grows by
raising k. NIST recommends ML-KEM-768 as the default. Run
`breakclaim explain mlkem` for the full table, `explain cnsa` for the
CNSA 2.0 / NIST IR 8547 deadlines, and `explain cirg` for how a break
claim gets checked.

## CI gate

```yaml
- run: npm ci && npm run build
- run: node dist/cli.js check
```

`check` reads `breakclaim.json` (inventory + default claim) and exits
1 when any asset needs attention. Save a report as a baseline and
regression-check it on later runs:

```sh
node dist/cli.js evaluate claims/anthropic-2026-11-30.json --inventory breakclaim.json --json > baseline.json
node dist/cli.js diff --baseline baseline.json
```

`diff` flags a worsened asset verdict, a new claim, or a claim status
advance (title-only -> preprint -> published -> peer-reviewed ->
independent-reproduction).

## Claim and inventory formats

A claim file (`claims/*.json`):

```json
{
  "id": "anthropic-2026-11-30",
  "title": "Galactic quasi-polynomial quantum algorithms for integral and module lattices",
  "status": "published",
  "family": "module-lattice",
  "quantum": true,
  "complexity": "quasi-polynomial in ring degree n: n^(poly(k) * log n)",
  "rankBound": null,
  "rankBoundText": "polylogarithmic rank: d <= log^O(1) n",
  "degreeBound": null,
  "keySizeBound": null,
  "source": "https://www.vibemathlab.com/guide/ml-kem-module-lwe-quantum-attack-technical",
  "sourceDate": "2026-11-30",
  "readDate": "2026-12-01",
  "confidence": "unverified"
}
```

An inventory file (`breakclaim.json` or `--inventory <file>`):

```json
{
  "version": 1,
  "yearsToCrqc": 15,
  "defaultClaim": "claims/anthropic-2026-11-30.json",
  "assets": [
    { "id": "tls-main", "scheme": "ML-KEM-768", "use": "key-exchange", "shelfLifeYears": 7, "migrationYears": 5 },
    { "id": "code-signing", "scheme": "RSA-2048", "use": "signature", "shelfLifeYears": 10, "migrationYears": 3 }
  ]
}
```

Known schemes: ML-KEM-512/768/1024, ML-DSA-44/65/87, Falcon-512/1024,
RSA-1024/2048/3072/4096, X25519, P-256, P-384, AES-128/192/256,
SLH-DSA-128s. An unknown scheme is an input error (exit 2), not a
silent skip.

Synthetic fixtures in `claims/` (labelled SYNTHETIC, invented to
exercise the verdict rules) cover the cases the launch claim cannot:
a classical RSA-1024 break (ROTATE-NOW), a rank-2 lattice claim
(ML-KEM-512 AT-RISK vs ML-KEM-768 NOT-REACHED), Grover on AES-128
(UNAFFECTED with the halve note), and a title-only claim (MONITOR
ceiling). See `examples/README.md` for the commands.

## Rivals

| Rival | What it does | Where breakclaim differs |
| --- | --- | --- |
| quantakrypto qScan (`@quantakrypto/qscan`) | Scans code for quantum-vulnerable crypto, readiness score, SARIF/CBOM, CNSA 2.0 / NIST IR 8547 mandate gate, MCP, GitHub Action, live TLS probe | The strongest PQC scanner, but a code scanner: it answers "what crypto is in my code", not "does this break claim reach the parameters I run". No claim concept, no Mosca per asset. |
| PQBlocks pqblocks-scan (PyPI 0.1.0) | Code + TLS cipher inventory, CBOM 1.6, SARIF, grade A-F (CARS score), CNSA 2.0 / IR 8547 deadlines | Same scanner axis as qScan; alpha; no claim evaluation. |
| Quantum Migration Toolkit (Savaid Khan) | Scans 9+ languages, 18 patterns, auto-remediation with a local LLM, SARIF/CBOM | Scanner + remediation; no claim evaluation; remediation uses an LLM (breakclaim is deterministic, no LLM). |
| Mosca calculators (web) | Interactive X+Y>Z table for one asset | Web-only, one asset at a time, no inventory, no claim, no CI gate, no baseline diff. breakclaim is Mosca as a runnable check over a whole inventory, tied to a claim. |
| Cloudflare Radar pq | Checks one domain for X25519MLKEM768 negotiation | One domain, live TLS only, no claim, no inventory. |
| IBM Quantum Safe, SandboxAQ, Keyfactor, AppViewX, DigiCert PQC | Enterprise crypto-agility platforms with inventory | Commercial SaaS: needs an inventory upload or an agent; no local offline claim evaluation, no zero-dependency CLI. |

## Where rivals beat us

- qScan scans 14 languages and emits SARIF/CBOM/MCP/a GitHub Action.
  breakclaim does not scan code at all: the inventory is written by
  hand or imported, and there is no SARIF export in v0.1.0.
- pqblocks-scan grades A-F on the CARS score. breakclaim has no
  comparable single grade.
- The Mosca web calculators explain the rule better to a newcomer than
  a CLI table does.
- Cloudflare Radar probes live TLS for real. breakclaim never probes
  the network in evaluate/check/diff.
- breakclaim does not replace a scanner. It answers the question
  scanners do not ask: does this specific break claim reach the
  parameters I run? Use both: a scanner builds the inventory,
  breakclaim judges the claim against it.

## Honest limits

- Claims are not yet independently verified and not peer reviewed
  (Anthropic papers, 2026-11-30). breakclaim never claims a break is
  real and never claims RSA or ML-KEM is broken.
- A verdict is only as good as the claim file and the inventory. A
  wrong inventory gives a wrong verdict; an overstated claim bound
  gives an overstated verdict. Record bounds only as the source states
  them.
- Asymptotic bounds cannot be compared with fixed parameter sets, so
  those assets stay at MONITOR. That is a deliberate ceiling, not a
  gap to paper over.
- No live TLS probing, no code scanning, no CBOM import, no claim
  feed. Those are roadmap items, not v0.1.0 features.
- The Mosca horizon Z = 15 is a planning assumption from the GRI 2025
  band, not a prediction of when a CRQC arrives.
- This tool performs no live cryptographic operations. It implements
  no lattice algorithm and runs no attack.

## Roadmap

- SARIF export for the CI gate.
- CBOM import, so a scanner-built inventory feeds evaluate directly.
- Live TLS probe (opt-in, separate command; evaluate/check/diff stay
  offline).
- Claim feed watch: re-evaluate when a tracked claim changes status.
- More schemes (ML-DSA signing assets in Mosca scope notes, hybrid
  X25519MLKEM768 as a first-class scheme).

## Not affiliated with breakcheck

breakclaim is not affiliated with breakcheck (an unrelated CI failure
tool). Similar name, different project, different axis.

## License

MIT. See [LICENSE](LICENSE).
