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

func countHybridSignature(sig transactions.SaltedKeySig) (int, bool) {
	if sig.Blank() || sig.Scheme != protocol.SigSchemeHybrid {
		return 0, false
	}
	policy, err := transactions.DecodeHybridPolicy(sig.PublicKey)
	if err != nil {
		return 1, true
	}
	slots, err := transactions.DecodeHybridProof(sig.Signature, len(policy.Members))
	if err != nil {
		return 1, true
	}
	count := 0
	for i := range slots {
		if !slots[i].Blank() {
			count++
		}
	}
	return count, true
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
	if n, ok := countHybridSignature(stxn.SKsig); ok {
		return n
	}
	if n, ok := countHybridSignature(stxn.Lsig.SKsig); ok {
		return n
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

type groupSignerKey struct {
	kind authKind
	addr basics.Address
}

func schemeProtocolTag(s scheme) protocol.SigScheme {
	switch s.name {
	case ed25519Scheme.name:
		return protocol.SigSchemeEd25519
	case "FALCON-512":
		return protocol.SigSchemeFalcon512
	case "FALCON-1024":
		return protocol.SigSchemeFalcon1024
	case "ML_DSA_44":
		return protocol.SigSchemeMLDSA44
	case "ML_DSA_65":
		return protocol.SigSchemeMLDSA65
	case "ML_DSA_87":
		return protocol.SigSchemeMLDSA87
	default:
		return dummyPQScheme
	}
}

// encodeHybridProof encodes the proof slots in the new Hybrid Signature wire
// format. Unlike transactions.EncodeHybridProof, it does not cap the encoded
// proof at 48 KiB, so schemes whose modeled signatures exceed consensus limits
// can still be compared.
func encodeHybridProof(slots []transactions.SaltedKeySig) []byte {
	out := msgp.AppendArrayHeader(nil, uint32(len(slots)))
	for i := range slots {
		out = slots[i].MarshalMsg(out)
	}
	return out
}

// makeHybridSignature converts a legacy MultisigSig into a Hybrid Signature
// (SaltedKeySig with scheme "hs"). The policy keeps the legacy member addresses
// and threshold, while the proof contains one slot per member and reuses the
// legacy signing pattern.
func makeHybridSignature(
	msig transactions.MultisigSig,
	s scheme,
	includePK bool,
	salt basics.AddressSalt,
) (transactions.SaltedKeySig, error) {
	if len(msig.Subsigs) == 0 || len(msig.Subsigs) > 255 {
		return transactions.SaltedKeySig{}, fmt.Errorf("invalid multisig member count %d", len(msig.Subsigs))
	}
	if msig.Threshold == 0 {
		return transactions.SaltedKeySig{}, fmt.Errorf("invalid multisig threshold %d", msig.Threshold)
	}

	memberPKLen := s.pkSize
	if memberPKLen == 0 {
		memberPKLen = ed25519PKSize
	}

	members := make([]transactions.HybridMember, len(msig.Subsigs))
	slots := make([]transactions.SaltedKeySig, len(msig.Subsigs))
	for i, sub := range msig.Subsigs {
		members[i] = transactions.HybridMember{Address: basics.Address(sub.Key)}
		if sub.Sig.Blank() {
			continue
		}
		var pk []byte
		if includePK {
			pk = filledBytes(memberPKLen, 1)
		}
		slots[i] = transactions.SaltedKeySig{
			Scheme:    schemeProtocolTag(s),
			Salt:      salt,
			PublicKey: pk,
			Signature: filledBytes(s.sigSize, 1),
		}
	}

	policyBytes, err := (transactions.HybridPolicy{
		Version:   transactions.HybridVersion,
		Threshold: uint64(msig.Threshold),
		Members:   members,
	}).Encode()
	if err != nil {
		return transactions.SaltedKeySig{}, fmt.Errorf("encode hybrid policy: %w", err)
	}

	return transactions.SaltedKeySig{
		Scheme:    protocol.SigSchemeHybrid,
		Salt:      salt,
		PublicKey: policyBytes,
		Signature: encodeHybridProof(slots),
	}, nil
}

func reencodeBlock(
	block *bookkeeping.Block,
	s scheme,
	signGroupID bool,
	includePK bool,
	dummyPQSig transactions.SaltedKeySig,
) ([]byte, error) {
	isEd25519 := s.name == ed25519Scheme.name
	payset := make(transactions.Payset, len(block.Payset))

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
			newTxn := blockTxn
			newTxn.Sig = crypto.Signature{}
			newTxn.Msig = transactions.MultisigSig{}
			newTxn.Lsig = transactions.LogicSig{}
			newTxn.SKsig = transactions.SaltedKeySig{}
			if !suppressAuth {
				hybrid, err := makeHybridSignature(stxn.Msig, s, includePK, dummyPQSig.Salt)
				if err != nil {
					return nil, fmt.Errorf("build hybrid signature: %w", err)
				}
				newTxn.SKsig = hybrid
			}
			payset[i] = newTxn

		case authLsigMsig, authLsigLmsig:
			newTxn := blockTxn
			newTxn.Sig = crypto.Signature{}
			newTxn.Msig = transactions.MultisigSig{}
			newTxn.SKsig = transactions.SaltedKeySig{}
			newTxn.Lsig = transactions.LogicSig{
				Logic: stxn.Lsig.Logic,
				Args:  stxn.Lsig.Args,
			}
			if !suppressAuth {
				msig := stxn.Lsig.Msig
				if kind == authLsigLmsig {
					msig = stxn.Lsig.LMsig
				}
				hybrid, err := makeHybridSignature(msig, s, includePK, dummyPQSig.Salt)
				if err != nil {
					return nil, fmt.Errorf("build delegated hybrid signature: %w", err)
				}
				newTxn.Lsig.SKsig = hybrid
			}
			payset[i] = newTxn
		}
	}

	reencodedBlock := bookkeeping.Block{
		BlockHeader: block.BlockHeader,
		Payset:      payset,
	}
	return protocol.Encode(&reencodedBlock), nil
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

	totalBlockBytes := 0
	totalUserBytes := 0

	for i := range blocks {
		encoded, err := reencodeBlock(&blocks[i], s, signGroupID, includePK, dummyPQSig)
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
