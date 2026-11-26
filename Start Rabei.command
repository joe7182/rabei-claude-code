#!/bin/bash
cd "$(dirname "$0")"
if [ ! -d node_modules ]; then
  echo "Installing Rabei, one moment..."
  npm install || { echo "Node.js is required: https://nodejs.org"; read -r; exit 1; }
fi
nohup npx electron . >/dev/null 2>&1 &
