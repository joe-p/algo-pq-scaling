import { Address, AlgorandClient } from "@algorandfoundation/algokit-utils";
import { encodeMsgpack } from "@algorandfoundation/algokit-utils/common";

function equalBytes(a?: Uint8Array, b?: Uint8Array): boolean {
  if (!a || !b) return false;

  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

const algorand = AlgorandClient.mainNet();

const lastRound = (await algorand.client.algod.status()).lastRound;

const paysetBytesArray: number[] = [];
const paysetLengthArray: number[] = [];

/** Useful to know how common multisig txns are */
const sigsPerTxnArray: number[] = [];

/** Useful to know how useful signing group ID instead of tx would be for scaling to reduce sig count per group */
const txnsPerSenderPerGroupArray: number[] = [];

for (const round of Array.from(
  { length: 10 },
  (_, i) => lastRound - BigInt(i),
)) {
  const { block } = await algorand.client.algod.block(round);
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
  }

  saveCurrentGroup();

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
  `Average txns per sender per group: ${mean(txnsPerSenderPerGroupArray)} (std dev: ${stdDev(txnsPerSenderPerGroupArray)})`,
);
console.log(
  `Analyzed ${sigsPerTxnArray.length} txns across ${paysetBytesArray.length} rounds (${txnsPerSenderPerGroupArray.length} groups)`,
);
