#!/bin/bash
# Double-click to start the tools hub and open it in your browser.
# Hub page: http://127.0.0.1:8700   (switches for Stock check, Ollama, Budget, Actuals)
# To stop the hub: press Ctrl+C in this window, or close it.

HUB="$HOME/projects/macro-sector-model/scripts/hub.mjs"
URL="http://127.0.0.1:8700"

pause_and_exit() {
  echo
  read -n 1 -s -r -p "Press any key to close this window..."
  exit 1
}

# Already running (for example via the login item)? Just open the page.
if curl -s -m 2 -o /dev/null "$URL"; then
  echo "The hub is already running. Opening $URL"
  open "$URL"
  exit 0
fi

# Find Node (Homebrew on Apple silicon, Homebrew on Intel, or the PATH).
NODE="$(command -v node || true)"
for p in /opt/homebrew/bin/node /usr/local/bin/node; do
  [ -z "$NODE" ] && [ -x "$p" ] && NODE="$p"
done
if [ -z "$NODE" ]; then
  echo "Node.js was not found. Install it from https://nodejs.org, then double-click this file again."
  pause_and_exit
fi

if [ ! -f "$HUB" ]; then
  echo "Could not find $HUB"
  echo "If you moved the project, edit the HUB line at the top of this file."
  pause_and_exit
fi

( sleep 2; open "$URL" ) &
echo "Starting the tools hub at $URL (press Ctrl+C to stop)..."
"$NODE" "$HUB"
pause_and_exit
