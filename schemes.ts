import Table from "cli-table3";
import {
  AVG_TXNS_PER_SENDER_PER_GROUP,
  TOTAL_TXN_SIZE_WITHOUT_SIGS,
  TOTAL_SIGS,
  TOTAL_TXNS,
  TOTAL_BLOCKS,
} from "./constants.ts";

type Scheme = {
  name: string;
  sigSize: number;
};

type SchemeInfo = {
  avgTxnSize: number;
  tps: number;
  blockSize: number;
};

const BLOCK_TIME = 2.8;

const ED25519: Scheme = {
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

function getInfo(scheme: Scheme, signGroupId: boolean): SchemeInfo {
  const sigDivisor = signGroupId ? AVG_TXNS_PER_SENDER_PER_GROUP : 1;

  const totalSize =
    TOTAL_TXN_SIZE_WITHOUT_SIGS + TOTAL_SIGS * (scheme.sigSize / sigDivisor);

  const maxBlockSize = 5e6 * TOTAL_BLOCKS;
  const measuredTps = TOTAL_TXNS / (BLOCK_TIME * TOTAL_BLOCKS);
  const maxTps = (maxBlockSize / totalSize) * measuredTps;

  return {
    avgTxnSize: totalSize / TOTAL_TXNS,
    tps: maxTps,
    blockSize: totalSize / TOTAL_BLOCKS,
  };
}

function getInfoRow(
  scheme: Scheme,
  baseline: SchemeInfo,
  signGroupId: boolean,
) {
  const info = getInfo(scheme, signGroupId);

  const tpsMultiplier = info.tps / baseline.tps;

  return [
    scheme.name,
    `${info.avgTxnSize.toFixed(0)} B`,
    `${(info.blockSize / 1000).toFixed(2)} KB`,
    info.tps.toFixed(0),
    `${tpsMultiplier.toFixed(2)}x`,
  ];
}

const baseline = getInfo(ED25519, false);

const tableWithoutGroup = new Table({
  head: ["Scheme", "Avg Txn Size", "Avg Block Size", "Avg Max TPS", "TPS Mult"],
});

for (const scheme of schemes) {
  tableWithoutGroup.push(getInfoRow(scheme, baseline, false));
}

console.log("\nWithout Group Signing:");
console.log(tableWithoutGroup.toString());

const tableWithGroup = new Table({
  head: ["Scheme", "Avg Txn Size", "Avg Block Size", "Avg Max TPS", "TPS Mult"],
});

for (const scheme of schemes) {
  tableWithGroup.push(getInfoRow(scheme, baseline, true));
}

console.log("\nWith Group Signing:");
console.log(tableWithGroup.toString());
