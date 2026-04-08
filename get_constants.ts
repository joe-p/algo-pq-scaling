import { AlgorandClient } from "@algorandfoundation/algokit-utils";
import { encodeMsgpack } from "@algorandfoundation/algokit-utils/common";

const algorand = AlgorandClient.mainNet();

const lastRound = (await algorand.client.algod.status()).lastRound;

const paysetBytesArray: number[] = [];
const paysetLengthArray: number[] = [];
const sigsPerTxnArray: number[] = [];

for (const round of Array.from(
  { length: 10 },
  (_, i) => lastRound - BigInt(i),
)) {
  const { block } = await algorand.client.algod.block(round);
  const { payset } = block;

  const paysetBytes = encodeMsgpack(payset).byteLength;
  paysetBytesArray.push(paysetBytes);
  paysetLengthArray.push(payset.length);

  for (const blockTxn of payset) {
    const stxn = blockTxn.signedTxn.signedTxn;
    let numSigs = 0;
    if (stxn.msig) {
      numSigs = stxn.msig.subsigs.length;
    } else if (stxn.sig) {
      numSigs = 1;
    }
    sigsPerTxnArray.push(numSigs);
  }

  console.debug(`Round ${round} txn average: ${paysetBytes / payset.length}`);
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function stdDev(values: number[]): number {
  const avg = mean(values);
  const variance = mean(values.map((x) => Math.pow(x - avg, 2)));
  return Math.sqrt(variance);
}

const txnSizePerRound = paysetBytesArray.map(
  (bytes, i) => bytes / paysetLengthArray[i]!,
);
console.log(
  `Average transaction size per round: ${mean(txnSizePerRound)} (std dev: ${stdDev(txnSizePerRound)})`,
);

console.log(
  `Average signatures per txn: ${mean(sigsPerTxnArray)} (std dev: ${stdDev(sigsPerTxnArray)})`,
);
console.log(
  `Analyzed ${sigsPerTxnArray.length} txns across ${paysetBytesArray.length} rounds`,
);
