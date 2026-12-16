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
| Ed25519 | ECC | 1* | 578 B | 15.02 KB | 3088 | 100% | 5.00 MB |
| FALCON-512 | Lattice | 1 | 2056 B | 50.33 KB | 868 | 28% | 17.78 MB |
| MAYO_1 | Multivariate | 1 | 2363 B | 57.67 KB | 756 | 24% | 20.43 MB |
| MAYO_2 | Multivariate | 1 | 5543 B | 133.67 KB | 322 | 10% | 47.94 MB |
| SLH_DSA_128S | Hashes | 1 | 8289 B | 199.28 KB | 215 | 7% | 71.68 MB |
| SQISIGN_L1 | Isogeny | 1 | 794 B | 20.17 KB | 2249 | 73% | 6.86 MB |
| ML_DSA_44 | Lattice | 2 | 4194 B | 101.43 KB | 426 | 14% | 36.27 MB |
| ML_DSA_65 | Lattice | 3 | 5701 B | 137.45 KB | 313 | 10% | 49.30 MB |
| P-384 | ECC | 3* | 705 B | 18.05 KB | 2532 | 82% | 6.10 MB |
| SLH_DSA_192S | Hashes | 3 | 16552 B | 396.73 KB | 108 | 3% | 143.13 MB |
| SQISIGN_L3 | Isogeny | 3 | 944 B | 23.75 KB | 1892 | 61% | 8.16 MB |
| FALCON-1024 | Lattice | 5 | 3545 B | 85.92 KB | 504 | 16% | 30.66 MB |
| ML_DSA_87 | Lattice | 5 | 7632 B | 183.58 KB | 234 | 8% | 66.00 MB |
| P-521 | ECC | 5* | 776 B | 19.75 KB | 2301 | 74% | 6.71 MB |
| SLH_DSA_256S | Hashes | 5 | 29940 B | 716.65 KB | 60 | 2% | 258.90 MB |
| SQISIGN_L5 | Isogeny | 5 | 1082 B | 27.05 KB | 1651 | 53% | 9.35 MB |

## Without Group Signing, Without PK

| Scheme | Primitive | NIST Level | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS % | Block Size for Current TPS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ed25519 | ECC | 1* | 578 B | 15.02 KB | 3088 | 100% | 5.00 MB |
| FALCON-512 | Lattice | 1 | 1171 B | 29.20 KB | 1524 | 49% | 10.13 MB |
| MAYO_1 | Multivariate | 1 | 962 B | 24.20 KB | 1855 | 60% | 8.32 MB |
| MAYO_2 | Multivariate | 1 | 698 B | 17.89 KB | 2557 | 83% | 6.04 MB |
| SLH_DSA_128S | Hashes | 1 | 8258 B | 198.53 KB | 216 | 7% | 71.41 MB |
| SQISIGN_L1 | Isogeny | 1 | 712 B | 18.22 KB | 2507 | 81% | 6.16 MB |
| ML_DSA_44 | Lattice | 2 | 2900 B | 70.51 KB | 616 | 20% | 25.08 MB |
| ML_DSA_65 | Lattice | 3 | 3776 B | 91.44 KB | 473 | 15% | 32.66 MB |
| P-384 | ECC | 3* | 610 B | 15.77 KB | 2929 | 95% | 5.27 MB |
| SLH_DSA_192S | Hashes | 3 | 16505 B | 395.60 KB | 108 | 4% | 142.72 MB |
| SQISIGN_L3 | Isogeny | 3 | 817 B | 20.72 KB | 2186 | 71% | 7.06 MB |
| FALCON-1024 | Lattice | 5 | 1777 B | 43.66 KB | 1005 | 33% | 15.36 MB |
| ML_DSA_87 | Lattice | 5 | 5075 B | 122.48 KB | 352 | 11% | 43.89 MB |
| P-521 | ECC | 5* | 645 B | 16.62 KB | 2767 | 90% | 5.58 MB |
| SLH_DSA_256S | Hashes | 5 | 29877 B | 715.14 KB | 60 | 2% | 258.36 MB |
| SQISIGN_L5 | Isogeny | 5 | 915 B | 23.07 KB | 1951 | 63% | 7.91 MB |

## With Group Signing, With PK

| Scheme | Primitive | NIST Level | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS % | Block Size for Current TPS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ed25519 | ECC | 1* | 566 B | 14.74 KB | 3152 | 102% | 4.90 MB |
| FALCON-512 | Lattice | 1 | 1770 B | 43.50 KB | 1009 | 33% | 15.31 MB |
| MAYO_1 | Multivariate | 1 | 2020 B | 49.47 KB | 884 | 29% | 17.47 MB |
| MAYO_2 | Multivariate | 1 | 4609 B | 111.35 KB | 387 | 13% | 39.86 MB |
| SLH_DSA_128S | Hashes | 1 | 6847 B | 164.83 KB | 261 | 8% | 59.21 MB |
| SQISIGN_L1 | Isogeny | 1 | 742 B | 18.94 KB | 2406 | 78% | 6.42 MB |
| ML_DSA_44 | Lattice | 2 | 3511 B | 85.11 KB | 508 | 16% | 30.36 MB |
| ML_DSA_65 | Lattice | 3 | 4739 B | 114.45 KB | 377 | 12% | 40.98 MB |
| P-384 | ECC | 3* | 670 B | 17.21 KB | 2666 | 86% | 5.79 MB |
| SLH_DSA_192S | Hashes | 3 | 13578 B | 325.67 KB | 131 | 4% | 117.42 MB |
| SQISIGN_L3 | Isogeny | 3 | 864 B | 21.85 KB | 2066 | 67% | 7.47 MB |
| FALCON-1024 | Lattice | 5 | 2982 B | 72.47 KB | 599 | 19% | 25.79 MB |
| ML_DSA_87 | Lattice | 5 | 6311 B | 152.02 KB | 283 | 9% | 54.58 MB |
| P-521 | ECC | 5* | 728 B | 18.59 KB | 2454 | 79% | 6.29 MB |
| SLH_DSA_256S | Hashes | 5 | 24484 B | 586.26 KB | 73 | 2% | 211.72 MB |
| SQISIGN_L5 | Isogeny | 5 | 976 B | 24.54 KB | 1828 | 59% | 8.44 MB |

## With Group Signing, Without PK

| Scheme | Primitive | NIST Level | Avg Txn Size | Avg Block Size | Avg Max TPS | TPS % | Block Size for Current TPS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ed25519 | ECC | 1* | 566 B | 14.74 KB | 3152 | 102% | 4.90 MB |
| FALCON-512 | Lattice | 1 | 1050 B | 26.29 KB | 1701 | 55% | 9.08 MB |
| MAYO_1 | Multivariate | 1 | 879 B | 22.22 KB | 2030 | 66% | 7.61 MB |
| MAYO_2 | Multivariate | 1 | 664 B | 17.08 KB | 2688 | 87% | 5.75 MB |
| SLH_DSA_128S | Hashes | 1 | 6822 B | 164.22 KB | 262 | 8% | 58.99 MB |
| SQISIGN_L1 | Isogeny | 1 | 676 B | 17.35 KB | 2643 | 86% | 5.84 MB |
| ML_DSA_44 | Lattice | 2 | 2458 B | 59.94 KB | 726 | 24% | 21.25 MB |
| ML_DSA_65 | Lattice | 3 | 3171 B | 76.99 KB | 563 | 18% | 27.43 MB |
| P-384 | ECC | 3* | 592 B | 15.35 KB | 3016 | 98% | 5.12 MB |
| SLH_DSA_192S | Hashes | 3 | 13540 B | 324.75 KB | 132 | 4% | 117.08 MB |
| SQISIGN_L3 | Isogeny | 3 | 761 B | 19.38 KB | 2347 | 76% | 6.58 MB |
| FALCON-1024 | Lattice | 5 | 1543 B | 38.07 KB | 1157 | 37% | 13.34 MB |
| ML_DSA_87 | Lattice | 5 | 4230 B | 102.28 KB | 422 | 14% | 36.58 MB |
| P-521 | ECC | 5* | 621 B | 16.04 KB | 2875 | 93% | 5.37 MB |
| SLH_DSA_256S | Hashes | 5 | 24432 B | 585.04 KB | 73 | 2% | 211.28 MB |
| SQISIGN_L5 | Isogeny | 5 | 841 B | 21.30 KB | 2123 | 69% | 7.27 MB |

\* Ed25519, P-384, and P-521 offer classical security at the indicated NIST level but are not quantum-resistant.
