import Table from "cli-table3";
import algosdk, { Algodv2, Block } from "algosdk";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

const ROUNDS = 1_000;
const BLOCKS_DIR = "data/blocks";
const README_FILE = "README.md";
const CHART_FILE = "results.svg";
const BLOCK_SIZE_CHART_FILE = "results-block-size.svg";

const markdownOutput: string[] = [];

const BLOCK_TIME = 2.8;

const ED25519 = {
  name: "Ed25519",
  primitive: "ECC",
  sigSize: 64,
  pkSize: 0,
  nistLevel: "1*",
};

const P_384 = {
  name: "P-384",
  primitive: "ECC",
  sigSize: 96,
  pkSize: 97,
  nistLevel: "3*",
};

const P_521 = {
  name: "P-521",
  primitive: "ECC",
  sigSize: 132,
  pkSize: 133,
  nistLevel: "5*",
};

const FALCON_512 = {
  name: "FALCON-512",
  primitive: "Lattice",
  sigSize: 666,
  pkSize: 897,
  nistLevel: 1,
};

const FALCON_1024 = {
  name: "FALCON-1024",
  primitive: "Lattice",
  sigSize: 1280,
  pkSize: 1793,
  nistLevel: 5,
};

const MAYO_1 = {
  name: "MAYO_1",
  primitive: "Multivariate",
  sigSize: 454,
  pkSize: 1420,
  nistLevel: 1,
};

const MAYO_2 = {
  name: "MAYO_2",
  primitive: "Multivariate",
  sigSize: 186,
  pkSize: 4912,
  nistLevel: 1,
};

const ML_DSA_44 = {
  name: "ML_DSA_44",
  primitive: "Lattice",
  sigSize: 2420,
  pkSize: 1312,
  nistLevel: 2,
};

const ML_DSA_65 = {
  name: "ML_DSA_65",
  primitive: "Lattice",
  sigSize: 3309,
  pkSize: 1952,
  nistLevel: 3,
};

const ML_DSA_87 = {
  name: "ML_DSA_87",
  primitive: "Lattice",
  sigSize: 4627,
  pkSize: 2592,
  nistLevel: 5,
};

const SLH_DSA_128S = {
  name: "SLH_DSA_128S",
  primitive: "Hash-based",
  sigSize: 7856,
  pkSize: 32,
  nistLevel: 1,
};

const SLH_DSA_192S = {
  name: "SLH_DSA_192S",
  primitive: "Hash-based",
  sigSize: 16224,
  pkSize: 48,
  nistLevel: 3,
};

const SLH_DSA_256S = {
  name: "SLH_DSA_256S",
  primitive: "Hash-based",
  sigSize: 29792,
  pkSize: 64,
  nistLevel: 5,
};

const SQISIGN_L1 = {
  name: "SQISIGN_L1",
  primitive: "Isogeny",
  sigSize: 200,
  pkSize: 83,
  nistLevel: 1,
};

const SQISIGN_L3 = {
  name: "SQISIGN_L3",
  primitive: "Isogeny",
  sigSize: 306,
  pkSize: 129,
  nistLevel: 3,
};

const SQISIGN_L5 = {
  name: "SQISIGN_L5",
  primitive: "Isogeny",
  sigSize: 406,
  pkSize: 169,
  nistLevel: 5,
};

const schemes = [
  ED25519,
  FALCON_1024,
  FALCON_512,
  MAYO_1,
  MAYO_2,
  ML_DSA_44,
  ML_DSA_65,
  ML_DSA_87,
  P_384,
  P_521,
  SLH_DSA_128S,
  SLH_DSA_192S,
  SLH_DSA_256S,
  SQISIGN_L1,
  SQISIGN_L3,
  SQISIGN_L5,
];

// Sort schemes by NIST security level, then alphabetically by name
schemes.sort((a, b) => {
  const levelA = Number.parseInt(String(a.nistLevel));
  const levelB = Number.parseInt(String(b.nistLevel));
  return levelA - levelB || a.name.localeCompare(b.name);
});

type Scheme = {
  name: string;
  primitive: string;
  sigSize: number;
  pkSize: number;
  nistLevel: number | string | null;
};

type SchemeInfo = {
  avgTxnSize: number;
  tps: number;
  blockSize: number;
};

type BlockStats = {
  avgTxnsPerSenderPerGroup: number;
  totalTxnSizeWithoutSigs: number;
  totalSigs: number;
  totalTxns: number;
  totalBlocks: number;
  startRound: bigint;
  txnSizeArray: number[];
  sigsPerTxnArray: number[];
  txnsPerSenderPerGroupArray: number[];
  paysetLengthArray: number[];
};

function equalBytes(a?: Uint8Array, b?: Uint8Array): boolean {
  if (!a || !b) return false;

  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

// Phase 1: Data Collection
async function collectBlocks(): Promise<Block[]> {
  const algodToken = ""; // free service does not require tokens
  const algodServer = "https://mainnet-api.4160.nodely.dev";
  const algodPort = 443;

  const algod = new Algodv2(algodToken, algodServer, algodPort);

  const lastRound = (await algod.status().do()).lastRound;
  const startRound = lastRound - BigInt(ROUNDS);

  // Create directory if it doesn't exist
  if (!existsSync(BLOCKS_DIR)) {
    mkdirSync(BLOCKS_DIR, { recursive: true });
    console.log(`Created ${BLOCKS_DIR} directory`);

    // Fetch and save all blocks
    console.log(
      `Fetching ${ROUNDS} rounds from ${startRound} to ${lastRound}...`,
    );

    for (const round of Array.from(
      { length: ROUNDS },
      (_, i) => startRound + BigInt(i),
    )) {
      const resp = await algod.block(round).doRaw();

      const blockPath = join(BLOCKS_DIR, `${round}.msgp`);
      writeFileSync(blockPath, resp, "utf8");

      if ((Number(round) - Number(startRound)) % 50 === 0) {
        console.log(`  Saved round ${round}`);
      }
    }
    console.log(`Saved ${ROUNDS} blocks to ${BLOCKS_DIR}/`);
  }

  // Phase 2: Read blocks from disk
  const files = readdirSync(BLOCKS_DIR).filter((f) => f.endsWith(".msgp"));

  if (files.length !== ROUNDS) {
    throw new Error(
      `Expected ${ROUNDS} block files in ${BLOCKS_DIR}, but found ${files.length}. ` +
        `Delete the directory to re-fetch fresh data.`,
    );
  }

  console.log(`Reading ${files.length} blocks from ${BLOCKS_DIR}/...`);

  const blocks: algosdk.Block[] = [];
  for (const file of files.sort()) {
    const filePath = join(BLOCKS_DIR, file);

    // Copy into a plain Uint8Array so msgpack-decoded byte slices are also
    // Uint8Array (not Buffer), which LogicSig's constructor requires.
    const blockResp = new Uint8Array(readFileSync(filePath));

    const block = algosdk.decodeMsgpack(
      blockResp,
      algosdk.modelsv2.BlockResponse,
    );
    blocks.push(block.block);
  }

  return blocks;
}

// Phase 2: Analysis
function analyzeBlocks(blocks: Block[]): BlockStats {
  const paysetBytesArray: number[] = [];
  const paysetLengthArray: number[] = [];
  const txnSizeArray: number[] = [];
  const sigsPerTxnArray: number[] = [];
  const txnsPerSenderPerGroupArray: number[] = [];

  // Total tracking for accurate calculations
  let totalTxnSizeWithoutSigs = 0;
  let totalSigs = 0;
  let totalTxns = 0;

  for (const block of blocks) {
    const { payset } = block;
    const paysetBytes = payset
      .map((t) => algosdk.encodeMsgpack(t).byteLength)
      .reduce((a, b) => a + b, 0);

    paysetBytesArray.push(paysetBytes);
    paysetLengthArray.push(payset.length);

    let groupSenderCount = new Map<string, number>();
    let currentGroup: Uint8Array | undefined = undefined;
    let currentGroupTxns = 0;

    const saveCurrentGroup = () => {
      if (currentGroupTxns > 0 && groupSenderCount.size > 0) {
        const avgPerSender = currentGroupTxns / groupSenderCount.size;
        txnsPerSenderPerGroupArray.push(avgPerSender);
      }
    };

    for (const blockTxn of payset) {
      const stxn = blockTxn.signedTxn.signedTxn;
      const group = stxn.txn.group;

      if (group == undefined || !equalBytes(group, currentGroup)) {
        saveCurrentGroup();
        groupSenderCount = new Map<string, number>();
        currentGroupTxns = 0;
      }

      currentGroup = stxn.txn.group;
      currentGroupTxns++;
      groupSenderCount.set(
        stxn.txn.sender.toString(),
        (groupSenderCount.get(stxn.txn.sender.toString()) ?? 0) + 1,
      );

      let numSigs = 0;
      if (stxn.msig) {
        numSigs = stxn.msig.subsig.length;
      } else if (stxn.sig) {
        numSigs = 1;
      }
      sigsPerTxnArray.push(numSigs);

      const txnSize = algosdk.encodeMsgpack(blockTxn).byteLength;
      txnSizeArray.push(txnSize);

      // Track totals for accurate calculations
      totalTxnSizeWithoutSigs += txnSize - numSigs * 64; // Subtract Ed25519 sig bytes
      totalSigs += numSigs;
      totalTxns++;
    }

    saveCurrentGroup();
  }

  const avgTxnsPerSenderPerGroup = mean(txnsPerSenderPerGroupArray);
  const startRound = blocks[0]?.header.round ?? 0n;

  return {
    avgTxnsPerSenderPerGroup,
    totalTxnSizeWithoutSigs,
    totalSigs,
    totalTxns,
    totalBlocks: blocks.length,
    startRound,
    txnSizeArray,
    sigsPerTxnArray,
    txnsPerSenderPerGroupArray,
    paysetLengthArray,
  };
}

// Statistics functions
function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function stdDev(values: number[]): number {
  const avg = mean(values);
  const variance = mean(values.map((x) => Math.pow(x - avg, 2)));
  return Math.sqrt(variance);
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.max(0, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index] ?? 0;
}

function median(values: number[]): number {
  return percentile(values, 50);
}

function toMarkdownTable(
  headers: string[],
  rows: (string | number)[][],
): string {
  const headerRow = `| ${headers.join(" | ")} |`;
  const separator = `| ${headers.map(() => "---").join(" | ")} |`;
  const dataRows = rows.map((row) => `| ${row.join(" | ")} |`).join("\n");
  return [headerRow, separator, dataRows].join("\n");
}

function getStats(values: number[]): {
  mean: number;
  median: number;
  stdDev: number;
  min: number;
  max: number;
  p75: number;
  p90: number;
  p95: number;
  p99: number;
} {
  if (values.length === 0) {
    return {
      mean: 0,
      median: 0,
      stdDev: 0,
      min: 0,
      max: 0,
      p75: 0,
      p90: 0,
      p95: 0,
      p99: 0,
    };
  }

  return {
    mean: mean(values),
    median: median(values),
    stdDev: stdDev(values),
    min: Math.min(...values),
    max: Math.max(...values),
    p75: percentile(values, 75),
    p90: percentile(values, 90),
    p95: percentile(values, 95),
    p99: percentile(values, 99),
  };
}

function logStatsTable(
  txnSizeStats: ReturnType<typeof getStats>,
  sigsPerTxnStats: ReturnType<typeof getStats>,
  txnsPerSenderStats: ReturnType<typeof getStats>,
  paysetLengthStats: ReturnType<typeof getStats>,
) {
  const headers = [
    "Metric",
    "Mean",
    "Median",
    "Std Dev",
    "Min",
    "Max",
    "P75",
    "P90",
    "P95",
    "P99",
  ];

  const table = new Table({ head: headers });

  const formatNum = (n: number, decimals = 2) => n.toFixed(decimals);

  const rows = [
    [
      "Txn Size (B)",
      formatNum(txnSizeStats.mean),
      formatNum(txnSizeStats.median),
      formatNum(txnSizeStats.stdDev),
      formatNum(txnSizeStats.min, 0),
      formatNum(txnSizeStats.max, 0),
      formatNum(txnSizeStats.p75),
      formatNum(txnSizeStats.p90),
      formatNum(txnSizeStats.p95),
      formatNum(txnSizeStats.p99),
    ],
    [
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
    ],
    [
      "Txns/Sender/Group",
      formatNum(txnsPerSenderStats.mean, 3),
      formatNum(txnsPerSenderStats.median, 3),
      formatNum(txnsPerSenderStats.stdDev, 3),
      formatNum(txnsPerSenderStats.min, 0),
      formatNum(txnsPerSenderStats.max, 0),
      formatNum(txnsPerSenderStats.p75, 3),
      formatNum(txnsPerSenderStats.p90, 3),
      formatNum(txnsPerSenderStats.p95, 3),
      formatNum(txnsPerSenderStats.p99, 3),
    ],
    [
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
    ],
  ];

  table.push(...rows);
  console.log(table.toString());

  // Add to markdown output
  markdownOutput.push("## Block Statistics\n");
  markdownOutput.push(toMarkdownTable(headers, rows));
  markdownOutput.push("");
}

function getInfo(
  scheme: Scheme,
  signGroupId: boolean,
  includePk: boolean,
  stats: BlockStats,
): SchemeInfo {
  const sigDivisor = signGroupId ? stats.avgTxnsPerSenderPerGroup : 1;

  // Calculate total signature size
  const totalSigSize = stats.totalSigs * (scheme.sigSize / sigDivisor);
  
  // Calculate total public key size if included
  // Each unique sender needs their PK included once per group (when signing group)
  // Or once per transaction (when not signing group)
  const pkDivisor = signGroupId ? stats.avgTxnsPerSenderPerGroup : 1;
  const totalPkSize = includePk ? stats.totalSigs * (scheme.pkSize / pkDivisor) : 0;

  const totalSize =
    stats.totalTxnSizeWithoutSigs +
    totalSigSize +
    totalPkSize;

  const maxBlockSize = 5e6 * stats.totalBlocks;
  const measuredTps = stats.totalTxns / (BLOCK_TIME * stats.totalBlocks);
  const maxTps = (maxBlockSize / totalSize) * measuredTps;

  return {
    avgTxnSize: totalSize / stats.totalTxns,
    tps: maxTps,
    blockSize: totalSize / stats.totalBlocks,
  };
}

function getInfoRow(
  scheme: Scheme,
  baseline: SchemeInfo,
  signGroupId: boolean,
  includePk: boolean,
  stats: BlockStats,
) {
  const info = getInfo(scheme, signGroupId, includePk, stats);

  const tpsPercent = (info.tps / baseline.tps) * 100;
  // Block size needed to match the baseline (Ed25519) max TPS.
  const requiredBlockSize = 5e6 * (info.avgTxnSize / baseline.avgTxnSize);

  return [
    scheme.name,
    scheme.primitive,
    scheme.nistLevel ?? "N/A",
    `${info.avgTxnSize.toFixed(0)} B`,
    `${(info.blockSize / 1000).toFixed(2)} KB`,
    info.tps.toFixed(0),
    `${tpsPercent.toFixed(0)}%`,
    `${(requiredBlockSize / 1e6).toFixed(2)} MB`,
  ];
}

// Main execution
const blocks = await collectBlocks();
const stats = analyzeBlocks(blocks);

console.log("\n=== Analysis Results ===\n");

console.log(
  `\nAnalyzed ${stats.sigsPerTxnArray.length} txns across ${stats.totalBlocks} rounds (${stats.txnsPerSenderPerGroupArray.length} groups)`,
);

markdownOutput.push(`## Analysis Summary

Analyzed **${stats.sigsPerTxnArray.length}** txns across **${stats.totalBlocks}** rounds (${stats.txnsPerSenderPerGroupArray.length} groups)\n`);

const txnSizeStats = getStats(stats.txnSizeArray);
const sigsPerTxnStats = getStats(stats.sigsPerTxnArray);
const txnsPerSenderStats = getStats(stats.txnsPerSenderPerGroupArray);
const paysetLengthStats = getStats(stats.paysetLengthArray);

logStatsTable(
  txnSizeStats,
  sigsPerTxnStats,
  txnsPerSenderStats,
  paysetLengthStats,
);

const baseline = getInfo(ED25519, false, false, stats);

// Table 1: No Group Signing, With PK
const tableNoGroupWithPk = new Table({
  head: ["Scheme", "Primitive", "NIST Level", "Avg Txn Size", "Avg Block Size", "Avg Max TPS", "TPS %", "Block Size for Current TPS"],
});

for (const scheme of schemes) {
  tableNoGroupWithPk.push(getInfoRow(scheme, baseline, false, true, stats));
}

console.log("\nWithout Group Signing, With PK:");
console.log(tableNoGroupWithPk.toString());

// Table 2: With Group Signing, With PK
const tableWithGroupWithPk = new Table({
  head: ["Scheme", "Primitive", "NIST Level", "Avg Txn Size", "Avg Block Size", "Avg Max TPS", "TPS %", "Block Size for Current TPS"],
});

for (const scheme of schemes) {
  tableWithGroupWithPk.push(getInfoRow(scheme, baseline, true, true, stats));
}

// Table 3: No Group Signing, No PK
const tableNoGroupNoPk = new Table({
  head: ["Scheme", "Primitive", "NIST Level", "Avg Txn Size", "Avg Block Size", "Avg Max TPS", "TPS %", "Block Size for Current TPS"],
});

for (const scheme of schemes) {
  tableNoGroupNoPk.push(getInfoRow(scheme, baseline, false, false, stats));
}

console.log("\nWithout Group Signing, Without PK:");
console.log(tableNoGroupNoPk.toString());

// Table 2: With Group Signing, With PK
console.log("\nWith Group Signing, With PK:");
console.log(tableWithGroupWithPk.toString());

// Table 4: With Group Signing, No PK
const tableWithGroupNoPk = new Table({
  head: ["Scheme", "Primitive", "NIST Level", "Avg Txn Size", "Avg Block Size", "Avg Max TPS", "TPS %", "Block Size for Current TPS"],
});

for (const scheme of schemes) {
  tableWithGroupNoPk.push(getInfoRow(scheme, baseline, true, false, stats));
}

console.log("\nWith Group Signing, Without PK:");
console.log(tableWithGroupNoPk.toString());

// Generate markdown for comparison tables
const comparisonHeaders = [
  "Scheme",
  "Primitive",
  "NIST Level",
  "Avg Txn Size",
  "Avg Block Size",
  "Avg Max TPS",
  "TPS %",
  "Block Size for Current TPS",
];

const noGroupWithPkRows = schemes.map((scheme) =>
  getInfoRow(scheme, baseline, false, true, stats),
);
markdownOutput.push("## Without Group Signing, With PK\n");
markdownOutput.push(toMarkdownTable(comparisonHeaders, noGroupWithPkRows));
markdownOutput.push("");

const noGroupNoPkRows = schemes.map((scheme) =>
  getInfoRow(scheme, baseline, false, false, stats),
);
markdownOutput.push("## Without Group Signing, Without PK\n");
markdownOutput.push(toMarkdownTable(comparisonHeaders, noGroupNoPkRows));
markdownOutput.push("");

const withGroupWithPkRows = schemes.map((scheme) =>
  getInfoRow(scheme, baseline, true, true, stats),
);
markdownOutput.push("## With Group Signing, With PK\n");
markdownOutput.push(toMarkdownTable(comparisonHeaders, withGroupWithPkRows));
markdownOutput.push("");

const withGroupNoPkRows = schemes.map((scheme) =>
  getInfoRow(scheme, baseline, true, false, stats),
);
markdownOutput.push("## With Group Signing, Without PK\n");
markdownOutput.push(toMarkdownTable(comparisonHeaders, withGroupNoPkRows));
markdownOutput.push("");
markdownOutput.push(
  "\\* Ed25519, P-384, and P-521 offer classical security at the indicated NIST level but are not quantum-resistant.\n",
);

type ChartMetric = "tps" | "requiredBlockSize";

function generateChartSvg(
  schemes: Scheme[],
  baseline: SchemeInfo,
  stats: BlockStats,
  metric: ChartMetric,
): string {
  const levelColors: Record<string, string> = {
    "1": "#4C78A8",
    "2": "#54A24B",
    "3": "#F58518",
    "5": "#B279A2",
  };
  const legendEntries = [
    { label: "NIST Level 1", color: levelColors["1"] },
    { label: "NIST Level 2", color: levelColors["2"] },
    { label: "NIST Level 3", color: levelColors["3"] },
    { label: "NIST Level 5", color: levelColors["5"] },
  ];

  const pkOptions = [
    { label: "With PK", includePk: true, opacity: 1 },
    { label: "Without PK", includePk: false, opacity: 0.4 },
  ];

  const config =
    metric === "tps"
      ? {
          title: "Max TPS by signature scheme",
          subtitle:
            "Without group signing — percentage of the Ed25519 baseline, at a 5 MB block limit",
          tickStep: 20,
          getValue: (scheme: Scheme, includePk: boolean) =>
            (getInfo(scheme, false, includePk, stats).tps / baseline.tps) *
            100,
          formatTick: (value: number) => `${value}%`,
          formatValue: (value: number) => `${value.toFixed(0)}%`,
        }
      : {
          title: "Required block size by signature scheme",
          subtitle:
            "Without group signing — block size needed to maintain the Ed25519 baseline TPS",
          tickStep: 50,
          getValue: (scheme: Scheme, includePk: boolean) =>
            5 *
            (getInfo(scheme, false, includePk, stats).avgTxnSize /
              baseline.avgTxnSize),
          formatTick: (value: number) => `${value} MB`,
          formatValue: (value: number) => `${value.toFixed(0)} MB`,
        };

  const rows = schemes.map((scheme) => {
    const nistLevel = String(scheme.nistLevel ?? "");
    const levelKey = nistLevel.replace("*", "");
    return {
      scheme,
      color: levelColors[levelKey] ?? "#9CA3AF",
      isClassical: nistLevel.endsWith("*"),
      values: pkOptions.map((option) => ({
        ...option,
        value: config.getValue(scheme, option.includePk),
      })),
    };
  });

  const maxValue = Math.max(
    ...rows.flatMap((row) => row.values.map((v) => v.value)),
  );
  const axisMax = Math.ceil(maxValue / config.tickStep) * config.tickStep;

  const width = 960;
  const chartTop = 128;
  const rowHeight = 40;
  const contentBottom = chartTop + rows.length * rowHeight;
  const height = contentBottom + 40;
  const plotLeft = 180;
  const plotRight = width - 70;
  const plotWidth = plotRight - plotLeft;
  const barHeight = 12;
  const barGap = 4;
  const groupHeight = pkOptions.length * barHeight + (pkOptions.length - 1) * barGap;

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="system-ui, -apple-system, Segoe UI, Helvetica, Arial, sans-serif">`,
  );
  parts.push(
    `<defs><pattern id="classical-hatch" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#ffffff" stroke-opacity="0.6" stroke-width="2.5"/></pattern></defs>`,
  );
  parts.push(`<rect width="${width}" height="${height}" fill="#ffffff"/>`);
  parts.push(
    `<text x="${plotLeft}" y="28" font-size="20" font-weight="700" fill="#1f2937">${config.title}</text>`,
  );
  parts.push(
    `<text x="${plotLeft}" y="48" font-size="12" fill="#6b7280">${config.subtitle}</text>`,
  );
  parts.push(
    `<text x="${plotLeft}" y="66" font-size="11" fill="#6b7280">Based on ${stats.totalTxns.toLocaleString("en-US")} transactions across ${stats.totalBlocks.toLocaleString("en-US")} rounds starting at round ${stats.startRound} (${stats.txnsPerSenderPerGroupArray.length.toLocaleString("en-US")} groups)</text>`,
  );

  legendEntries.forEach((entry, i) => {
    const x = plotLeft + i * 105;
    parts.push(
      `<rect x="${x}" y="84" width="10" height="10" fill="${entry.color}"/>`,
      `<text x="${x + 15}" y="93" font-size="11" fill="#374151">${entry.label}</text>`,
    );
  });
  const classicalX = plotLeft + legendEntries.length * 105;
  parts.push(
    `<rect x="${classicalX}" y="84" width="10" height="10" fill="#9CA3AF"/>`,
    `<rect x="${classicalX}" y="84" width="10" height="10" fill="url(#classical-hatch)"/>`,
    `<text x="${classicalX + 15}" y="93" font-size="11" fill="#374151">Classical (not quantum-resistant)</text>`,
  );

  pkOptions.forEach((option, i) => {
    const x = plotLeft + i * 115;
    parts.push(
      `<rect x="${x}" y="104" width="10" height="10" fill="#6b7280" opacity="${option.opacity}"/>`,
      `<text x="${x + 15}" y="113" font-size="11" fill="#374151">${option.label}</text>`,
    );
  });
  parts.push(
    `<text x="${plotLeft + pkOptions.length * 115}" y="113" font-size="11" fill="#6b7280">(top / bottom bar)</text>`,
  );

  for (let tick = 0; tick <= axisMax; tick += config.tickStep) {
    const x = plotLeft + (tick / axisMax) * plotWidth;
    parts.push(
      `<line x1="${x}" y1="${chartTop}" x2="${x}" y2="${contentBottom + 12}" stroke="#e5e7eb" stroke-width="1"/>`,
      `<text x="${x}" y="${contentBottom + 28}" text-anchor="middle" font-size="11" fill="#6b7280">${config.formatTick(tick)}</text>`,
    );
  }

  rows.forEach((row, rowIndex) => {
    const top = chartTop + rowIndex * rowHeight;
    const centerY = top + rowHeight / 2;
    parts.push(
      `<text x="${plotLeft - 10}" y="${centerY + 4}" text-anchor="end" font-size="12" fill="#1f2937">${row.scheme.name}</text>`,
    );

    const groupTop = top + (rowHeight - groupHeight) / 2;
    row.values.forEach((value, valueIndex) => {
      const y = groupTop + valueIndex * (barHeight + barGap);
      const barWidth = Math.max(
        0,
        (value.value / axisMax) * plotWidth,
      );
      parts.push(
        `<rect x="${plotLeft}" y="${y}" width="${barWidth.toFixed(2)}" height="${barHeight}" fill="${row.color}" opacity="${value.opacity}"/>`,
      );
      if (row.isClassical) {
        parts.push(
          `<rect x="${plotLeft}" y="${y}" width="${barWidth.toFixed(2)}" height="${barHeight}" fill="url(#classical-hatch)" opacity="${value.opacity}"/>`,
        );
      }
      parts.push(
        `<text x="${(plotLeft + barWidth + 4).toFixed(2)}" y="${y + barHeight - 2}" font-size="9" fill="#4b5563">${config.formatValue(value.value)}</text>`,
      );
    });
  });

  parts.push("</svg>");
  return parts.join("\n");
}

// Write markdown file
const mdContent = `# Algorand Post-Quantum Scaling Analysis

## Charts

![Max TPS by signature scheme](results.svg)

![Required block size by signature scheme](results-block-size.svg)

${markdownOutput.join("\n")}`;

writeFileSync(README_FILE, mdContent, "utf8");
console.log(`\nMarkdown report written to: ${README_FILE}`);

// Write SVG charts
writeFileSync(
  CHART_FILE,
  generateChartSvg(schemes, baseline, stats, "tps"),
  "utf8",
);
console.log(`Chart written to: ${CHART_FILE}`);

writeFileSync(
  BLOCK_SIZE_CHART_FILE,
  generateChartSvg(schemes, baseline, stats, "requiredBlockSize"),
  "utf8",
);
console.log(`Chart written to: ${BLOCK_SIZE_CHART_FILE}`);
