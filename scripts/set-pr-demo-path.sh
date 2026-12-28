#!/usr/bin/env bash
# Sets the page the PR deploy comment links to, for the current branch, and any environment
# variables for its preview:
#
#   pnpm set-pr-demo-path /some/page/ [NAME=value ...]
#
# For example, to build the preview as production would be, with staging feature flags off:
#
#   pnpm set-pr-demo-path /some/page/ IS_PR_DEPLOY=false
#
# Writes them to .env.pr-deploy.<branch-slug>, after deleting any other .env.pr-deploy.* files
# (such as ones from branches already merged). Commit the file with the PR, and so never put a
# secret in it. .github/workflows/pr-deploy.yml reads the file for the PR's branch, so the slug
# here must be worked out the same way as there.
#
# Each branch has its own file, and every line ends with the branch's name, so parallel PRs don't
# conflict. Without the names, two PRs that set the same values would: git would see each as
# renaming the file a merged PR left on main, to two different names. It still can when a path of
# about 30 characters or more is the same in all three, since git compares long lines in pieces.
# To resolve that, run this again during the rebase, then `git add -A -- '.env.pr-deploy.*'`.
set -euo pipefail

DEMO_PATH="${1:-}"
if [[ "$DEMO_PATH" != /* ]]; then
  echo "Usage: pnpm set-pr-demo-path /path/on/the/site/ [NAME=value ...]" >&2
  exit 1
fi
shift

# Check everything before deleting the old file.
for pair in "$@"; do
  if [[ ! "$pair" =~ ^[A-Za-z_][A-Za-z0-9_]*= ]]; then
    echo "Not a NAME=value pair: $pair" >&2
    exit 1
  fi
done
# Values are written in single quotes, on one line.
for value in "$DEMO_PATH" "$@"; do
  if [[ "$value" == *"'"* || "$value" == *$'\n'* ]]; then
    echo "Values can't contain single quotes or line breaks: $value" >&2
    exit 1
  fi
done

BRANCH=$(git branch --show-current)
if [[ -z "$BRANCH" ]]; then
  # During a rebase, HEAD is detached, and git keeps the name of the branch here.
  BRANCH=$(sed 's|^refs/heads/||' "$(git rev-parse --git-path rebase-merge/head-name)" 2>/dev/null || true)
fi
if [[ -z "$BRANCH" ]]; then
  echo "Not on a branch." >&2
  exit 1
fi
SLUG=$(echo "$BRANCH" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9]/-/g; s/--*/-/g; s/^-//; s/-$//')

rm -f .env.pr-deploy*
ENV_FILE=".env.pr-deploy.${SLUG}"
for pair in "PR_DEPLOY_DEMO_PATH=${DEMO_PATH}" "$@"; do
  echo "${pair%%=*}='${pair#*=}' # ${BRANCH}"
done > "$ENV_FILE"
echo "Wrote ${ENV_FILE}:"
cat "$ENV_FILE"
