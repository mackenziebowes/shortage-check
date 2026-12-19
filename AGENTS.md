# The Shortage Check — agent rules

A static data-journalism site on Canada’s labour market. Astro 7 + React 19 islands, Bun, Biome, Vitest, Stryker, Cloudflare Workers static assets.

## Toolchain rules

- **Bun only.** Use `bun install`, `bunx`, `bun run`. Never npm/npx. No `package-lock.json`; `bun.lock` is the only lockfile.
- **Biome** is the linter and formatter for TS/TSX/CSS/JSON; `astro check` covers `.astro` templates and TypeScript. `bun run lint` also runs `scripts/check-architecture.ts`.
- **Lints don’t ratchet.** Fix findings; do not disable rules or add blanket exemptions to unblock a change. `bun run lint` fails on warnings as well as errors. Targeted rule overrides (e.g. interactive SVG charts and custom radiogroups) are documented in `biome.json` and must stay narrow.
- **No Python.** The pipeline is Bun/TypeScript under `scripts/data/`; pure logic lives in `src/lib/data/`. Do not add `.py` files.
- **No Playwright.** Verify UI in Rotunda (`rotunda-as <name> agent ...`) / `seat`. Use localhost ports 8000–9000 (default dev/preview: 8080). Do not use `/tmp`; use repo `.cache/` or `~/.cache/`.
- **Stryker gate is 85%.** `bun run test:mutate` mutates the pure logic scope listed in `stryker.config.json`. `thresholds.break` must stay at 85. When adding logic, add focused tests; periodically refactor tests to reduce count (parameterized tables, shared fixtures) without lowering the mutation floor.
- **CI/deploy:** `.github/workflows/update.yml` refreshes data + PUMF weekly, verifies, builds and deploys the static `dist/` to Cloudflare Workers. Never edit `public/data/*.json` by hand.

## Architecture

- **`src/pages/index.astro`** composes sections. **`src/components/sections/`** holds page sections (Astro wrappers + React islands). **`src/components/charts/`** holds chart islands. **`src/components/layout/`** holds header/footer.
- **`src/components/ui/`** holds reusable primitives, folder-per-component with `index.ts` exporting `componentMeta`. Read `src/components/ui/registry.md` before adding or changing one. Primitives are capped at 5,000 bytes; all component files at 20,000 bytes.
  - Interactive controls use `@ui-sdk/react` (Button, SegmentedControl) wrapped by local primitives.
  - Non-interactive markup uses small Astro components.
  - Every primitive has variants/sizes in typed maps and no ad-hoc styling that bypasses the editorial tokens.
- **`src/content/`** holds editorial metadata/copy constants (rate definitions, sector labels); keep them out of `src/lib/` so mutation testing measures logic.
- **`src/lib/`** is pure domain logic: formatting, rate math, chart geometry, view models (`site.ts` + `site/*`, `questions.ts`, `explorers.ts`), receipt text, and `src/lib/data/` parsing/validation. `src/lib/data/schemas.ts` is the canonical Zod contract and type source for both datasets; `src/lib/types.ts` re-exports its inferred types for the UI, and `src/lib/load-data.ts` validates at the build boundary with those schemas. No React/Astro imports, browser I/O, network or `any`; `src/lib/load-data.ts` is the only server-only adapter.
- **State** in islands is explicit (`RateMode`, `RateCode`, scope keys); use discriminated unions and typed records rather than boolean flags.
- **Copy** lives in section components/content modules; do not scatter duplicate labels. Headlines use Fraunces, body Instrument Sans, data labels IBM Plex Mono, paper/ink/red palette.
- **SSR first:** sections and charts render meaningful HTML at build time; islands hydrate for interaction. Keep fallback/no-JS content and accessible live status regions. Motion must respect `prefers-reduced-motion`.

## Commands

```bash
bun run dev          # http://127.0.0.1:8080
bun run build        # astro check + astro build -> dist/
bun run preview      # serve dist/ on 8080
bun run lint         # Biome + architecture checks
bun run test         # Vitest
bun run test:mutate  # Stryker, break threshold 85
bun run data:refresh # StatCan + Borealis PUMF -> public/data/*.json
bun run data:verify  # independent source/JSON checks (184 checks)
bun run gate         # lint + build + test + mutate + data verify
bun run deploy       # wrangler deploy (Cloudflare Workers static assets)
```

## Data notes

See README.md for the full formulas and caveats. Key ones: table 14-10-0471-01 is a 3-month moving average, unadjusted; PUMF R5 categories (≤10 / >10 / non-immigrant) are not 0471 categories (≤5 / >5–10 / >10 / born in Canada); PUMF R5 subgroup increments rest on tiny discouraged-searcher cells and are indicative only; the “first-job filter” pattern is cross-sectional, not causal.
