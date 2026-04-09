import { AlgorandClient } from "@algorandfoundation/algokit-utils";
import { encodeMsgpack } from "@algorandfoundation/algokit-utils/common";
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

// Helper to serialize BigInt values for JSON
function bigintReplacer(_key: string, value: unknown): unknown {
  if (typeof value === "bigint") {
    return value.toString();
  }
  return value;
}

function equalBytes(a?: Uint8Array, b?: Uint8Array): boolean {
  if (!a || !b) return false;

  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

// Phase 1: Data Collection
async function collectBlocks(): Promise<BlockData[]> {
  const algorand = AlgorandClient.mainNet();
  const lastRound = (await algorand.client.algod.status()).lastRound;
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
      const { block } = await algorand.client.algod.block(round);
      const blockPath = join(BLOCKS_DIR, `${round}.json`);
      const blockJson = JSON.stringify(block, bigintReplacer);
      writeFileSync(blockPath, blockJson, "utf8");

      if ((Number(round) - Number(startRound)) % 50 === 0) {
        console.log(`  Saved round ${round}`);
      }
    }
    console.log(`Saved ${ROUNDS} blocks to ${BLOCKS_DIR}/`);
  }

  // Phase 2: Read blocks from disk
  const files = readdirSync(BLOCKS_DIR).filter((f) => f.endsWith(".json"));

  if (files.length !== ROUNDS) {
    throw new Error(
      `Expected ${ROUNDS} block files in ${BLOCKS_DIR}, but found ${files.length}. ` +
        `Delete the directory to re-fetch fresh data.`,
    );
  }

  console.log(`Reading ${files.length} blocks from ${BLOCKS_DIR}/...`);

  const blocks: BlockData[] = [];
  for (const file of files.sort()) {
    const filePath = join(BLOCKS_DIR, file);
    const blockJson = readFileSync(filePath, "utf8");
    const block = JSON.parse(blockJson) as BlockData;
    blocks.push(block);
  }

  return blocks;
}

// Type for block data
interface BlockData {
  payset: Array<{
    signedTxn: {
      signedTxn: {
        txn: {
          group?: Uint8Array;
          sender: Uint8Array;
        };
        sig?: Uint8Array;
        msig?: {
          subsigs: unknown[];
        };
      };
    };
  }>;
}

// Phase 3: Analysis
function analyzeBlocks(blocks: BlockData[]) {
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

    const paysetBytes = encodeMsgpack(payset).byteLength;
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
        numSigs = stxn.msig.subsigs.length;
      } else if (stxn.sig) {
        numSigs = 1;
      }
      sigsPerTxnArray.push(numSigs);

      const txnSize = encodeMsgpack(blockTxn).byteLength;
      txnSizeArray.push(txnSize);

      // Track totals for accurate calculations
      totalTxnSizeWithoutSigs += txnSize - numSigs * 64; // Subtract Ed25519 sig bytes
      totalSigs += numSigs;
      totalTxns++;
    }

    saveCurrentGroup();
  }

  return {
    paysetBytesArray,
    paysetLengthArray,
    txnSizeArray,
    sigsPerTxnArray,
    txnsPerSenderPerGroupArray,
    totalTxnSizeWithoutSigs,
    totalSigs,
    totalTxns,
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

// Main execution
const blocks = await collectBlocks();
const stats = analyzeBlocks(blocks);

console.log("\n=== Analysis Results ===\n");

logStats("Transaction size", stats.txnSizeArray);
logStats("Signatures per txn", stats.sigsPerTxnArray);
logStats("Txns per sender per group", stats.txnsPerSenderPerGroupArray);
logStats("Txns per block", stats.paysetLengthArray);
console.log(
  `\nAnalyzed ${stats.sigsPerTxnArray.length} txns across ${stats.paysetBytesArray.length} rounds (${stats.txnsPerSenderPerGroupArray.length} groups)`,
);

const constants = `// Generated by get_constants.ts
export const AVG_TXNS_PER_SENDER_PER_GROUP = ${mean(stats.txnsPerSenderPerGroupArray)};

// Total-based constants for accurate calculations
export const TOTAL_TXN_SIZE_WITHOUT_SIGS = ${stats.totalTxnSizeWithoutSigs};
export const TOTAL_SIGS = ${stats.totalSigs};
export const TOTAL_TXNS = ${stats.totalTxns};
export const TOTAL_BLOCKS = ${blocks.length};
`;

writeFileSync("constants.ts", constants);
console.log("\nConstants written to constants.ts");
