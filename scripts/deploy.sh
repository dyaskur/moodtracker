#!/usr/bin/env bash
# Puts a folder on Cloudflare Pages and waits until it can be opened.
# Usage: scripts/deploy.sh FOLDER PROJECT BRANCH, where main is the live site and any other branch a preview.
# Needs a Wrangler login, or CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.
set -euo pipefail

folder=$(realpath "$1")
commit=${COMMIT:-$(git rev-parse HEAD)}
cd "$(mktemp -d)" # inside the project, Wrangler can take it for a Worker and rewrite its settings
export WRANGLER_OUTPUT_FILE_PATH=$PWD/result
npx --yes wrangler@4.177.0 pages deploy "$folder" --project-name="$2" --branch="$3" --commit-hash="$commit" --commit-dirty=true

# url shows this upload forever; alias shows the newest one of the branch. Main has no alias, and Wrangler gives up on finding it after five tries.
jq -r 'select(.type == "pages-deploy-detailed") | "url=\(.url)\nalias=\(.alias // .url)"' result | tee outputs
cat outputs >> "${GITHUB_OUTPUT:-/dev/null}"

# A new address has no certificate for the first minute or so.
for address in $(sed -n 's/^[a-z]*=http/http/p' outputs); do
	curl --silent --show-error --fail --output /dev/null --retry 60 --retry-delay 5 --retry-all-errors "$address"
done
