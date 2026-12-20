# Trying it on a real phone

The automated tests simulate Phantom. This page is the checklist for the real thing. Real Phantom cannot reach a
local validator and Phantom cannot add a custom RPC, so a real-phone run uses **devnet**.

## What you need

- A phone with Phantom installed and a wallet in it.
- A public **https** URL for this app. Phantom injects its provider only on https, localhost and 127.0.0.1, never on a
  plain http LAN address (`http://192.168.x.x:25173` will not work), and never inside an iframe.
- Some devnet SOL in that wallet (the Solana devnet faucet at https://faucet.solana.com).

## 1. Serve the app over https

Run the app against devnet, with the Demo Wallet off (the Demo Wallet exists only for localnet):

```bash
VITE_CLUSTER=devnet npx vite          # vite on 127.0.0.1:25173, no .env.localnet loaded
```

Open a tunnel to it. `cloudflared` is not installed by this repo (install it from Cloudflare's downloads page first):

```bash
cloudflared tunnel --url http://127.0.0.1:25173
```

The command prints an `https://<random>.trycloudflare.com` URL. `vite.config.ts` already lists
`.trycloudflare.com`, `.ngrok-free.app` and `.loca.lt` under `server.allowedHosts`. For another tunnel host, add it there,
otherwise vite answers "Blocked request. This host is not allowed".

A deployed preview (any static host with https) works as well. For a host without SPA fallback, `public/404.html` keeps
`/phantom-callback` working (see the README).

## 2. Put Phantom on devnet

Phantom, Settings, Developer Settings, turn on **Testnet Mode**. For Solana it lists only Devnet and Testnet. There is no
custom RPC. Pick Devnet.

## 3. Walk the paths

Open the tunnel URL in the phone's normal browser (Chrome or Safari), not inside Phantom.

| Step | Expect |
| --- | --- |
| Path inspector | "Android, no provider" or "iOS, no provider", chosen path "Open in Phantom (browse link)". |
| Tap Connect wallet | The bottom sheet leads with **Open in Phantom**. No dead "Install" row. |
| Tap Open in Phantom | The sheet lists what will be asked (view address and balance, approval for transactions). Tap **Open in Phantom** again. Phantom opens this page in its in-app browser. |
| In the in-app browser | Inspector says "Phantom in-app browser", chosen path "Injected provider". Connect through the sheet's Phantom row. Approve in Phantom. |
| Send | Amount 0.01 SOL, a fresh recipient. Phantom shows a sign request (it signs, the page submits to devnet). Confirm the explorer link opens with `cluster=devnet`. |
| Back in the external browser | Tap **Connect via deeplink** in the Path B panel. Phantom opens, approve, and the browser returns to the app already connected. |
| Sign via Phantom | Phantom opens with the transfer, approve, and the page shows Confirmed with before and after balances. |

If the deeplink flow returns with an error, the Path B panel shows Phantom's `errorCode` and message (4001 is a rejection).
A reply that arrives after 30 minutes is refused: the session keypair expires, connect again.

## Things to expect

- **New-domain warning.** Phantom warns about unknown or new domains, and a fresh tunnel hostname is always new. Continue
  only for your own app. Do not paste a tunnel URL you did not start.
- **"Transaction may fail" warning on a sign request.** Phantom simulates against its own RPC. This kit builds the
  transaction with a blockhash from the app's RPC, so Phantom can warn even on devnet. The page, not Phantom, sends it.
- **The Open in Phantom link must be tapped.** Phantom requires a click on a link. Pasting the URL into Phantom's browser
  address bar skips the deeplink and is not the same test.
- **Debugging the in-app browser.** The app prints a diagnostics line (secure context, injected, user agent class, the
  wallets detected). If you need a console on the phone, a console overlay such as eruda added to a local copy of
  `index.html` is enough. Do not commit it.

## Keep captures local

Screen recordings and screenshots from a real wallet contain a real address and balance. Keep them on your machine and
out of git. The captures in `docs/media` come from the simulated run and contain only generated addresses.

## What this does not prove

The automated suite, the demo video and the screenshots use a **simulated** Phantom (`e2e/phantom-sim.ts`, tweetnacl and a
throwaway key) and a simulated Demo Wallet. The simulator implements the documented v1/connect and v1/signTransaction
encryption, so it catches mistakes in our side of the protocol. Only a run on a real phone proves that Phantom's current
app behaves the same.
