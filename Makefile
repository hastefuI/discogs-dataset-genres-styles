SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c

SCRIPTS := scripts
MARKER := <!-- LAST_UPDATED -->

.DEFAULT_GOAL := help
.NOTPARALLEL:
.PHONY: help dump extract stamp dataset test clean

# Resolves the most recent downloaded dump, or fails with a hint.
latest_dump = f="$$(ls -1 discogs_*_releases.xml.gz 2>/dev/null | tail -1)"; \
	test -n "$$f" || { echo "No dump found. Run 'make dump' first." >&2; exit 1; }

help: ## Show the available targets
	@grep -E '^[a-z][a-z-]*:.*## ' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*## "}; {printf "  make %-9s %s\n", $$1, $$2}'

download_dump = f="$$($(SCRIPTS)/discogs-fetch-data-dump.sh)" && \
	$(SCRIPTS)/discogs-download-data-dump.sh "$$f"

dump: ## Resolve and download the latest dump (about 10 GB)
	@$(download_dump)

extract: ## Rebuild dist/ from the downloaded dump
	@$(latest_dump); \
		$(SCRIPTS)/discogs-extract-genres-styles.sh "$$f"

stamp_dump = \
		grep -q '$(MARKER)' README.md \
			|| { echo "Marker '$(MARKER)' not found in README.md" >&2; exit 1; }; \
		checksums="discogs_$${f:8:8}_CHECKSUM.txt"; \
		if [[ -f "$$checksums" ]] && grep -qF " $$f" "$$checksums"; then \
			sum="$$(grep -F " $$f" "$$checksums" | awk '{print $$1}')"; \
		else \
			echo "No checksum file found, hashing $$f ..." >&2; \
			sum="$$(sha256sum "$$f" | awk '{print $$1}')"; \
		fi; \
		line='$(MARKER)'"$$f [$${sum:0:8}] (extracted $$(date '+%Y-%m-%d'))"; \
		perl -i -pe "s|\Q$(MARKER)\E.*|$$line|" README.md; \
		echo "Stamped README.md: $$f [$${sum:0:8}]" >&2

stamp: ## Record the source dump in the README
	@$(latest_dump); $(stamp_dump)

# The downloader already verified the full dump. Compare the expected files
# directly so a truncated manifest or a missing export cannot count as a hit.
dataset: ## Download the dump and rebuild dist/ when needed
	@set -eo pipefail; \
		$(download_dump) || exit 1; \
		manifest() { \
			grep -F " $$f" "discogs_$${f:8:8}_CHECKSUM.txt" && \
			sha256sum $(SCRIPTS)/discogs-extract-genres-styles.sh dist/{genres,styles}.{csv,json,xml} && \
			grep -F '$(MARKER)' README.md; \
		}; \
		if [[ -f .dataset.sha256 ]] && manifest 2>/dev/null | cmp -s .dataset.sha256 -; then \
			echo "Dataset up to date: $$f"; \
			exit 0; \
		fi; \
		$(SCRIPTS)/discogs-extract-genres-styles.sh "$$f"; \
		$(stamp_dump); \
		manifest > .dataset.sha256

test: ## Run the test suite
	@npm test

clean: ## Remove the downloaded dump and the checksum
	@rm -f discogs_*_releases.xml.gz discogs_*_CHECKSUM.txt .dataset.sha256
