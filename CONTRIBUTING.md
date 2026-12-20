# Contributing

Thanks for helping. This file covers setup, the checks a change must pass and what a pull request needs.

## Setup

1. Node 22.22.2 or newer (`nvm use` reads `.nvmrc`).
2. `npm ci` to install the exact versions in `package-lock.json`. Do not run `npm audit fix --force`; see [DEPENDENCIES.md](DEPENDENCIES.md) for why the overrides exist.
3. For the Wallet Lab and browser tests, install the Agave Solana CLI (`solana-test-validator` on your PATH). The [browser test setup](README.md#browser-tests) also installs Playwright's Chromium.

## Checks

Run these before you open a pull request. Also run `npm audit --audit-level=high`.

```bash
npm run check:secrets
npm run typecheck
npm run lint
npm test          # also runs npm run check:bigint
npm run build
```

Also run `npm run test:e2e` when you touch the connect flow, the cluster guard, the Demo Wallet or the deeplink code. Follow the [browser test setup](README.md#browser-tests) so Playwright can start its own services on the default ports.

## Branches and pull requests

- Branch from `main`, one change per branch, and open the pull request against `main`.
- Keep commits small, each with a short imperative subject and a body that says what was wrong and what changes.
- Say in the pull request what changed, which checks you ran and what you could not run.
- Update the README when a command, variable or behavior it describes changes.
- A change to a dependency or an override needs a fresh `npm audit` and the full checks, and a line in DEPENDENCIES.md.

## Never commit

- Secrets, keypair files, `.env` files (only `.env.example` is tracked) or anything under `.localnet/`.
- Real wallet addresses, signed transaction bytes or private screen captures.

Security problems go through [SECURITY.md](SECURITY.md), not a public issue.

## License

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE) of this repository.
