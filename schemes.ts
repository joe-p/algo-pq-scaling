import {
  AVG_TXN_SIZE,
  AVG_SIGS_PER_TXN,
  AVG_TXNS_PER_BLOCK,
  AVG_TXNS_PER_SENDER_PER_GROUP,
} from "./constants.ts";

type Scheme = {
  name: string;
  sigSize: number;
};

type SchemeInfo = {
  txnsPerBlock: number;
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
  const avgTxnSize =
    AVG_TXN_SIZE -
    ED25519.sigSize +
    (scheme.sigSize / sigDivisor) * AVG_SIGS_PER_TXN;
  const txnsPerBlock = 5e6 / avgTxnSize;
  const blockSize = AVG_TXNS_PER_BLOCK * avgTxnSize;

  return {
    txnsPerBlock,
    tps: txnsPerBlock / BLOCK_TIME,
    blockSize,
  };
}

function printInfo(scheme: Scheme, baseline: SchemeInfo, signGroupId: boolean) {
  const info = getInfo(scheme, signGroupId);

  const txnsMultiplier = info.txnsPerBlock / baseline.txnsPerBlock;
  const tpsMultiplier = info.tps / baseline.tps;
  const blockMultiplier = info.blockSize / baseline.blockSize;

  console.log(
    `${scheme.name} (sign group ID: ${signGroupId})\n  Transactions per block: ${info.txnsPerBlock.toFixed(0)} (x${txnsMultiplier.toFixed(2)})\n  TPS: ${info.tps.toFixed(0)} (x${tpsMultiplier.toFixed(2)})\n  Block size: ${(info.blockSize / 1000).toFixed(0)} KB (x${blockMultiplier.toFixed(2)})\n`,
  );
}

const baseline = getInfo(ED25519, false);

for (const scheme of schemes) {
  printInfo(scheme, baseline, false);
}

console.log(`******************* With group signing *******************\n`);

for (const scheme of schemes) {
  printInfo(scheme, baseline, true);
}
