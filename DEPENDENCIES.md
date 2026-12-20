# Dependency decisions

Verified with Node 22.22.2 and the committed npm lockfile. Use `nvm use` and `npm ci`; do not substitute `npm audit fix --force`.

- `bigint-buffer` is resolved to the small, MIT, pure-JavaScript implementation in `vendor/bigint-buffer`. This removes the native binding affected by [GHSA-3gc7-fjrx-p6mg](https://github.com/advisories/GHSA-3gc7-fjrx-p6mg), for which no upstream patched release is listed. The override is a source replacement, not a renamed copy of the vulnerable implementation. `npm run check:bigint` verifies the actual module resolved by Solana, endian vectors, integer boundaries and overflow rejection. No native addon can load from this implementation.
- `rpc-websockets` 9.3.5 with `uuid` 11.1.1 uses compatible CommonJS exports and fixes Playwright collection on Node 22. The UUID pin includes the bounds-check fix. Do not update these separately without rerunning test discovery, WebSocket confirmations and browser suites.
- `jayson` 5.0.0 removes the old UUID and streaming JSON dependency chain. Solana uses its browser JSON-RPC client, whose request/response callback API is exercised by the local-chain and browser tests.
- `minimatch` 11.0.12 replaces the vulnerable glob matcher used by development tooling (11.0.1 is affected by GHSA-cf2h-pxjq-68xw and GHSA-c859-jr93-m5j4). Lint and type checks exercise the updated toolchain.
- `cross-spawn` 7.1.2 (ESLint, development only) and `ws` 8.23.2 and 7.5.15 (Node-side WebSocket client of `@solana/web3.js`, `jayson` and `rpc-websockets`, used by the seed, relay and e2e scripts; the browser bundle uses the browser's own WebSocket) are lockfile updates within their existing ranges, for GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f and GHSA-37g9-w4hg-h9qr.

## Audit snapshot

`npm audit` on 2026-12-11: 0 critical, 0 high, 0 moderate and 0 low affected package entries. Counts include transitive parent packages, not distinct vulnerabilities. Run `npm audit --audit-level=high` to check for high or critical findings. A lockfile update requires a new audit and the full tests.

See `THIRD_PARTY_NOTICES.txt` for source and license information. Dependency checks do not replace a review of this application or an independent audit before real-funds use.
