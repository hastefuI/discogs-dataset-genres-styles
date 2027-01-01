#!/usr/bin/env bash
# Publish the tested, signed tag and its six dataset files on GitHub.
set -euo pipefail

tag="${GITHUB_REF_NAME:?Expected a release tag}"
if [[ ! "$tag" =~ ^v([0-9]+\.[0-9]+\.[0-9]+)\+([0-9]{8})$ ]]; then
  echo "Expected vMAJOR.MINOR.PATCH+YYYYMMDD" >&2
  exit 1
fi

version="${BASH_REMATCH[1]}"
dump="discogs_${BASH_REMATCH[2]}_releases.xml.gz"
if ! jq -e --arg version "$version" '.version == $version' package.json >/dev/null ||
   ! grep -qF "<!-- LAST_UPDATED -->$dump " README.md; then
  echo "Tag $tag does not match the package version and source dump" >&2
  exit 1
fi

# Verify the signed tag object, its embedded name and the exact commit tested.
commit=$(git rev-parse HEAD)
tag_oid=$(gh api "repos/{owner}/{repo}/git/ref/tags/$tag" --jq '.object.sha')
gh api "repos/{owner}/{repo}/git/tags/$tag_oid" |
  jq -e --arg tag "$tag" --arg commit "$commit" '
    .verification.verified and .tag == $tag and
    .object.type == "commit" and .object.sha == $commit
  ' >/dev/null || { echo "Unverified or mismatched tag $tag" >&2; exit 1; }
gh api "repos/{owner}/{repo}/git/commits/$commit" |
  jq -e '.verification.verified' >/dev/null ||
  { echo "Unverified commit $commit" >&2; exit 1; }

gh release create "$tag" dist/{genres,styles}.{csv,json,xml} \
  --verify-tag --title "$tag" --notes-from-tag
