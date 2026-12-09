# Scenario / build / phase

Browser and version:
OS / CPU / GPU / driver (explicitly identify software rendering):
Viewport / zoom / DPR / quality:
Fixture and seed:
Warm-up and measured sample counts:
Exact command and artifact path:

| Metric                                 | First use | Warm p50 | Warm p95 | Target | Result |
| -------------------------------------- | --------- | -------- | -------- | ------ | ------ |
| Capture                                |           |          |          |        |        |
| Decode / texture upload                |           |          |          |        |        |
| Prepare / first frame                  |           |          |          |        |        |
| Added navigation delay                 |           |          |          |        |        |
| Animation frame time                   |           |          |          |        |        |
| Tracked GPU resources / cleanup cycles |           |          |          |        |        |

Distinguish CPU render submission from GPU completion, context creation from per-frame costs, and single observations from percentile benchmarks. Record any failed target and the resulting quality/feature decision. Use synthetic assets only.
