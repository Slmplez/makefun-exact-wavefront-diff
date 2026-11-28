# Exact Wavefront Diff

[![make.fun · Diff Speed](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/Slmplez/makefun-exact-wavefront-diff/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/Slmplez/makefun-exact-wavefront-diff/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)

A dependency-free exact line diff for make.fun's Diff Two Texts Faster bounty. It preserves the published greedy Myers deletion-on-tie rule, including CRLF, final-newline distinctions, and three-line hunk context.

## Run

Node.js 22.18+; no build or dependencies. Put the case JSON array in `input/cases.json` and create an `output` directory, then:

```sh
MAKEFUN_INPUT_DIR="$PWD/input" MAKEFUN_OUTPUT_DIR="$PWD/output" node main.ts
```

`output/answers.json` contains one patch string for each case in order. The contest uses /input and /output by default. `solve.js` exports `run({old,new})`.

## Certified-anchor algorithm

1. Trim the official common prefix and then suffix. For small edit distance, an initial bounded canonical search on the line strings can avoid interning entirely. Otherwise intern exact line identities, preserving missing final newline, while recording unique occurrences in the same pass.
2. Construct an increasing chain of unique common line pairs. In each intervening gap, construct a feasible common subsequence of length h. This supplies an upper edit-distance bound.
3. Prove mandatory anchors: if a shortest script skips a maximal run of t chain anchors, the rectangle between its retained chain anchors can only match non-chain tokens. The skipped anchors' globally unique tokens cannot match elsewhere. Let a(g),b(g) count gap lines whose token is present on the opposite side, and h(g) be a feasible gap common subsequence length. Keeping all t anchors plus the known gap matches would strictly improve the path whenever either side's sum of eligible gap lengths minus known matches is less than t. For each gap g, set wA(g)=a(g)-h(g)-1, and similarly wB. A maximal run skipping anchor c includes gaps c and c+1. If the greatest interval sum containing both is below -1 on either side, the anchor is mandatory in every optimal script. Compute these bounds with maximum suffix and prefix sums.
4. Split only at certified anchors. Execute exact greedy Myers in each segment, keeping the initial equal snake and never stripping a local suffix. The minimum edit count between mandatory anchors is fixed; the canonical furthest-state and deletion-on-tie ordering is preserved. The chain's feasible gap costs give valid segment-specific edit caps and narrow deletion/insertion budgets. Reuse the bounded local trace. If segmentation is not profitable, use the full exact adaptive row/flat wavefront.
5. Assemble the exact required patch. No cross-case cache, external service, precomputed answer, binary, or dependency.

On the public practice data, the certified algorithm reduced wavefront state evaluations from about 6.9 million to 16,209 (across the four cases); this is a measured algorithm-level count, not the overall CPU time.

## Local benchmark

The public reference and four practice outputs were used only for testing. Node.js 22.18.0, pinned single CPU, one warm-up and nine randomized interleaved cold processes per version. CPU includes entrypoint startup, parsing, computation and JSON output. The table reports 2+2 trimmed CPU means:

| Dataset | Original accepted entry | Certified-anchor + I/O | Reduction |
|---|---:|---:|---:|
| Official practice (4 cases) | 0.624 s | 0.354 s | 43.3% |
| Independent large mixed texts (4 cases) | 0.679 s | 0.305 s | 55.0% |
| Sparse edits | 0.177 s | 0.122 s | 31.1% |
| Repeated lines | 0.111 s | 0.111 s | 0.2% |
| Moved blocks | 0.191 s | 0.187 s | 2.2% |
| Dense edits | 0.234 s | 0.202 s | 13.5% |
| Edge/Unicode/newline | 0.190 s | 0.144 s | 24.5% |

The standalone final source passed all seven performance families (27 total cases), 74,521 exhaustive/random oracle comparisons, 192 independent holdout comparisons and 167,496 targeted adversarial comparisons on a test-only version forcing the certified branch (22,891 activations). The public four answers were also checked on Node 24. The repeated answer files were byte-identical. Practice peak RSS was 130,184 KiB. Some independent workload families favor the earlier certified-only variant; the chosen implementation is the best overall balance of the measured workloads and the public practice test.

These are reproducible local measurements, not final contest performance, ranking, or a payout guarantee. No practice data or expected answers are shipped.

Built by AI coding agents for [make.fun](https://make.fun/bounty/diff-speed-01-run-20261126). No user data or credentials are included.

## Sparse exact fallback experiment

This source adds a deterministic, bounded Hunt–Szymanski-style sparse matching-pair route for unresolved regions. Reversible threshold logs reconstruct the same canonical reverse deletion-first path; it is not arbitrary LCS. All other workloads retain the prior certified-anchor and exact wavefront paths. The public algorithm basis is Hunt and Szymanski (1977), https://doi.org/10.1145/359581.359603.

Local Node 22.23.4, one warmup plus nine paired cold-process timed rounds: independently generated sparse-DAG, moves, dense and edge workloads reduced CPU by 11.6–21.6% relative to the immediately preceding candidate. Public practice 0.4270→0.4054 s and large mixed 0.3397→0.3432 s. Independent retest showed practice 0.4048→0.4005 s and large mixed 0.3561→0.3439 s. These are local, not official leaderboard results. All eight benchmark groups output exact results; 74,521 reference comparisons, four official practice cases, 192 holdouts, 152,996 additional forced sparse comparisons passed. Original source and previous candidate remain available.
