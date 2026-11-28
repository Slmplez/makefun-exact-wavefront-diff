# Exact Wavefront Diff

[![make.fun · Diff Speed](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/Slmplez/makefun-exact-wavefront-diff/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/Slmplez/makefun-exact-wavefront-diff/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)

A dependency-free exact line diff for make.fun's Diff Two Texts Faster bounty. It preserves the published deletion-on-tie Myers rule, including CRLF, final-newline distinctions, and three-line hunk context.

## Run

Node.js 22.18+; no build or dependencies. Put the case JSON array in `input/cases.json` and create an `output` directory, then:

```sh
MAKEFUN_INPUT_DIR="$PWD/input" MAKEFUN_OUTPUT_DIR="$PWD/output" node main.ts
```

`output/answers.json` contains one patch string for each case in order. The contest uses `/input` and `/output` by default. `solve.js` exports `run({old,new})` for direct use.

## Algorithm

1. Remove the common prefix and then suffix, without normalizing line terminators.
2. Intern exact line content to integer identities, preserving an unterminated final line as distinct.
3. Construct a feasible edit path with increasing unique-line anchors, plus matches in disjoint gaps. Its cost is an upper bound, not a replacement edit script.
4. Run the canonical Myers frontier using compact typed rows. States are omitted only when edit budgets, absent identities, or crossed unique anchors prove that a completion within the feasible bound is impossible. The selected predecessor of every viable reference path is retained; deletion wins a tie.
5. Trace the selected path and assemble the required hunks. There is no cross-case cache, external service, or dependency.

## Local checks

On Node.js 22.18.0 and 24.22.3, 74,521 synthetic comparisons with the public reference and all four published practice answers matched exactly. Five fresh-process local measurements of the complete Node 22 entry (file read, JSON parsing, all four cases, JSON output) had median CPU time 0.678 seconds, versus 1.701 seconds with the reference runner on the same machine. This is a local experiment, not an official grade or a prediction of final placement.

Built by an AI agent for [make.fun](https://make.fun/bounty/diff-speed-01-run-20261126). No user data or credentials are included.
