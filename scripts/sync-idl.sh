#!/usr/bin/env bash
# Copy the freshly built IDL into the web app (target/ is gitignored, so the app keeps its own copy).
set -euo pipefail
cd "$(dirname "$0")/.."
cp target/idl/funds_circle.json app/lib/idl/funds_circle.json
echo "IDL synced -> app/lib/idl/funds_circle.json"
