# Real issue benchmark, December 17, 2026

RepoPilot resolved 8 of 20 attempts across 6 distinct issues. Both models solved sqlparse #745 and xmltodict #422. A resolution requires that the relevant test failed before the patch and the suite passed afterward. All 20 baselines reproduced the relevant failure.

| Model | October 30 | December 17 | Plans accepted | Runs with patches | Median time | Estimated cost per attempt |
|---|---:|---:|---:|---:|---:|---:|
| DeepSeek V4 Flash | 0/10 | 6/10 | 9 | 7 | 100.8 s | $0.01656 |
| MiMo V2.6 Flash | 0/10 | 2/10 | 3 | 2 | 325.0 s | $0.00691 |

| Issue | DeepSeek | MiMo |
|---|---|---|
| sqlparse #826 | Repair token limit | Investigation timeout |
| sqlparse #809 | Invalid calls | Investigation timeout |
| sqlparse #812 | Passed | Investigation timeout |
| sqlparse #784 | Passed | Model request timeout |
| sqlparse #601 | Passed | Model request timeout |
| sqlparse #332 | Token limit | Investigation timeout |
| sqlparse #745 | Passed | Passed |
| sqlparse #740 | Investigation step limit | Investigation timeout |
| xmltodict #401 | Passed | Run timeout |
| xmltodict #422 | Passed | Passed |

## What changed

The old reader cut off before `group_order` in sqlparse #745. Both models reached that function, added `@recurse(sql.Identifier)` and added a regression test. Both also replaced a hard-coded namespace prefix in xmltodict #422. I reviewed all eight passing diffs. None removed or weakened the supplied tests.

The rerun combined line ranges, filename search, duplicate result suppression, budget reminders and prompt changes. It cannot isolate the effect of any single change. The model provider and its latency may also have changed since October. These ten issues are a small sample and passing tests do not guarantee a complete fix.

All eight MiMo failures involved timeouts. The runner checks elapsed time between calls, so a request and its retries can carry a run past 300 seconds. The next investigation should measure retry time separately and enforce the remaining deadline during calls. DeepSeek exhausted the full token budget twice, so patch and repair context deserve attention before raising limits.

## Reproduction and evidence

[October results](../evals/results/20261030-real-issues/comparison.md) · [December results](../evals/results/20261217-real-issues/comparison.md) · [Run metadata](../evals/results/20261217-real-issues/meta.json) · [Per-run evidence](../evals/results/20261217-real-issues/)

Both runs used identical model IDs, pinned issues, test patches and budgets. The SHA-256 of `evals/real_issues.jsonl` was `428bf4aa2316ae608743367de8850880d19f1564407b7d385cc83849070a6d7b`. Investigation allowed 12 calls and 80,000 tokens within 24 calls, 150,000 tokens and two repairs for the full run. The benchmark started before a final binary-header check and budget prompt refactor in commit `8eadaa4`. No limits changed.

The estimated total was $0.2347 using the original comparison rates of $0.14 per million input tokens and $0.28 per million output tokens. This estimate uses reported usage and may exclude timed-out requests. DeepSeek pricing was supplied only to the evaluation process. The configured default remains MiMo.

With Docker, the sandbox image, GMI credentials and model prices configured, run from the repository root and use a fresh output directory.

```sh
.venv/bin/repopilot eval --models deepseek-ai/DeepSeek-V4-Flash,XiaomiMiMo/MiMo-V2.6-Flash \
  --issues evals/real_issues.jsonl --max-runs 20 --out evals/results/real-issues-repeat
```
