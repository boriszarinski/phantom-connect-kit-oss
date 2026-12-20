#!/usr/bin/env bash
# Fails when a tracked file looks like a secret: a 64-number keypair JSON, a base58 string of secret
# key length, or any .env file other than .env.example. Run in CI and before every commit.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

fail=0
files="$(git ls-files)"

# 1. tracked .env files
while IFS= read -r f; do
  case "$(basename "$f")" in
    .env.example) ;;
    .env|.env.*) echo "tracked env file: $f"; fail=1 ;;
  esac
done <<<"$files"

# 2. a 64 byte keypair JSON array: [n,n,...] with exactly 64 numbers
while IFS= read -r f; do
  [[ -f "$f" ]] || continue
  if grep -Iqs -E '\[ *([0-9]{1,3} *, *){63}[0-9]{1,3} *\]' "$f"; then echo "possible 64-byte keypair JSON in: $f"; fail=1; fi
done <<<"$files"

# 3. a base58 string of secret length (86 to 90 chars). Addresses are 32 to 44, signatures 86 to 88:
#    signatures are allowed only inside test files, which use fixed placeholder strings.
while IFS= read -r f; do
  [[ -f "$f" ]] || continue
  case "$f" in *.test.ts|package-lock.json|docs/media/*|*.svg) continue ;; esac
  if grep -Iqs -E '(^|[^1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{86,90}([^1-9A-HJ-NP-Za-km-z]|$)' "$f"; then echo "possible base58 secret key in: $f"; fail=1; fi
done <<<"$files"

# 4. private key markers
if git grep -Iq -E 'BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY' -- . ':!scripts/check-no-secrets.sh'; then echo "private key block tracked"; fail=1; fi

if [[ "$fail" -ne 0 ]]; then echo "check-no-secrets: FAILED" >&2; exit 1; fi
echo "check-no-secrets: ok ($(wc -l <<<"$files" | tr -d ' ') tracked files)"
