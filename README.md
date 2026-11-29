# Exact Wavefront Diff — API-consistent source-only WebAssembly experiment

[![make.fun · Diff Speed](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/Slmplez/makefun-exact-wavefront-diff/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/Slmplez/makefun-exact-wavefront-diff/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)

An exact line diff for make.fun's Diff Two Texts Faster bounty, preserving the published greedy Myers deletion-on-tie rule, CRLF and final-newline distinctions, and three-line hunk context.

**Eligibility note:** This candidate contains only JavaScript/TypeScript source. Transparent symbolic instruction generators construct standard WebAssembly modules during ordinary execution. No preassembled Wasm file, compiled addon, executable, external dependency, answer cache, practice data or expected outputs are included. No V8 or Node runtime flags are changed. Organizer confirmation that runtime-generated WebAssembly complies with the JS/TS source-only brief is still required; this is an experimental candidate, not an eligibility claim.

## Run

Node.js 22.18+ (benchmarked with 22.23.4), no build or installation. Place the case array in `input/cases.json` and create `output`:

```sh
MAKEFUN_INPUT_DIR="$PWD/input" MAKEFUN_OUTPUT_DIR="$PWD/output" node main.ts
```

Defaults are `/input` and `/output`. The ordinary file entry uses native JSON.parse, calls the same exported ES module `run({old,new})` exactly once for every case, and writes the array of returned patch strings with JSON.stringify. The solver's algorithm and output contract are identical regardless of whether it is called via main.ts or imported directly. No separate raw-file evaluation path exists.

## Algorithm

1. Work on exact decoded JavaScript strings. For sufficiently large inputs, a transparent source-generated Wasm module stores exact UTF-16 code units in bounded standard memory (including isolated surrogate units), finds LF-sensitive line offsets with semantic SIMD128, trims the required common prefix/suffix, interns full exact byte spans, and tracks unique occurrences. The pure JS preparation path handles unsupported or smaller inputs with the same line semantics. Hashes only filter; matching length and all bytes are verified before accepting an identity.
2. Try the bounded canonical shallow search. Otherwise build an increasing chain of globally unique common line pairs and feasible gap common subsequences, establishing an edit-distance upper bound.
3. A mandatory-anchor certificate proves each selected anchor lies on every shortest path, using maximum suffix/prefix sums of gap eligibility weights. Split only at those proven points; each segment uses the required greedy Myers furthest-old-coordinate recurrence and deletion-on-tie traceback. Local suffix trimming is not used.
4. For unresolved regions, select a bounded exact sparse Hunt–Szymanski threshold rollback (canonical reverse deletion-first, not arbitrary LCS) or adaptive full wavefront. The published algorithm basis is Hunt and Szymanski (1977), https://doi.org/10.1145/359581.359603.
5. Emit the exact patch string with required context, hunk merging, deletion/insert order, and missing-final-newline marker. On eligible cases the source-generated module emits exact UTF-16 code units using standard memory operations; the pure JS fallback has identical semantics. Per-case workspace may be reused but no answer or input-derived result is cached.

`wasm-intern.js` contains readable symbolic instruction templates, explicit standard instruction encoding and bounded UTF-16/line/output routines; `kernel.js` contains a symbolic numerical kernel and transparent assembler. Runtime modules have no host imports and no opaque preassembled code. JS uses only standard WebAssembly, Buffer, ordinary own-source imports and the main's normal file I/O.

Public design references (independent implementation): [WebAssembly instruction encoding](https://webassembly.github.io/spec/core/binary/instructions.html), [V8 SIMD JSON processing](https://v8.dev/blog/json-stringify).

Correctness is checked against the published reference and independent generated tests. Local cold benchmarks include real process startup, input, solve and output; these are not official ranking or eligibility evidence. No benchmark fixture is shipped.

Built by AI coding agents for [make.fun](https://make.fun/bounty/diff-speed-01-run-20261126). MIT license.

## Local validation (not a leaderboard result)

Actual Node.js 22.23.4 full cold entry process, pinned CPU, one warmup and nine paired randomized trials, 2+2 trimmed CPU means. Comparison is the published pure-JS stable implementation, using its existing runtime configuration; this source candidate makes no runtime flag changes.

| Workload | Pure JS stable | This API candidate |
|---|---:|---:|
| Public practice (4 cases) | 263.658ms | 172.326ms |
| Independent large mixed | 213.563ms | 126.382ms |
| Sparse | 93.236ms | 95.541ms |
| Repeats | 84.221ms | 89.567ms |
| Moves | 118.935ms | 122.539ms |
| Dense | 114.178ms | 120.149ms |
| Edge/Unicode | 85.765ms | 85.781ms |
| Sparse DAG | 136.373ms | 127.789ms |

All eight output hashes were deterministic and exact. In addition, the exported solver passed 74,521 independent reference comparisons and all four public expected outputs, 192 independent holdouts, and 320 large Unicode holdouts (all eligible for Wasm preparation). A separate test-only copy bypassing minimum input-size gates passed 167,496 comparisons, including 167,320 full emitter activations. Test-only instrumentation, source copies, benchmark fixtures and expected answers are not included here. Some groups regress modestly; no claim of universal speedup or official position/score.
