/**
 * Relay for Solana Explorer: forwards its browser calls to the local validator and adds the CORS and
 * Private Network Access headers Chrome needs before a public https site may call 127.0.0.1.
 * Point Explorer at it with ?cluster=custom&customUrl=http://127.0.0.1:28877.
 *
 * Also hosts the dev token faucet, only when ENABLE_DEV_FAUCET=1 AND the guard says localnet:
 *   POST /faucet/token {address, amount}  mints demo tokens from .localnet/keys (or FAUCET_KEYPAIR).
 *
 * Binds 127.0.0.1 only. It never forwards anything to a non-loopback host.
 */
import { getOrCreateAssociatedTokenAccount, mintTo } from '@solana/spl-token'
import { Connection, Keypair, PublicKey } from '@solana/web3.js'
import { existsSync, readFileSync } from 'node:fs'
import { createServer, request, type IncomingMessage, type ServerResponse } from 'node:http'
import { join } from 'node:path'
import { assertClusterMatches } from '../src/shared/cluster.ts'
import { PORTS, ROOT, RPC_URL } from './ports.ts'


const FAUCET_ON = process.env.ENABLE_DEV_FAUCET === '1'
const keyFile = process.env.FAUCET_KEYPAIR ?? join(ROOT, '.localnet', 'keys', 'payer.json')
const mintFile = join(ROOT, '.localnet', 'keys', 'demo-mint.json')
const DECIMALS = 6
const MAX_PER_REQUEST = 1000

function cors(req: IncomingMessage, res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*')
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS, POST, GET')
  res.setHeader('Access-Control-Allow-Headers', (req.headers['access-control-request-headers'] as string | undefined) ?? 'content-type, solana-client')
  res.setHeader('Access-Control-Allow-Private-Network', 'true')
  res.setHeader('Access-Control-Max-Age', '86400')
}

const readKey = (file: string): Keypair => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file, 'utf8')) as number[]))

async function tokenFaucet(body: string): Promise<{ status: number; json: Record<string, unknown> }> {
  if (!FAUCET_ON) return { status: 403, json: { ok: false, error: 'dev faucet is off (set ENABLE_DEV_FAUCET=1)' } }
  const connection = new Connection(RPC_URL, 'confirmed')
  const guard = await assertClusterMatches(connection, 'localnet')
  if (!guard.ok) return { status: 403, json: { ok: false, error: guard.reason ?? 'guard is not green' } }
  if (!existsSync(keyFile) || !existsSync(mintFile)) return { status: 503, json: { ok: false, error: 'run npm run localnet:start first' } }
  let address: PublicKey
  let amount: number
  try {
    const j = JSON.parse(body) as { address?: string; amount?: number }
    address = new PublicKey(String(j.address))
    amount = Math.min(Number(j.amount ?? 100), MAX_PER_REQUEST)
    if (!(amount > 0)) throw new Error('bad amount')
  } catch {
    return { status: 400, json: { ok: false, error: 'expected {address, amount}' } }
  }
  const payer = readKey(keyFile)
  const mint = readKey(mintFile).publicKey
  const ata = await getOrCreateAssociatedTokenAccount(connection, payer, mint, address, true)
  const sig = await mintTo(connection, payer, mint, ata.address, payer, BigInt(Math.round(amount * 10 ** DECIMALS)))
  return { status: 200, json: { ok: true, signature: sig, amount } }
}

export function startRelay(port: number = PORTS.RELAY_PORT) {
  const target = { host: '127.0.0.1', port: PORTS.RPC_PORT }
  const server = createServer((req, res) => {
    cors(req, res)
    if (process.env.RELAY_LOG) console.log(new Date().toISOString(), req.method, req.url, req.headers.origin ?? '')
    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      return res.end()
    }
    if (req.method === 'POST' && req.url === '/faucet/token') {
      let body = ''
      req.on('data', (c: Buffer) => (body += c.toString()))
      req.on('end', () => {
        tokenFaucet(body)
          .then((r) => {
            res.writeHead(r.status, { 'content-type': 'application/json' })
            res.end(JSON.stringify(r.json))
          })
          .catch((e: Error) => {
            res.writeHead(500, { 'content-type': 'application/json' })
            res.end(JSON.stringify({ ok: false, error: e.message }))
          })
      })
      return
    }
    const up = request({ ...target, method: req.method, path: req.url, headers: { ...req.headers, host: `${target.host}:${target.port}` } }, (r) => {
      const h = { ...r.headers }
      delete h['access-control-allow-origin']
      res.writeHead(r.statusCode ?? 502, h)
      r.pipe(res)
    })
    up.on('error', (e) => {
      res.writeHead(502)
      res.end(String(e.message))
    })
    req.pipe(up)
  })
  return new Promise<typeof server>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolve(server))
  })
}

if (import.meta.url === `file://${process.argv[1]}`) {
  void startRelay().then(() => console.log(`explorer relay on 127.0.0.1:${PORTS.RELAY_PORT} -> ${PORTS.RPC_PORT}${FAUCET_ON ? ' (dev token faucet on)' : ''}`))
}
