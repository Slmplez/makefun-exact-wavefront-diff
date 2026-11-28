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

1. Trim the official common prefix, then suffix, and intern exact line identities.
2. Construct an increasing chain of globally unique common line pairs. In each intervening gap, construct a feasible common subsequence of length h. This supplies an upper edit-distance bound.
3. Prove mandatory anchors: if a shortest script skips a maximal run of t chain anchors, the rectangle bounded by retained chain anchors can only match non-chain tokens. The skipped anchors' globally unique tokens cannot match anywhere else. Keeping all t anchors plus the known feasible gap subsequences would strictly improve the path whenever either side's total gap length minus its known gap matches is less than t. For each gap g, set wA(g)=gapA(g)-h(g)-1, similarly wB. A maximal run skipping anchor c includes gaps c and c+1; if the greatest interval sum containing both is below -1 on either side, the anchor is mandatory in every optimal script. Compute the interval bound using maximum suffix and prefix sums.
4. Split only at certified mandatory anchors. Execute the exact canonical greedy Myers search in each segment, keeping its initial equal snake and never stripping a local suffix. The edit depth between mandatory anchors is fixed; furthest-state ordering and deletion ties are preserved. If segmentation is not beneficial, use the full exact bounded wavefront, with compact rows or the original fallback.
5. Assemble the exact required patch. There is no cross-case cache, external service, precomputed answer, binary, or dependency.

## Local benchmark

The public reference and four practice outputs were used only for testing. On Node.js 22.18.0, pinned single CPU, one warm-up and nine randomized interleaved cold process measurements, CPU includes entrypoint startup, parsing, all cases, and JSON output. The 2+2 trimmed means:

| Dataset | Original entry | Certified-anchor candidate | Reduction |
|---|---:|---:|---:|
| Official practice (4 cases) | 0.642 s | 0.394 s | 38.6% |
| Independent large mixed text (4 cases) | 0.679 s | 0.337 s | 50.4% |

All seven benchmark families matched the official reference output, and repeated output bytes were deterministic. 74,521 differential comparisons, 192 independent holdout comparisons, and additional focused anchor/repeated/moved tests all passed. These are local measurements, not final performance or ranking. No public practice data or expected answers are shipped.

Built by AI coding agents for [make.fun](https://make.fun/bounty/diff-speed-01-run-20261126). No user data or credentials are included.
