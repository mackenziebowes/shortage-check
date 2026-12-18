# UI Component Registry

Primitives in `src/components/ui` are built once and reused by sections and charts. Each folder exports `componentMeta` from its `index.ts` so agents and humans can pick the right primitive.

| Component | Tier | Use when | Avoid when |
| --- | --- | --- | --- |
| `Button` | atom | A user action or link needs a clear press target | Selecting one option from a small set, or plain prose links |
| `SegmentedToggle` | molecule | Switching between 2–3 mutually exclusive views | Choosing among 5+ values or navigating pages |
| `LiveStatus` | atom | Announcing chart, selector or copy results to assistive tech | Visible status messages that occupy layout |
| `CopyReceiptButton` | molecule | Copying the shareable receipt summary with success/failure feedback | Any action that is not copying the receipt |

Rules enforced by `scripts/check-architecture.ts`:

- every `src/components/ui/<Name>/` folder has an `index.ts` exporting `componentMeta`
- every file under `src/components/ui` is at most 5,000 bytes
- any other component file under `src/components` is at most 20,000 bytes
- `src/lib` (except `load-data.ts`) stays free of React, Astro, browser I/O and `fetch`
- no explicit `any` in `src/lib`
- no `console.log` in `src` outside tests
- no Python files, no npm/npx scripts, no `package-lock.json`
