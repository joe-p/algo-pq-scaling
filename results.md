# Algorand Post-Quantum Scaling Analysis

## Analysis Summary

Analyzed **28540** txns across **1000** rounds (21281 groups)

## Block Statistics

| Metric | Mean | Median | Std Dev | Min | Max | P75 | P90 | P95 | P99 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Txn Size (B) | 655.90 | 393.00 | 3730.96 | 191 | 324077 | 415.00 | 936.00 | 1598.00 | 5225.00 |
| Sigs/Txn | 0.994 | 1.000 | 0.116 | 0 | 3 | 1.000 | 1.000 | 1.000 | 1.000 |
| Txns/Sender/Group | 1.327 | 1.000 | 1.015 | 1 | 16 | 1.000 | 2.000 | 3.000 | 7.000 |
| Txns/Block | 28.54 | 23.00 | 70.05 | 0 | 2118 | 30.00 | 43.00 | 52.00 | 85.00 |

## Without Group Signing, With PK

| Scheme | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS Mult |
| --- | --- | --- | --- | --- |
| Ed25519 | 656 B | 18.72 KB | 2723 | 1.00x |
| FALCON-1024 | 3646 B | 104.07 KB | 490 | 0.18x |
| FALCON-512 | 2146 B | 61.24 KB | 832 | 0.31x |
| HAWK | 2162 B | 61.69 KB | 826 | 0.30x |
| MAYO_1 | 2455 B | 70.06 KB | 727 | 0.27x |
| MAYO_2 | 5659 B | 161.50 KB | 316 | 0.12x |

## With Group Signing, With PK

| Scheme | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS Mult |
| --- | --- | --- | --- | --- |
| Ed25519 | 640 B | 18.27 KB | 2789 | 1.02x |
| FALCON-1024 | 2894 B | 82.60 KB | 617 | 0.23x |
| FALCON-512 | 1763 B | 50.32 KB | 1013 | 0.37x |
| HAWK | 1775 B | 50.66 KB | 1006 | 0.37x |
| MAYO_1 | 1996 B | 56.96 KB | 895 | 0.33x |
| MAYO_2 | 4411 B | 125.88 KB | 405 | 0.15x |

## Without Group Signing, Without PK

| Scheme | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS Mult |
| --- | --- | --- | --- | --- |
| Ed25519 | 656 B | 18.72 KB | 2723 | 1.00x |
| FALCON-1024 | 1864 B | 53.21 KB | 958 | 0.35x |
| FALCON-512 | 1254 B | 35.79 KB | 1424 | 0.52x |
| HAWK | 1144 B | 32.65 KB | 1561 | 0.57x |
| MAYO_1 | 1043 B | 29.78 KB | 1711 | 0.63x |
| MAYO_2 | 777 B | 22.18 KB | 2298 | 0.84x |

## With Group Signing, Without PK

| Scheme | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS Mult |
| --- | --- | --- | --- | --- |
| Ed25519 | 640 B | 18.27 KB | 2789 | 1.02x |
| FALCON-1024 | 1551 B | 44.27 KB | 1151 | 0.42x |
| FALCON-512 | 1091 B | 31.14 KB | 1637 | 0.60x |
| HAWK | 1008 B | 28.77 KB | 1772 | 0.65x |
| MAYO_1 | 932 B | 26.61 KB | 1915 | 0.70x |
| MAYO_2 | 732 B | 20.88 KB | 2441 | 0.90x |
