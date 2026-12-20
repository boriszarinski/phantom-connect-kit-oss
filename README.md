![Phantom Connect Kit — Wallet connections for desktop and mobile](cover.png)

# Phantom Connect Kit

Connect Phantom on desktop, on a phone and on a local validator: injected provider and wallet adapter on desktop, an Open in Phantom link on a phone, the encrypted `v1/connect` deeplink round trip, a genesis-hash cluster guard, sign-only transfers submitted to any RPC, Sign-In-With-Solana, and a dev-only test wallet for localnet.

## What it uses

React and TypeScript render Wallet Lab. Vite builds it and Tailwind styles it. Solana Wallet Adapter and web3.js handle wallet connections and transactions. TweetNaCl protects mobile deep links.

**Local setup** · Node.js 22.22.2 and npm. Use the simulated wallet with the Solana CLI and a local validator. Real mobile testing needs Phantom and a reachable HTTPS origin.

[Run it locally](#quickstart)

![Wallet Lab demo: desktop segment at 2x speed](docs/media/demo.gif)

All wallets in these captures are **simulated**: a Demo Wallet on the desktop and a Phantom simulator on the phone. Real Phantom cannot run in headless Chromium and cannot reach a local validator. See [Mobile and Phantom notes](#mobile-and-phantom-notes) and [docs/REAL_PHONE.md](docs/REAL_PHONE.md).

| Desktop, guard refusing a devnet-hash RPC | Phone, Open in Phantom sheet | Phone, pre-connect step | Phone, Path B confirmed |
| --- | --- | --- | --- |
| ![guard](docs/media/04-guard-refused.png) | ![sheet](docs/media/08-mobile-sheet.png) | ![preconnect](docs/media/09-mobile-preconnect.png) | ![confirmed](docs/media/12-mobile-confirmed.png) |

Full videos: [docs/media/demo.mp4](docs/media/demo.mp4) (desktop, 1280x720) and [docs/media/demo-mobile.mp4](docs/media/demo-mobile.mp4) (phone, 390x844).

## Why

"Make Phantom work on desktop and on a phone, as a dApp or by pinging Phantom" has four separate answers, and each fails somewhere:

- On desktop the extension injects `window.phantom.solana`. Wallet Standard finds it.
- On a phone browser nothing is injected. Phantom's in-app browser injects it, so the page must send the user there with a real link.
- A user who wants to stay in Chrome or Safari needs the encrypted deeplink round trip and a redirect back.
- Phantom cannot add a custom RPC, so a local validator can never be sent a transaction by Phantom. The page has to build the transaction against its own RPC, ask the wallet to sign only, and submit the bytes itself.

This repo implements all four, shows which one was chosen live, and refuses to sign when the RPC is not the cluster the page thinks it is.

## Features

- **Decision tree in code** (`src/shared/phantom.ts`) and live in the app (the Path inspector).
- **ConnectSheet** (`src/shared/ConnectSheet.tsx`): a centered dialog on desktop, a bottom sheet under 640 px with a drag handle and safe-area padding. States: idle, Opening Phantom with a pulsing ring, Waiting for approval with a 15 s timeout and Retry, connected, rejected, wrong network.
- **Open in Phantom**: a real anchor to `https://phantom.app/ul/browse/<url>?ref=<origin>` with a plain-words pre-connect step.
- **Path B deeplink** (`src/lib/deeplink`): `v1/connect` and `v1/signTransaction`, nacl box encryption, a 30 minute session, error parsing, URL cleanup.
- **Cluster guard** (`src/shared/cluster.ts`): genesis hashes, loopback-only localnet, a red banner that blocks signing.
- **Sign-only submit** (`src/shared/tx.ts`): `signThenSend` never asks a wallet to send.
- **Sign-In-With-Solana** (`src/lib/siws.ts`): build, parse, check, verify, single-use nonces.
- **Demo Wallet** (`src/shared/BurnerWalletAdapter.ts`): a per-tab keypair that registers only when the guard says localnet.
- **Optional Mobile Wallet Adapter** (`VITE_ENABLE_MWA=1`) for Android Chrome.
- **Wallet Lab** (`src/app`): a single page that exercises everything against a local validator.
- **Phantom simulator** (`e2e/phantom-sim.ts`): plays Phantom's side of the deeplink protocol for tests and the demo video.

## Architecture

```mermaid
flowchart TD
  A[Page loads] --> B{Injected provider?<br/>window.phantom.solana.isPhantom}
  B -- yes --> C[1. Wallet Standard + wallet-adapter connect<br/>desktop extension or Phantom in-app browser]
  B -- no --> D{Mobile user agent?}
  D -- no --> E{localnet and<br/>VITE_ENABLE_BURNER=1?}
  E -- yes --> F[5. Demo Wallet<br/>guard must say localnet]
  E -- no --> G[Install Phantom link]
  D -- yes --> H[2. Open in Phantom<br/>anchor to /ul/browse/url?ref=origin<br/>pre-connect sheet]
  D -- yes --> I[3. Connect with deeplink<br/>v1/connect, redirect to /phantom-callback]
  D -- android --> J[4. optional MWA<br/>VITE_ENABLE_MWA=1]
  C --> K[signTransaction only]
  F --> K
  I --> L[v1/signTransaction, sign only]
  K --> M[sendRawTransaction to the configured RPC]
  L --> M
  M --> N[confirm with blockhash strategy]
```

```mermaid
sequenceDiagram
  participant App as App (phone browser)
  participant P as Phantom
  participant RPC as Configured RPC
  App->>App: nacl.box keypair, secret in sessionStorage (30 min)
  App->>P: /ul/v1/connect?app_url&dapp_encryption_public_key&redirect_link&cluster=devnet
  P-->>App: /phantom-callback?phantom_encryption_public_key&nonce&data
  App->>App: box.before(phantomPk, secret), open data, {public_key, session}
  App->>RPC: getLatestBlockhash, build transfer
  App->>P: /ul/v1/signTransaction?payload=encrypt({transaction, session})
  P-->>App: /phantom-callback?step=signed&nonce&data
  App->>RPC: sendRawTransaction(signed bytes), confirm
```

Layout of the single package: `src/shared` (canonical shared module), `src/lib` (importable deeplink and SIWS code), `src/app` (Wallet Lab), `scripts`, `e2e`.

## Quickstart

Prerequisites:

- Node 22.22.2 or newer (`nvm use` reads `.nvmrc`) with the npm that ships with it.
- For the interactive demo and browser tests, install the Solana CLI from Agave and put `solana-test-validator` on your PATH. The browser tests also need Playwright's Chromium.

Install from the lockfile and run the checks. None of them needs a validator:

```bash
npm ci                        # exact versions from package-lock.json; .npmrc sets legacy-peer-deps
npm run typecheck
npm run lint
npm test                      # runs check:bigint first, then the vitest unit tests
npm run build                 # type check plus vite build into dist/
npm run check:secrets         # fails if a key, secret-length base58 string or env file is tracked
```

### Interactive Wallet Lab

Start the local validator, then run the relay and the dev server in separate terminals:

```bash
npm run localnet:start        # validator on 127.0.0.1:28899, seeds a demo mint, writes .env.localnet
ENABLE_DEV_FAUCET=1 npm run relay   # optional, second terminal: explorer relay and dev token faucet on :28877
npm run dev                   # third terminal: Wallet Lab on http://127.0.0.1:25173
```

On localnet the Wallet Lab defaults to the Demo Wallet, airdrops SOL from the local faucet, sends SOL or the demo SPL token, and links the transaction to Solana Explorer through the relay.

When finished, stop `npm run dev` and `npm run relay` with Ctrl+C in their terminals, then run `npm run localnet:stop` from the checkout that started the validator.

### Browser tests

After `npm ci`, stop any manually started relay and Vite server before running Playwright. The suite starts and stops its own relay (`28877`), mock RPC (`28878`) and Vite server (`25173`). Keep the default ports in `scripts/ports.env`. The guard test uses `http://127.0.0.1:28899` directly.

```bash
npx playwright install chromium
npm run test:e2e
```

Playwright starts a local validator when needed and stops it after testing. If the same checkout already has a healthy validator on port `28899`, Playwright reuses it. Run `npm run localnet:stop` separately when done with a reused validator.

### Record the demo

After installing Playwright's Chromium and FFmpeg, run `npm run demo:video` to record the demo media. Run it separately from the interactive demo and browser tests so it can start its own relay, mock RPC and preview server.

Other commands: `npm run localnet:status`, `npm run localnet:reset`, `npm run build:localnet`, `npm run preview`, `npm run check:bigint`.

### Point Solana Explorer at the local chain

With the validator running, start the relay if it is not already running:

```bash
ENABLE_DEV_FAUCET=1 npm run relay
```

Open `https://explorer.solana.com/?cluster=custom&customUrl=http%3A%2F%2F127.0.0.1%3A28877`. The relay forwards Explorer's calls to the local validator and adds the CORS and Private Network Access headers Chrome needs before a public https site may call a loopback address. The Wallet Lab's explorer links are already built this way. Explorer may still ask you to allow local network access in the browser.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `VITE_CLUSTER` | `localnet` | `localnet`, `devnet` or `mainnet-beta`. |
| `VITE_RPC_URL` | loopback RPC for localnet, public RPC otherwise | Override the RPC URL. |
| `VITE_RELAY_URL` | `http://127.0.0.1:28877` | Relay used for Explorer links and the dev token faucet. |
| `VITE_ENABLE_BURNER` | unset | `1` enables the Demo Wallet. It still registers only when the genesis guard says localnet. |
| `VITE_ENABLE_MWA` | unset | `1` registers the Mobile Wallet Adapter on Android. |
| `VITE_ALLOW_MAINNET` | unset | `1` allows signing on mainnet-beta. Off by default, with a red banner. |
| `VITE_PHANTOM_UL_BASE` | `https://phantom.app/ul` | Phantom universal link base. Phantom docs now say `phantom.com`, tests accept both. |
| `VITE_DEMO_MINT` | written by seed | Demo SPL mint address (public). |
| `VITE_APP_NAME` | `Wallet Lab` | Name used in the SIWS statement. |
| `VITE_MOCK_RPC_URL` | unset | Demo and e2e only: shows a "Use mock devnet-hash RPC" button. |
| `ENABLE_DEV_FAUCET` | unset | `1` turns on `POST /faucet/token` in the relay. Needs a green localnet guard. |
| `FAUCET_KEYPAIR` | `.localnet/keys/payer.json` | Explicit path of the faucet key. Never defaults outside the repo. |

All ports live in `scripts/ports.env` (rpc 28899, ws 28900, gossip 28909, dynamic 28999 to 29029, faucet 29899, relay 28877, vite 25173, mock RPC 28878, preview 25174). The shell scripts source it. Vite, vitest and Playwright read it through `scripts/ports.ts`.

## Clusters

`Cluster = 'localnet' | 'devnet' | 'mainnet-beta'`. Localnet is the default.

`assertClusterMatches(connection, cluster)` reads `getGenesisHash` and returns `{ ok, cluster, genesisHash, reason? }`:

| Cluster | Genesis hash | Accepted when |
| --- | --- | --- |
| mainnet-beta | `5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d` | the RPC reports exactly this hash |
| devnet | `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG` | the RPC reports exactly this hash |
| testnet | `4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY` | (known so localnet can refuse it) |
| localnet | any other hash | the hash is not a public one **and** the RPC host is loopback |

These hashes were checked against the live public RPCs when this repo was built. The `ClusterChip` shows the verdict and a short hash. A red `GuardBanner` says "Refusing to sign", and every send button is disabled while the guard is red. An RPC that is down fails closed. `scripts/localnet.sh` makes the same check in bash before it seeds.

## Mobile and Phantom notes

**Which path to choose**

| Situation | Path |
| --- | --- |
| Desktop with the Phantom extension | Injected provider, normal connect. |
| Phantom's in-app browser on a phone | Injected provider. This is how the app "works as a dApp" inside Phantom. |
| Phone, user is fine switching apps | **Open in Phantom**: the page reopens inside Phantom and the injected path runs. |
| Phone, user wants to stay in Chrome or Safari | **Connect with deeplink**: Path B, then Sign via Phantom. |
| Android Chrome with a Mobile Wallet Adapter wallet | Optional, `VITE_ENABLE_MWA=1`. |
| Local validator, no Phantom | Demo Wallet. |

**Open in Phantom.** `phantomBrowseUrl()` returns `${PHANTOM_UL_BASE}/browse/${encodeURIComponent(href)}?ref=${encodeURIComponent(origin)}`. Phantom says this must be a link the user clicks, so the sheet renders a real `<a>`. The e2e test checks the element is an anchor and the href matches `^https://phantom\.(app|com)/ul/browse/.+\?ref=`.

**Phantom injects only on https, localhost and 127.0.0.1**, never on plain http LAN IPs or in iframes. The Path inspector prints a diagnostics line when the page is not a secure context. A real phone needs a public https URL, for example a `cloudflared tunnel` (not installed by this repo) or a deployed preview. See [docs/REAL_PHONE.md](docs/REAL_PHONE.md).

**Path B (deeplink).** The connect URL is `${PHANTOM_UL_BASE}/v1/connect?app_url&dapp_encryption_public_key&redirect_link&cluster`, where `redirect_link` is `${origin}/phantom-callback`. A new `nacl.box` keypair is made per session, and its secret is kept in `sessionStorage` for 30 minutes so it survives the app switch. The callback reads `phantom_encryption_public_key`, `nonce` and `data`, derives `box.before(phantomPk, secret)`, opens the box and reads `{public_key, session}`. `errorCode` and `errorMessage` are handled as query params and as a JSON blob. The URL is then stripped with `history.replaceState`. Signing uses `v1/signTransaction` with `payload = encrypt({transaction: base58(tx), session})`, the reply is decrypted, and the page sends the bytes with `sendRawTransaction`. The deprecated `signAndSendTransaction` deeplink is never used.

Phantom does not accept `localnet`, so the connect URL asks for `devnet` and the UI says so.

For static hosts without an SPA fallback, `public/404.html` saves the requested path, goes to `/`, and `src/app/main.tsx` restores it before the app reads the callback. Vite dev and preview already fall back to `index.html`.

**What Phantom cannot do on localnet.** Phantom lists only Devnet and Testnet for Solana (Testnet Mode) and has no custom RPC, so it can never send to a local validator, and it may warn that a transaction "may fail" because it checks a chain where the local blockhash does not exist. That is also why a local signature cannot be replayed with real funds. On localnet this kit signs with the Demo Wallet.

**Honest testing note.** Automated tests simulate Phantom. The Playwright tests and the demo video use the Demo Wallet and `e2e/phantom-sim.ts`, a function that plays Phantom's side of `v1/connect` and `v1/signTransaction` with tweetnacl and a throwaway keypair, wired with `page.route` on the Phantom host and a 302 to `redirect_link`. It proves our side of the protocol and nothing about Phantom's current app. Run the real-phone checklist before you ship.

## Sign-Only Submit

```ts
import { signThenSend, transferSolTx } from './src/shared/tx'

const sig = await signThenSend(wallet, transferSolTx(wallet.publicKey, to, lamports), connection)
```

`signThenSend` sets the fee payer and a recent blockhash from the configured connection, calls `signTransaction` only, sends the raw bytes with `sendRawTransaction`, confirms with the blockhash strategy and returns the signature. The unit test uses a wallet double that throws if `signAndSendTransaction` or `sendTransaction` is called.

Replay window: a signed transaction stays valid until its blockhash expires, roughly 60 to 90 seconds on a public cluster. A localnet blockhash does not exist elsewhere, so a localnet signature is useless on devnet or mainnet. On a public cluster, treat signed bytes as a bearer instruction until `lastValidBlockHeight` passes: do not log or store them.

## Sign-In-With-Solana

Message format:

```text
{domain} wants you to sign in with your Solana account:
{address}

{statement}

URI: {uri}
Cluster: {cluster}
Nonce: {nonce}
Issued At: {ISO 8601}
Expiration Time: {ISO 8601}
```

Defaults: 5 minute TTL, a 16 byte random nonce in base58, 30 second not-before skew, signature verified with `tweetnacl` `sign.detached.verify` against the base58 address bytes, nonce single use. The statement is generic: "Sign in to <appName>. This request does not cost anything."

Server sample (any framework; a persistent store replaces the in-memory `NonceStore`):

```ts
import { NonceStore, buildChallenge, verifySignIn } from './src/lib/siws'
import bs58 from 'bs58'

const store = new NonceStore() // use a database or cache with the same issue and consume semantics
const DOMAIN = 'app.example.com'

// GET /auth/challenge?address=...
export function challenge(address: string) {
  const nonce = store.issue()
  return buildChallenge({ domain: DOMAIN, address, uri: `https://${DOMAIN}`, cluster: 'devnet', nonce, appName: 'Example' })
}

// POST /auth/verify { message, signature }
export function verify(body: { message: string; signature: string }) {
  const result = verifySignIn({
    message: body.message,
    signature: bs58.decode(body.signature),
    domain: DOMAIN,
    cluster: 'devnet',
    store,
  })
  if (!result.ok) throw new Error(result.reason)
  return { address: result.address } // issue your own session here
}
```

A full sign-in server is out of scope for this repo. The unit tests cover a valid message, a wrong domain, expiry, a cluster mismatch, a bad signature and a nonce replay.

## Security notes

- Keys live only in gitignored files under `.localnet/keys` (mode 0600), or in a tab's `sessionStorage` for the Demo Wallet. Nothing reads `~/.config/solana` or any other wallet implicitly. Key paths are explicit env or arguments, and defaults point only into this repo's `.localnet`.
- No secret goes on a command line or into a log. A unit test fails if any source under `src/lib` or `src/shared` calls `console`, and another checks a full deeplink round trip logs nothing.
- The guard blocks signing on a mismatched RPC. Mainnet needs `VITE_ALLOW_MAINNET=1`.
- The dev token faucet runs only with `ENABLE_DEV_FAUCET=1` and a green localnet guard, and it caps each request.
- `scripts/check-no-secrets.sh` fails if a 64 byte keypair JSON, a secret length base58 string or an env file is tracked.
- Out of scope: Phantom, the validator, a production nonce store, rate limiting, session issuance after SIWS.
- The Agave `solana-test-validator` binds its RPC and faucet on all interfaces even with `--bind-address 127.0.0.1` (that flag covers its other ports). Do not run it on an untrusted network. Local funds are worthless, but treat the ports as open. The relay and mock RPC bind 127.0.0.1 only.
- **Not audited.** See [SECURITY.md](SECURITY.md).

## Project layout

```text
src/shared/    cluster.ts, phantom.ts, BurnerWalletAdapter.ts, tx.ts, mwa.ts, ConnectSheet.tsx, theme.css, ui/*
src/lib/       deeplink/ (crypto, urls, session, callback, sign), siws.ts, index.ts (public exports)
src/app/       Wallet Lab (main.tsx, App.tsx, components/)
scripts/       localnet.sh, seed.ts, explorer-relay.ts, mock-rpc.ts, demo-video.sh, check-no-secrets.sh, ports.env
e2e/           phantom-sim.ts, desktop, guard and mobile specs, demo.spec.ts, captions.ts
docs/          REAL_PHONE.md, media/ (also reachable as docs/demo)
```

`src/shared` is written to be copied into other apps as one folder. Copy it as is and keep the file names and exports.

The UI primitives (digit roll, animated list, donut, buttons) are written for this repo. No 21st.dev source is pasted.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, the checks to run and what a pull request needs.

## License

MIT, copyright Contributors. See [LICENSE](LICENSE).

## Known limitations

This is an experimental starter, not a production-certified wallet SDK.

- **Simulated Phantom only.** Automated desktop and phone-viewport tests use simulated Phantom providers and encrypted deeplink callbacks on a real local validator. Complete `docs/REAL_PHONE.md` with actual Phantom before claiming real-phone compatibility.
- **No localnet in Phantom.** Phantom has no custom RPC, so on a local validator the kit signs with the Demo Wallet, and the deeplink asks Phantom for `devnet`.
- **Demo nonce store.** Production SIWS still needs a shared, persistent nonce store; `NonceStore` is in memory.
- **Not audited.** See [SECURITY.md](SECURITY.md).
- **Dependency audit drifts.** The lockfile was clean on the date in [DEPENDENCIES.md](DEPENDENCIES.md). New advisories appear later: run `npm audit --audit-level=high` and update the lockfile when it fails.
- **One large bundle.** `npm run build` emits a single JavaScript chunk of about 970 kB (300 kB gzipped); the optional Mobile Wallet Adapter is not split out, because the wallet adapter also imports it statically.
- **LGPL dependency.** `rpc-websockets` (pulled in by `@solana/web3.js`) is LGPL-3.0-only. A distributed bundle must meet its terms; see [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).
- **Open validator ports.** The Agave validator binds its RPC and faucet on all interfaces (see Security notes).

### Upgrading from an earlier version

Deeplink `sendSignedTransaction` now requires `expectedMessage` (base58 `tx.serializeMessage()`) in its strategy. Save it with the pending request before leaving for Phantom. A callback that changes the recipient, amount, instructions, fee payer or blockhash is rejected before broadcasting. Pending requests from older versions must be started again. See [DEPENDENCIES.md](DEPENDENCIES.md).
