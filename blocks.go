package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/algorand/go-algorand/crypto"
	"github.com/algorand/go-algorand/data/basics"
	"github.com/algorand/go-algorand/data/bookkeeping"
	"github.com/algorand/go-algorand/data/transactions"
	"github.com/algorand/go-algorand/protocol"
	"github.com/algorand/msgp/msgp"
)

type authKind int

const (
	authNone authKind = iota
	authSingle
	authMsig
	authLsigSingle
	authLsigMsig
	authLsigLmsig
)

type blockStats struct {
	// Per-block byte length excluding user transactions (header + txns array header + stpf txns).
	nonUserBlockBytes          []int
	totalUserTxns              int
	totalStpfTxns              int
	totalStpfBytes             int
	totalBlocks                int
	atomicGroupCount           int
	standaloneTxnCount         int
	startRound                 uint64
	txnSizeArray               []float64
	sigsPerTxnArray            []float64
	txnsPerSenderPerGroupArray []float64
	paysetLengthArray          []float64
}

type nodeStatusResponse struct {
	LastRound uint64 `json:"last-round"`
}

func parseRoundFromFilename(filename string) (uint64, error) {
	return strconv.ParseUint(strings.TrimSuffix(filename, ".msgp"), 10, 64)
}

func fetchBlocksFromAlgod() error {
	httpClient := &http.Client{Timeout: 30 * time.Second}

	resp, err := httpClient.Get(algodServer + "/v2/status")
	if err != nil {
		return fmt.Errorf("fetch algod status: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("fetch algod status: HTTP %d", resp.StatusCode)
	}

	var status nodeStatusResponse
	if err := json.NewDecoder(resp.Body).Decode(&status); err != nil {
		return fmt.Errorf("decode algod status: %w", err)
	}

	lastRound := status.LastRound
	startRound := lastRound - rounds

	tempDir := blocksDir + ".tmp"
	if err := os.RemoveAll(tempDir); err != nil {
		return err
	}
	if err := os.MkdirAll(tempDir, 0o755); err != nil {
		return err
	}

	fmt.Printf("Fetching %d rounds from %d to %d...\n", rounds, startRound, lastRound-1)

	cleanup := true
	defer func() {
		if cleanup {
			_ = os.RemoveAll(tempDir)
		}
	}()

	for i := range rounds {
		round := startRound + uint64(i)
		blockURL := fmt.Sprintf("%s/v2/blocks/%d?format=msgpack", algodServer, round)
		blockResp, err := httpClient.Get(blockURL)
		if err != nil {
			return fmt.Errorf("fetch block %d: %w", round, err)
		}
		body, readErr := io.ReadAll(blockResp.Body)
		blockResp.Body.Close()
		if readErr != nil {
			return fmt.Errorf("read block %d: %w", round, readErr)
		}
		if blockResp.StatusCode != http.StatusOK {
			return fmt.Errorf("fetch block %d: HTTP %d", round, blockResp.StatusCode)
		}

		filePath := filepath.Join(tempDir, fmt.Sprintf("%d.msgp", round))
		if err := os.WriteFile(filePath, body, 0o644); err != nil {
			return fmt.Errorf("write block %d: %w", round, err)
		}

		if i%50 == 0 {
			fmt.Printf("  Saved round %d\n", round)
		}
	}

	if err := os.Rename(tempDir, blocksDir); err != nil {
		return err
	}
	cleanup = false
	fmt.Printf("Saved %d blocks to %s/\n", rounds, blocksDir)
	return nil
}

// decodeBlockResponse extracts and decodes the "block" entry from a raw algod
// /v2/blocks/{round}?format=msgpack response (EncodedBlockCert) using go-algorand's
// bookkeeping.Block UnmarshalMsg.
func decodeBlockResponse(data []byte) (bookkeeping.Block, error) {
	var block bookkeeping.Block
	var found bool

	n, _, rem, err := msgp.ReadMapHeaderBytes(data)
	if err != nil {
		return block, fmt.Errorf("read block response map header: %w", err)
	}
	for range n {
		var key []byte
		key, rem, err = msgp.ReadMapKeyZC(rem)
		if err != nil {
			return block, fmt.Errorf("read block response key: %w", err)
		}
		if string(key) == "block" {
			rem, err = block.UnmarshalMsg(rem)
			if err != nil {
				return block, fmt.Errorf("unmarshal block: %w", err)
			}
			found = true
		} else {
			rem, err = msgp.Skip(rem)
			if err != nil {
				return block, fmt.Errorf("skip field %q: %w", string(key), err)
			}
		}
	}
	if !found {
		return block, errors.New(`missing "block" field in msgpack response`)
	}
	return block, nil
}

// Phase 1: Data Collection
func collectBlocks() ([]bookkeeping.Block, error) {
	if _, err := os.Stat(blocksDir); errors.Is(err, os.ErrNotExist) {
		if err := fetchBlocksFromAlgod(); err != nil {
			return nil, err
		}
	} else if err != nil {
		return nil, err
	}

	entries, err := os.ReadDir(blocksDir)
	if err != nil {
		return nil, err
	}

	type blockFile struct {
		name  string
		round uint64
	}
	var files []blockFile
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".msgp") {
			continue
		}
		round, err := parseRoundFromFilename(entry.Name())
		if err != nil {
			return nil, fmt.Errorf("parse round from %q: %w", entry.Name(), err)
		}
		files = append(files, blockFile{name: entry.Name(), round: round})
	}

	slices.SortFunc(files, func(a, b blockFile) int {
		if a.round < b.round {
			return -1
		}
		if a.round > b.round {
			return 1
		}
		return 0
	})

	if len(files) != rounds {
		return nil, fmt.Errorf(
			"Expected %d block files in %s, but found %d. Delete the directory to re-fetch fresh data.",
			rounds,
			blocksDir,
			len(files),
		)
	}

	fmt.Printf("Reading %d blocks from %s/...\n", len(files), blocksDir)

	blocks := make([]bookkeeping.Block, 0, len(files))
	for _, file := range files {
		raw, err := os.ReadFile(filepath.Join(blocksDir, file.name))
		if err != nil {
			return nil, fmt.Errorf("read %s: %w", file.name, err)
		}
		block, err := decodeBlockResponse(raw)
		if err != nil {
			return nil, fmt.Errorf("decode %s: %w", file.name, err)
		}
		blocks = append(blocks, block)
	}

	return blocks, nil
}

func getAuthKind(stxn *transactions.SignedTxn) authKind {
	if !stxn.Msig.Blank() {
		return authMsig
	}
	if !stxn.Sig.Blank() || !stxn.SKsig.Blank() {
		return authSingle
	}
	if !stxn.Lsig.Blank() {
		if !stxn.Lsig.Sig.Blank() || !stxn.Lsig.SKsig.Blank() {
			return authLsigSingle
		}
		if !stxn.Lsig.Msig.Blank() {
			return authLsigMsig
		}
		if !stxn.Lsig.LMsig.Blank() {
			return authLsigLmsig
		}
	}
	return authNone
}

func getNumSigs(stxn *transactions.SignedTxn) int {
	if !stxn.Msig.Blank() {
		return stxn.Msig.Signatures()
	}
	if !stxn.Lsig.Msig.Blank() {
		return stxn.Lsig.Msig.Signatures()
	}
	if !stxn.Lsig.LMsig.Blank() {
		return stxn.Lsig.LMsig.Signatures()
	}
	if !stxn.Sig.Blank() || !stxn.SKsig.Blank() || !stxn.Lsig.Sig.Blank() || !stxn.Lsig.SKsig.Blank() {
		return 1
	}
	return 0
}

func getSignerAddr(stxn *transactions.SignedTxn) basics.Address {
	if !stxn.AuthAddr.IsZero() {
		return stxn.AuthAddr
	}
	return stxn.Txn.Sender
}

// Phase 2: Analysis
func analyzeBlocks(blocks []bookkeeping.Block) blockStats {
	nonUserBlockBytes := make([]int, 0, len(blocks))
	paysetLengthArray := make([]float64, 0, len(blocks))
	var txnSizeArray []float64
	var sigsPerTxnArray []float64
	var txnsPerSenderPerGroupArray []float64

	totalUserTxns := 0
	totalStpfTxns := 0
	totalStpfBytes := 0
	atomicGroupCount := 0
	standaloneTxnCount := 0

	for i := range blocks {
		block := &blocks[i]
		origBlockBytes := len(protocol.Encode(block))
		origUserTxnBytes := 0
		userTxnsInBlock := 0

		var currentGroup crypto.Digest
		hasCurrentGroup := false
		currentGroupTxns := 0
		groupSigners := make(map[basics.Address]struct{})

		flushCurrentGroup := func() {
			if currentGroupTxns > 0 && len(groupSigners) > 0 {
				txnsPerSenderPerGroupArray = append(
					txnsPerSenderPerGroupArray,
					float64(currentGroupTxns)/float64(len(groupSigners)),
				)
				if hasCurrentGroup {
					atomicGroupCount++
				} else {
					standaloneTxnCount++
				}
			}
			clear(groupSigners)
			currentGroupTxns = 0
			currentGroup = crypto.Digest{}
			hasCurrentGroup = false
		}

		for j := range block.Payset {
			blockTxn := &block.Payset[j]
			stxn := &blockTxn.SignedTxn
			txnSize := len(protocol.Encode(blockTxn))

			// State proof transactions occur on a fixed cadence (~1 per 256 rounds)
			// and do not scale linearly with user transaction volume.
			if stxn.Txn.Type == protocol.StateProofTx {
				flushCurrentGroup()
				totalStpfTxns++
				totalStpfBytes += txnSize
				continue
			}

			userTxnsInBlock++
			origUserTxnBytes += txnSize
			group := stxn.Txn.Group
			hasGroup := !group.IsZero()
			if !hasGroup || !hasCurrentGroup || group != currentGroup {
				flushCurrentGroup()
			}

			currentGroup = group
			hasCurrentGroup = hasGroup
			currentGroupTxns++

			groupSigners[getSignerAddr(stxn)] = struct{}{}

			sigsPerTxnArray = append(sigsPerTxnArray, float64(getNumSigs(stxn)))
			txnSizeArray = append(txnSizeArray, float64(txnSize))
			totalUserTxns++
		}

		flushCurrentGroup()
		nonUserBlockBytes = append(nonUserBlockBytes, origBlockBytes-origUserTxnBytes)
		paysetLengthArray = append(paysetLengthArray, float64(userTxnsInBlock))
	}

	var startRound uint64
	if len(blocks) > 0 {
		startRound = uint64(blocks[0].Round())
	}

	return blockStats{
		nonUserBlockBytes:          nonUserBlockBytes,
		totalUserTxns:              totalUserTxns,
		totalStpfTxns:              totalStpfTxns,
		totalStpfBytes:             totalStpfBytes,
		totalBlocks:                len(blocks),
		atomicGroupCount:           atomicGroupCount,
		standaloneTxnCount:         standaloneTxnCount,
		startRound:                 startRound,
		txnSizeArray:               txnSizeArray,
		sigsPerTxnArray:            sigsPerTxnArray,
		txnsPerSenderPerGroupArray: txnsPerSenderPerGroupArray,
		paysetLengthArray:          paysetLengthArray,
	}
}

type rawMsigPatch struct {
	index  int
	target authKind // authMsig, authLsigMsig, or authLsigLmsig
	msig   transactions.MultisigSig
}

type groupSignerKey struct {
	kind authKind
	addr basics.Address
}

// encodePQMultisig encodes a MultisigSig with variable-length PQ public keys and
// signatures in Algorand's canonical msgpack format (keys sorted lexicographically).
func encodePQMultisig(msig transactions.MultisigSig, pkBytes, sigBytes []byte) []byte {
	var count uint32
	if len(msig.Subsigs) > 0 {
		count++
	}
	if msig.Threshold != 0 {
		count++
	}
	if msig.Version != 0 {
		count++
	}

	var out []byte
	out = msgp.AppendMapHeader(out, count)
	if len(msig.Subsigs) > 0 {
		out = msgp.AppendString(out, "subsig")
		out = msgp.AppendArrayHeader(out, uint32(len(msig.Subsigs)))
		for _, sub := range msig.Subsigs {
			hasSig := !sub.Sig.Blank()
			subCount := uint32(1)
			if hasSig {
				subCount = 2
			}
			out = msgp.AppendMapHeader(out, subCount)
			out = msgp.AppendString(out, "pk")
			out = msgp.AppendBytes(out, pkBytes)
			if hasSig {
				out = msgp.AppendString(out, "s")
				out = msgp.AppendBytes(out, sigBytes)
			}
		}
	}
	if msig.Threshold != 0 {
		out = msgp.AppendString(out, "thr")
		out = msgp.AppendUint8(out, msig.Threshold)
	}
	if msig.Version != 0 {
		out = msgp.AppendString(out, "v")
		out = msgp.AppendUint8(out, msig.Version)
	}
	return out
}

// findMapValueRange finds the [start, end) byte range of the value for targetKey
// within a msgpack-encoded map.
func findMapValueRange(m []byte, targetKey string) (int, int, error) {
	n, _, rem, err := msgp.ReadMapHeaderBytes(m)
	if err != nil {
		return 0, 0, err
	}
	for range n {
		var key []byte
		key, rem, err = msgp.ReadMapKeyZC(rem)
		if err != nil {
			return 0, 0, err
		}
		valStart := len(m) - len(rem)
		rem, err = msgp.Skip(rem)
		if err != nil {
			return 0, 0, err
		}
		if string(key) == targetKey {
			valEnd := len(m) - len(rem)
			return valStart, valEnd, nil
		}
	}
	return 0, 0, fmt.Errorf("map key %q not found", targetKey)
}

// patchBlockMultisigs splices PQ-sized multisig encodings into a msgpack-encoded
// block at the exact byte ranges of the placeholder Ed25519 multisig values.
func patchBlockMultisigs(rawBlock []byte, patches []rawMsigPatch, pkBytes, sigBytes []byte) ([]byte, error) {
	type replacement struct {
		start int
		end   int
		data  []byte
	}
	replacements := make([]replacement, 0, len(patches))

	txnsStart, txnsEnd, err := findMapValueRange(rawBlock, "txns")
	if err != nil {
		return nil, fmt.Errorf("locate txns in block: %w", err)
	}

	txnsBytes := rawBlock[txnsStart:txnsEnd]
	txnCount, _, rem, err := msgp.ReadArrayHeaderBytes(txnsBytes)
	if err != nil {
		return nil, fmt.Errorf("read txns array header: %w", err)
	}

	patchIdx := 0
	for txnIdx := range int(txnCount) {
		if patchIdx >= len(patches) {
			break
		}
		txnStart := txnsStart + (len(txnsBytes) - len(rem))
		rem, err = msgp.Skip(rem)
		if err != nil {
			return nil, fmt.Errorf("skip txn %d: %w", txnIdx, err)
		}
		if txnIdx != patches[patchIdx].index {
			continue
		}

		txnEnd := txnsStart + (len(txnsBytes) - len(rem))
		txnSlice := rawBlock[txnStart:txnEnd]
		patch := patches[patchIdx]

		var valStart, valEnd int
		switch patch.target {
		case authMsig:
			relStart, relEnd, err := findMapValueRange(txnSlice, "msig")
			if err != nil {
				return nil, fmt.Errorf("locate msig in txn %d: %w", txnIdx, err)
			}
			valStart = txnStart + relStart
			valEnd = txnStart + relEnd
		case authLsigMsig, authLsigLmsig:
			lsigRelStart, lsigRelEnd, err := findMapValueRange(txnSlice, "lsig")
			if err != nil {
				return nil, fmt.Errorf("locate lsig in txn %d: %w", txnIdx, err)
			}
			lsigSlice := txnSlice[lsigRelStart:lsigRelEnd]
			key := "msig"
			if patch.target == authLsigLmsig {
				key = "lmsig"
			}
			msigRelStart, msigRelEnd, err := findMapValueRange(lsigSlice, key)
			if err != nil {
				return nil, fmt.Errorf("locate lsig.%s in txn %d: %w", key, txnIdx, err)
			}
			valStart = txnStart + lsigRelStart + msigRelStart
			valEnd = txnStart + lsigRelStart + msigRelEnd
		default:
			return nil, fmt.Errorf("unexpected multisig patch target %d", patch.target)
		}

		replacements = append(replacements, replacement{
			start: valStart,
			end:   valEnd,
			data:  encodePQMultisig(patch.msig, pkBytes, sigBytes),
		})
		patchIdx++
	}

	if patchIdx != len(patches) {
		return nil, fmt.Errorf("applied %d of %d multisig patches", patchIdx, len(patches))
	}

	totalLen := len(rawBlock)
	for _, r := range replacements {
		totalLen += len(r.data) - (r.end - r.start)
	}

	out := make([]byte, 0, totalLen)
	cursor := 0
	for _, r := range replacements {
		out = append(out, rawBlock[cursor:r.start]...)
		out = append(out, r.data...)
		cursor = r.end
	}
	out = append(out, rawBlock[cursor:]...)
	return out, nil
}

func reencodeBlock(
	block *bookkeeping.Block,
	s scheme,
	signGroupID bool,
	dummyPQSig transactions.SaltedKeySig,
	dummyMsigPK []byte,
	dummyMsigSig []byte,
) ([]byte, error) {
	isEd25519 := s.name == ed25519Scheme.name
	payset := make(transactions.Payset, len(block.Payset))
	var rawMsigPatches []rawMsigPatch

	var currentGroup crypto.Digest
	hasCurrentGroup := false
	groupAuthedSigners := make(map[groupSignerKey]struct{})

	for i := range block.Payset {
		blockTxn := block.Payset[i]
		stxn := &blockTxn.SignedTxn

		if stxn.Txn.Type == protocol.StateProofTx {
			clear(groupAuthedSigners)
			currentGroup = crypto.Digest{}
			hasCurrentGroup = false
			payset[i] = blockTxn
			continue
		}

		group := stxn.Txn.Group
		hasGroup := !group.IsZero()
		if !hasGroup || !hasCurrentGroup || group != currentGroup {
			clear(groupAuthedSigners)
			currentGroup = group
			hasCurrentGroup = hasGroup
		}

		kind := getAuthKind(stxn)
		suppressAuth := false
		if kind != authNone && signGroupID {
			key := groupSignerKey{kind: kind, addr: getSignerAddr(stxn)}
			if _, exists := groupAuthedSigners[key]; exists {
				suppressAuth = true
			} else {
				groupAuthedSigners[key] = struct{}{}
			}
		}

		switch kind {
		case authNone:
			payset[i] = blockTxn

		case authSingle:
			newTxn := blockTxn
			newTxn.Sig = crypto.Signature{}
			newTxn.Msig = transactions.MultisigSig{}
			newTxn.Lsig = transactions.LogicSig{}
			newTxn.SKsig = transactions.SaltedKeySig{}
			if !suppressAuth {
				if isEd25519 {
					newTxn.Sig = dummyEd25519Sig
				} else {
					newTxn.SKsig = dummyPQSig
				}
			}
			payset[i] = newTxn

		case authLsigSingle:
			newTxn := blockTxn
			newTxn.Sig = crypto.Signature{}
			newTxn.Msig = transactions.MultisigSig{}
			newTxn.SKsig = transactions.SaltedKeySig{}
			newTxn.Lsig = transactions.LogicSig{
				Logic: stxn.Lsig.Logic,
				Args:  stxn.Lsig.Args,
			}
			if !suppressAuth {
				if isEd25519 {
					newTxn.Lsig.Sig = dummyEd25519Sig
				} else {
					newTxn.Lsig.SKsig = dummyPQSig
				}
			}
			payset[i] = newTxn

		case authMsig:
			if suppressAuth {
				newTxn := blockTxn
				newTxn.Sig = crypto.Signature{}
				newTxn.Msig = transactions.MultisigSig{}
				newTxn.Lsig = transactions.LogicSig{}
				newTxn.SKsig = transactions.SaltedKeySig{}
				payset[i] = newTxn
			} else if isEd25519 {
				payset[i] = blockTxn
			} else {
				// go-algorand's MultisigSubsig uses fixed 32B Key / 64B Sig arrays, so
				// keep the placeholder Msig in canonical map position and splice in
				// PQ-sized subsigs after msgpack encoding below.
				newTxn := blockTxn
				newTxn.Sig = crypto.Signature{}
				newTxn.Lsig = transactions.LogicSig{}
				newTxn.SKsig = transactions.SaltedKeySig{}
				payset[i] = newTxn
				rawMsigPatches = append(rawMsigPatches, rawMsigPatch{
					index:  i,
					target: authMsig,
					msig:   stxn.Msig,
				})
			}

		case authLsigMsig, authLsigLmsig:
			if suppressAuth {
				newTxn := blockTxn
				newTxn.Sig = crypto.Signature{}
				newTxn.Msig = transactions.MultisigSig{}
				newTxn.SKsig = transactions.SaltedKeySig{}
				newTxn.Lsig = transactions.LogicSig{
					Logic: stxn.Lsig.Logic,
					Args:  stxn.Lsig.Args,
				}
				payset[i] = newTxn
			} else if isEd25519 {
				payset[i] = blockTxn
			} else {
				newTxn := blockTxn
				newTxn.Sig = crypto.Signature{}
				newTxn.Msig = transactions.MultisigSig{}
				newTxn.SKsig = transactions.SaltedKeySig{}
				newTxn.Lsig = transactions.LogicSig{
					Logic: stxn.Lsig.Logic,
					Args:  stxn.Lsig.Args,
				}
				var msig transactions.MultisigSig
				if kind == authLsigMsig {
					msig = stxn.Lsig.Msig
					newTxn.Lsig.Msig = msig
				} else {
					msig = stxn.Lsig.LMsig
					newTxn.Lsig.LMsig = msig
				}
				payset[i] = newTxn
				rawMsigPatches = append(rawMsigPatches, rawMsigPatch{
					index:  i,
					target: kind,
					msig:   msig,
				})
			}
		}
	}

	reencodedBlock := bookkeeping.Block{
		BlockHeader: block.BlockHeader,
		Payset:      payset,
	}

	raw := protocol.Encode(&reencodedBlock)
	if len(rawMsigPatches) == 0 {
		return raw, nil
	}
	return patchBlockMultisigs(raw, rawMsigPatches, dummyMsigPK, dummyMsigSig)
}

func evaluateScheme(
	blocks []bookkeeping.Block,
	s scheme,
	signGroupID bool,
	includePK bool,
	stats blockStats,
) (schemeInfo, error) {
	// Use slt=1 when PKs are included (conservative non-zero canonical salt) and
	// slt=0 (omitted) when PKs are excluded.
	var salt basics.AddressSalt
	var pkBytes []byte
	if includePK {
		salt = 1
		if s.pkSize > 0 {
			pkBytes = filledBytes(s.pkSize, 1)
		}
	}
	dummyPQSig := transactions.SaltedKeySig{
		Scheme:    dummyPQScheme,
		Salt:      salt,
		PublicKey: pkBytes,
		Signature: filledBytes(s.sigSize, 1),
	}

	dummyMsigPK := dummyEd25519PK
	if includePK && s.pkSize > 0 {
		dummyMsigPK = filledBytes(s.pkSize, 1)
	}
	dummyMsigSig := filledBytes(s.sigSize, 1)

	totalBlockBytes := 0
	totalUserBytes := 0

	for i := range blocks {
		encoded, err := reencodeBlock(&blocks[i], s, signGroupID, dummyPQSig, dummyMsigPK, dummyMsigSig)
		if err != nil {
			return schemeInfo{}, err
		}
		encodedLen := len(encoded)
		totalBlockBytes += encodedLen
		totalUserBytes += encodedLen - stats.nonUserBlockBytes[i]
	}

	avgTxnSize := float64(totalUserBytes) / float64(stats.totalUserTxns)
	avgStpfBytesPerBlock := float64(stats.totalStpfBytes) / float64(stats.totalBlocks)
	availableBlockBytes := float64(maxBlockSizeBytes) - avgStpfBytesPerBlock
	maxTPS := availableBlockBytes / avgTxnSize / blockTime

	return schemeInfo{
		avgTxnSize: avgTxnSize,
		tps:        maxTPS,
		blockSize:  float64(totalBlockBytes) / float64(stats.totalBlocks),
	}, nil
}

func getRequiredBlockSizeBytes(info, baseline schemeInfo, stats blockStats) float64 {
	avgStpfBytesPerBlock := float64(stats.totalStpfBytes) / float64(stats.totalBlocks)
	availableBlockBytes := float64(maxBlockSizeBytes) - avgStpfBytesPerBlock
	return avgStpfBytesPerBlock + availableBlockBytes*(info.avgTxnSize/baseline.avgTxnSize)
}
