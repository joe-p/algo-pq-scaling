GOOS := $(shell go env GOOS)
GOARCH := $(shell go env GOARCH)
NPROC := $(shell nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 4)

GO_ALGORAND_DIR := .go-algorand
LIBSODIUM_PREFIX := $(CURDIR)/$(GO_ALGORAND_DIR)/crypto/libs/$(GOOS)/$(GOARCH)
LIBSODIUM_LIB := $(LIBSODIUM_PREFIX)/lib/libsodium.a

.PHONY: all setup run test build clean

all: run

# go-algorand/crypto links a static libsodium fork via cgo relative to its source tree
# (crypto/libs/<os>/<arch>/lib/libsodium.a), which is not prebuilt in the read-only
# Go module cache. Copy the pinned module into .go-algorand, build libsodium there,
# and wire it up via a local go.work workspace.
setup:
	@set -e; \
	MOD_VER=$$(GOWORK=off go list -m -f '{{.Version}}' github.com/algorand/go-algorand); \
	MOD_DIR=$$(GOWORK=off go list -m -f '{{.Dir}}' github.com/algorand/go-algorand); \
	if [ -z "$$MOD_DIR" ] || [ ! -d "$$MOD_DIR" ]; then \
		GOWORK=off go mod download github.com/algorand/go-algorand; \
		MOD_DIR=$$(GOWORK=off go list -m -f '{{.Dir}}' github.com/algorand/go-algorand); \
	fi; \
	if [ ! -f "$(LIBSODIUM_LIB)" ] || [ "$$(cat $(GO_ALGORAND_DIR)/.version 2>/dev/null)" != "$$MOD_VER" ]; then \
		printf 'Preparing go-algorand %s and building libsodium (%s/%s)...\n' "$$MOD_VER" "$(GOOS)" "$(GOARCH)"; \
		if [ -d "$(GO_ALGORAND_DIR)" ]; then chmod -R u+w "$(GO_ALGORAND_DIR)" && rm -rf "$(GO_ALGORAND_DIR)"; fi; \
		cp -R "$$MOD_DIR" "$(GO_ALGORAND_DIR)"; \
		chmod -R u+w "$(GO_ALGORAND_DIR)"; \
		( \
			export PATH="/usr/bin:/bin:$$PATH"; \
			cd "$(GO_ALGORAND_DIR)/crypto/libsodium-fork" && \
			sh ./autogen.sh && \
			sh ./configure --disable-shared --prefix="$(LIBSODIUM_PREFIX)" && \
			$(MAKE) -j$(NPROC) && \
			$(MAKE) install \
		); \
		printf '%s\n' "$$MOD_VER" > "$(GO_ALGORAND_DIR)/.version"; \
	fi; \
	if [ ! -f go.work ]; then \
		go work init . "./$(GO_ALGORAND_DIR)"; \
	fi

run: setup
	go run .

test: setup
	go test -v ./...

build: setup
	go build -o algo-pq-scaling .

clean:
	@if [ -d "$(GO_ALGORAND_DIR)" ]; then chmod -R u+w "$(GO_ALGORAND_DIR)" && rm -rf "$(GO_ALGORAND_DIR)"; fi
	rm -f go.work go.work.sum algo-pq-scaling
