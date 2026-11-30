#!/bin/sh
set -eu
expected=$(sha256sum package-lock.json | cut -d ' ' -f 1)
actual=$(cat node_modules/.budgetflow-lock 2>/dev/null || true)
if [ "$expected" != "$actual" ]; then
  npm ci
  printf '%s' "$expected" > node_modules/.budgetflow-lock
fi
npx prisma generate
exec "$@"
