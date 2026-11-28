#!/usr/bin/env bash
# Deploys the program to devnet (upgradeable; the project-local deployer keypair is the upgrade authority),
# creates the test mint, and records both addresses in deployments.json.
#   Needs ~4 devnet SOL on the deployer:  solana address -k .keys/deployer.json
set -euo pipefail
cd "$(dirname "$0")/.."
export RPC_URL="${RPC_URL:-https://api.devnet.solana.com}"

echo "Deployer: $(solana address -k .keys/deployer.json)   balance: $(solana balance --url "$RPC_URL" -k .keys/deployer.json)"
anchor build
anchor deploy --provider.cluster "$RPC_URL" --provider.wallet .keys/deployer.json
(cd scripts && ./node_modules/.bin/tsx create-test-mint.ts)
echo "Done. Addresses are in deployments.json"
