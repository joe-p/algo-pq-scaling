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
const OUTPUT_FILE = "results.md";

const markdownOutput: string[] = [];

const BLOCK_TIME = 2.8;

const ED25519 = {
  name: "Ed25519",
  sigSize: 64,
  pkSize: 0,
  nistLevel: "1*",
};

const P_384 = {
  name: "P-384",
  sigSize: 96,
  pkSize: 97,
  nistLevel: "3*",
};

const P_521 = {
  name: "P-521",
  sigSize: 132,
  pkSize: 133,
  nistLevel: "5*",
};

const FALCON_512 = {
  name: "FALCON-512",
  sigSize: 666,
  pkSize: 897,
  nistLevel: 1,
};

const FALCON_1024 = {
  name: "FALCON-1024",
  sigSize: 1280,
  pkSize: 1793,
  nistLevel: 5,
};

const HAWK = {
  name: "HAWK",
  sigSize: 555,
  pkSize: 1024,
  nistLevel: 1,
};

const MAYO_1 = {
  name: "MAYO_1",
  sigSize: 454,
  pkSize: 1420,
  nistLevel: 1,
};

const MAYO_2 = {
  name: "MAYO_2",
  sigSize: 186,
  pkSize: 4912,
  nistLevel: 1,
};

const ML_DSA_44 = {
  name: "ML_DSA_44",
  sigSize: 2420,
  pkSize: 1312,
  nistLevel: 2,
};

const ML_DSA_65 = {
  name: "ML_DSA_65",
  sigSize: 3309,
  pkSize: 1952,
  nistLevel: 3,
};

const ML_DSA_87 = {
  name: "ML_DSA_87",
  sigSize: 4627,
  pkSize: 2592,
  nistLevel: 5,
};

const SLH_DSA_128S = {
  name: "SLH_DSA_128S",
  sigSize: 7856,
  pkSize: 32,
  nistLevel: 1,
};

const SLH_DSA_192S = {
  name: "SLH_DSA_192S",
  sigSize: 16224,
  pkSize: 48,
  nistLevel: 3,
};

const SLH_DSA_256S = {
  name: "SLH_DSA_256S",
  sigSize: 29792,
  pkSize: 64,
  nistLevel: 5,
};

const schemes = [
  ED25519,
  FALCON_1024,
  FALCON_512,
  HAWK,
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
];

// Sort schemes by NIST security level, then alphabetically by name
schemes.sort((a, b) => {
  const levelA = Number.parseInt(String(a.nistLevel));
  const levelB = Number.parseInt(String(b.nistLevel));
  return levelA - levelB || a.name.localeCompare(b.name);
});

type Scheme = {
  name: string;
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

  return {
    avgTxnsPerSenderPerGroup,
    totalTxnSizeWithoutSigs,
    totalSigs,
    totalTxns,
    totalBlocks: blocks.length,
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

  const tpsMultiplier = info.tps / baseline.tps;
  // Block size needed to match the baseline (Ed25519) max TPS.
  const requiredBlockSize = 5e6 * (info.avgTxnSize / baseline.avgTxnSize);

  return [
    scheme.name,
    scheme.nistLevel ?? "N/A",
    `${info.avgTxnSize.toFixed(0)} B`,
    `${(info.blockSize / 1000).toFixed(2)} KB`,
    info.tps.toFixed(0),
    `${tpsMultiplier.toFixed(2)}x`,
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
  head: ["Scheme", "NIST Level", "Avg Txn Size", "Avg Block Size", "Avg Max TPS", "TPS Mult", "Block Size for Current TPS"],
});

for (const scheme of schemes) {
  tableNoGroupWithPk.push(getInfoRow(scheme, baseline, false, true, stats));
}

console.log("\nWithout Group Signing, With PK:");
console.log(tableNoGroupWithPk.toString());

// Table 2: With Group Signing, With PK
const tableWithGroupWithPk = new Table({
  head: ["Scheme", "NIST Level", "Avg Txn Size", "Avg Block Size", "Avg Max TPS", "TPS Mult", "Block Size for Current TPS"],
});

for (const scheme of schemes) {
  tableWithGroupWithPk.push(getInfoRow(scheme, baseline, true, true, stats));
}

// Table 3: No Group Signing, No PK
const tableNoGroupNoPk = new Table({
  head: ["Scheme", "NIST Level", "Avg Txn Size", "Avg Block Size", "Avg Max TPS", "TPS Mult", "Block Size for Current TPS"],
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
  head: ["Scheme", "NIST Level", "Avg Txn Size", "Avg Block Size", "Avg Max TPS", "TPS Mult", "Block Size for Current TPS"],
});

for (const scheme of schemes) {
  tableWithGroupNoPk.push(getInfoRow(scheme, baseline, true, false, stats));
}

console.log("\nWith Group Signing, Without PK:");
console.log(tableWithGroupNoPk.toString());

// Generate markdown for comparison tables
const comparisonHeaders = [
  "Scheme",
  "NIST Level",
  "Avg Txn Size",
  "Avg Block Size",
  "Avg Max TPS",
  "TPS Mult",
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

// Write markdown file
const mdContent = `# Algorand Post-Quantum Scaling Analysis

${markdownOutput.join("\n")}`;

writeFileSync(OUTPUT_FILE, mdContent, "utf8");
console.log(`\nMarkdown report written to: ${OUTPUT_FILE}`);
