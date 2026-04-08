import { AVG_TXN_SIZE, AVG_SIGS_PER_TXN } from "./constants.ts";

type Scheme = {
  name: string;
  sigSize: number;
};

const BLOCK_TIME = 2.8;

const ED25519: Scheme = {
  name: "ed25519",
  sigSize: 64,
};

const FALCON_512 = {
  name: "FALCON-512",
  sigSize: 666,
};

function printInfo(scheme: Scheme) {
  const avgTxnSize =
    AVG_TXN_SIZE - ED25519.sigSize + scheme.sigSize * AVG_SIGS_PER_TXN;
  const txnsPerBlock = 5e6 / avgTxnSize;
  console.debug(`${scheme.name} txns per block: ${txnsPerBlock}`);
  console.debug(`${scheme.name} txns per second: ${txnsPerBlock / BLOCK_TIME}`);
}

printInfo(ED25519);
printInfo(FALCON_512);
