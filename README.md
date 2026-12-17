# Algorand Post-Quantum Scaling Analysis

## Charts

![Max TPS by signature scheme](results.svg)

![Required block size by signature scheme](results-block-size.svg)

## Analysis Summary

Analyzed **23,896** user txns (+ 4 state proofs modeled as fixed per-block overhead) across **1,000** rounds starting at round `67933753` (2,799 atomic groups, 15,784 standalone txns)

## Block Statistics

| Metric | Mean | Median | Std Dev | Min | Max | P75 | P90 | P95 | P99 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Txn Size (B) | 609.17 | 364.00 | 1107.67 | 187 | 17875 | 393.00 | 910.00 | 1850.00 | 8459.00 |
| Sigs/Txn | 0.986 | 1.000 | 0.145 | 0 | 2 | 1.000 | 1.000 | 1.000 | 1.000 |
| Txns/Signer/Group | 1.225 | 1.000 | 1.005 | 1 | 16 | 1.000 | 1.500 | 2.000 | 8.000 |
| Txns/Block | 23.90 | 20.00 | 15.86 | 4 | 213 | 26.00 | 38.00 | 54.00 | 90.00 |

## Without Group Signing, With PK

| Scheme | Primitive | NIST Level | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS % | Block Size for Current TPS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ed25519 | ECC | 1* | 578 B | 15.71 KB | 3087 | 100% | 5.00 MB |
| FALCON-512 | Lattice | 1 | 2082 B | 51.64 KB | 858 | 28% | 18.01 MB |
| MAYO_1 | Multivariate | 1 | 2388 B | 58.97 KB | 747 | 24% | 20.66 MB |
| MAYO_2 | Multivariate | 1 | 5565 B | 134.87 KB | 321 | 10% | 48.13 MB |
| SLH_DSA_128S | Hashes | 1 | 8315 B | 200.58 KB | 215 | 7% | 71.91 MB |
| SQISIGN_L1 | Isogeny | 1 | 818 B | 21.45 KB | 2182 | 71% | 7.08 MB |
| ML_DSA_44 | Lattice | 2 | 4220 B | 102.72 KB | 423 | 14% | 36.50 MB |
| ML_DSA_65 | Lattice | 3 | 5726 B | 138.73 KB | 312 | 10% | 49.53 MB |
| P-384 | ECC | 3* | 730 B | 19.33 KB | 2447 | 79% | 6.31 MB |
| SLH_DSA_192S | Hashes | 3 | 16578 B | 398.03 KB | 108 | 3% | 143.38 MB |
| SQISIGN_L3 | Isogeny | 3 | 969 B | 25.05 KB | 1842 | 60% | 8.38 MB |
| FALCON-1024 | Lattice | 5 | 3570 B | 87.20 KB | 500 | 16% | 30.88 MB |
| ML_DSA_87 | Lattice | 5 | 7656 B | 184.85 KB | 233 | 8% | 66.22 MB |
| P-521 | ECC | 5* | 801 B | 21.03 KB | 2230 | 72% | 6.93 MB |
| SLH_DSA_256S | Hashes | 5 | 29965 B | 717.95 KB | 60 | 2% | 259.17 MB |
| SQISIGN_L5 | Isogeny | 5 | 1107 B | 28.35 KB | 1613 | 52% | 9.58 MB |

## Without Group Signing, Without PK

| Scheme | Primitive | NIST Level | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS % | Block Size for Current TPS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ed25519 | ECC | 1* | 578 B | 15.71 KB | 3089 | 100% | 5.00 MB |
| FALCON-512 | Lattice | 1 | 1187 B | 30.26 KB | 1504 | 49% | 10.27 MB |
| MAYO_1 | Multivariate | 1 | 978 B | 25.27 KB | 1825 | 59% | 8.46 MB |
| MAYO_2 | Multivariate | 1 | 713 B | 18.93 KB | 2504 | 81% | 6.17 MB |
| SLH_DSA_128S | Hashes | 1 | 8273 B | 199.59 KB | 216 | 7% | 71.55 MB |
| SQISIGN_L1 | Isogeny | 1 | 727 B | 19.26 KB | 2457 | 80% | 6.29 MB |
| ML_DSA_44 | Lattice | 2 | 2916 B | 71.57 KB | 612 | 20% | 25.22 MB |
| ML_DSA_65 | Lattice | 3 | 3792 B | 92.50 KB | 471 | 15% | 32.80 MB |
| P-384 | ECC | 3* | 624 B | 16.81 KB | 2860 | 93% | 5.40 MB |
| SLH_DSA_192S | Hashes | 3 | 16520 B | 396.66 KB | 108 | 3% | 142.88 MB |
| SQISIGN_L3 | Isogeny | 3 | 832 B | 21.78 KB | 2145 | 69% | 7.20 MB |
| FALCON-1024 | Lattice | 5 | 1792 B | 44.72 KB | 996 | 32% | 15.50 MB |
| ML_DSA_87 | Lattice | 5 | 5091 B | 123.54 KB | 351 | 11% | 44.03 MB |
| P-521 | ECC | 5* | 660 B | 17.66 KB | 2706 | 88% | 5.71 MB |
| SLH_DSA_256S | Hashes | 5 | 29892 B | 716.20 KB | 60 | 2% | 258.54 MB |
| SQISIGN_L5 | Isogeny | 5 | 931 B | 24.13 KB | 1918 | 62% | 8.05 MB |

## With Group Signing, With PK

| Scheme | Primitive | NIST Level | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS % | Block Size for Current TPS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ed25519 | ECC | 1* | 565 B | 15.41 KB | 3157 | 102% | 4.89 MB |
| FALCON-512 | Lattice | 1 | 1790 B | 44.67 KB | 997 | 32% | 15.48 MB |
| MAYO_1 | Multivariate | 1 | 2040 B | 50.64 KB | 875 | 28% | 17.64 MB |
| MAYO_2 | Multivariate | 1 | 4627 B | 112.47 KB | 386 | 12% | 40.02 MB |
| SLH_DSA_128S | Hashes | 1 | 6867 B | 165.99 KB | 260 | 8% | 59.39 MB |
| SQISIGN_L1 | Isogeny | 1 | 761 B | 20.08 KB | 2346 | 76% | 6.58 MB |
| ML_DSA_44 | Lattice | 2 | 3531 B | 86.28 KB | 506 | 16% | 30.54 MB |
| ML_DSA_65 | Lattice | 3 | 4759 B | 115.61 KB | 375 | 12% | 41.16 MB |
| P-384 | ECC | 3* | 689 B | 18.35 KB | 2592 | 84% | 5.96 MB |
| SLH_DSA_192S | Hashes | 3 | 13598 B | 326.83 KB | 131 | 4% | 117.61 MB |
| SQISIGN_L3 | Isogeny | 3 | 884 B | 23.01 KB | 2020 | 65% | 7.64 MB |
| FALCON-1024 | Lattice | 5 | 3002 B | 73.64 KB | 595 | 19% | 25.97 MB |
| ML_DSA_87 | Lattice | 5 | 6331 B | 153.18 KB | 282 | 9% | 54.76 MB |
| P-521 | ECC | 5* | 746 B | 19.73 KB | 2392 | 77% | 6.46 MB |
| SLH_DSA_256S | Hashes | 5 | 24503 B | 587.43 KB | 73 | 2% | 211.93 MB |
| SQISIGN_L5 | Isogeny | 5 | 996 B | 25.70 KB | 1792 | 58% | 8.62 MB |

## With Group Signing, Without PK

| Scheme | Primitive | NIST Level | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS % | Block Size for Current TPS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ed25519 | ECC | 1* | 565 B | 15.40 KB | 3159 | 102% | 4.89 MB |
| FALCON-512 | Lattice | 1 | 1061 B | 27.25 KB | 1682 | 54% | 9.18 MB |
| MAYO_1 | Multivariate | 1 | 891 B | 23.18 KB | 2004 | 65% | 7.71 MB |
| MAYO_2 | Multivariate | 1 | 675 B | 18.02 KB | 2645 | 86% | 5.84 MB |
| SLH_DSA_128S | Hashes | 1 | 6833 B | 165.18 KB | 261 | 8% | 59.10 MB |
| SQISIGN_L1 | Isogeny | 1 | 686 B | 18.29 KB | 2602 | 84% | 5.94 MB |
| ML_DSA_44 | Lattice | 2 | 2469 B | 60.90 KB | 723 | 23% | 21.36 MB |
| ML_DSA_65 | Lattice | 3 | 3183 B | 77.96 KB | 561 | 18% | 27.53 MB |
| P-384 | ECC | 3* | 603 B | 16.30 KB | 2962 | 96% | 5.21 MB |
| SLH_DSA_192S | Hashes | 3 | 13551 B | 325.72 KB | 132 | 4% | 117.20 MB |
| SQISIGN_L3 | Isogeny | 3 | 772 B | 20.35 KB | 2312 | 75% | 6.68 MB |
| FALCON-1024 | Lattice | 5 | 1554 B | 39.03 KB | 1149 | 37% | 13.44 MB |
| ML_DSA_87 | Lattice | 5 | 4241 B | 103.24 KB | 421 | 14% | 36.68 MB |
| P-521 | ECC | 5* | 632 B | 16.99 KB | 2826 | 92% | 5.46 MB |
| SLH_DSA_256S | Hashes | 5 | 24444 B | 586.01 KB | 73 | 2% | 211.41 MB |
| SQISIGN_L5 | Isogeny | 5 | 852 B | 22.26 KB | 2094 | 68% | 7.37 MB |

\* Ed25519, P-384, and P-521 offer classical security at the indicated NIST level but are not quantum-resistant.
