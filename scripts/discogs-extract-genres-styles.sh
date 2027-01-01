#!/usr/bin/env bash
# Extracts a list of genres and styles from a given Discogs Data Dump Release.
# Usage: ./discogs-extract-genres-styles.sh discogs_YYYYMMDD_releases.xml.gz
# Produces: dist/genres.{json,csv,xml} and dist/styles.{json,csv,xml}
# Requirements: pigz, jq, grep, sed, awk, sort (optional: rg for faster scanning)

set -euo pipefail

MIN_LENGTH=2

if [[ $# -ge 1 ]]; then
  FILENAME="$1"
fi

: "${FILENAME:?FILENAME must be provided}"

mkdir -p dist

TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' EXIT

export_csv() {
  local header="$1" input="$2" output="$3"
  {
    echo "$header"
    while IFS= read -r line; do
      [ -z "$line" ] && continue
      esc=${line//\"/\"\"}
      printf '"%s"\n' "$esc"
    done < "$input"
  } > "$output"
}

export_xml() {
  local root="$1" element="$2" input="$3" output="$4"
  {
    echo '<?xml version="1.0" encoding="UTF-8"?>'
    echo "<${root}>"
    while IFS= read -r line; do
      [ -z "$line" ] && continue
      esc=$(printf '%s' "$line" \
        | sed -e 's/&/\&amp;/g' \
              -e 's/</\&lt;/g' \
              -e 's/>/\&gt;/g')
      printf '  <%s>%s</%s>\n' "$element" "$esc" "$element"
    done < "$input"
    echo "</${root}>"
  } > "$output"
}

echo "Extracting genres and styles from ${FILENAME} (this may take a moment) ..."

TAGS="${TMP_DIR}/tags.raw"
GENRES_SORTED="${TMP_DIR}/genres.sorted"
STYLES_SORTED="${TMP_DIR}/styles.sorted"

matcher=(grep -oE)
if command -v rg >/dev/null 2>&1; then
  matcher=(rg --no-config --text --no-unicode -o)
fi

# Keep this a plain pipeline. Bash does not wait for >(...) substitutions, so
# sorting their output can start before the last matches are written.
pigz -dc "${FILENAME}" \
  | LC_ALL=C "${matcher[@]}" '<(genre|style)>[^<]*</(genre|style)>' \
  | LC_ALL=C awk '!seen[$0]++' \
  > "${TAGS}"

echo "Post-processing ..."

sorted_values() {
  local tag="$1"
  sed -nE "s#^<${tag}>([^<]+)</${tag}>\$#\1#p" "${TAGS}" \
    | sed 's/&amp;/\&/g' \
    | awk -v min_len="${MIN_LENGTH}" 'length($0) >= min_len' \
    | LC_ALL=C sort -u
}

sorted_values genre > "${GENRES_SORTED}"
sorted_values style > "${STYLES_SORTED}"

echo "Exporting JSON ..."
jq -R -s 'split("\n") | map(select(length > 0))' < "${GENRES_SORTED}" > dist/genres.json
jq -R -s 'split("\n") | map(select(length > 0))' < "${STYLES_SORTED}" > dist/styles.json

echo "Exporting CSV ..."
export_csv "genre" "${GENRES_SORTED}" "dist/genres.csv"
export_csv "style" "${STYLES_SORTED}" "dist/styles.csv"

echo "Exporting XML ..."
export_xml "genres" "genre" "${GENRES_SORTED}" "dist/genres.xml"
export_xml "styles" "style" "${STYLES_SORTED}" "dist/styles.xml"

echo "Completed export of genres and styles dataset"
echo "genres.json: $(jq length dist/genres.json) total entries"
echo "styles.json: $(jq length dist/styles.json) total entries"
echo "Source: ${FILENAME}"
