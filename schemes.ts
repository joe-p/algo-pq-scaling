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

const BLOCK_TIME = 2.8;

const ED25519 = {
  name: "Ed25519",
  sigSize: 64,
};

const FALCON_512 = {
  name: "FALCON-512",
  sigSize: 666,
};

const HAWK = {
  name: "HAWK",
  sigSize: 555,
};

const MAYO = {
  name: "MAYO",
  sigSize: 186,
};

const schemes = [ED25519, FALCON_512, HAWK, MAYO];

type Scheme = {
  name: string;
  sigSize: number;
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

    const blockResp = readFileSync(filePath);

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

function logStats(name: string, values: number[]) {
  if (values.length === 0) {
    console.log(`${name}: no data`);
    return;
  }
  console.log(`${name}:`);
  console.log(`  mean: ${mean(values)} (std dev: ${stdDev(values)})`);
  console.log(`  median: ${median(values)}`);
  console.log(`  min: ${Math.min(...values)}`);
  console.log(`  max: ${Math.max(...values)}`);
  console.log(
    `  p75: ${percentile(values, 75)}, p90: ${percentile(values, 90)}, p95: ${percentile(values, 95)}, p99: ${percentile(values, 99)}`,
  );
}

function getInfo(
  scheme: Scheme,
  signGroupId: boolean,
  stats: BlockStats,
): SchemeInfo {
  const sigDivisor = signGroupId ? stats.avgTxnsPerSenderPerGroup : 1;

  const totalSize =
    stats.totalTxnSizeWithoutSigs +
    stats.totalSigs * (scheme.sigSize / sigDivisor);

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
  stats: BlockStats,
) {
  const info = getInfo(scheme, signGroupId, stats);

  const tpsMultiplier = info.tps / baseline.tps;

  return [
    scheme.name,
    `${info.avgTxnSize.toFixed(0)} B`,
    `${(info.blockSize / 1000).toFixed(2)} KB`,
    info.tps.toFixed(0),
    `${tpsMultiplier.toFixed(2)}x`,
  ];
}

// Main execution
const blocks = await collectBlocks();
const stats = analyzeBlocks(blocks);

console.log("\n=== Analysis Results ===\n");

logStats("Transaction size", stats.txnSizeArray);
logStats("Signatures per txn", stats.sigsPerTxnArray);
logStats("Txns per sender per group", stats.txnsPerSenderPerGroupArray);
logStats("Txns per block", stats.paysetLengthArray);
console.log(
  `\nAnalyzed ${stats.sigsPerTxnArray.length} txns across ${stats.totalBlocks} rounds (${stats.txnsPerSenderPerGroupArray.length} groups)`,
);

const baseline = getInfo(ED25519, false, stats);

const tableWithoutGroup = new Table({
  head: ["Scheme", "Avg Txn Size", "Avg Block Size", "Avg Max TPS", "TPS Mult"],
});

for (const scheme of schemes) {
  tableWithoutGroup.push(getInfoRow(scheme, baseline, false, stats));
}

console.log("\nWithout Group Signing:");
console.log(tableWithoutGroup.toString());

const tableWithGroup = new Table({
  head: ["Scheme", "Avg Txn Size", "Avg Block Size", "Avg Max TPS", "TPS Mult"],
});

for (const scheme of schemes) {
  tableWithGroup.push(getInfoRow(scheme, baseline, true, stats));
}

console.log("\nWith Group Signing:");
console.log(tableWithGroup.toString());
