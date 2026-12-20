/** Starts the relay (with the dev token faucet) and the mock devnet-hash RPC for the demo video. Ctrl-C to stop. */
process.env.ENABLE_DEV_FAUCET = '1'
const { startRelay } = await import('./explorer-relay.ts')
const { startMockRpc } = await import('./mock-rpc.ts')
const relay = await startRelay()
const mock = await startMockRpc()
console.log('demo servers up')
const stop = () => {
  relay.close()
  mock.close()
  process.exit(0)
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
export {}
