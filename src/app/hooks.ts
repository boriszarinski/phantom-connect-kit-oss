import { PublicKey, LAMPORTS_PER_SOL, type Connection } from '@solana/web3.js'
import { getAssociatedTokenAddressSync } from '@solana/spl-token'
import { useEffect, useState } from 'react'
import { DEMO_DECIMALS, DEMO_MINT } from './env'

export interface Balances {
  sol: number | null
  token: number | null
}

export async function readBalances(connection: Connection, address: string | null): Promise<Balances> {
  if (!address) return { sol: null, token: null }
  let owner: PublicKey
  try {
    owner = new PublicKey(address)
  } catch {
    return { sol: null, token: null }
  }
  let sol: number | null
  try {
    sol = (await connection.getBalance(owner, 'confirmed')) / LAMPORTS_PER_SOL
  } catch {
    sol = null
  }
  let token: number | null = null
  if (DEMO_MINT) {
    try {
      const ata = getAssociatedTokenAddressSync(new PublicKey(DEMO_MINT), owner, true)
      const bal = await connection.getTokenAccountBalance(ata, 'confirmed')
      token = Number(bal.value.amount) / 10 ** DEMO_DECIMALS
    } catch {
      token = 0
    }
  }
  return { sol, token }
}

/** Balances of one address, refreshed when the connection, address or tick change. */
export function useBalances(connection: Connection, address: string | null, tick: number): Balances {
  const [b, setB] = useState<Balances>({ sol: null, token: null })
  useEffect(() => {
    let live = true
    void readBalances(connection, address).then((v) => live && setB(v))
    return () => {
      live = false
    }
  }, [connection, address, tick])
  return b
}

export const fmtSol = (n: number | null): string => (n === null ? '...' : n.toFixed(4))
export const fmtToken = (n: number | null): string => (n === null ? '...' : n.toFixed(2))
