# Phase N — Name

Date:
Status: implementation / phase validation / complete

## Implementation checklist

- [ ] Mark completed implementation tasks in `docs/IMPLEMENTATION_PLAN.md`.
- [ ] Record features, affected modules, architecture decisions and scope changes.

## Consolidated phase validation

Run only when this phase's implementation is complete, not after individual tasks. Fix failures within this validation pass.

| Command / manual check        | Environment | Actual result / evidence |
| ----------------------------- | ----------- | ------------------------ |
| Frozen install                |             |                          |
| Format/lint/typecheck         |             |                          |
| Unit tests                    |             |                          |
| Production build/audits       |             |                          |
| Browser tests and manual gate |             |                          |

Distinguish actual Chrome APIs, explicit fault injection, mocks and manual checks still pending. Link synthetic-only evidence; never retain private page pixels.

## Performance and constraints

Name browser, hardware/driver, resolution/DPR, quality tier, first-use/warm status and sample count. Label targets as unmeasured until measured; single samples are not percentile benchmarks.

## Exit gate

Pass/fail, unresolved risks, explicitly deferred work and next permitted phase. A phase is complete only after its applicable exit gate passes.
