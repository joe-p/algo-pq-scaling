import Table from "cli-table3";
import algosdk, { Algodv2, Block } from "algosdk";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

const ROUNDS = 1_000;
const BLOCKS_DIR = "data/blocks";
const README_FILE = "README.md";
const CHART_FILE = "results.svg";
const BLOCK_SIZE_CHART_FILE = "results-block-size.svg";

const BLOCK_TIME = 2.8;
const MAX_BLOCK_SIZE_BYTES = 5_000_000;
const ED25519_PK_SIZE = 32;
// Fill dummy keys/sigs with non-zero bytes so FixedLengthByteArraySchema's
// omitEmpty check does not treat all-zero buffers as default/empty values.
const DUMMY_ED25519_SIG = new Uint8Array(64).fill(1);
const DUMMY_ED25519_PK = new Uint8Array(ED25519_PK_SIZE).fill(1);
const DUMMY_PQ_SCHEME = new TextEncoder().encode("pq");

type NistLevel = 1 | 2 | 3 | 5;

type Scheme = {
  name: string;
  primitive: string;
  sigSize: number;
  /** Additional public key bytes required per signature when PKs are included in txns.
   * Ed25519 is 0 because Algorand account addresses are raw 32-byte Ed25519 public keys. */
  pkSize: number;
  nistLevel: NistLevel;
  quantumResistant: boolean;
};

type SchemeInfo = {
  avgTxnSize: number;
  tps: number;
  blockSize: number;
};

type AuthKind =
  | "single"
  | "msig"
  | "lsig-single"
  | "lsig-msig"
  | "lsig-lmsig"
  | "none";

type BlockStats = {
  /** Per-block byte length excluding user transactions (header + txns array header + stpf txns). */
  nonUserBlockBytes: number[];
  totalUserTxns: number;
  totalStpfTxns: number;
  totalStpfBytes: number;
  totalBlocks: number;
  atomicGroupCount: number;
  standaloneTxnCount: number;
  startRound: bigint;
  txnSizeArray: number[];
  sigsPerTxnArray: number[];
  txnsPerSenderPerGroupArray: number[];
  paysetLengthArray: number[];
};

const ED25519: Scheme = {
  name: "Ed25519",
  primitive: "ECC",
  sigSize: 64,
  pkSize: 0,
  nistLevel: 1,
  quantumResistant: false,
};

const P_384: Scheme = {
  name: "P-384",
  primitive: "ECC",
  sigSize: 96,
  pkSize: 97, // uncompressed SEC1
  nistLevel: 3,
  quantumResistant: false,
};

const P_521: Scheme = {
  name: "P-521",
  primitive: "ECC",
  sigSize: 132,
  pkSize: 133, // uncompressed SEC1
  nistLevel: 5,
  quantumResistant: false,
};

const FALCON_512: Scheme = {
  name: "FALCON-512",
  primitive: "Lattice",
  sigSize: 666,
  pkSize: 897,
  nistLevel: 1,
  quantumResistant: true,
};

const FALCON_1024: Scheme = {
  name: "FALCON-1024",
  primitive: "Lattice",
  sigSize: 1280,
  pkSize: 1793,
  nistLevel: 5,
  quantumResistant: true,
};

const MAYO_1: Scheme = {
  name: "MAYO_1",
  primitive: "Multivariate",
  sigSize: 454,
  pkSize: 1420,
  nistLevel: 1,
  quantumResistant: true,
};

const MAYO_2: Scheme = {
  name: "MAYO_2",
  primitive: "Multivariate",
  sigSize: 186,
  pkSize: 4912,
  nistLevel: 1,
  quantumResistant: true,
};

const ML_DSA_44: Scheme = {
  name: "ML_DSA_44",
  primitive: "Lattice",
  sigSize: 2420,
  pkSize: 1312,
  nistLevel: 2,
  quantumResistant: true,
};

const ML_DSA_65: Scheme = {
  name: "ML_DSA_65",
  primitive: "Lattice",
  sigSize: 3309,
  pkSize: 1952,
  nistLevel: 3,
  quantumResistant: true,
};

const ML_DSA_87: Scheme = {
  name: "ML_DSA_87",
  primitive: "Lattice",
  sigSize: 4627,
  pkSize: 2592,
  nistLevel: 5,
  quantumResistant: true,
};

const SLH_DSA_128S: Scheme = {
  name: "SLH_DSA_128S",
  primitive: "Hashes",
  sigSize: 7856,
  pkSize: 32,
  nistLevel: 1,
  quantumResistant: true,
};

const SLH_DSA_192S: Scheme = {
  name: "SLH_DSA_192S",
  primitive: "Hashes",
  sigSize: 16224,
  pkSize: 48,
  nistLevel: 3,
  quantumResistant: true,
};

const SLH_DSA_256S: Scheme = {
  name: "SLH_DSA_256S",
  primitive: "Hashes",
  sigSize: 29792,
  pkSize: 64,
  nistLevel: 5,
  quantumResistant: true,
};

const SQISIGN_L1: Scheme = {
  name: "SQISIGN_L1",
  primitive: "Isogeny",
  sigSize: 200,
  pkSize: 83,
  nistLevel: 1,
  quantumResistant: true,
};

const SQISIGN_L3: Scheme = {
  name: "SQISIGN_L3",
  primitive: "Isogeny",
  sigSize: 306,
  pkSize: 129,
  nistLevel: 3,
  quantumResistant: true,
};

const SQISIGN_L5: Scheme = {
  name: "SQISIGN_L5",
  primitive: "Isogeny",
  sigSize: 406,
  pkSize: 169,
  nistLevel: 5,
  quantumResistant: true,
};

const schemes: Scheme[] = [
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
schemes.sort(
  (a, b) => a.nistLevel - b.nistLevel || a.name.localeCompare(b.name, "en"),
);

function formatNistLevel(scheme: Scheme): string {
  return scheme.quantumResistant ? `${scheme.nistLevel}` : `${scheme.nistLevel}*`;
}

function equalBytes(a?: Uint8Array, b?: Uint8Array): boolean {
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function parseRoundFromFilename(filename: string): number {
  return Number.parseInt(filename.slice(0, -".msgp".length), 10);
}

// Phase 1: Data Collection
async function collectBlocks(): Promise<Block[]> {
  if (!existsSync(BLOCKS_DIR)) {
    const algodToken = ""; // free service does not require tokens
    const algodServer = "https://mainnet-api.4160.nodely.dev";
    const algodPort = 443;

    const algod = new Algodv2(algodToken, algodServer, algodPort);
    const lastRound = (await algod.status().do()).lastRound;
    const startRound = lastRound - BigInt(ROUNDS);

    const tempDir = `${BLOCKS_DIR}.tmp`;
    rmSync(tempDir, { recursive: true, force: true });
    mkdirSync(tempDir, { recursive: true });

    console.log(
      `Fetching ${ROUNDS} rounds from ${startRound} to ${lastRound - 1n}...`,
    );

    try {
      for (let i = 0; i < ROUNDS; i++) {
        const round = startRound + BigInt(i);
        const resp = await algod.block(round).doRaw();
        writeFileSync(join(tempDir, `${round}.msgp`), resp);

        if (i % 50 === 0) {
          console.log(`  Saved round ${round}`);
        }
      }
      renameSync(tempDir, BLOCKS_DIR);
      console.log(`Saved ${ROUNDS} blocks to ${BLOCKS_DIR}/`);
    } catch (err) {
      rmSync(tempDir, { recursive: true, force: true });
      throw err;
    }
  }

  // Read blocks from disk sorted numerically by round
  const files = readdirSync(BLOCKS_DIR)
    .filter((f) => f.endsWith(".msgp"))
    .sort((a, b) => parseRoundFromFilename(a) - parseRoundFromFilename(b));

  if (files.length !== ROUNDS) {
    throw new Error(
      `Expected ${ROUNDS} block files in ${BLOCKS_DIR}, but found ${files.length}. ` +
        `Delete the directory to re-fetch fresh data.`,
    );
  }

  console.log(`Reading ${files.length} blocks from ${BLOCKS_DIR}/...`);

  const blocks: Block[] = [];
  for (const file of files) {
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

function getAuthKind(stxn: algosdk.SignedTransaction): AuthKind {
  if (stxn.msig) return "msig";
  if (stxn.sig || stxn.pqsig) return "single";
  if (stxn.lsig) {
    if (stxn.lsig.sig || stxn.lsig.pqsig) return "lsig-single";
    if (stxn.lsig.msig) return "lsig-msig";
    if (stxn.lsig.lmsig) return "lsig-lmsig";
  }
  return "none";
}

function getNumSigs(stxn: algosdk.SignedTransaction): number {
  const msig = stxn.msig ?? stxn.lsig?.msig ?? stxn.lsig?.lmsig;
  if (msig) {
    let count = 0;
    for (const sub of msig.subsig) {
      if (sub.s && sub.s.byteLength > 0) count++;
    }
    return count;
  }
  if (stxn.sig || stxn.pqsig || stxn.lsig?.sig || stxn.lsig?.pqsig) {
    return 1;
  }
  return 0;
}

// Phase 2: Analysis
function analyzeBlocks(blocks: Block[]): BlockStats {
  const nonUserBlockBytes: number[] = [];
  const paysetLengthArray: number[] = [];
  const txnSizeArray: number[] = [];
  const sigsPerTxnArray: number[] = [];
  const txnsPerSenderPerGroupArray: number[] = [];

  let totalUserTxns = 0;
  let totalStpfTxns = 0;
  let totalStpfBytes = 0;
  let atomicGroupCount = 0;
  let standaloneTxnCount = 0;

  for (const block of blocks) {
    const { payset } = block;
    const origBlockBytes = algosdk.encodeMsgpack(block).byteLength;
    let origUserTxnBytes = 0;
    let userTxnsInBlock = 0;

    let currentGroup: Uint8Array | undefined = undefined;
    let currentGroupTxns = 0;
    let groupSigners = new Set<string>();

    const flushCurrentGroup = () => {
      if (currentGroupTxns > 0 && groupSigners.size > 0) {
        txnsPerSenderPerGroupArray.push(currentGroupTxns / groupSigners.size);
        if (currentGroup !== undefined) {
          atomicGroupCount++;
        } else {
          standaloneTxnCount++;
        }
      }
      groupSigners = new Set<string>();
      currentGroupTxns = 0;
      currentGroup = undefined;
    };

    for (const blockTxn of payset) {
      const stxn = blockTxn.signedTxn.signedTxn;
      const txnSize = algosdk.encodeMsgpack(blockTxn).byteLength;

      // State proof transactions occur on a fixed cadence (~1 per 256 rounds)
      // and do not scale linearly with user transaction volume.
      if (stxn.txn.type === algosdk.TransactionType.stpf) {
        flushCurrentGroup();
        totalStpfTxns++;
        totalStpfBytes += txnSize;
        continue;
      }

      userTxnsInBlock++;
      origUserTxnBytes += txnSize;
      const group = stxn.txn.group;
      if (group === undefined || !equalBytes(group, currentGroup)) {
        flushCurrentGroup();
      }

      currentGroup = group;
      currentGroupTxns++;

      const signerAddr = (stxn.sgnr ?? stxn.txn.sender).toString();
      groupSigners.add(signerAddr);

      sigsPerTxnArray.push(getNumSigs(stxn));
      txnSizeArray.push(txnSize);
      totalUserTxns++;
    }

    flushCurrentGroup();
    nonUserBlockBytes.push(origBlockBytes - origUserTxnBytes);
    paysetLengthArray.push(userTxnsInBlock);
  }

  const startRound = blocks[0]?.header.round ?? 0n;

  return {
    nonUserBlockBytes,
    totalUserTxns,
    totalStpfTxns,
    totalStpfBytes,
    totalBlocks: blocks.length,
    atomicGroupCount,
    standaloneTxnCount,
    startRound,
    txnSizeArray,
    sigsPerTxnArray,
    txnsPerSenderPerGroupArray,
    paysetLengthArray,
  };
}

function wrapBlockTxn(
  orig: algosdk.SignedTxnInBlock,
  signedTxn: algosdk.SignedTransaction,
): algosdk.SignedTxnInBlock {
  return new algosdk.SignedTxnInBlock({
    signedTxn: new algosdk.SignedTxnWithAD({
      signedTxn,
      applyData: orig.signedTxn.applyData,
    }),
    hasGenesisID: orig.hasGenesisID,
    hasGenesisHash: orig.hasGenesisHash,
  });
}

function buildRawMsig(
  msig: algosdk.EncodedMultisig,
  pkBytes: Uint8Array,
  sigBytes: Uint8Array,
): Map<string, unknown> {
  const subsigs = msig.subsig.map((sub) => {
    const entry = new Map<string, unknown>([["pk", pkBytes]]);
    if (sub.s && sub.s.byteLength > 0) {
      entry.set("s", sigBytes);
    }
    return entry;
  });
  const map = new Map<string, unknown>();
  if (msig.v !== 0) map.set("v", msig.v);
  if (msig.thr !== 0) map.set("thr", msig.thr);
  if (subsigs.length > 0) map.set("subsig", subsigs);
  return map;
}

type RawMsigPatch = {
  index: number;
  target: "msig" | "lsig-msig" | "lsig-lmsig";
  msig: algosdk.EncodedMultisig;
};

function reencodeBlock(
  block: Block,
  scheme: Scheme,
  signGroupId: boolean,
  dummyPqSig: algosdk.EncodedPQSig,
  dummyMsigPk: Uint8Array,
  dummyMsigSig: Uint8Array,
): Uint8Array {
  const isEd25519 = scheme === ED25519;
  const payset: algosdk.SignedTxnInBlock[] = [];
  const rawMsigPatches: RawMsigPatch[] = [];

  let currentGroup: Uint8Array | undefined = undefined;
  const groupAuthedSigners = new Set<string>();

  for (let i = 0; i < block.payset.length; i++) {
    const blockTxn = block.payset[i]!;
    const stxn = blockTxn.signedTxn.signedTxn;

    if (stxn.txn.type === algosdk.TransactionType.stpf) {
      groupAuthedSigners.clear();
      currentGroup = undefined;
      payset.push(blockTxn);
      continue;
    }

    const group = stxn.txn.group;
    if (group === undefined || !equalBytes(group, currentGroup)) {
      groupAuthedSigners.clear();
      currentGroup = group;
    }

    const authKind = getAuthKind(stxn);
    let suppressAuth = false;
    if (authKind !== "none" && signGroupId) {
      const signerAddr = (stxn.sgnr ?? stxn.txn.sender).toString();
      const signerKey = `${authKind}:${signerAddr}`;
      if (groupAuthedSigners.has(signerKey)) {
        suppressAuth = true;
      } else {
        groupAuthedSigners.add(signerKey);
      }
    }

    if (authKind === "none") {
      payset.push(blockTxn);
      continue;
    }

    if (authKind === "single") {
      const newStxn = new algosdk.SignedTransaction({
        txn: stxn.txn,
        sgnr: stxn.sgnr,
        ...(suppressAuth
          ? {}
          : isEd25519
            ? { sig: DUMMY_ED25519_SIG }
            : { pqsig: dummyPqSig }),
      });
      payset.push(wrapBlockTxn(blockTxn, newStxn));
      continue;
    }

    if (authKind === "lsig-single") {
      const newLsig = new algosdk.LogicSig(stxn.lsig!.logic, stxn.lsig!.args);
      if (!suppressAuth) {
        if (isEd25519) {
          newLsig.sig = DUMMY_ED25519_SIG;
        } else {
          newLsig.pqsig = dummyPqSig;
        }
      }
      const newStxn = new algosdk.SignedTransaction({
        txn: stxn.txn,
        lsig: newLsig,
        sgnr: stxn.sgnr,
      });
      payset.push(wrapBlockTxn(blockTxn, newStxn));
      continue;
    }

    if (authKind === "msig") {
      if (suppressAuth) {
        const newStxn = new algosdk.SignedTransaction({
          txn: stxn.txn,
          sgnr: stxn.sgnr,
        });
        payset.push(wrapBlockTxn(blockTxn, newStxn));
      } else if (isEd25519) {
        payset.push(blockTxn);
      } else {
        // algosdk's ENCODED_SUBSIG_SCHEMA enforces fixed 32B pk / 64B s, so
        // PQ-sized multisigs are injected into the prepared msgpack map below.
        const newStxn = new algosdk.SignedTransaction({
          txn: stxn.txn,
          sgnr: stxn.sgnr,
        });
        payset.push(wrapBlockTxn(blockTxn, newStxn));
        rawMsigPatches.push({ index: i, target: "msig", msig: stxn.msig! });
      }
      continue;
    }

    // lsig-msig or lsig-lmsig
    if (suppressAuth) {
      const newLsig = new algosdk.LogicSig(stxn.lsig!.logic, stxn.lsig!.args);
      const newStxn = new algosdk.SignedTransaction({
        txn: stxn.txn,
        lsig: newLsig,
        sgnr: stxn.sgnr,
      });
      payset.push(wrapBlockTxn(blockTxn, newStxn));
    } else if (isEd25519) {
      payset.push(blockTxn);
    } else {
      const newLsig = new algosdk.LogicSig(stxn.lsig!.logic, stxn.lsig!.args);
      const newStxn = new algosdk.SignedTransaction({
        txn: stxn.txn,
        lsig: newLsig,
        sgnr: stxn.sgnr,
      });
      payset.push(wrapBlockTxn(blockTxn, newStxn));
      rawMsigPatches.push({
        index: i,
        target: authKind,
        msig: (authKind === "lsig-msig"
          ? stxn.lsig!.msig
          : stxn.lsig!.lmsig)!,
      });
    }
  }

  const reencodedBlock = new algosdk.Block({
    header: block.header,
    payset,
  });

  if (rawMsigPatches.length === 0) {
    return algosdk.encodeMsgpack(reencodedBlock);
  }

  const prepared = reencodedBlock
    .getEncodingSchema()
    .prepareMsgpack(reencodedBlock.toEncodingData()) as Map<string, unknown>;
  const txns = prepared.get("txns") as Map<string, unknown>[];

  for (const patch of rawMsigPatches) {
    const rawMsig = buildRawMsig(patch.msig, dummyMsigPk, dummyMsigSig);
    const txnMap = txns[patch.index]!;
    if (patch.target === "msig") {
      txnMap.set("msig", rawMsig);
    } else {
      const lsigMap = txnMap.get("lsig") as Map<string, unknown>;
      lsigMap.set(patch.target === "lsig-msig" ? "msig" : "lmsig", rawMsig);
    }
  }

  return algosdk.msgpackRawEncode(prepared);
}

// Statistics functions
function mean(values: number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

function stdDev(values: number[]): number {
  if (values.length === 0) return 0;
  const avg = mean(values);
  let sumSq = 0;
  for (const x of values) {
    const d = x - avg;
    sumSq += d * d;
  }
  return Math.sqrt(sumSq / values.length);
}

function percentileFromSorted(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.max(0, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index] ?? 0;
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

  const sorted = [...values].sort((a, b) => a - b);

  return {
    mean: mean(values),
    median: percentileFromSorted(sorted, 50),
    stdDev: stdDev(values),
    min: sorted[0] ?? 0,
    max: sorted[sorted.length - 1] ?? 0,
    p75: percentileFromSorted(sorted, 75),
    p90: percentileFromSorted(sorted, 90),
    p95: percentileFromSorted(sorted, 95),
    p99: percentileFromSorted(sorted, 99),
  };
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

function renderStatsTable(
  txnSizeStats: ReturnType<typeof getStats>,
  sigsPerTxnStats: ReturnType<typeof getStats>,
  txnsPerSenderStats: ReturnType<typeof getStats>,
  paysetLengthStats: ReturnType<typeof getStats>,
): string {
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

  return `## Block Statistics\n\n${toMarkdownTable(headers, rows)}\n`;
}

function evaluateScheme(
  blocks: Block[],
  scheme: Scheme,
  signGroupId: boolean,
  includePk: boolean,
  stats: BlockStats,
): SchemeInfo {
  // Use slt=1 when PKs are included (conservative non-zero canonical salt) and
  // slt=0 (omitted) when PKs are excluded.
  const dummyPqSig: algosdk.EncodedPQSig = {
    sch: DUMMY_PQ_SCHEME,
    slt: includePk ? 1 : 0,
    pk: includePk ? new Uint8Array(scheme.pkSize).fill(1) : new Uint8Array(0),
    sig: new Uint8Array(scheme.sigSize).fill(1),
  };
  const dummyMsigPk =
    includePk && scheme.pkSize > 0
      ? new Uint8Array(scheme.pkSize).fill(1)
      : DUMMY_ED25519_PK;
  const dummyMsigSig = new Uint8Array(scheme.sigSize).fill(1);

  let totalBlockBytes = 0;
  let totalUserBytes = 0;

  for (let i = 0; i < blocks.length; i++) {
    const encodedBlockBytes = reencodeBlock(
      blocks[i]!,
      scheme,
      signGroupId,
      dummyPqSig,
      dummyMsigPk,
      dummyMsigSig,
    ).byteLength;
    totalBlockBytes += encodedBlockBytes;
    totalUserBytes += encodedBlockBytes - stats.nonUserBlockBytes[i]!;
  }

  const avgTxnSize = totalUserBytes / stats.totalUserTxns;
  const avgStpfBytesPerBlock = stats.totalStpfBytes / stats.totalBlocks;
  const availableBlockBytes = MAX_BLOCK_SIZE_BYTES - avgStpfBytesPerBlock;
  const maxTps = availableBlockBytes / avgTxnSize / BLOCK_TIME;

  return {
    avgTxnSize,
    tps: maxTps,
    blockSize: totalBlockBytes / stats.totalBlocks,
  };
}

function getRequiredBlockSizeBytes(
  info: SchemeInfo,
  baseline: SchemeInfo,
  stats: BlockStats,
): number {
  const avgStpfBytesPerBlock = stats.totalStpfBytes / stats.totalBlocks;
  const availableBlockBytes = MAX_BLOCK_SIZE_BYTES - avgStpfBytesPerBlock;
  return (
    avgStpfBytesPerBlock +
    availableBlockBytes * (info.avgTxnSize / baseline.avgTxnSize)
  );
}

function getInfoRow(
  scheme: Scheme,
  info: SchemeInfo,
  baseline: SchemeInfo,
  stats: BlockStats,
): string[] {
  const tpsPercent = (info.tps / baseline.tps) * 100;
  const requiredBlockSize = getRequiredBlockSizeBytes(info, baseline, stats);

  return [
    scheme.name,
    scheme.primitive,
    formatNistLevel(scheme),
    `${info.avgTxnSize.toFixed(0)} B`,
    `${(info.blockSize / 1000).toFixed(2)} KB`,
    info.tps.toFixed(0),
    `${tpsPercent.toFixed(0)}%`,
    `${(requiredBlockSize / 1e6).toFixed(2)} MB`,
  ];
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

type ChartMetric = "tps" | "requiredBlockSize";

function generateChartSvg(
  schemes: Scheme[],
  baseline: SchemeInfo,
  stats: BlockStats,
  getSchemeInfo: (scheme: Scheme, includePk: boolean) => SchemeInfo,
  metric: ChartMetric,
): string {
  const levelColors: Record<NistLevel, string> = {
    1: "#4C78A8",
    2: "#54A24B",
    3: "#F58518",
    5: "#B279A2",
  };
  const legendEntries: { label: string; color: string }[] = [
    { label: "NIST Level 1", color: levelColors[1] },
    { label: "NIST Level 2", color: levelColors[2] },
    { label: "NIST Level 3", color: levelColors[3] },
    { label: "NIST Level 5", color: levelColors[5] },
  ];

  const pkOptions = [
    { label: "With PK", includePk: true, opacity: 1 },
    { label: "Without PK", includePk: false, opacity: 0.4 },
  ];

  const maxBlockMb = MAX_BLOCK_SIZE_BYTES / 1e6;
  const config =
    metric === "tps"
      ? {
          title: "Max TPS by signature scheme",
          subtitle: `Without group signing — percentage of the Ed25519 baseline, at a ${maxBlockMb} MB block limit`,
          tickStep: 20,
          getValue: (scheme: Scheme, includePk: boolean) =>
            (getSchemeInfo(scheme, includePk).tps / baseline.tps) * 100,
          formatTick: (value: number) => `${value}%`,
          formatValue: (value: number) => `${value.toFixed(0)}%`,
        }
      : {
          title: "Required block size by signature scheme",
          subtitle:
            "Without group signing — block size needed to maintain the Ed25519 baseline TPS",
          tickStep: 50,
          getValue: (scheme: Scheme, includePk: boolean) =>
            getRequiredBlockSizeBytes(
              getSchemeInfo(scheme, includePk),
              baseline,
              stats,
            ) / 1e6,
          formatTick: (value: number) => `${value} MB`,
          formatValue: (value: number) =>
            value < 10 ? `${value.toFixed(1)} MB` : `${value.toFixed(0)} MB`,
        };

  const rows = schemes.map((scheme) => ({
    scheme,
    color: levelColors[scheme.nistLevel],
    isClassical: !scheme.quantumResistant,
    values: pkOptions.map((option) => ({
      ...option,
      value: config.getValue(scheme, option.includePk),
    })),
  }));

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
  const groupHeight =
    pkOptions.length * barHeight + (pkOptions.length - 1) * barGap;

  const sampleSummary = `Based on ${stats.totalUserTxns.toLocaleString("en-US")} user transactions across ${stats.totalBlocks.toLocaleString("en-US")} rounds starting at round ${stats.startRound} (${stats.atomicGroupCount.toLocaleString("en-US")} atomic groups)`;

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="system-ui, -apple-system, Segoe UI, Helvetica, Arial, sans-serif">`,
  );
  parts.push(
    `<defs><pattern id="classical-hatch" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#ffffff" stroke-opacity="0.6" stroke-width="2.5"/></pattern></defs>`,
  );
  parts.push(`<rect width="${width}" height="${height}" fill="#ffffff"/>`);
  parts.push(
    `<text x="${plotLeft}" y="28" font-size="20" font-weight="700" fill="#1f2937">${escapeXml(config.title)}</text>`,
  );
  parts.push(
    `<text x="${plotLeft}" y="48" font-size="12" fill="#6b7280">${escapeXml(config.subtitle)}</text>`,
  );
  parts.push(
    `<text x="${plotLeft}" y="66" font-size="11" fill="#6b7280">${escapeXml(sampleSummary)}</text>`,
  );

  legendEntries.forEach((entry, i) => {
    const x = plotLeft + i * 105;
    parts.push(
      `<rect x="${x}" y="84" width="10" height="10" fill="${entry.color}"/>`,
      `<text x="${x + 15}" y="93" font-size="11" fill="#374151">${escapeXml(entry.label)}</text>`,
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
      `<text x="${x + 15}" y="113" font-size="11" fill="#374151">${escapeXml(option.label)}</text>`,
    );
  });
  parts.push(
    `<text x="${plotLeft + pkOptions.length * 115}" y="113" font-size="11" fill="#6b7280">(top / bottom bar)</text>`,
  );

  for (let tick = 0; tick <= axisMax; tick += config.tickStep) {
    const x = plotLeft + (tick / axisMax) * plotWidth;
    parts.push(
      `<line x1="${x}" y1="${chartTop}" x2="${x}" y2="${contentBottom + 12}" stroke="#e5e7eb" stroke-width="1"/>`,
      `<text x="${x}" y="${contentBottom + 28}" text-anchor="middle" font-size="11" fill="#6b7280">${escapeXml(config.formatTick(tick))}</text>`,
    );
  }

  rows.forEach((row, rowIndex) => {
    const top = chartTop + rowIndex * rowHeight;
    const centerY = top + rowHeight / 2;
    parts.push(
      `<text x="${plotLeft - 10}" y="${centerY + 4}" text-anchor="end" font-size="12" fill="#1f2937">${escapeXml(row.scheme.name)}</text>`,
    );

    const groupTop = top + (rowHeight - groupHeight) / 2;
    row.values.forEach((value, valueIndex) => {
      const y = groupTop + valueIndex * (barHeight + barGap);
      const barWidth = Math.max(0, (value.value / axisMax) * plotWidth);
      parts.push(
        `<rect x="${plotLeft}" y="${y}" width="${barWidth.toFixed(2)}" height="${barHeight}" fill="${row.color}" opacity="${value.opacity}"/>`,
      );
      if (row.isClassical) {
        parts.push(
          `<rect x="${plotLeft}" y="${y}" width="${barWidth.toFixed(2)}" height="${barHeight}" fill="url(#classical-hatch)" opacity="${value.opacity}"/>`,
        );
      }
      parts.push(
        `<text x="${(plotLeft + barWidth + 4).toFixed(2)}" y="${y + barHeight - 2}" font-size="9" fill="#4b5563">${escapeXml(config.formatValue(value.value))}</text>`,
      );
    });
  });

  parts.push("</svg>");
  return parts.join("\n");
}

// Main execution
const tStart = performance.now();
const blocks = await collectBlocks();
const tLoaded = performance.now();
const stats = analyzeBlocks(blocks);
const tAnalyzed = performance.now();

console.log(
  `Loaded ${blocks.length} blocks in ${((tLoaded - tStart) / 1000).toFixed(2)}s; analyzed baseline in ${((tAnalyzed - tLoaded) / 1000).toFixed(2)}s`,
);

console.log("\n=== Analysis Results ===\n");
console.log(
  `\nAnalyzed ${stats.totalUserTxns} user txns (+ ${stats.totalStpfTxns} state proofs) across ${stats.totalBlocks} rounds (${stats.atomicGroupCount} atomic groups, ${stats.standaloneTxnCount} standalone txns)`,
);

const markdownOutput: string[] = [];
markdownOutput.push(`## Analysis Summary

Analyzed **${stats.totalUserTxns.toLocaleString("en-US")}** user txns (+ ${stats.totalStpfTxns} state proofs modeled as fixed per-block overhead) across **${stats.totalBlocks.toLocaleString("en-US")}** rounds starting at round \`${stats.startRound}\` (${stats.atomicGroupCount.toLocaleString("en-US")} atomic groups, ${stats.standaloneTxnCount.toLocaleString("en-US")} standalone txns)\n`);

const txnSizeStats = getStats(stats.txnSizeArray);
const sigsPerTxnStats = getStats(stats.sigsPerTxnArray);
const txnsPerSenderStats = getStats(stats.txnsPerSenderPerGroupArray);
const paysetLengthStats = getStats(stats.paysetLengthArray);

markdownOutput.push(
  renderStatsTable(
    txnSizeStats,
    sigsPerTxnStats,
    txnsPerSenderStats,
    paysetLengthStats,
  ),
);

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

const scenarios = [
  {
    title: "Without Group Signing, With PK",
    signGroupId: false,
    includePk: true,
  },
  {
    title: "Without Group Signing, Without PK",
    signGroupId: false,
    includePk: false,
  },
  {
    title: "With Group Signing, With PK",
    signGroupId: true,
    includePk: true,
  },
  {
    title: "With Group Signing, Without PK",
    signGroupId: true,
    includePk: false,
  },
];

const tReencodeStart = performance.now();
const resultsByScenario = new Map<string, Map<string, SchemeInfo>>();

for (const scenario of scenarios) {
  const tScenarioStart = performance.now();
  const scenarioKey = `${scenario.signGroupId}:${scenario.includePk}`;
  const scenarioResults = new Map<string, SchemeInfo>();
  for (const scheme of schemes) {
    scenarioResults.set(
      scheme.name,
      evaluateScheme(
        blocks,
        scheme,
        scenario.signGroupId,
        scenario.includePk,
        stats,
      ),
    );
  }
  resultsByScenario.set(scenarioKey, scenarioResults);
  console.log(
    `Re-encoded ${schemes.length} schemes for "${scenario.title}" in ${((performance.now() - tScenarioStart) / 1000).toFixed(2)}s`,
  );
}
console.log(
  `Total block re-encoding time (${scenarios.length * schemes.length} runs × ${blocks.length} blocks): ${((performance.now() - tReencodeStart) / 1000).toFixed(2)}s`,
);

const baseline = resultsByScenario.get("false:false")!.get(ED25519.name)!;

for (const scenario of scenarios) {
  const scenarioKey = `${scenario.signGroupId}:${scenario.includePk}`;
  const scenarioResults = resultsByScenario.get(scenarioKey)!;
  const rows = schemes.map((scheme) =>
    getInfoRow(scheme, scenarioResults.get(scheme.name)!, baseline, stats),
  );

  const table = new Table({ head: comparisonHeaders });
  table.push(...rows);
  console.log(`\n${scenario.title}:`);
  console.log(table.toString());

  markdownOutput.push(`## ${scenario.title}\n`);
  markdownOutput.push(toMarkdownTable(comparisonHeaders, rows));
  markdownOutput.push("");
}

markdownOutput.push(
  "\\* Ed25519, P-384, and P-521 offer classical security at the indicated NIST level but are not quantum-resistant.\n",
);

// Write markdown file
const mdContent = `# Algorand Post-Quantum Scaling Analysis

## Charts

![Max TPS by signature scheme](${CHART_FILE})

![Required block size by signature scheme](${BLOCK_SIZE_CHART_FILE})

${markdownOutput.join("\n")}`;

writeFileSync(README_FILE, mdContent, "utf8");
console.log(`\nMarkdown report written to: ${README_FILE}`);

const getChartSchemeInfo = (scheme: Scheme, includePk: boolean): SchemeInfo =>
  resultsByScenario.get(`false:${includePk}`)!.get(scheme.name)!;

// Write SVG charts
writeFileSync(
  CHART_FILE,
  generateChartSvg(schemes, baseline, stats, getChartSchemeInfo, "tps"),
  "utf8",
);
console.log(`Chart written to: ${CHART_FILE}`);

writeFileSync(
  BLOCK_SIZE_CHART_FILE,
  generateChartSvg(
    schemes,
    baseline,
    stats,
    getChartSchemeInfo,
    "requiredBlockSize",
  ),
  "utf8",
);
console.log(`Chart written to: ${BLOCK_SIZE_CHART_FILE}`);
