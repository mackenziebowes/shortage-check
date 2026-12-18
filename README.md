# The Shortage Check

**Canada’s labour market, without the press release.**

A static data-journalism site that tests national “labour shortage” claims against Statistics Canada’s public numbers. The headline: in September 2026 there were **2.79 unemployed people for every open job** in Canada — and the ratio has not been below 1.0 once since the Job Vacancy and Wage Survey began in April 2015.

Live site: <https://mackenziebowes.github.io/shortage-check/>

## What is on the page

- **The ladder** — R1 to R8 explained in plain language. It corrects a common mix-up: Statistics Canada’s *Classification of Supplementary Unemployment Rates* has eight measures, **R1–R8; there is no R9**. R1 is long-term unemployment, R4 is the official headline, and R8 is the broadest measure.
- **The ratio test** — a 2015–2026 chart of unemployed people per open job, with the 1.0 “aggregate shortage line” drawn in. The ratio has never crossed it nationally.
- **Coast to coast** — every province ranked by its own ratio, with R4, R8, vacancy rate, and a 2015–2026 sparkline.
- **The long view** — R8 vs. R4 vs. R1 since 1998, on 12-month averages.
- **Some industries are tighter than others** — the honest caveat: vacancy rates by industry, including where pressure is real.
- **The pocket test** — four questions to ask before accepting a shortage claim.
- **The receipts** — sources, formulas, limitations, and a downloadable dataset.

## Run it locally

The site is plain HTML, CSS, and JavaScript. No build step, no framework, no third-party requests.

```bash
./scripts/serve.sh
# → http://127.0.0.1:4173
```

Or:

```bash
python3 -m http.server 4173 --bind 127.0.0.1 --directory site
```

It must be served over HTTP (not opened as a `file://` URL) so `data/labour.json` can be fetched.

## Refresh the data

```bash
./scripts/update-data.sh              # downloads fresh StatCan tables, rebuilds site/data/labour.json
./scripts/update-data.sh --use-cache  # reuses .cache/statcan zips
```

The pipeline uses only the Python standard library and writes a compact, validated JSON file. It fails loudly if a source table changes shape or stops publishing.

### Automated tracking

`.github/workflows/update.yml` runs every **Friday at 13:17 UTC** (after the usual 08:30 ET Labour Force Survey release), and can also be triggered manually:

1. downloads the four Statistics Canada tables;
2. rebuilds `site/data/labour.json` and validates it;
3. commits the refreshed JSON only if the source data changed (the build timestamp is preserved when nothing else moved);
4. deploys `site/` to GitHub Pages.

The browser never scrapes StatCan directly. It loads the small, cached JSON that the scheduled job rebuilds.

## Sources

| Series | Statistics Canada table | Notes |
| --- | --- | --- |
| Supplementary unemployment rates R1–R8 | [14-10-0077-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410007701) | Monthly, unadjusted; total gender, 15+, Canada and provinces |
| Labour force characteristics | [14-10-0287-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410028701) | Monthly, seasonally adjusted; unemployment level and rate |
| Job vacancies, payroll employees, job vacancy rate by province | [14-10-0432-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410043201) | Monthly, seasonally adjusted |
| Job vacancies by industry | [14-10-0442-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410044201) | Quarterly, unadjusted; top-level NAICS sectors, Canada |

Definitions of R1–R8 follow Statistics Canada’s [Classification of supplementary unemployment rate](https://www23.statcan.gc.ca/imdb/p3VD.pl?Function=getVD&TVD=1255447&CVD=1255447&CLV=0&MLV=1&D=1). StatCan data are used under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada).

## Definitions used on the page

- **Unemployed people per open job** = seasonally adjusted unemployment (persons) ÷ seasonally adjusted job vacancies, **same month**. The latest matched month is September 2026: 1,474,900 ÷ 528,115 = 2.793.
- **R1–R8 ladder**: trailing 12-month average of the latest 12 unadjusted monthly values (default), or the latest raw month via the toggle. R1–R8 are not seasonally adjusted by StatCan.
- **Official rate (scoreboard and province cards)**: latest seasonally adjusted R4 from table 14-10-0287-01. This is why the scoreboard shows 6.4% for November 2026 while the ladder’s raw November R4 is 6.0%.
- **R8 scoreboard card**: 12-month average of unadjusted R8, with the latest raw month shown in the note.
- **R1 share of unemployed** = R1 ÷ R4 (both 12-month averages). Since both are shares of the labour force, the ratio is the long-term share of unemployed workers.
- **Vacancy rate** = job vacancies ÷ (job vacancies + payroll employees).
- **2019 comparison** = current 12-month average ÷ 2019 average.

## What this does and does not claim

The argument is deliberately narrow: **in the national aggregate, there are far more unemployed people than open jobs, so “labour shortage” cannot be true as a blanket statement.** It can still be true in a specific occupation, region, or wage bracket. The page says so, shows where industry pressure is highest, and treats R8 as a wider measure rather than “the true rate.”

It does not allege motive or call anyone a liar. The test is simple enough to apply to any shortage claim: which rate, how many workers per open job, where, at what wage, and who is still left out.

## Files

```text
pipeline/fetch_data.py        StatCan download + parse + validate → site/data/labour.json
site/index.html               narrative and markup
site/styles.css               visual system and responsive layout
site/app.js                   bindings, SVG charts, interactions, copy-receipt
site/data/labour.json         generated dataset (also downloadable from the page)
site/assets/fonts/            self-hosted Fraunces, Instrument Sans, IBM Plex Mono
scripts/update-data.sh        convenience wrapper for the pipeline
scripts/serve.sh              local preview server
.github/workflows/update.yml  weekly refresh + GitHub Pages deploy
```

## Data shape (`site/data/labour.json`)

- `meta`: latest reference months, generation timestamp, source table list, notes.
- `geographies`: Canada + 10 provinces.
- `rates[geo][R1…R8]`: `[[YYYY-MM, percent], …]` from 1996 onward (R5–R8 from 1997).
- `lfs[geo].unemployment`: `[[YYYY-MM, thousands], …]`; `unemployment_rate`: `[[YYYY-MM, percent], …]`; seasonally adjusted.
- `jv[geo].vacancies`: `[[YYYY-MM, count], …]`; `vacancy_rate`: `[[YYYY-MM, percent], …]`; seasonally adjusted.
- `ratio[geo]`: `[[YYYY-MM, ratio, unemployed_persons, vacancies, unemployment_rate, vacancy_rate], …]`.
- `sectors`: latest quarter, all-industries total, and top-level industry rows with vacancy rate, vacancies, and offered hourly wage.

## Design notes

- Palette: paper `#f3eee2`, ink `#13221b`, signal red `#df4f2b`, deep green `#0e4b3a`, ochre `#b97f17`.
- Type: Fraunces (display), Instrument Sans (text), IBM Plex Mono (data labels).
- Charts are hand-built SVG with pointer, touch, and keyboard (← → Home End) exploration plus expandable yearly data tables.
- No trackers, cookies, ads, or external runtime requests.
