import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js'
import { APP_URL, RPC_URL } from '../scripts/ports.ts'

export const BASE_URL = APP_URL
export const connection = new Connection(RPC_URL, 'confirmed')

export async function airdrop(address: string, sol = 5): Promise<void> {
  const sig = await connection.requestAirdrop(new PublicKey(address), sol * LAMPORTS_PER_SOL)
  const bh = await connection.getLatestBlockhash('confirmed')
  await connection.confirmTransaction({ signature: sig, ...bh }, 'confirmed')
}

export const freshAddress = (): string => Keypair.generate().publicKey.toBase58()

export const solOf = async (address: string): Promise<number> => (await connection.getBalance(new PublicKey(address))) / LAMPORTS_PER_SOL
