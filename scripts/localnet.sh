#!/usr/bin/env bash
# scripts/localnet.sh start|stop|reset|status
# A local validator on this repo's own ports (scripts/ports.env), a ledger in .localnet, and the demo seed.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=scripts/ports.env
source "$ROOT/scripts/ports.env"
LOCALNET="$ROOT/.localnet"
PIDFILE="$LOCALNET/validator.pid"
LOG="$LOCALNET/validator.log"
RPC="http://127.0.0.1:${RPC_PORT}"

# Genesis hashes of the public clusters. The local chain must never match one.
MAINNET_GENESIS="5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d"
DEVNET_GENESIS="EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG"
TESTNET_GENESIS="4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY"

rpc_call() { # method [params-json]
  curl -s -m 3 -X POST -H 'content-type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"$1\",\"params\":${2:-[]}}" "$RPC"
}

healthy() { rpc_call getHealth 2>/dev/null | grep -q '"ok"'; }

port_listening() { ss -ltn "sport = :$1" 2>/dev/null | grep -q LISTEN; }

running_pid() {
  [[ -f "$PIDFILE" ]] || return 1
  local pid
  pid="$(cat "$PIDFILE")"
  [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null && echo "$pid"
}

genesis() { rpc_call getGenesisHash | sed -n 's/.*"result":"\([^"]*\)".*/\1/p'; }

assert_local_genesis() {
  local g
  g="$(genesis)"
  [[ -n "$g" ]] || { echo "could not read the genesis hash from $RPC" >&2; return 1; }
  for pub in "$MAINNET_GENESIS" "$DEVNET_GENESIS" "$TESTNET_GENESIS"; do
    if [[ "$g" == "$pub" ]]; then
      echo "REFUSING: genesis $g is a public cluster, not a local validator" >&2
      return 1
    fi
  done
  echo "genesis hash: $g (not mainnet, devnet or testnet)"
}

start() {
  local reset_flag="${1:-}"
  mkdir -p "$LOCALNET/keys"
  chmod 700 "$LOCALNET/keys"
  if running_pid >/dev/null; then
    echo "validator already running (pid $(running_pid))"
  else
    for p in "$RPC_PORT" "$WS_PORT" "$FAUCET_PORT" "$GOSSIP_PORT"; do
      if port_listening "$p"; then
        echo "port $p is busy and the pid file does not own it. Not starting." >&2
        exit 1
      fi
    done
    command -v solana-test-validator >/dev/null || { echo "solana-test-validator (Agave) is not on PATH" >&2; exit 1; }
    echo "starting solana-test-validator on $RPC (log: .localnet/validator.log)"
    # Launched from .localnet so any side files stay inside it. The pid file holds the validator itself.
    (
      cd "$LOCALNET"
      nohup solana-test-validator \
        --ledger "$LOCALNET/ledger" \
        --rpc-port "$RPC_PORT" \
        --faucet-port "$FAUCET_PORT" \
        --gossip-port "$GOSSIP_PORT" \
        --dynamic-port-range "${DYNAMIC_PORT_START}-${DYNAMIC_PORT_END}" \
        --bind-address 127.0.0.1 \
        --quiet ${reset_flag:+--reset} >"$LOG" 2>&1 </dev/null &
      echo $! >"$PIDFILE"
    )
  fi
  echo -n "waiting for getHealth"
  for _ in $(seq 1 90); do
    if healthy; then echo " ok"; break; fi
    echo -n "."
    sleep 1
    if ! running_pid >/dev/null; then echo; echo "validator exited, see $LOG" >&2; exit 1; fi
  done
  healthy || { echo; echo "validator did not become healthy" >&2; exit 1; }
  assert_local_genesis
  (cd "$ROOT" && npm run --silent seed)
  echo "localnet ready: rpc $RPC, faucet 127.0.0.1:${FAUCET_PORT}"
}

stop() {
  local pid
  if pid="$(running_pid)"; then
    echo "stopping validator pid $pid"
    kill "$pid" 2>/dev/null || true
    for _ in $(seq 1 30); do kill -0 "$pid" 2>/dev/null || break; sleep 1; done
    kill -0 "$pid" 2>/dev/null && kill -9 "$pid" 2>/dev/null || true
  else
    echo "no validator from this repo is running"
  fi
  rm -f "$PIDFILE"
  local busy=0
  for p in "$RPC_PORT" "$WS_PORT" "$FAUCET_PORT" "$GOSSIP_PORT"; do
    if port_listening "$p"; then echo "port $p is STILL in use" >&2; busy=1; else echo "port $p free"; fi
  done
  return "$busy"
}

status() {
  if pid="$(running_pid)"; then echo "validator pid $pid"; else echo "validator: not running"; fi
  if healthy; then echo "rpc $RPC: healthy"; assert_local_genesis || true; else echo "rpc $RPC: down"; fi
  for p in "$RPC_PORT" "$WS_PORT" "$FAUCET_PORT" "$GOSSIP_PORT" "$RELAY_PORT" "$MOCK_RPC_PORT" "$VITE_PORT" "$PREVIEW_PORT"; do
    if port_listening "$p"; then echo "port $p: listening"; else echo "port $p: free"; fi
  done
}

case "${1:-}" in
  start) start ;;
  stop) stop ;;
  reset) stop || true; rm -rf "$LOCALNET/ledger" "$LOCALNET/state.json"; start reset ;;
  status) status ;;
  *) echo "usage: scripts/localnet.sh start|stop|reset|status" >&2; exit 2 ;;
esac
