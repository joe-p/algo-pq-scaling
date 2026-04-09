# Algorand Post-Quantum Scaling Analysis

## Analysis Summary

Analyzed **28525** txns across **1000** rounds (22159 groups)

## Block Statistics

| Metric            | Mean   | Median | Std Dev | Min | Max    | P75    | P90    | P95     | P99     |
| ----------------- | ------ | ------ | ------- | --- | ------ | ------ | ------ | ------- | ------- |
| Txn Size (B)      | 512.15 | 393.00 | 3395.23 | 196 | 326110 | 394.00 | 648.00 | 1073.00 | 3495.00 |
| Sigs/Txn          | 0.998  | 1.000  | 0.054   | 0   | 2      | 1.000  | 1.000  | 1.000   | 1.000   |
| Txns/Sender/Group | 1.284  | 1.000  | 1.048   | 1   | 16     | 1.000  | 2.000  | 3.000   | 7.000   |
| Txns/Block        | 28.52  | 25.00  | 53.79   | 3   | 1464   | 31.00  | 38.00  | 44.00   | 71.00   |

## Without Group Signing

| Scheme     | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS Mult |
| ---------- | ------------ | -------------- | ----------- | -------- |
| Ed25519    | 512 B        | 14.61 KB       | 3487        | 1.00x    |
| FALCON-512 | 1113 B       | 31.75 KB       | 1605        | 0.46x    |
| HAWK       | 1002 B       | 28.59 KB       | 1782        | 0.51x    |
| MAYO       | 634 B        | 18.08 KB       | 2817        | 0.81x    |

## With Group Signing

| Scheme     | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS Mult |
| ---------- | ------------ | -------------- | ----------- | -------- |
| Ed25519    | 498 B        | 14.21 KB       | 3586        | 1.03x    |
| FALCON-512 | 966 B        | 27.55 KB       | 1849        | 0.53x    |
| HAWK       | 880 B        | 25.09 KB       | 2030        | 0.58x    |
| MAYO       | 593 B        | 16.91 KB       | 3012        | 0.86x    |
