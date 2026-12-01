# Examples

- `inventory.json` - the three-asset inventory `breakclaim init` scaffolds
  (ML-KEM-768 TLS, RSA-2048 code signing, X25519 VPN).
- `inventory-full.json` - six assets across four families, for trying the
  synthetic claims:
  - `breakclaim evaluate ../claims/synthetic-mlkem512-rank2.json --inventory inventory-full.json`
    shows ML-KEM-512 AT-RISK and ML-KEM-768 NOT-REACHED on the same claim.
  - `breakclaim evaluate ../claims/synthetic-rsa1024-classical.json --inventory inventory-full.json`
    shows RSA-1024 ROTATE-NOW and RSA-2048 NOT-REACHED.
  - `breakclaim evaluate ../claims/synthetic-grover-aes128.json --inventory inventory-full.json`
    shows AES-128 UNAFFECTED on the claim itself (Grover only halves
    effective strength); the HNDL-EXPOSED verdicts in this inventory
    come from Mosca, not from Grover.
  - `breakclaim evaluate ../claims/synthetic-title-only-lattice.json --inventory inventory-full.json`
    shows lattice assets at MONITOR and everything else UNAFFECTED.
