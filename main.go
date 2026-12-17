package main

import (
	"fmt"
	"os"
	"slices"
	"strings"
	"time"

	"github.com/algorand/go-algorand/crypto"
	"github.com/algorand/go-algorand/protocol"
)

const (
	rounds             = 1_000
	blocksDir          = "data/blocks"
	readmeFile         = "README.md"
	chartFile          = "results.svg"
	blockSizeChartFile = "results-block-size.svg"

	algodServer       = "https://mainnet-api.4160.nodely.dev"
	blockTime         = 2.8
	maxBlockSizeBytes = 5_000_000
	ed25519PKSize     = 32
)

var (
	// Fill dummy keys/sigs with non-zero bytes so omitempty checks do not
	// treat all-zero arrays as empty/default values.
	dummyEd25519Sig = filledSignature(1)
	dummyEd25519PK  = filledBytes(ed25519PKSize, 1)
	dummyPQScheme   = protocol.SigScheme{'p', 'q'}
)

type nistLevel int

type scheme struct {
	name             string
	primitive        string
	sigSize          int
	pkSize           int // Additional PK bytes per sig when PKs are included; Ed25519 is 0.
	nistLevel        nistLevel
	quantumResistant bool
}

type schemeInfo struct {
	avgTxnSize float64
	tps        float64
	blockSize  float64
}

type scenario struct {
	title       string
	signGroupID bool
	includePK   bool
}

type scenarioKey struct {
	signGroupID bool
	includePK   bool
}

var (
	ed25519Scheme = scheme{
		name:             "Ed25519",
		primitive:        "ECC",
		sigSize:          64,
		pkSize:           0,
		nistLevel:        1,
		quantumResistant: false,
	}

	schemes = []scheme{
		ed25519Scheme,
		{name: "FALCON-1024", primitive: "Lattice", sigSize: 1280, pkSize: 1793, nistLevel: 5, quantumResistant: true},
		{name: "FALCON-512", primitive: "Lattice", sigSize: 666, pkSize: 897, nistLevel: 1, quantumResistant: true},
		{name: "MAYO_1", primitive: "Multivariate", sigSize: 454, pkSize: 1420, nistLevel: 1, quantumResistant: true},
		{name: "MAYO_2", primitive: "Multivariate", sigSize: 186, pkSize: 4912, nistLevel: 1, quantumResistant: true},
		{name: "ML_DSA_44", primitive: "Lattice", sigSize: 2420, pkSize: 1312, nistLevel: 2, quantumResistant: true},
		{name: "ML_DSA_65", primitive: "Lattice", sigSize: 3309, pkSize: 1952, nistLevel: 3, quantumResistant: true},
		{name: "ML_DSA_87", primitive: "Lattice", sigSize: 4627, pkSize: 2592, nistLevel: 5, quantumResistant: true},
		{name: "P-384", primitive: "ECC", sigSize: 96, pkSize: 97, nistLevel: 3, quantumResistant: false},
		{name: "P-521", primitive: "ECC", sigSize: 132, pkSize: 133, nistLevel: 5, quantumResistant: false},
		{name: "SLH_DSA_128S", primitive: "Hashes", sigSize: 7856, pkSize: 32, nistLevel: 1, quantumResistant: true},
		{name: "SLH_DSA_192S", primitive: "Hashes", sigSize: 16224, pkSize: 48, nistLevel: 3, quantumResistant: true},
		{name: "SLH_DSA_256S", primitive: "Hashes", sigSize: 29792, pkSize: 64, nistLevel: 5, quantumResistant: true},
		{name: "SQISIGN_L1", primitive: "Isogeny", sigSize: 200, pkSize: 83, nistLevel: 1, quantumResistant: true},
		{name: "SQISIGN_L3", primitive: "Isogeny", sigSize: 306, pkSize: 129, nistLevel: 3, quantumResistant: true},
		{name: "SQISIGN_L5", primitive: "Isogeny", sigSize: 406, pkSize: 169, nistLevel: 5, quantumResistant: true},
	}
)

func init() {
	// Sort schemes by NIST security level, then alphabetically by name.
	slices.SortFunc(schemes, func(a, b scheme) int {
		if a.nistLevel != b.nistLevel {
			return int(a.nistLevel - b.nistLevel)
		}
		return strings.Compare(strings.ToLower(a.name), strings.ToLower(b.name))
	})
}

func filledSignature(v byte) crypto.Signature {
	var sig crypto.Signature
	for i := range sig {
		sig[i] = v
	}
	return sig
}

func filledBytes(n int, v byte) []byte {
	b := make([]byte, n)
	for i := range b {
		b[i] = v
	}
	return b
}

func formatNistLevel(s scheme) string {
	if s.quantumResistant {
		return fmt.Sprintf("%d", s.nistLevel)
	}
	return fmt.Sprintf("%d*", s.nistLevel)
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
}

func run() error {
	tStart := time.Now()
	blocks, err := collectBlocks()
	if err != nil {
		return err
	}
	tLoaded := time.Now()
	stats := analyzeBlocks(blocks)
	tAnalyzed := time.Now()

	fmt.Printf(
		"Loaded %d blocks in %.2fs; analyzed baseline in %.2fs\n",
		len(blocks),
		tLoaded.Sub(tStart).Seconds(),
		tAnalyzed.Sub(tLoaded).Seconds(),
	)

	fmt.Print("\n=== Analysis Results ===\n\n")
	fmt.Printf(
		"\nAnalyzed %d user txns (+ %d state proofs) across %d rounds (%d atomic groups, %d standalone txns)\n",
		stats.totalUserTxns,
		stats.totalStpfTxns,
		stats.totalBlocks,
		stats.atomicGroupCount,
		stats.standaloneTxnCount,
	)

	var markdownParts []string
	markdownParts = append(markdownParts, fmt.Sprintf(
		"## Analysis Summary\n\nAnalyzed **%s** user txns (+ %d state proofs modeled as fixed per-block overhead) across **%s** rounds starting at round `%d` (%s atomic groups, %s standalone txns)\n",
		formatIntWithCommas(stats.totalUserTxns),
		stats.totalStpfTxns,
		formatIntWithCommas(stats.totalBlocks),
		stats.startRound,
		formatIntWithCommas(stats.atomicGroupCount),
		formatIntWithCommas(stats.standaloneTxnCount),
	))

	txnSizeStats := getStats(stats.txnSizeArray)
	sigsPerTxnStats := getStats(stats.sigsPerTxnArray)
	txnsPerSenderStats := getStats(stats.txnsPerSenderPerGroupArray)
	paysetLengthStats := getStats(stats.paysetLengthArray)

	markdownParts = append(markdownParts, renderStatsTable(
		txnSizeStats,
		sigsPerTxnStats,
		txnsPerSenderStats,
		paysetLengthStats,
	))

	comparisonHeaders := []string{
		"Scheme",
		"Primitive",
		"NIST Level",
		"Avg Txn Size",
		"Avg Block Size",
		"Avg Max TPS",
		"TPS %",
		"Block Size for Current TPS",
	}

	scenarios := []scenario{
		{title: "Without Group Signing, With PK", signGroupID: false, includePK: true},
		{title: "Without Group Signing, Without PK", signGroupID: false, includePK: false},
		{title: "With Group Signing, With PK", signGroupID: true, includePK: true},
		{title: "With Group Signing, Without PK", signGroupID: true, includePK: false},
	}

	tReencodeStart := time.Now()
	resultsByScenario := make(map[scenarioKey]map[string]schemeInfo, len(scenarios))

	for _, sc := range scenarios {
		tScenarioStart := time.Now()
		key := scenarioKey{signGroupID: sc.signGroupID, includePK: sc.includePK}
		scenarioResults := make(map[string]schemeInfo, len(schemes))
		for _, s := range schemes {
			info, err := evaluateScheme(blocks, s, sc.signGroupID, sc.includePK, stats)
			if err != nil {
				return fmt.Errorf("evaluate %s (%s): %w", s.name, sc.title, err)
			}
			scenarioResults[s.name] = info
		}
		resultsByScenario[key] = scenarioResults
		fmt.Printf(
			"Re-encoded %d schemes for %q in %.2fs\n",
			len(schemes),
			sc.title,
			time.Since(tScenarioStart).Seconds(),
		)
	}
	fmt.Printf(
		"Total block re-encoding time (%d runs × %d blocks): %.2fs\n",
		len(scenarios)*len(schemes),
		len(blocks),
		time.Since(tReencodeStart).Seconds(),
	)

	baseline := resultsByScenario[scenarioKey{signGroupID: false, includePK: false}][ed25519Scheme.name]

	for _, sc := range scenarios {
		key := scenarioKey{signGroupID: sc.signGroupID, includePK: sc.includePK}
		scenarioResults := resultsByScenario[key]
		rows := make([][]string, len(schemes))
		for i, s := range schemes {
			rows[i] = getInfoRow(s, scenarioResults[s.name], baseline, stats)
		}

		fmt.Printf("\n%s:\n", sc.title)
		fmt.Println(renderConsoleTable(comparisonHeaders, rows))

		markdownParts = append(markdownParts, fmt.Sprintf("## %s\n", sc.title))
		markdownParts = append(markdownParts, toMarkdownTable(comparisonHeaders, rows))
		markdownParts = append(markdownParts, "")
	}

	markdownParts = append(
		markdownParts,
		"\\* Ed25519, P-384, and P-521 offer classical security at the indicated NIST level but are not quantum-resistant.\n",
	)

	mdContent := fmt.Sprintf(
		"# Algorand Post-Quantum Scaling Analysis\n\n## Charts\n\n![Max TPS by signature scheme](%s)\n\n![Required block size by signature scheme](%s)\n\n%s",
		chartFile,
		blockSizeChartFile,
		strings.Join(markdownParts, "\n"),
	)

	if err := os.WriteFile(readmeFile, []byte(mdContent), 0o644); err != nil {
		return err
	}
	fmt.Printf("\nMarkdown report written to: %s\n", readmeFile)

	getChartSchemeInfo := func(s scheme, includePK bool) schemeInfo {
		return resultsByScenario[scenarioKey{signGroupID: false, includePK: includePK}][s.name]
	}

	tpsSVG := generateChartSVG(schemes, baseline, stats, getChartSchemeInfo, chartMetricTPS)
	if err := os.WriteFile(chartFile, []byte(tpsSVG), 0o644); err != nil {
		return err
	}
	fmt.Printf("Chart written to: %s\n", chartFile)

	blockSizeSVG := generateChartSVG(schemes, baseline, stats, getChartSchemeInfo, chartMetricRequiredBlockSize)
	if err := os.WriteFile(blockSizeChartFile, []byte(blockSizeSVG), 0o644); err != nil {
		return err
	}
	fmt.Printf("Chart written to: %s\n", blockSizeChartFile)

	return nil
}
