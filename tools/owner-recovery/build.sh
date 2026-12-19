#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
readonly NET='snvzwrexuqavnfvzgxqj.supabase.co:443,baeguindex.com:443,api.github.com:443,raw.githubusercontent.com:443'
mkdir -p dist
for target in "$@"; do
  case "$target" in
    x86_64-pc-windows-msvc) out=Baegu-Owner-Windows.exe;;
    x86_64-unknown-linux-gnu) out=Baegu-Owner-Linux;;
    aarch64-apple-darwin) out=Baegu-Owner-Mac-Apple;;
    x86_64-apple-darwin) out=Baegu-Owner-Mac-Intel;;
    *) exit 2;;
  esac
  deno compile --frozen --no-prompt --allow-net="$NET" --target "$target" --output "dist/$out" main.js
done
