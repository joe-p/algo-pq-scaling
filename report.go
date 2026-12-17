package main

import (
	"fmt"
	"math"
	"strconv"
	"strings"
)

func formatIntWithCommas(n int) string {
	neg := n < 0
	if neg {
		n = -n
	}
	s := strconv.Itoa(n)
	if len(s) <= 3 {
		if neg {
			return "-" + s
		}
		return s
	}
	var b strings.Builder
	if neg {
		b.WriteByte('-')
	}
	rem := len(s) % 3
	if rem > 0 {
		b.WriteString(s[:rem])
		b.WriteByte(',')
	}
	for i := rem; i < len(s); i += 3 {
		if i > rem {
			b.WriteByte(',')
		}
		b.WriteString(s[i : i+3])
	}
	return b.String()
}

func toMarkdownTable(headers []string, rows [][]string) string {
	var lines []string
	lines = append(lines, "| "+strings.Join(headers, " | ")+" |")

	sep := make([]string, len(headers))
	for i := range sep {
		sep[i] = "---"
	}
	lines = append(lines, "| "+strings.Join(sep, " | ")+" |")

	for _, row := range rows {
		lines = append(lines, "| "+strings.Join(row, " | ")+" |")
	}
	return strings.Join(lines, "\n")
}

func renderConsoleTable(headers []string, rows [][]string) string {
	widths := make([]int, len(headers))
	for i, h := range headers {
		widths[i] = len(h)
	}
	for _, row := range rows {
		for i, cell := range row {
			if len(cell) > widths[i] {
				widths[i] = len(cell)
			}
		}
	}

	border := func(left, mid, right string) string {
		parts := make([]string, len(widths))
		for i, w := range widths {
			parts[i] = strings.Repeat("─", w+2)
		}
		return left + strings.Join(parts, mid) + right
	}

	formatRow := func(cells []string) string {
		parts := make([]string, len(widths))
		for i, w := range widths {
			cell := ""
			if i < len(cells) {
				cell = cells[i]
			}
			parts[i] = " " + cell + strings.Repeat(" ", w-len(cell)) + " "
		}
		return "│" + strings.Join(parts, "│") + "│"
	}

	var lines []string
	lines = append(lines, border("┌", "┬", "┐"))
	lines = append(lines, formatRow(headers))
	lines = append(lines, border("├", "┼", "┤"))
	for i, row := range rows {
		lines = append(lines, formatRow(row))
		if i < len(rows)-1 {
			lines = append(lines, border("├", "┼", "┤"))
		}
	}
	lines = append(lines, border("└", "┴", "┘"))
	return strings.Join(lines, "\n")
}

func formatNum(n float64, decimals int) string {
	return strconv.FormatFloat(n, 'f', decimals, 64)
}

func renderStatsTable(
	txnSizeStats summaryStats,
	sigsPerTxnStats summaryStats,
	txnsPerSenderStats summaryStats,
	paysetLengthStats summaryStats,
) string {
	headers := []string{
		"Metric", "Mean", "Median", "Std Dev", "Min", "Max", "P75", "P90", "P95", "P99",
	}

	rows := [][]string{
		{
			"Txn Size (B)",
			formatNum(txnSizeStats.mean, 2),
			formatNum(txnSizeStats.median, 2),
			formatNum(txnSizeStats.stdDev, 2),
			formatNum(txnSizeStats.min, 0),
			formatNum(txnSizeStats.max, 0),
			formatNum(txnSizeStats.p75, 2),
			formatNum(txnSizeStats.p90, 2),
			formatNum(txnSizeStats.p95, 2),
			formatNum(txnSizeStats.p99, 2),
		},
		{
			"Sigs/Txn",
			formatNum(sigsPerTxnStats.mean, 3),
			formatNum(sigsPerTxnStats.median, 3),
			formatNum(sigsPerTxnStats.stdDev, 3),
			formatNum(sigsPerTxnStats.min, 0),
			formatNum(sigsPerTxnStats.max, 0),
			formatNum(sigsPerTxnStats.p75, 3),
			formatNum(sigsPerTxnStats.p90, 3),
			formatNum(sigsPerTxnStats.p95, 3),
			formatNum(sigsPerTxnStats.p99, 3),
		},
		{
			"Txns/Signer/Group",
			formatNum(txnsPerSenderStats.mean, 3),
			formatNum(txnsPerSenderStats.median, 3),
			formatNum(txnsPerSenderStats.stdDev, 3),
			formatNum(txnsPerSenderStats.min, 0),
			formatNum(txnsPerSenderStats.max, 0),
			formatNum(txnsPerSenderStats.p75, 3),
			formatNum(txnsPerSenderStats.p90, 3),
			formatNum(txnsPerSenderStats.p95, 3),
			formatNum(txnsPerSenderStats.p99, 3),
		},
		{
			"Txns/Block",
			formatNum(paysetLengthStats.mean, 2),
			formatNum(paysetLengthStats.median, 2),
			formatNum(paysetLengthStats.stdDev, 2),
			formatNum(paysetLengthStats.min, 0),
			formatNum(paysetLengthStats.max, 0),
			formatNum(paysetLengthStats.p75, 2),
			formatNum(paysetLengthStats.p90, 2),
			formatNum(paysetLengthStats.p95, 2),
			formatNum(paysetLengthStats.p99, 2),
		},
	}

	fmt.Println(renderConsoleTable(headers, rows))
	return fmt.Sprintf("## Block Statistics\n\n%s\n", toMarkdownTable(headers, rows))
}

func getInfoRow(s scheme, info, baseline schemeInfo, stats blockStats) []string {
	tpsPercent := (info.tps / baseline.tps) * 100
	requiredBlockSize := getRequiredBlockSizeBytes(info, baseline, stats)

	return []string{
		s.name,
		s.primitive,
		formatNistLevel(s),
		fmt.Sprintf("%.0f B", info.avgTxnSize),
		fmt.Sprintf("%.2f KB", info.blockSize/1000),
		fmt.Sprintf("%.0f", info.tps),
		fmt.Sprintf("%.0f%%", tpsPercent),
		fmt.Sprintf("%.2f MB", requiredBlockSize/1e6),
	}
}

func escapeXML(value string) string {
	r := strings.NewReplacer(
		"&", "&amp;",
		"<", "&lt;",
		">", "&gt;",
		`"`, "&quot;",
		"'", "&apos;",
	)
	return r.Replace(value)
}

type chartMetric int

const (
	chartMetricTPS chartMetric = iota
	chartMetricRequiredBlockSize
)

func generateChartSVG(
	schemeList []scheme,
	baseline schemeInfo,
	stats blockStats,
	getSchemeInfo func(s scheme, includePK bool) schemeInfo,
	metric chartMetric,
) string {
	levelColors := map[nistLevel]string{
		1: "#4C78A8",
		2: "#54A24B",
		3: "#F58518",
		5: "#B279A2",
	}
	legendEntries := []struct {
		label string
		color string
	}{
		{label: "NIST Level 1", color: levelColors[1]},
		{label: "NIST Level 2", color: levelColors[2]},
		{label: "NIST Level 3", color: levelColors[3]},
		{label: "NIST Level 5", color: levelColors[5]},
	}

	pkOptions := []struct {
		label     string
		includePK bool
		opacity   float64
	}{
		{label: "With PK", includePK: true, opacity: 1},
		{label: "Without PK", includePK: false, opacity: 0.4},
	}

	type chartConfig struct {
		title       string
		subtitle    string
		tickStep    int
		getValue    func(s scheme, includePK bool) float64
		formatTick  func(v int) string
		formatValue func(v float64) string
	}

	maxBlockMB := strconv.FormatFloat(float64(maxBlockSizeBytes)/1e6, 'g', -1, 64)
	var cfg chartConfig
	if metric == chartMetricTPS {
		cfg = chartConfig{
			title:    "Max TPS by signature scheme",
			subtitle: fmt.Sprintf("Without group signing — percentage of the Ed25519 baseline, at a %s MB block limit", maxBlockMB),
			tickStep: 20,
			getValue: func(s scheme, includePK bool) float64 {
				return (getSchemeInfo(s, includePK).tps / baseline.tps) * 100
			},
			formatTick: func(v int) string { return fmt.Sprintf("%d%%", v) },
			formatValue: func(v float64) string {
				return fmt.Sprintf("%.0f%%", v)
			},
		}
	} else {
		cfg = chartConfig{
			title:    "Required block size by signature scheme",
			subtitle: "Without group signing — block size needed to maintain the Ed25519 baseline TPS",
			tickStep: 50,
			getValue: func(s scheme, includePK bool) float64 {
				return getRequiredBlockSizeBytes(getSchemeInfo(s, includePK), baseline, stats) / 1e6
			},
			formatTick: func(v int) string { return fmt.Sprintf("%d MB", v) },
			formatValue: func(v float64) string {
				if v < 10 {
					return fmt.Sprintf("%.1f MB", v)
				}
				return fmt.Sprintf("%.0f MB", v)
			},
		}
	}

	type barValue struct {
		opacity float64
		value   float64
	}
	type chartRow struct {
		scheme      scheme
		color       string
		isClassical bool
		values      []barValue
	}

	rows := make([]chartRow, len(schemeList))
	maxValue := 0.0
	for i, s := range schemeList {
		vals := make([]barValue, len(pkOptions))
		for j, opt := range pkOptions {
			v := cfg.getValue(s, opt.includePK)
			if v > maxValue {
				maxValue = v
			}
			vals[j] = barValue{opacity: opt.opacity, value: v}
		}
		rows[i] = chartRow{
			scheme:      s,
			color:       levelColors[s.nistLevel],
			isClassical: !s.quantumResistant,
			values:      vals,
		}
	}

	axisMax := int(math.Ceil(maxValue/float64(cfg.tickStep))) * cfg.tickStep

	const (
		width     = 960
		chartTop  = 128
		rowHeight = 40
		plotLeft  = 180
		plotRight = width - 70
		plotWidth = plotRight - plotLeft
		barHeight = 12
		barGap    = 4
	)
	contentBottom := chartTop + len(rows)*rowHeight
	height := contentBottom + 40
	groupHeight := len(pkOptions)*barHeight + (len(pkOptions)-1)*barGap

	sampleSummary := fmt.Sprintf(
		"Based on %s user transactions across %s rounds starting at round %d (%s atomic groups)",
		formatIntWithCommas(stats.totalUserTxns),
		formatIntWithCommas(stats.totalBlocks),
		stats.startRound,
		formatIntWithCommas(stats.atomicGroupCount),
	)

	var parts []string
	parts = append(parts, fmt.Sprintf(
		`<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" font-family="system-ui, -apple-system, Segoe UI, Helvetica, Arial, sans-serif">`,
		width, height, width, height,
	))
	parts = append(parts, `<defs><pattern id="classical-hatch" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#ffffff" stroke-opacity="0.6" stroke-width="2.5"/></pattern></defs>`)
	parts = append(parts, fmt.Sprintf(`<rect width="%d" height="%d" fill="#ffffff"/>`, width, height))
	parts = append(parts, fmt.Sprintf(`<text x="%d" y="28" font-size="20" font-weight="700" fill="#1f2937">%s</text>`, plotLeft, escapeXML(cfg.title)))
	parts = append(parts, fmt.Sprintf(`<text x="%d" y="48" font-size="12" fill="#6b7280">%s</text>`, plotLeft, escapeXML(cfg.subtitle)))
	parts = append(parts, fmt.Sprintf(`<text x="%d" y="66" font-size="11" fill="#6b7280">%s</text>`, plotLeft, escapeXML(sampleSummary)))

	for i, entry := range legendEntries {
		x := plotLeft + i*105
		parts = append(parts,
			fmt.Sprintf(`<rect x="%d" y="84" width="10" height="10" fill="%s"/>`, x, entry.color),
			fmt.Sprintf(`<text x="%d" y="93" font-size="11" fill="#374151">%s</text>`, x+15, escapeXML(entry.label)),
		)
	}
	classicalX := plotLeft + len(legendEntries)*105
	parts = append(parts,
		fmt.Sprintf(`<rect x="%d" y="84" width="10" height="10" fill="#9CA3AF"/>`, classicalX),
		fmt.Sprintf(`<rect x="%d" y="84" width="10" height="10" fill="url(#classical-hatch)"/>`, classicalX),
		fmt.Sprintf(`<text x="%d" y="93" font-size="11" fill="#374151">Classical (not quantum-resistant)</text>`, classicalX+15),
	)

	for i, opt := range pkOptions {
		x := plotLeft + i*115
		opStr := strconv.FormatFloat(opt.opacity, 'g', -1, 64)
		parts = append(parts,
			fmt.Sprintf(`<rect x="%d" y="104" width="10" height="10" fill="#6b7280" opacity="%s"/>`, x, opStr),
			fmt.Sprintf(`<text x="%d" y="113" font-size="11" fill="#374151">%s</text>`, x+15, escapeXML(opt.label)),
		)
	}
	parts = append(parts, fmt.Sprintf(
		`<text x="%d" y="113" font-size="11" fill="#6b7280">(top / bottom bar)</text>`,
		plotLeft+len(pkOptions)*115,
	))

	for tick := 0; tick <= axisMax; tick += cfg.tickStep {
		x := float64(plotLeft) + (float64(tick)/float64(axisMax))*float64(plotWidth)
		xStr := strconv.FormatFloat(x, 'g', -1, 64)
		parts = append(parts,
			fmt.Sprintf(`<line x1="%s" y1="%d" x2="%s" y2="%d" stroke="#e5e7eb" stroke-width="1"/>`, xStr, chartTop, xStr, contentBottom+12),
			fmt.Sprintf(`<text x="%s" y="%d" text-anchor="middle" font-size="11" fill="#6b7280">%s</text>`, xStr, contentBottom+28, escapeXML(cfg.formatTick(tick))),
		)
	}

	for rowIndex, row := range rows {
		top := chartTop + rowIndex*rowHeight
		centerY := top + rowHeight/2
		parts = append(parts, fmt.Sprintf(
			`<text x="%d" y="%d" text-anchor="end" font-size="12" fill="#1f2937">%s</text>`,
			plotLeft-10, centerY+4, escapeXML(row.scheme.name),
		))

		groupTop := top + (rowHeight-groupHeight)/2
		for valueIndex, v := range row.values {
			y := groupTop + valueIndex*(barHeight+barGap)
			barWidth := math.Max(0, (v.value/float64(axisMax))*float64(plotWidth))
			opStr := strconv.FormatFloat(v.opacity, 'g', -1, 64)
			parts = append(parts, fmt.Sprintf(
				`<rect x="%d" y="%d" width="%.2f" height="%d" fill="%s" opacity="%s"/>`,
				plotLeft, y, barWidth, barHeight, row.color, opStr,
			))
			if row.isClassical {
				parts = append(parts, fmt.Sprintf(
					`<rect x="%d" y="%d" width="%.2f" height="%d" fill="url(#classical-hatch)" opacity="%s"/>`,
					plotLeft, y, barWidth, barHeight, opStr,
				))
			}
			parts = append(parts, fmt.Sprintf(
				`<text x="%.2f" y="%d" font-size="9" fill="#4b5563">%s</text>`,
				float64(plotLeft)+barWidth+4, y+barHeight-2, escapeXML(cfg.formatValue(v.value)),
			))
		}
	}

	parts = append(parts, "</svg>")
	return strings.Join(parts, "\n")
}
