#!/usr/bin/env bash
# Capture the demo transcript from the REAL CLI (no hand-edited output).
# Runs from inside a scratch dir with relative paths, so the transcript
# never contains the builder's absolute paths. Fixtures are local files.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SCRATCH=/tmp/breakclaim-demo
BIN="$SCRATCH/bin"
rm -rf "$SCRATCH"
mkdir -p "$BIN" "$ROOT/demo" "$SCRATCH/claims" "$SCRATCH/examples"
ln -sf "$ROOT/dist/cli.js" "$BIN/breakclaim"
chmod +x "$ROOT/dist/cli.js"
cp "$ROOT/claims/synthetic-mlkem512-rank2.json" "$SCRATCH/claims/"
cp "$ROOT/examples/inventory-full.json" "$SCRATCH/examples/"
export PATH="$BIN:$PATH"

OUT="$ROOT/demo/transcript.txt"
cd "$SCRATCH"
{
  echo "# breakclaim demo - real CLI output"
  echo "# (the Anthropic lattice claim of 2026-11-30, evaluated against"
  echo "#  the scaffold inventory; the rank-2 claim is a SYNTHETIC"
  echo "#  fixture that splits ML-KEM-512 from ML-KEM-768.)"
  echo ""
  echo "$ breakclaim init demo-crypto"
  breakclaim init demo-crypto
  echo ""
  echo "$ cd demo-crypto"
  cd demo-crypto
  echo ""
  echo "$ breakclaim evaluate claims/anthropic-2026-11-30.json --inventory breakclaim.json"
  breakclaim evaluate claims/anthropic-2026-11-30.json --inventory breakclaim.json || echo "exit: $?"
  echo ""
  echo "$ breakclaim check"
  breakclaim check || echo "exit: $?"
  echo ""
  echo "$ breakclaim evaluate claims/anthropic-2026-11-30.json --inventory breakclaim.json --json > baseline.json"
  breakclaim evaluate claims/anthropic-2026-11-30.json --inventory breakclaim.json --json > baseline.json || echo "exit: $?"
  echo ""
  echo "$ breakclaim diff --baseline baseline.json"
  breakclaim diff --baseline baseline.json || echo "exit: $?"
  echo ""
  echo "$ breakclaim explain mosca"
  breakclaim explain mosca || echo "exit: $?"
  echo ""
  echo "$ cd .."
  cd ..
  echo ""
  echo "$ breakclaim evaluate claims/synthetic-mlkem512-rank2.json --inventory examples/inventory-full.json"
  breakclaim evaluate claims/synthetic-mlkem512-rank2.json --inventory examples/inventory-full.json || echo "exit: $?"
} > "$OUT" 2>&1

echo "transcript written: $OUT ($(wc -l < "$OUT") lines)"
