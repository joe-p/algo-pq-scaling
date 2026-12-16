# Algorand Post-Quantum Scaling Analysis

## Charts

![Max TPS by signature scheme](results.svg)

![Required block size by signature scheme](results-block-size.svg)

## Analysis Summary

Analyzed **23900** txns across **1000** rounds (18587 groups)

## Block Statistics

| Metric | Mean | Median | Std Dev | Min | Max | P75 | P90 | P95 | P99 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Txn Size (B) | 627.43 | 363.00 | 4039.69 | 187 | 312946 | 393.00 | 897.00 | 1589.00 | 8459.00 |
| Sigs/Txn | 0.970 | 1.000 | 0.195 | 0 | 3 | 1.000 | 1.000 | 1.000 | 1.000 |
| Txns/Sender/Group | 1.225 | 1.000 | 1.005 | 1 | 16 | 1.000 | 1.500 | 2.000 | 8.000 |
| Txns/Block | 23.90 | 20.00 | 15.86 | 4 | 213 | 26.00 | 38.00 | 54.00 | 90.00 |

## Without Group Signing, With PK

| Scheme | Primitive | NIST Level | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS % | Block Size for Current TPS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ed25519 | ECC | 1* | 627 B | 15.00 KB | 2846 | 100% | 5.00 MB |
| FALCON-512 | Lattice | 1 | 2081 B | 49.73 KB | 858 | 30% | 16.58 MB |
| MAYO_1 | Multivariate | 1 | 2382 B | 56.94 KB | 750 | 26% | 18.98 MB |
| MAYO_2 | Multivariate | 1 | 5508 B | 131.64 KB | 324 | 11% | 43.89 MB |
| SLH_DSA_128S | Hash-based | 1 | 8213 B | 196.29 KB | 217 | 8% | 65.45 MB |
| SQISIGN_L1 | Isogeny | 1 | 840 B | 20.07 KB | 2126 | 75% | 6.69 MB |
| ML_DSA_44 | Lattice | 2 | 4184 B | 99.99 KB | 427 | 15% | 33.34 MB |
| ML_DSA_65 | Lattice | 3 | 5666 B | 135.42 KB | 315 | 11% | 45.15 MB |
| P-384 | ECC | 3* | 753 B | 17.98 KB | 2373 | 83% | 6.00 MB |
| SLH_DSA_192S | Hash-based | 3 | 16342 B | 390.57 KB | 109 | 4% | 130.23 MB |
| SQISIGN_L3 | Isogeny | 3 | 987 B | 23.59 KB | 1809 | 64% | 7.87 MB |
| FALCON-1024 | Lattice | 5 | 3545 B | 84.72 KB | 504 | 18% | 28.25 MB |
| ML_DSA_87 | Lattice | 5 | 7564 B | 180.79 KB | 236 | 8% | 60.28 MB |
| P-521 | ECC | 5* | 822 B | 19.65 KB | 2172 | 76% | 6.55 MB |
| SLH_DSA_256S | Hash-based | 5 | 29512 B | 705.34 KB | 61 | 2% | 235.18 MB |
| SQISIGN_L5 | Isogeny | 5 | 1123 B | 26.84 KB | 1590 | 56% | 8.95 MB |

## Without Group Signing, Without PK

| Scheme | Primitive | NIST Level | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS % | Block Size for Current TPS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ed25519 | ECC | 1* | 627 B | 15.00 KB | 2846 | 100% | 5.00 MB |
| FALCON-512 | Lattice | 1 | 1211 B | 28.95 KB | 1474 | 52% | 9.65 MB |
| MAYO_1 | Multivariate | 1 | 1006 B | 24.03 KB | 1776 | 62% | 8.01 MB |
| MAYO_2 | Multivariate | 1 | 746 B | 17.82 KB | 2395 | 84% | 5.94 MB |
| SLH_DSA_128S | Hash-based | 1 | 8182 B | 195.55 KB | 218 | 8% | 65.20 MB |
| SQISIGN_L1 | Isogeny | 1 | 759 B | 18.15 KB | 2352 | 83% | 6.05 MB |
| ML_DSA_44 | Lattice | 2 | 2912 B | 69.59 KB | 613 | 22% | 23.20 MB |
| ML_DSA_65 | Lattice | 3 | 3774 B | 90.19 KB | 473 | 17% | 30.07 MB |
| P-384 | ECC | 3* | 658 B | 15.74 KB | 2712 | 95% | 5.25 MB |
| SLH_DSA_192S | Hash-based | 3 | 16295 B | 389.46 KB | 110 | 4% | 129.86 MB |
| SQISIGN_L3 | Isogeny | 3 | 862 B | 20.60 KB | 2071 | 73% | 6.87 MB |
| FALCON-1024 | Lattice | 5 | 1806 B | 43.17 KB | 989 | 35% | 14.40 MB |
| ML_DSA_87 | Lattice | 5 | 5051 B | 120.73 KB | 354 | 12% | 40.25 MB |
| P-521 | ECC | 5* | 693 B | 16.57 KB | 2575 | 90% | 5.53 MB |
| SLH_DSA_256S | Hash-based | 5 | 29450 B | 703.85 KB | 61 | 2% | 234.69 MB |
| SQISIGN_L5 | Isogeny | 5 | 959 B | 22.92 KB | 1862 | 65% | 7.64 MB |

## With Group Signing, With PK

| Scheme | Primitive | NIST Level | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS % | Block Size for Current TPS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ed25519 | ECC | 1* | 616 B | 14.72 KB | 2899 | 102% | 4.91 MB |
| FALCON-512 | Lattice | 1 | 1802 B | 43.07 KB | 991 | 35% | 14.36 MB |
| MAYO_1 | Multivariate | 1 | 2048 B | 48.95 KB | 872 | 31% | 16.32 MB |
| MAYO_2 | Multivariate | 1 | 4599 B | 109.93 KB | 388 | 14% | 36.65 MB |
| SLH_DSA_128S | Hash-based | 1 | 6807 B | 162.69 KB | 262 | 9% | 54.25 MB |
| SQISIGN_L1 | Isogeny | 1 | 789 B | 18.86 KB | 2262 | 79% | 6.29 MB |
| ML_DSA_44 | Lattice | 2 | 3518 B | 84.09 KB | 508 | 18% | 28.04 MB |
| ML_DSA_65 | Lattice | 3 | 4728 B | 113.01 KB | 378 | 13% | 37.68 MB |
| P-384 | ECC | 3* | 718 B | 17.16 KB | 2487 | 87% | 5.72 MB |
| SLH_DSA_192S | Hash-based | 3 | 13441 B | 321.25 KB | 133 | 5% | 107.11 MB |
| SQISIGN_L3 | Isogeny | 3 | 910 B | 21.74 KB | 1963 | 69% | 7.25 MB |
| FALCON-1024 | Lattice | 5 | 2997 B | 71.63 KB | 596 | 21% | 23.88 MB |
| ML_DSA_87 | Lattice | 5 | 6278 B | 150.04 KB | 284 | 10% | 50.03 MB |
| P-521 | ECC | 5* | 775 B | 18.52 KB | 2304 | 81% | 6.18 MB |
| SLH_DSA_256S | Hash-based | 5 | 24190 B | 578.15 KB | 74 | 3% | 192.77 MB |
| SQISIGN_L5 | Isogeny | 5 | 1020 B | 24.39 KB | 1750 | 61% | 8.13 MB |

## With Group Signing, Without PK

| Scheme | Primitive | NIST Level | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS % | Block Size for Current TPS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ed25519 | ECC | 1* | 616 B | 14.72 KB | 2899 | 102% | 4.91 MB |
| FALCON-512 | Lattice | 1 | 1092 B | 26.11 KB | 1635 | 57% | 8.71 MB |
| MAYO_1 | Multivariate | 1 | 925 B | 22.10 KB | 1931 | 68% | 7.37 MB |
| MAYO_2 | Multivariate | 1 | 713 B | 17.03 KB | 2506 | 88% | 5.68 MB |
| SLH_DSA_128S | Hash-based | 1 | 6782 B | 162.09 KB | 263 | 9% | 54.04 MB |
| SQISIGN_L1 | Isogeny | 1 | 724 B | 17.30 KB | 2468 | 87% | 5.77 MB |
| ML_DSA_44 | Lattice | 2 | 2480 B | 59.28 KB | 720 | 25% | 19.77 MB |
| ML_DSA_65 | Lattice | 3 | 3184 B | 76.09 KB | 561 | 20% | 25.37 MB |
| P-384 | ECC | 3* | 641 B | 15.33 KB | 2784 | 98% | 5.11 MB |
| SLH_DSA_192S | Hash-based | 3 | 13403 B | 320.34 KB | 133 | 5% | 106.81 MB |
| SQISIGN_L3 | Isogeny | 3 | 808 B | 19.30 KB | 2211 | 78% | 6.44 MB |
| FALCON-1024 | Lattice | 5 | 1578 B | 37.72 KB | 1131 | 40% | 12.58 MB |
| ML_DSA_87 | Lattice | 5 | 4227 B | 101.02 KB | 422 | 15% | 33.68 MB |
| P-521 | ECC | 5* | 670 B | 16.01 KB | 2666 | 94% | 5.34 MB |
| SLH_DSA_256S | Hash-based | 5 | 24140 B | 576.94 KB | 74 | 3% | 192.37 MB |
| SQISIGN_L5 | Isogeny | 5 | 887 B | 21.19 KB | 2014 | 71% | 7.07 MB |

\* Ed25519, P-384, and P-521 offer classical security at the indicated NIST level but are not quantum-resistant.
