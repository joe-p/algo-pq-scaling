# Algorand Post-Quantum Scaling Analysis

## Analysis Summary

Analyzed **23900** txns across **1000** rounds (18587 groups)

## Block Statistics

| Metric | Mean | Median | Std Dev | Min | Max | P75 | P90 | P95 | P99 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Txn Size (B) | 659.53 | 364.00 | 4048.95 | 187 | 312946 | 393.00 | 910.00 | 1850.00 | 8459.00 |
| Sigs/Txn | 0.970 | 1.000 | 0.195 | 0 | 3 | 1.000 | 1.000 | 1.000 | 1.000 |
| Txns/Sender/Group | 1.225 | 1.000 | 1.005 | 1 | 16 | 1.000 | 1.500 | 2.000 | 8.000 |
| Txns/Block | 23.90 | 20.00 | 15.86 | 4 | 213 | 26.00 | 38.00 | 54.00 | 90.00 |

## Without Group Signing, With PK

| Scheme | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS Mult |
| --- | --- | --- | --- | --- |
| Ed25519 | 660 B | 15.76 KB | 2708 | 1.00x |
| FALCON-1024 | 3577 B | 85.49 KB | 499 | 0.18x |
| FALCON-512 | 2113 B | 50.50 KB | 845 | 0.31x |
| HAWK | 2128 B | 50.87 KB | 839 | 0.31x |
| MAYO_1 | 2414 B | 57.70 KB | 740 | 0.27x |
| MAYO_2 | 5540 B | 132.41 KB | 322 | 0.12x |
| ML_DSA_44 | 4216 B | 100.76 KB | 424 | 0.16x |
| ML_DSA_65 | 5698 B | 136.19 KB | 313 | 0.12x |
| ML_DSA_87 | 7597 B | 181.56 KB | 235 | 0.09x |
| SLH_DSA_128S | 8245 B | 197.06 KB | 217 | 0.08x |
| SLH_DSA_192S | 16374 B | 391.33 KB | 109 | 0.04x |
| SLH_DSA_256S | 29544 B | 706.10 KB | 60 | 0.02x |

## Without Group Signing, Without PK

| Scheme | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS Mult |
| --- | --- | --- | --- | --- |
| Ed25519 | 660 B | 15.76 KB | 2708 | 1.00x |
| FALCON-1024 | 1838 B | 43.94 KB | 971 | 0.36x |
| FALCON-512 | 1243 B | 29.71 KB | 1436 | 0.53x |
| HAWK | 1136 B | 27.14 KB | 1573 | 0.58x |
| MAYO_1 | 1038 B | 24.80 KB | 1721 | 0.64x |
| MAYO_2 | 778 B | 18.59 KB | 2296 | 0.85x |
| ML_DSA_44 | 2944 B | 70.36 KB | 607 | 0.22x |
| ML_DSA_65 | 3806 B | 90.96 KB | 469 | 0.17x |
| ML_DSA_87 | 5084 B | 121.50 KB | 351 | 0.13x |
| SLH_DSA_128S | 8214 B | 196.32 KB | 217 | 0.08x |
| SLH_DSA_192S | 16327 B | 390.22 KB | 109 | 0.04x |
| SLH_DSA_256S | 29482 B | 704.62 KB | 61 | 0.02x |

## With Group Signing, With PK

| Scheme | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS Mult |
| --- | --- | --- | --- | --- |
| Ed25519 | 648 B | 15.49 KB | 2755 | 1.02x |
| FALCON-1024 | 3029 B | 72.40 KB | 590 | 0.22x |
| FALCON-512 | 1834 B | 43.84 KB | 974 | 0.36x |
| HAWK | 1847 B | 44.14 KB | 967 | 0.36x |
| MAYO_1 | 2080 B | 49.72 KB | 858 | 0.32x |
| MAYO_2 | 4632 B | 110.69 KB | 386 | 0.14x |
| ML_DSA_44 | 3551 B | 84.86 KB | 503 | 0.19x |
| ML_DSA_65 | 4760 B | 113.78 KB | 375 | 0.14x |
| ML_DSA_87 | 6310 B | 150.81 KB | 283 | 0.10x |
| SLH_DSA_128S | 6839 B | 163.46 KB | 261 | 0.10x |
| SLH_DSA_192S | 13473 B | 322.02 KB | 133 | 0.05x |
| SLH_DSA_256S | 24222 B | 578.92 KB | 74 | 0.03x |

## With Group Signing, Without PK

| Scheme | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS Mult |
| --- | --- | --- | --- | --- |
| Ed25519 | 648 B | 15.49 KB | 2755 | 1.02x |
| FALCON-1024 | 1610 B | 38.49 KB | 1109 | 0.41x |
| FALCON-512 | 1124 B | 26.88 KB | 1588 | 0.59x |
| HAWK | 1037 B | 24.78 KB | 1723 | 0.64x |
| MAYO_1 | 957 B | 22.87 KB | 1866 | 0.69x |
| MAYO_2 | 745 B | 17.80 KB | 2398 | 0.89x |
| ML_DSA_44 | 2512 B | 60.05 KB | 711 | 0.26x |
| ML_DSA_65 | 3216 B | 76.86 KB | 555 | 0.21x |
| ML_DSA_87 | 4259 B | 101.79 KB | 419 | 0.15x |
| SLH_DSA_128S | 6814 B | 162.85 KB | 262 | 0.10x |
| SLH_DSA_192S | 13435 B | 321.11 KB | 133 | 0.05x |
| SLH_DSA_256S | 24172 B | 577.70 KB | 74 | 0.03x |
