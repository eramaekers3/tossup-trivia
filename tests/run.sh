#!/usr/bin/env bash
# Plays the built game in a browser. Needs: npm install, pip install playwright pillow, playwright install chromium.
set -e
cd "$(dirname "$0")/.."
node build.mjs
python3 -m http.server 8124 -d public >/dev/null 2>&1 & S=$!
trap 'kill $S' EXIT
sleep 1; cd tests
echo "== accounts (real Supabase library, stand-in server)"; python3 accounts.py
cp mock.js ../public/supabase.js   # stand-in for live rooms, so tests never touch the real project
for t in scoring keyboard daily multiplayer buzzer car_mode recorded_voice; do echo "== $t"; python3 $t.py; done
cp ../node_modules/@supabase/supabase-js/dist/umd/supabase.js ../public/supabase.js
