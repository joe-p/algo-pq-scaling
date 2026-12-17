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
| Ed25519 | ECC | 1* | 578 B | 15.70 KB | 3090 | 100% | 5.00 MB |
| FALCON-512 | Lattice | 1 | 2082 B | 51.65 KB | 857 | 28% | 18.01 MB |
| MAYO_1 | Multivariate | 1 | 2389 B | 58.98 KB | 747 | 24% | 20.67 MB |
| MAYO_2 | Multivariate | 1 | 5569 B | 134.96 KB | 321 | 10% | 48.18 MB |
| SLH_DSA_128S | Hashes | 1 | 8314 B | 200.57 KB | 215 | 7% | 71.93 MB |
| SQISIGN_L1 | Isogeny | 1 | 818 B | 21.44 KB | 2183 | 71% | 7.08 MB |
| ML_DSA_44 | Lattice | 2 | 4220 B | 102.74 KB | 423 | 14% | 36.51 MB |
| ML_DSA_65 | Lattice | 3 | 5728 B | 138.76 KB | 312 | 10% | 49.55 MB |
| P-384 | ECC | 3* | 729 B | 19.32 KB | 2448 | 79% | 6.31 MB |
| SLH_DSA_192S | Hashes | 3 | 16577 B | 398.02 KB | 108 | 3% | 143.41 MB |
| SQISIGN_L3 | Isogeny | 3 | 969 B | 25.04 KB | 1843 | 60% | 8.38 MB |
| FALCON-1024 | Lattice | 5 | 3571 B | 87.23 KB | 500 | 16% | 30.90 MB |
| ML_DSA_87 | Lattice | 5 | 7658 B | 184.89 KB | 233 | 8% | 66.25 MB |
| P-521 | ECC | 5* | 800 B | 21.02 KB | 2231 | 72% | 6.92 MB |
| SLH_DSA_256S | Hashes | 5 | 29965 B | 717.94 KB | 60 | 2% | 259.24 MB |
| SQISIGN_L5 | Isogeny | 5 | 1107 B | 28.34 KB | 1613 | 52% | 9.58 MB |

## Without Group Signing, Without PK

| Scheme | Primitive | NIST Level | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS % | Block Size for Current TPS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ed25519 | ECC | 1* | 578 B | 15.70 KB | 3090 | 100% | 5.00 MB |
| FALCON-512 | Lattice | 1 | 1187 B | 30.25 KB | 1504 | 49% | 10.27 MB |
| MAYO_1 | Multivariate | 1 | 978 B | 25.26 KB | 1826 | 59% | 8.46 MB |
| MAYO_2 | Multivariate | 1 | 713 B | 18.93 KB | 2505 | 81% | 6.17 MB |
| SLH_DSA_128S | Hashes | 1 | 8273 B | 199.59 KB | 216 | 7% | 71.57 MB |
| SQISIGN_L1 | Isogeny | 1 | 727 B | 19.26 KB | 2457 | 80% | 6.29 MB |
| ML_DSA_44 | Lattice | 2 | 2915 B | 71.56 KB | 612 | 20% | 25.22 MB |
| ML_DSA_65 | Lattice | 3 | 3792 B | 92.50 KB | 471 | 15% | 32.80 MB |
| P-384 | ECC | 3* | 624 B | 16.81 KB | 2861 | 93% | 5.40 MB |
| SLH_DSA_192S | Hashes | 3 | 16520 B | 396.66 KB | 108 | 3% | 142.92 MB |
| SQISIGN_L3 | Isogeny | 3 | 832 B | 21.78 KB | 2146 | 69% | 7.20 MB |
| FALCON-1024 | Lattice | 5 | 1792 B | 44.71 KB | 996 | 32% | 15.50 MB |
| ML_DSA_87 | Lattice | 5 | 5091 B | 123.54 KB | 351 | 11% | 44.04 MB |
| P-521 | ECC | 5* | 660 B | 17.65 KB | 2707 | 88% | 5.71 MB |
| SLH_DSA_256S | Hashes | 5 | 29892 B | 716.20 KB | 60 | 2% | 258.61 MB |
| SQISIGN_L5 | Isogeny | 5 | 931 B | 24.13 KB | 1919 | 62% | 8.05 MB |

## With Group Signing, With PK

| Scheme | Primitive | NIST Level | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS % | Block Size for Current TPS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ed25519 | ECC | 1* | 565 B | 15.40 KB | 3160 | 102% | 4.89 MB |
| FALCON-512 | Lattice | 1 | 1790 B | 44.67 KB | 997 | 32% | 15.49 MB |
| MAYO_1 | Multivariate | 1 | 2040 B | 50.64 KB | 875 | 28% | 17.65 MB |
| MAYO_2 | Multivariate | 1 | 4629 B | 112.50 KB | 386 | 12% | 40.04 MB |
| SLH_DSA_128S | Hashes | 1 | 6867 B | 165.98 KB | 260 | 8% | 59.41 MB |
| SQISIGN_L1 | Isogeny | 1 | 760 B | 20.07 KB | 2348 | 76% | 6.58 MB |
| ML_DSA_44 | Lattice | 2 | 3531 B | 86.28 KB | 506 | 16% | 30.55 MB |
| ML_DSA_65 | Lattice | 3 | 4759 B | 115.62 KB | 375 | 12% | 41.17 MB |
| P-384 | ECC | 3* | 688 B | 18.34 KB | 2594 | 84% | 5.96 MB |
| SLH_DSA_192S | Hashes | 3 | 13597 B | 326.82 KB | 131 | 4% | 117.64 MB |
| SQISIGN_L3 | Isogeny | 3 | 883 B | 23.00 KB | 2021 | 65% | 7.64 MB |
| FALCON-1024 | Lattice | 5 | 3003 B | 73.64 KB | 595 | 19% | 25.98 MB |
| ML_DSA_87 | Lattice | 5 | 6331 B | 153.19 KB | 282 | 9% | 54.78 MB |
| P-521 | ECC | 5* | 746 B | 19.72 KB | 2393 | 77% | 6.46 MB |
| SLH_DSA_256S | Hashes | 5 | 24503 B | 587.41 KB | 73 | 2% | 211.98 MB |
| SQISIGN_L5 | Isogeny | 5 | 996 B | 25.69 KB | 1793 | 58% | 8.62 MB |

## With Group Signing, Without PK

| Scheme | Primitive | NIST Level | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS % | Block Size for Current TPS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ed25519 | ECC | 1* | 565 B | 15.40 KB | 3160 | 102% | 4.89 MB |
| FALCON-512 | Lattice | 1 | 1061 B | 27.25 KB | 1683 | 54% | 9.18 MB |
| MAYO_1 | Multivariate | 1 | 891 B | 23.18 KB | 2004 | 65% | 7.71 MB |
| MAYO_2 | Multivariate | 1 | 675 B | 18.02 KB | 2645 | 86% | 5.84 MB |
| SLH_DSA_128S | Hashes | 1 | 6833 B | 165.18 KB | 261 | 8% | 59.12 MB |
| SQISIGN_L1 | Isogeny | 1 | 686 B | 18.29 KB | 2602 | 84% | 5.94 MB |
| ML_DSA_44 | Lattice | 2 | 2469 B | 60.90 KB | 723 | 23% | 21.36 MB |
| ML_DSA_65 | Lattice | 3 | 3183 B | 77.95 KB | 561 | 18% | 27.54 MB |
| P-384 | ECC | 3* | 603 B | 16.29 KB | 2963 | 96% | 5.21 MB |
| SLH_DSA_192S | Hashes | 3 | 13551 B | 325.71 KB | 132 | 4% | 117.24 MB |
| SQISIGN_L3 | Isogeny | 3 | 772 B | 20.34 KB | 2313 | 75% | 6.68 MB |
| FALCON-1024 | Lattice | 5 | 1554 B | 39.03 KB | 1149 | 37% | 13.44 MB |
| ML_DSA_87 | Lattice | 5 | 4241 B | 103.24 KB | 421 | 14% | 36.69 MB |
| P-521 | ECC | 5* | 631 B | 16.99 KB | 2827 | 91% | 5.46 MB |
| SLH_DSA_256S | Hashes | 5 | 24444 B | 586.00 KB | 73 | 2% | 211.47 MB |
| SQISIGN_L5 | Isogeny | 5 | 852 B | 22.26 KB | 2095 | 68% | 7.37 MB |

\* Ed25519, P-384, and P-521 offer classical security at the indicated NIST level but are not quantum-resistant.
