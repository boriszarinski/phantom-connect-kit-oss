/**
 * A tiny JSON-RPC server that answers getGenesisHash with the DEVNET hash, for the guard refusal in the
 * e2e tests and the demo video. Every other method returns an error. Binds 127.0.0.1 only.
 */
import { createServer, type Server } from 'node:http'
import { GENESIS_HASHES } from '../src/shared/cluster.ts'
import { PORTS } from './ports.ts'

export function startMockRpc(port: number = PORTS.MOCK_RPC_PORT): Promise<Server> {
  const server = createServer((req, res) => {
    res.setHeader('access-control-allow-origin', req.headers.origin ?? '*')
    res.setHeader('access-control-allow-headers', req.headers['access-control-request-headers'] ?? 'content-type')
    res.setHeader('access-control-allow-methods', 'POST, OPTIONS')
    res.setHeader('access-control-allow-private-network', 'true')
    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      return res.end()
    }
    let body = ''
    req.on('data', (c: Buffer) => (body += c.toString()))
    req.on('end', () => {
      let id: unknown = 1
      let method = ''
      try {
        const j = JSON.parse(body) as { id?: unknown; method?: string }
        id = j.id ?? 1
        method = j.method ?? ''
      } catch {
        /* answer with an error below */
      }
      res.setHeader('content-type', 'application/json')
      if (method === 'getGenesisHash') return res.end(JSON.stringify({ jsonrpc: '2.0', id, result: GENESIS_HASHES.devnet }))
      res.end(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32601, message: 'mock RPC: only getGenesisHash is implemented' } }))
    })
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolve(server))
  })
}

if (import.meta.url === `file://${process.argv[1]}`) {
  void startMockRpc().then(() => console.log(`mock devnet-hash RPC on 127.0.0.1:${PORTS.MOCK_RPC_PORT}`))
}
