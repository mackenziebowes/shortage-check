# The Shortage Check

**Canada’s labour market, without the press release.**

A static data-journalism site that tests national “labour shortage” claims against Statistics Canada’s public numbers. The headline: in September 2026 there were **2.79 unemployed people for every open job** in Canada — and the ratio has not been below 1.0 once since the Job Vacancy and Wage Survey began in April 2015.

Live site: <https://shortage-check.mackenziebowes.com/>

## What is on the page

- **The ladder** — R1 to R8 explained in plain language. It corrects a common mix-up: Statistics Canada’s *Classification of Supplementary Unemployment Rates* has eight measures, **R1–R8; there is no R9**. R1 is long-term unemployment, R4 is the official headline, and R8 is the broadest measure.
- **The ratio test** — a 2015–2026 chart of unemployed people per open job, with the 1.0 “aggregate shortage line” drawn in. The ratio has never crossed it nationally.
- **Coast to coast** — every province ranked by its own ratio, with R4, R8, vacancy rate, and a 2015–2026 sparkline.
- **The long view** — R8 vs. R4 vs. R1 since 1998, on 12-month averages.
- **Some industries are tighter than others** — the honest caveat: vacancy rates by industry, including where pressure is real.
- **Who is actually being left out?** — immigrant unemployment by years since landing; R5 by immigrant status from the LFS public-use microdata file (derived, indicative); why R5 barely moves while R8 is the broad measure; age and gender context; and six short answers with caveats.
- **The pocket test** — four questions to ask before accepting a shortage claim.
- **The receipts** — sources, formulas, limitations, and downloadable datasets.

## Stack

- **Astro 7** static output + **React 19 islands** using local primitives built on `@ui-sdk/react`.
- **Bun** for installs, scripts and the data pipeline; `bun.lock` is the only lockfile.
- **Biome** for TS/TSX/CSS/JSON linting and formatting; `astro check` for `.astro` templates and TypeScript; `scripts/check-architecture.ts` for project rules. `bun run lint` runs with `--error-on-warnings`.
- **Vitest** unit tests and **Stryker** mutation testing with an enforced **85% break threshold**.
- **Cloudflare Workers static assets** via `wrangler.jsonc` → `bun run deploy`.
- Browser verification uses Rotunda / `seat`, not Playwright.

## Run it locally

```bash
bun install
bun run dev        # http://127.0.0.1:8080
# or build + preview the exact production output:
bun run build
bun run preview    # http://127.0.0.1:8080
```

`bun run gate` runs lint + build + tests + Stryker + data verification. `scripts/serve.sh` is a convenience wrapper around `bun run preview`.

## Refresh the data

```bash
bun scripts/data/fetch.ts              # or: bun run data:refresh
bun scripts/data/fetch.ts --use-cache  # reuses .cache/data/statcan zips and .cache/data/borealis files
bun scripts/data/verify.ts             # or: bun run data:verify
```

The Bun/TypeScript pipeline writes compact, validated JSON files:

- `public/data/labour.json` — original R1–R8, Labour Force Survey, job vacancy and industry series.
- `public/data/questions.json` — immigrant-by-years-since-landing table, derived PUMF R5 by immigrant status, NILF/discouraged/involuntary part-time counts, age and gender context.

It fails loudly if a source table changes shape or stops publishing. **PUMF/Borealis outage policy:** discovering and downloading the monthly LFS PUMF from Borealis is best-effort. If Borealis or the PUMF download/parse fails, `scripts/data/fetch.ts` logs a warning and carries forward the last good PUMF-derived fields (`pumf_r5`, `why_r5_moves`) from the existing `questions.json`, while still refreshing the StatCan-derived fields. If no previous PUMF data exists, those fields are omitted and the derived R5 block is left out of the build rather than showing stale numbers. StatCan CSV tables are always fetched fresh (or reused with `--use-cache`).

### Automated tracking and deploy

`.github/workflows/update.yml` runs every **Friday at 13:17 UTC** (after the usual 08:30 ET Labour Force Survey release), and can also be triggered manually:

1. downloads the StatCan tables and discovers/downloads the latest English LFS PUMF on Borealis;
2. rebuilds `public/data/labour.json` and `public/data/questions.json` and validates them;
3. runs `scripts/data/verify.ts` (`bun run data:verify`) to recheck totals and source values against the downloaded files;
4. runs lint, tests and the Astro production build;
5. commits the refreshed JSON only if source data changed (the `meta.generated_at` timestamp is preserved when nothing else moved, so unchanged weeks create no commit);
6. deploys `dist/` to Cloudflare Workers with `wrangler deploy` (requires a `CLOUDFLARE_API_TOKEN` repository secret; the account ID and custom domain live in `wrangler.jsonc`).

The browser never scrapes StatCan or Borealis directly: Astro reads the committed JSON at build time and renders the page and charts into HTML. Local/manual deploy: `bun run build && bun run deploy` (uses the local Wrangler OAuth session).

Preview URL: <https://shortage-check.mackenziebowes.com/>. The set `SITE_URL` env var overrides Astro's canonical/OG base URL (defaults to that custom-domain URL).

## Sources

| Series | Source | Notes |
| --- | --- | --- |
| Supplementary unemployment rates R1–R8 | [14-10-0077-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410007701) | Monthly, unadjusted; total gender, 15+, Canada and provinces; also age-group R1/R4/R8 for the age context |
| Labour force characteristics | [14-10-0287-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410028701) | Monthly, seasonally adjusted; unemployment level/rate; Women+/Men+ 25–54; 55–64 comparison |
| Job vacancies, payroll employees, job vacancy rate by province | [14-10-0432-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410043201) | Monthly, seasonally adjusted |
| Job vacancies by industry | [14-10-0442-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410044201) | Quarterly, unadjusted; top-level NAICS sectors, Canada |
| Immigrant labour force characteristics by years since landing | [14-10-0471-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410047101) | Monthly, three-month moving average ending the reference month, unadjusted; Canada excluding territories, total gender; 25–54 primary, 15+ for age-composition context |
| LFS public-use microdata file (PUMF) | Borealis, latest monthly English release (e.g. [doi:10.5683/SP4/FMPFXN](https://doi.org/10.5683/SP4/FMPFXN) for November 2026) | Discovered via the Borealis search API; `.tab` file downloaded to `.cache/borealis/`; weighted with `FINALWT`; used only for derived R5 by immigrant status and NILF/discouraged/involuntary part-time counts |

Definitions of R1–R8 follow Statistics Canada’s [Classification of supplementary unemployment rate](https://www23.statcan.gc.ca/imdb/p3VD.pl?Function=getVD&TVD=1255447&CVD=1255447&CLV=0&MLV=1&D=1). StatCan data are used under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada).

## Definitions used on the page

- **Unemployed people per open job** = seasonally adjusted unemployment (persons) ÷ seasonally adjusted job vacancies, **same month**. The latest matched month is September 2026: 1,474,900 ÷ 528,115 = 2.793.
- **R1–R8 ladder**: trailing 12-month average of the latest 12 unadjusted monthly values (default), or the latest raw month via the toggle. R1–R8 are not seasonally adjusted by StatCan.
- **Official rate (scoreboard and province cards)**: latest seasonally adjusted R4 from table 14-10-0287-01. This is why the scoreboard shows 6.4% for November 2026 while the ladder’s raw November R4 is 6.0%.
- **R8 scoreboard card**: 12-month average of unadjusted R8, with the latest raw month shown in the note.
- **R1 share of unemployed** = R1 ÷ R4 (both 12-month averages). Since both are shares of the labour force, the ratio is the long-term share of unemployed workers.
- **Vacancy rate** = job vacancies ÷ (job vacancies + payroll employees).
- **2019 comparison** = current 12-month average ÷ 2019 average.

### Questions dataset definitions

- **Immigrant unemployment by years since landing** (table 14-10-0471-01): three-month moving average ending the reference month (for November 2026: September–November 2026), unadjusted, Canada excluding territories, total gender. Ages 25–54 is the primary comparison; 15+ is used only to explain age composition, not by years since landing. Landed immigrants and born-in-Canada do not sum to the total population (about 1.9 million aged 15+, 5.4%, are neither). Age-standardised comparisons use direct standardisation to the born-in-Canada 15+ age mix (15–24, 25–54, 55+) from the same table.
- **PUMF-derived R5 by immigrant status**: weighted with `FINALWT`. `U = LFSSTAT == 3` (unemployed), `LF = LFSSTAT in (1,2,3)` (labour force), `D = LFSSTAT == 4 & YNOLOOK == 6 & AVAILABL == 2` (not in the labour force, wanted work because discouraged, available). R4 = U ÷ LF × 100; R5 = (U + D) ÷ (LF + D) × 100. PUMF `IMMIG` codes: 1 = landed 10 years or less, 2 = landed more than 10 years, 3 = non-immigrant (all non-landed persons, including non-permanent residents). `AGE_12` codes 3–8 = ages 25–54 (the TSV stores these unpadded, e.g. `"3"`–`"8"`).
- **PUMF caveats**: derived by this project, not an official Statistics Canada series; single unadjusted month; PUMF categories are not table 14-10-0471-01’s categories (different groups and time window) and must not be presented as equivalent. Discouraged-searcher cells for immigrant groups are very small: in November 2026, 25–54 had 2 / 4 / 47 unweighted discouraged searchers (landed ≤10 / >10 / non-immigrant), with weighted 1,057 and 1,736 for the two immigrant groups (below StatCan’s 1,500 suppression threshold for Canada). Immigrant-group R5−R4 increments are under 0.1 point and are indicative only. Approximate R4 SEs for 25–54 are about ±0.5 pp (≤10), ±0.4 pp (>10) and ±0.16 pp (non-immigrant). Weighted 15+ totals reproduce published November unadjusted R4 (5.974% → 6.0%) and R5 (6.097% → 6.1%).
- **Why R5 barely moves**: R5 adds only discouraged searchers (weighted 29,431 people, 97 sample records in November 2026; 0.13% of the labour force, 6.6% of the 442,725 NILF who wanted work for any reason). R8 also includes the waiting group and a full-time-equivalent portion of involuntary part-time work; it is a labour-underutilization measure, not a headcount. Involuntary part-time count from the PUMF (`WHYPT` 6 or 7, employed part-timers who wanted full-time work) is 692,214 in November 2026.
- **Age/gender context**: R1/R4/R8 age figures are trailing 12-month averages of unadjusted monthly rates (table 14-10-0077-01). Employment/participation by age are a three-month moving average ending the reference month, unadjusted, total population (table 14-10-0471-01); for 55+, most of the low employment rate reflects the retired 65+ share — ages 55–64 employment is 63.8% seasonally adjusted (64.0% unadjusted) in November 2026 (table 14-10-0287-01). Women+/Men+ 25–54 are seasonally adjusted from table 14-10-0287-01; the 0.2-point unemployment difference is within sampling error and the aggregates do not measure discrimination.

## What this does and does not claim

The argument is deliberately narrow: **in the national aggregate, there are far more unemployed people than open jobs, so “labour shortage” cannot be true as a blanket statement.** It can still be true in a specific occupation, region, or wage bracket. The page says so, shows where industry pressure is highest, and treats R8 as a wider measure rather than “the true rate.”

Immigrant, gender and age gaps are described, not causally explained. Narrowing by years since landing is cross-sectional (different arrival cohorts at one point in time), not longitudinal; it is consistent with a settlement/Canadian-experience effect, not proof of a first-job filter. Statistics Canada aggregate outcomes cannot test hiring decisions, discrimination or hidden employer screens; that would need correspondence/résumé audits, job-ad experiments or linked application-to-hire funnel data.

The page does not allege motive or call anyone a liar. The test is simple enough to apply to any shortage claim: which rate, how many workers per open job, where, at what wage, and who is still left out.

## Files

```text
astro.config.mjs               Astro static config (React integration, site URL)
wrangler.jsonc                 Cloudflare Worker static-assets config (dist/)
biome.json                     Biome lint/format rules + narrow chart/section a11y overrides
stryker.config.json            Stryker scope + 85% break threshold
vitest.config.ts               unit test config
vitest.mutation.config.ts      focused mutation test config
scripts/check-architecture.ts  pure-lib boundary, component sizes/meta, bun-only, zero-Python checks
scripts/data/fetch.ts          StatCan + Borealis download/parse/validate → public/data/*.json
scripts/data/verify.ts         independent source/JSON checks (184 checks)
scripts/data/io.ts             download, zip/TSV streaming and cache I/O
src/pages/index.astro          page composition + build-time data loading
src/layouts/BaseLayout.astro   document head, meta, canonical, OG
src/components/layout/         SiteHeader (React island), SiteFooter
src/components/sections/       Hero, Scoreboard, Ladder, Ratio, Provinces, LongView, Industries, Questions, ClaimTest, Method
src/components/charts/         Sparkline, ProvinceSpark, RatioChart, HistoryChart
src/components/ui/             Button, SegmentedToggle, LiveStatus, CopyReceiptButton + registry.md
src/content/rates.ts           editorial rate definitions and sector labels
src/lib/                       pure logic: format, rates, charts, receipt, questions/explorers, site.ts + site/*.
src/lib/data/                  pure parsing, calculations, canonical zod schemas, validation + tests
src/styles/                    global.css, questions.css (self-hosted fonts under public/assets/fonts)
public/data/labour.json        generated dataset (downloadable from the page)
public/data/questions.json     generated questions dataset
public/assets/, public/llms.txt
.github/workflows/update.yml   weekly refresh + verify + lint/build + Cloudflare deploy
AGENTS.md                      project rules for agents
```

## Data shape (`public/data/labour.json`)

Both JSON datasets are written only after Zod validation in `scripts/data/fetch.ts` and parsed again at build time by `src/lib/load-data.ts` against the canonical schemas in `src/lib/data/schemas.ts` (whose inferred types are re-exported from `src/lib/types.ts`).

Unchanged from the original site:

- `meta`: latest reference months, generation timestamp, source table list, notes.
- `geographies`: Canada + 10 provinces.
- `rates[geo][R1…R8]`: `[[YYYY-MM, percent], …]` from 1996 onward (R5–R8 from 1997).
- `lfs[geo].unemployment`: `[[YYYY-MM, thousands], …]`; `unemployment_rate`: `[[YYYY-MM, percent], …]`; seasonally adjusted.
- `jv[geo].vacancies`: `[[YYYY-MM, count], …]`; `vacancy_rate`: `[[YYYY-MM, percent], …]`; seasonally adjusted.
- `ratio[geo]`: `[[YYYY-MM, ratio, unemployed_persons, vacancies, unemployment_rate, vacancy_rate], …]`.
- `sectors`: latest quarter, all-industries total, and top-level industry rows with vacancy rate, vacancies, and offered hourly wage.

## Data shape (`public/data/questions.json`)

- `meta`: `generated_at`, `latest` reference months (`rates`, `immigrants`, `lfs`, `pumf`), `sources`, and methodology/caveat `notes`.
- `immigrant_landing`: `month`, `window_start`, `window_end`, `basis`, `groups` (four landing/born groups, 25–54 rates only), `aggregates` (`landed_all`, `born_canada` with 25–54 and 15+ unemployment/employment/participation), `population_age` (total-population age rates), `age_shares_15_plus`, `standardized_15_plus` (direct standardisation to born-in-Canada age mix), `outside_comparison_groups`.
- `pumf_r5`: `month`, `basis`, `source` (DOI, title, publication date, version, filename), `categories`, `category_note`, `scopes` (`25_54`, `15_plus`; each has `groups` keyed `landed_le_10`, `landed_gt_10`, `non_immigrant` with `r4`, `r5`, `r5_minus_r4`, gaps, weighted counts, sample counts, plus `all`), `published_check` (published and PUMF weighted totals).
- `why_r5_moves`: `month`, trailing-window `window_start`/`window_end`, weighted `discouraged`, `nilf_wanted_work`, `labour_force`, shares, `involuntary_part_time`, published `rates_latest` R4–R8 and `rates_avg12`, `nilf_reasons`, and `r5_minus_r4_pp`.
- `age_context`: R1/R4/R8 trailing 12-month age groups (`15_24`, `25_54`, `55_plus`), window months, employment/participation rates from 14-10-0471-01, and `older_55_64` comparison from 14-10-0287-01.
- `gender_context`: `month`, `basis`, `groups` (`women`, `men`, `total` with unemployment/employment/participation rates, seasonally adjusted 25–54).
- `pumf_r5` and `why_r5_moves` can be `null` only if a PUMF failure occurs with no previous `questions.json` to carry forward.

## Design and engineering notes

- Palette: paper `#f3eee2`, ink `#14221b`, signal red `#df4f2b`, deep green `#0e4b3a`, ochre `#b97f17`.
- Type: Fraunces (display), Instrument Sans (text), IBM Plex Mono (data labels).
- Charts are hand-built SVG React islands with pointer, touch, and keyboard (← → Home End) exploration plus expandable yearly data tables; the questions section adds lightweight CSS bars, an R5 scope toggle, and accessible tables.
- No trackers, cookies, ads, or external runtime requests. Fonts are self-hosted.
- Stryker mutation scope covers pure math/validation/parsing and view-model modules (`src/lib/format.ts`, `rates.ts`, `charts.ts`, `receipt.ts`, `questions.ts`, `explorers.ts`, `site/*.ts`, and the pure `src/lib/data/` calculation/validation modules). Download/IO orchestration, schemas/constants and editorial copy are excluded and protected by `data:verify`, schema parsing, `astro check` and architecture checks instead.
