#!/usr/bin/env bash
# npm run demo:video
# Starts localnet, the relay and mock RPC, builds and previews the app, records the Playwright demo
# (desktop 1280x720, then a 390x844 phone), converts with ffmpeg, stops everything it started and
# prints the verified free ports. No audio. Captures contain only demo data and generated addresses.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
# shellcheck source=scripts/ports.env
source scripts/ports.env
MEDIA="$ROOT/docs/media"
RAW="$ROOT/test-results/demo-raw"
DIST="$ROOT/.localnet/demo-dist"
PIDS="$ROOT/.localnet/demo.pids"
mkdir -p "$MEDIA" "$RAW" "$ROOT/.localnet"
: >"$PIDS"
rm -f "${RAW:?}/desktop.webm" "${RAW:?}/mobile.webm"

validator_was_up=0
curl -s -m 2 -X POST -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}' "http://127.0.0.1:${RPC_PORT}" | grep -q '"ok"' && validator_was_up=1

cleanup() {
  set +e
  # each service was started in its own session, so kill the whole process group (npx and tsx spawn children)
  while read -r pid; do [[ -n "$pid" ]] && kill -- "-$pid" 2>/dev/null; done <"$PIDS"
  sleep 1
  if [[ "$validator_was_up" -eq 0 ]]; then bash scripts/localnet.sh stop >/dev/null 2>&1; fi
  echo "--- ports after the run"
  for p in "$RPC_PORT" "$WS_PORT" "$FAUCET_PORT" "$GOSSIP_PORT" "$RELAY_PORT" "$MOCK_RPC_PORT" "$PREVIEW_PORT"; do
    if ss -ltn "sport = :$p" | grep -q LISTEN; then echo "port $p: STILL LISTENING"; else echo "port $p: free"; fi
  done
}
trap cleanup EXIT

bash scripts/localnet.sh start

# relay with dev token faucet and the mock devnet-hash RPC
(setsid nohup npx tsx scripts/demo-servers.ts >"$ROOT/.localnet/demo-servers.log" 2>&1 </dev/null & echo $! >>"$PIDS")

# production build of the app in localnet mode, served by vite preview
VITE_MOCK_RPC_URL="http://127.0.0.1:${MOCK_RPC_PORT}" npx vite build --mode localnet --outDir "$DIST" --emptyOutDir >"$ROOT/.localnet/demo-build.log" 2>&1
(setsid nohup npx vite preview --mode localnet --outDir "$DIST" >"$ROOT/.localnet/demo-preview.log" 2>&1 </dev/null & echo $! >>"$PIDS")
for _ in $(seq 1 60); do curl -s -o /dev/null "http://127.0.0.1:${PREVIEW_PORT}/" && break; sleep 0.5; done
for _ in $(seq 1 60); do curl -s -o /dev/null -X POST "http://127.0.0.1:${MOCK_RPC_PORT}/" -d '{}' && break; sleep 0.5; done

npx playwright test -c playwright.demo.config.ts --project=demo

enc() { # in out
  ffmpeg -y -loglevel error -i "$1" -c:v libx264 -pix_fmt yuv420p -crf 20 -movflags +faststart -an "$2"
}
enc "$RAW/desktop.webm" "$MEDIA/demo.mp4"
enc "$RAW/mobile.webm" "$MEDIA/demo-mobile.mp4"

# GIF preview: the desktop segment at 2x speed, 12 fps, 720 wide, two pass palette
ffmpeg -y -loglevel error -i "$RAW/desktop.webm" -vf "setpts=0.5*PTS,fps=12,scale=720:-1:flags=lanczos,palettegen=max_colors=128" "$RAW/palette.png"
ffmpeg -y -loglevel error -i "$RAW/desktop.webm" -i "$RAW/palette.png" -lavfi "setpts=0.5*PTS,fps=12,scale=720:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4" "$MEDIA/demo.gif"

for f in demo.mp4 demo-mobile.mp4 demo.gif; do
  printf '%s  %s s  %s MB\n' "$f" "$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$MEDIA/$f" | cut -d. -f1)" "$(du -m "$MEDIA/$f" | cut -f1)"
done
