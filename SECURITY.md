# Security

phantom-connect-kit is example and starter code. It has not been audited.

## Reporting a problem

Use **Security → Report a vulnerability** if available. Otherwise contact the maintainer privately. Keep exploit details, credentials and signed transactions out of public issues.

## What is in scope

- The cluster guard (`src/shared/cluster.ts`) accepting a public cluster as localnet.
- The Demo Wallet (`src/shared/BurnerWalletAdapter.ts`) registering outside a local validator.
- The deeplink code (`src/lib/deeplink`) leaking the dapp secret key, the session token or a signed transaction.
- The SIWS helpers (`src/lib/siws.ts`) accepting a message for another domain, cluster, expired time or reused nonce.
- The dev relay and token faucet (`scripts/explorer-relay.ts`) forwarding to a non-loopback host or minting while off.

## What is out of scope

- Phantom itself, the Solana validator and any wallet other than the simulated ones in this repo.
- The in-memory `NonceStore`: it is a demo. A real server needs a shared store (see the README server sample).
- Anything that needs a user to approve a transaction they should not approve.

## Handling rules this repo follows

- Keys exist only in gitignored files under `.localnet/keys` (mode 0600) or in a tab's `sessionStorage` for the Demo Wallet.
- No secret is passed as a command line argument or printed. `scripts/check-no-secrets.sh` checks tracked files for secrets.
- Signing is blocked while the genesis guard is red, and on mainnet-beta unless `VITE_ALLOW_MAINNET=1`.
- A signed transaction is sent once by the page. It stays valid until its blockhash expires, so do not log or store signed bytes.

Dependency overrides and their verification are documented in [DEPENDENCIES.md](DEPENDENCIES.md). `npm ci`, `npm run check:bigint` and `npm audit --audit-level=high` are release checks. A green dependency audit is not a security audit of this application.
