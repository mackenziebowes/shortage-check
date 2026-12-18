/* ═══════════════════════════════════════════════════════════════
   The Shortage Check — data bindings, charts and interactions
   No dependencies. Data: ./data/labour.json (Statistics Canada).
   ═══════════════════════════════════════════════════════════════ */

(() => {
  'use strict';

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const RATE_CODES = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8'];
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');

  const RATE_META = {
    R1: {
      family: 'duration', familyLabel: 'Duration cut · long-term', short: 'Long-term unemployed', sub: '1 year or more',
      name: 'Long-term unemployed', color: '#b97f17',
      desc: 'The share of the labour force that has been out of work for one year or more. It measures how long joblessness lasts, not how many people are jobless overall.',
      chips: ['1 year+ without work', 'Actively looking', 'Share of the labour force'],
    },
    R2: {
      family: 'duration', familyLabel: 'Duration cut · medium-term', short: 'Longer-term unemployed', sub: '3 months or more',
      name: 'Unemployed 3 months or more', color: '#b97f17',
      desc: 'The share of the labour force that has been out of work for three months or more. It tracks the official rate more closely through the economic cycle than R1 does.',
      chips: ['3+ months without work', 'Actively looking', 'Share of the labour force'],
    },
    R3: {
      family: 'international', familyLabel: 'U.S. comparison', short: 'US-comparable rate', sub: 'adjusted to American definitions',
      name: 'Comparable to the U.S. rate', color: '#3f6079',
      desc: 'Canada’s official rate adjusted to U.S. measurement rules, so the two countries can be compared. It is usually lower than R4 because of how the U.S. counts unemployment — not because Canada is doing better.',
      chips: ['U.S.-style definitions', 'Adjusted Canadian rate', 'Comparison only'],
    },
    R4: {
      family: 'official', familyLabel: 'Official benchmark', short: 'Official rate', sub: 'the headline number',
      name: 'The official rate', color: '#16705a',
      desc: 'The headline unemployment rate: people who had no work, were actively looking for a job, and were available to start. It is the number governments and headlines usually quote.',
      chips: ['No work', 'Actively looking', 'Available to start', 'Share of the labour force'],
    },
    R5: {
      family: 'broader', familyLabel: 'Broader measure', short: 'Official + discouraged', sub: 'people who stopped looking',
      name: 'Plus discouraged searchers', color: '#df4f2b',
      desc: 'R4 plus discouraged searchers: people who wanted work and were available, but did not look for a job because they believed none was available.',
      chips: ['Everything in R4', '+ discouraged searchers'],
    },
    R6: {
      family: 'broader', familyLabel: 'Broader measure', short: 'Official + waiting group', sub: 'recall, replies, future starts',
      name: 'Plus the waiting group', color: '#df4f2b',
      desc: 'R4 plus people on the margin of the labour force who are waiting for work: waiting to be recalled, waiting for replies to applications, or lined up to start a job in five weeks or more.',
      chips: ['Everything in R4', '+ waiting group'],
    },
    R7: {
      family: 'broader', familyLabel: 'Broader measure', short: 'Official + involuntary part-time', sub: 'underused hours, in FTEs',
      name: 'Plus involuntary part-timers', color: '#df4f2b',
      desc: 'R4 plus the underused portion of involuntary part-time workers, counted in full-time equivalents. It captures people who want full-time hours but can only get part-time work, adjusted for how much they actually work.',
      chips: ['Everything in R4', '+ involuntary part-time', 'Counted in full-time equivalents'],
    },
    R8: {
      family: 'broader', familyLabel: 'Broadest measure', short: 'The broadest measure', sub: 'official + all three groups',
      name: 'The broadest measure', color: '#df4f2b',
      desc: 'The most comprehensive rate: R4 plus discouraged searchers, the waiting group, and the underused portion of involuntary part-timers in full-time equivalents. A single measure of labour underutilization.',
      chips: ['Everything in R4', '+ discouraged searchers', '+ waiting group', '+ involuntary part-time (FTE portion)'],
    },
  };

  const SECTOR_SHORT = {
    '11': 'Agriculture, forestry & fishing',
    '21': 'Mining, oil & gas',
    '22': 'Utilities',
    '23': 'Construction',
    '31-33': 'Manufacturing',
    '41': 'Wholesale trade',
    '44-45': 'Retail trade',
    '48-49': 'Transportation & warehousing',
    '51': 'Information & cultural',
    '52': 'Finance & insurance',
    '53': 'Real estate & rental',
    '54': 'Professional & technical',
    '55': 'Management of companies',
    '56': 'Admin., support & waste',
    '61': 'Educational services',
    '62': 'Health care & social assistance',
    '71': 'Arts & entertainment',
    '72': 'Accommodation & food services',
    '81': 'Other services (except public)',
    '91': 'Public administration',
  };

  const state = {
    rateMode: 'avg12',
    selectedRate: 'R4',
    selectedProvince: 'Canada',
    selectedSector: null,
    data: null,
  };

  let DATA = null;
  let SUMMARY = null;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  /* ───────────────────────── Formatting & math ───────────────────────── */

  const INT = new Intl.NumberFormat('en-CA', { maximumFractionDigits: 0 });
  const fmtInt = (n) => INT.format(Math.round(Number(n) || 0));
  const fmtWage = (n) => (typeof n === 'number' ? `$${n.toFixed(2)}/h` : 'n/a');
  const last = (arr) => arr[arr.length - 1];
  const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function ym(ymString) {
    const [y, m] = ymString.split('-').map(Number);
    return { y, m, index: y * 12 + (m - 1) };
  }
  function monthShort(ymString) {
    const { y, m } = ym(ymString);
    return `${MONTHS_SHORT[m - 1]} ${y}`;
  }
  function monthLong(ymString) {
    const { y, m } = ym(ymString);
    return `${MONTHS[m - 1]} ${y}`;
  }
  function quarterLabel(ymString) {
    const { y, m } = ym(ymString);
    return `Q${Math.floor((m - 1) / 3) + 1} ${y}`;
  }
  function dateLabel(isoString) {
    const [y, m, d] = isoString.slice(0, 10).split('-').map(Number);
    return `${d} ${MONTHS_SHORT[m - 1]} ${y}`;
  }
  function hexToRgba(hex, alpha) {
    const clean = hex.replace('#', '');
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
    const n = parseInt(full, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  }
  function signedPts(delta) {
    const rounded = Math.round(delta * 10) / 10;
    if (Math.abs(rounded) < 0.05) return '0.0 pts';
    return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded).toFixed(1)} pts`;
  }

  function avg12(series) {
    const recent = series.slice(-12);
    return {
      value: mean(recent.map((p) => p[1])),
      asOf: recent[recent.length - 1][0],
      n: recent.length,
    };
  }
  function rollingAvg(series, windowSize = 12) {
    const out = [];
    for (let i = windowSize - 1; i < series.length; i += 1) {
      let sum = 0;
      let ok = true;
      for (let j = i - windowSize + 1; j <= i; j += 1) {
        const value = series[j][1];
        if (typeof value !== 'number' || Number.isNaN(value)) { ok = false; break; }
        sum += value;
      }
      if (ok) out.push([series[i][0], sum / windowSize]);
    }
    return out;
  }
  function yearAvg(series, year) {
    const values = series.filter((p) => p[0].startsWith(`${year}-`)).map((p) => p[1]);
    return values.length ? mean(values) : null;
  }
  function minPoint(series) {
    return series.reduce((best, point) => (point[1] < best[1] ? point : best), series[0]);
  }

  function bind(key, text) {
    $$(`[data-bind="${key}"]`).forEach((el) => { el.textContent = text; });
  }

  function setStatus(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function handleRadioArrows(event, rows, onPick) {
    const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const current = rows.indexOf(event.target.closest('[role="radio"]'));
    if (current < 0) return;
    event.preventDefault();
    let next = current;
    if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = rows.length - 1;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = Math.max(0, current - 1);
    else next = Math.min(rows.length - 1, current + 1);
    onPick(rows[next]);
  }

  const isNarrow = () => window.matchMedia('(max-width: 1000px)').matches;

  /* ───────────────────────── Summary & static bindings ───────────────────────── */

  function computeSummary() {
    const ratioSeries = DATA.ratio.Canada;
    const latestRatio = last(ratioSeries);
    const latestLfsRate = last(DATA.lfs.Canada.unemployment_rate);
    const latestLfsUnemployment = last(DATA.lfs.Canada.unemployment);
    const rateAvg = {};
    const rateLatest = {};
    RATE_CODES.forEach((code) => {
      rateAvg[code] = avg12(DATA.rates.Canada[code]);
      rateLatest[code] = last(DATA.rates.Canada[code]);
    });
    const jvRate = last(DATA.jv.Canada.vacancy_rate);
    const jvVacancies = last(DATA.jv.Canada.vacancies);

    const provinces = DATA.geographies
      .filter((g) => g !== 'Canada')
      .map((geo) => ({ geo, point: last(DATA.ratio[geo]) }))
      .sort((a, b) => a.point[1] - b.point[1]);
    const lowestProvince = provinces[0];
    const highestProvince = provinces[provinces.length - 1];

    return {
      ratioSeries, latestRatio, ratioMonth: latestRatio[0],
      latestLfsRate, latestLfsUnemployment, lfsMonth: latestLfsRate[0],
      rateAvg, rateLatest, ratesMonth: rateLatest.R4[0],
      jvRate, jvVacancies, jvMonth: jvVacancies[0],
      provinces, lowestProvince, highestProvince,
      baseline2019: {
        R1: yearAvg(DATA.rates.Canada.R1, 2019),
        R4: yearAvg(DATA.rates.Canada.R4, 2019),
        R8: yearAvg(DATA.rates.Canada.R8, 2019),
      },
    };
  }

  function setupBindings() {
    const s = SUMMARY;
    const [ratioDate, ratio, people, jobs] = s.latestRatio;
    const r1 = s.rateAvg.R1.value;
    const r4 = s.rateAvg.R4.value;
    const r8 = s.rateAvg.R8.value;
    const r4Latest = s.rateLatest.R4[1];
    const r8Latest = s.rateLatest.R8[1];
    const generated = dateLabel(DATA.meta.generated_at);

    bind('generated-short', generated);
    bind('generated-date', generated);
    const [genDay, genMonth] = generated.split(' ');
    bind('generated-day', `${genDay} ${genMonth}`);
    const statusLink = $('.header-status');
    if (statusLink) statusLink.setAttribute('aria-label', `Data status and method. Updated ${generated}.`);
    bind('latest-line', `Jobs ${monthShort(s.lfsMonth)} · Vacancies ${monthShort(s.jvMonth)}`);
    bind('hero-ratio', ratio.toFixed(1));
    bind('hero-ratio-exact', ratio.toFixed(2));
    bind('ratio-exact', ratio.toFixed(2));
    bind('ratio-exact-inline', ratio.toFixed(2));
    bind('ratio-month', monthLong(ratioDate));
    bind('ratio-month-short', monthShort(ratioDate));
    bind('hero-unemployed', fmtInt(people));
    bind('hero-vacancies', fmtInt(jobs));

    bind('r4-sa', s.latestLfsRate[1].toFixed(1));
    bind('lfs-month', monthShort(s.lfsMonth));
    bind('r4-count', `${(s.latestLfsUnemployment[1] / 1000).toFixed(2)}M`);
    bind('r8-avg', r8.toFixed(1));
    bind('r8-latest', `${r8Latest.toFixed(1)}%`);
    bind('r1-avg', r1.toFixed(1));
    const r1SharePct = Math.round((r1 / r4) * 100);
    bind('r1-share', `${r1SharePct}%`);
    bind('r1-share-pct', String(r1SharePct));
    bind('vacancies', fmtInt(s.jvVacancies[1]));
    bind('vacancy-rate', `${s.jvRate[1].toFixed(1)}%`);
    bind('jv-month', monthShort(s.jvMonth));
    bind('rates-month', monthShort(s.ratesMonth));

    bind('r8-r4-gap', (r8 - r4).toFixed(1));
    bind('r8-r4-gap-latest', (r8Latest - r4Latest).toFixed(1));
    bind('r1-vs-2019', (r1 / s.baseline2019.R1).toFixed(1));
    bind('r4-vs-2019', (r4 / s.baseline2019.R4).toFixed(2));
    bind('r8-vs-2019', (r8 / s.baseline2019.R8).toFixed(2));
    bind('r1-avg-inline', r1.toFixed(1));
    bind('r4-avg-inline', r4.toFixed(1));

    bind('min-province-ratio', s.lowestProvince.point[1].toFixed(2));
    const manitoba = s.provinces.find((p) => p.geo === 'Manitoba');
    const newfoundland = s.provinces.find((p) => p.geo === 'Newfoundland and Labrador');
    if (manitoba) bind('mb-ratio', manitoba.point[1].toFixed(2));
    if (newfoundland) bind('nl-ratio', newfoundland.point[1].toFixed(2));
    bind('sector-total-rate', `${DATA.sectors.total.vacancy_rate.toFixed(1)}%`);
    bind('sector-quarter', quarterLabel(DATA.sectors.quarter));
  }

  function renderScoreSparks() {
    const opts = { width: 240, height: 34, padX: 2, padTop: 4, padBottom: 4, strokeWidth: 2, dotRadius: 2.4, dotStroke: '#e9e2d3', fillOpacity: 0.1 };
    const r4Spark = rollingAvg(DATA.rates.Canada.R4).slice(-60);
    const r8Spark = rollingAvg(DATA.rates.Canada.R8).slice(-60);
    const r1Spark = rollingAvg(DATA.rates.Canada.R1).slice(-60);
    const jobsSpark = DATA.jv.Canada.vacancies.slice(-60);
    $('#spark-r4').innerHTML = sparkSvg(r4Spark, '#16705a', { ...opts, minRange: 0.3 });
    $('#spark-r8').innerHTML = sparkSvg(r8Spark, '#df4f2b', { ...opts, minRange: 0.3 });
    $('#spark-r1').innerHTML = sparkSvg(r1Spark, '#b97f17', { ...opts, minRange: 0.15 });
    $('#spark-jobs').innerHTML = sparkSvg(jobsSpark, '#14201a', { ...opts, minRange: 10000 });
  }

  function sparkSvg(series, color, options = {}) {
    const opts = {
      width: 400, height: 110, padX: 2, padTop: 8, padBottom: 8, strokeWidth: 2,
      dotRadius: 3, dotStroke: '#14201a', fillOpacity: 0.13, minRange: 0.2,
      preserve: 'none', endDot: true, ...options,
    };
    const values = series.map((p) => p[1]);
    if (values.length < 2) return '';
    const w = opts.width;
    const h = opts.height;
    let min = Math.min(...values);
    let max = Math.max(...values);
    if (max - min < opts.minRange) {
      const mid = (max + min) / 2;
      min = mid - opts.minRange / 2;
      max = mid + opts.minRange / 2;
    }
    const x = (i) => opts.padX + (i / (values.length - 1)) * (w - opts.padX * 2);
    const y = (v) => h - opts.padBottom - ((v - min) / (max - min)) * (h - opts.padTop - opts.padBottom);
    let line = '';
    values.forEach((v, i) => { line += `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)} `; });
    const area = `${line}L${x(values.length - 1).toFixed(1)} ${h - opts.padBottom} L${x(0).toFixed(1)} ${h - opts.padBottom} Z`;
    const dot = opts.endDot
      ? `<circle cx="${x(values.length - 1).toFixed(1)}" cy="${y(values[values.length - 1]).toFixed(1)}" r="${opts.dotRadius}" fill="${color}" stroke="${opts.dotStroke}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`
      : '';
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="${opts.preserve}" aria-hidden="true" focusable="false">
      <path d="${area}" fill="${hexToRgba(color, opts.fillOpacity)}"/>
      <path d="${line}" fill="none" stroke="${color}" stroke-width="${opts.strokeWidth}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      ${dot}
    </svg>`;
  }

  /* ───────────────────────── R1–R8 ladder ───────────────────────── */

  function getRate(code, mode) {
    const raw = DATA.rates.Canada[code];
    if (mode === 'latest') {
      const p = last(raw);
      return { value: p[1], asOf: p[0] };
    }
    const avg = avg12(raw);
    return { value: avg.value, asOf: avg.asOf };
  }

  function relativeToR4(code, value, r4) {
    if (code === 'R4') {
      return { num: 'R4', label: 'is the official benchmark. Every broader measure starts here; R1 and R2 are separate duration cuts.' };
    }
    if (code === 'R1' || code === 'R2') {
      const share = r4 > 0 ? (value / r4) * 100 : 0;
      return {
        num: `${share.toFixed(0)}%`,
        label: `of unemployed workers have been jobless ${code === 'R1' ? 'a year or more' : '3 months or more'} (${code} ÷ R4). A duration cut, not an addition.`,
      };
    }
    if (code === 'R3') {
      const delta = value - r4;
      return {
        num: signedPts(delta),
        label: 'versus R4. That is a definitional gap, not a better or worse outcome. R3 is a different yardstick, not an addition.',
      };
    }
    const delta = value - r4;
    if (code === 'R8') {
      return { num: signedPts(delta), label: 'above R4 — the full width of what the official headline leaves out.' };
    }
    if (code === 'R7') {
      return { num: signedPts(delta), label: 'above R4. Adds the underused portion of involuntary part-time work, in full-time equivalents.' };
    }
    return { num: signedPts(delta), label: 'above R4. Not a separate headcount: this group is added to the official rate.' };
  }

  function renderRates() {
    const list = $('#rate-list');
    list.setAttribute('role', 'radiogroup');
    list.setAttribute('aria-label', 'Supplementary unemployment rates R1 through R8');
    const mode = state.rateMode;
    const maxScale = 10;
    list.innerHTML = RATE_CODES.map((code) => {
      const meta = RATE_META[code];
      const { value } = getRate(code, mode);
      const width = clamp((value / maxScale) * 100, 0, 100);
      const active = code === state.selectedRate;
      return `<button type="button" class="rate-row${active ? ' is-active' : ''}" data-code="${code}" data-family="${meta.family}" role="radio" aria-checked="${active}" tabindex="${active ? '0' : '-1'}" style="--bar-color:${meta.color}">
        <span class="rate-code">${code}</span>
        <span class="rate-main">
          <span class="rate-name">${meta.short}</span>
          <span class="rate-sub">${meta.sub}</span>
          <span class="rate-track"><span class="rate-bar" data-width="${width.toFixed(1)}" style="width:0%"></span></span>
        </span>
        <span class="rate-value">${value.toFixed(1)}<small>%</small></span>
      </button>`;
    }).join('');

    requestAnimationFrame(() => requestAnimationFrame(() => {
      $$('.rate-bar', list).forEach((bar) => { bar.style.width = `${bar.dataset.width}%`; });
    }));

    renderRateDetail();
    updateRateBasisNote();
  }

  function selectRate(code, options = {}) {
    if (!RATE_META[code]) return;
    const changed = state.selectedRate !== code;
    state.selectedRate = code;
    const list = $('#rate-list');
    const rows = $$('.rate-row', list);
    rows.forEach((row) => {
      const active = row.dataset.code === code;
      row.classList.toggle('is-active', active);
      row.setAttribute('aria-checked', String(active));
      row.tabIndex = active ? 0 : -1;
    });
    if (changed) renderRateDetail();
    if (options.focusRow) {
      const activeRow = $(`.rate-row[data-code="${code}"]`, list);
      if (activeRow) activeRow.focus({ preventScroll: true });
    }
    if (options.focusStep) {
      const detail = $('#rate-detail');
      const btn = $(`[data-rate-step="${options.focusStep}"]`, detail);
      if (btn) btn.focus({ preventScroll: true });
    }
    if (options.scroll && isNarrow()) {
      const detail = $('#rate-detail');
      setTimeout(() => {
        detail.scrollIntoView({ behavior: REDUCED.matches ? 'auto' : 'smooth', block: 'start' });
        if (options.focusDetail) detail.focus({ preventScroll: true });
      }, 30);
    }
  }

  function setupRateEvents() {
    const list = $('#rate-list');
    if (!list) return;
    list.addEventListener('click', (event) => {
      const row = event.target.closest('.rate-row');
      if (!row) return;
      const keyboard = event.detail === 0;
      selectRate(row.dataset.code, { scroll: true, focusDetail: keyboard });
    });
    list.addEventListener('keydown', (event) => {
      const rows = $$('.rate-row', list);
      handleRadioArrows(event, rows, (row) => selectRate(row.dataset.code, { focusRow: true }));
    });
    const detail = $('#rate-detail');
    if (detail) {
      detail.addEventListener('click', (event) => {
        if (event.target.closest('[data-rate-back]')) {
          const activeRow = $(`.rate-row[data-code="${state.selectedRate}"]`, list);
          list.scrollIntoView({ behavior: REDUCED.matches ? 'auto' : 'smooth', block: 'start' });
          if (activeRow) activeRow.focus({ preventScroll: true });
          return;
        }
        const button = event.target.closest('[data-rate-step]');
        if (!button) return;
        const index = RATE_CODES.indexOf(state.selectedRate);
        const step = Number(button.dataset.rateStep);
        const next = RATE_CODES[(index + step + RATE_CODES.length) % RATE_CODES.length];
        selectRate(next, { focusStep: step });
      });
    }
  }

  function updateRateBasisNote() {
    const note = $('#rate-basis-note');
    const month = monthShort(SUMMARY.ratesMonth);
    const saRate = `${SUMMARY.latestLfsRate[1].toFixed(1)}%`;
    const saMonth = monthShort(SUMMARY.lfsMonth);
    if (state.rateMode === 'avg12') {
      note.textContent = `Trailing 12-month average to ${month}. R1–R8 are published without seasonal adjustment, so averaging 12 months compares like with like. These values are unadjusted and differ from the scoreboard’s seasonally adjusted R4 of ${saRate} (${saMonth}).`;
    } else {
      note.textContent = `Latest month: ${month} — raw and not seasonally adjusted. Seasonal swings can move one month by several tenths; switch to the 12-month average for trend. The scoreboard’s R4 is ${saRate} (${saMonth}, seasonally adjusted).`;
    }
    $$('[data-rate-mode]').forEach((button) => {
      const active = button.dataset.rateMode === state.rateMode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function renderRateDetail() {
    const detail = $('#rate-detail');
    const code = state.selectedRate;
    const meta = RATE_META[code];
    const mode = state.rateMode;
    const { value, asOf } = getRate(code, mode);
    const r4 = getRate('R4', mode).value;
    const rel = relativeToR4(code, value, r4);
    const raw = DATA.rates.Canada[code];
    const sparkSeries = mode === 'avg12' ? rollingAvg(raw) : raw;
    const period = mode === 'avg12'
      ? `12-month average to ${monthLong(asOf)} · unadjusted`
      : `Latest month · ${monthLong(asOf)} · raw, unadjusted`;
    const sparkLabel = mode === 'avg12' ? '12-month average' : 'Raw monthly';
    const index = RATE_CODES.indexOf(code);
    const prevCode = RATE_CODES[(index - 1 + RATE_CODES.length) % RATE_CODES.length];
    const nextCode = RATE_CODES[(index + 1) % RATE_CODES.length];

    detail.dataset.family = meta.family;
    detail.dataset.selectedRate = code;
    detail.innerHTML = `
      <div class="detail-nav" aria-label="Browse rungs">
        <button type="button" class="detail-nav-btn" data-rate-step="-1" aria-label="Previous rung, ${prevCode}">← ${prevCode}</button>
        <button type="button" class="detail-nav-btn detail-nav-back" data-rate-back aria-label="Back to all rungs">All rungs</button>
        <button type="button" class="detail-nav-btn" data-rate-step="1" aria-label="Next rung, ${nextCode}">${nextCode} →</button>
      </div>
      <div class="detail-kicker">
        <span class="detail-code">${code}</span>
        <span class="detail-family">${meta.familyLabel}</span>
      </div>
      <div class="detail-value">${value.toFixed(1)}<small>%</small></div>
      <div class="detail-period">${period}</div>
      <h3 class="detail-name">${meta.name}</h3>
      <p class="detail-desc">${meta.desc}</p>
      <div class="detail-chips">${meta.chips.map((chip) => `<span class="detail-chip">${chip}</span>`).join('')}</div>
      <div class="detail-relative">
        <span class="relative-num">${rel.num}</span>
        <span class="relative-label">${rel.label}</span>
      </div>
      <div class="detail-spark">
        ${sparkSvg(sparkSeries, meta.color, { width: 400, height: 110, padTop: 9, padBottom: 7, strokeWidth: 2.2, dotStroke: '#14201a', fillOpacity: 0.17, minRange: 0.3, preserve: 'xMidYMid meet' })}
        <div class="detail-spark-label"><span>${sparkLabel}</span><span>1997 – ${monthShort(last(raw)[0])}</span></div>
      </div>`;
    const spokenPeriod = period.charAt(0).toLowerCase() + period.slice(1);
    setStatus('rate-status', `${code}, ${meta.name}: ${value.toFixed(1)} percent, ${spokenPeriod}.`);
  }

  /* ───────────────────────── Ratio chart ───────────────────────── */

  function svgPoint(svg, event) {
    const pt = svg.createSVGPoint();
    pt.x = event.clientX;
    pt.y = event.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }

  function tooltipPosition(tool, px, py, W, H) {
    if (W < 620) { tool.style.transform = 'none'; return; }
    const tw = tool.offsetWidth;
    const th = tool.offsetHeight;
    let left = px + 16;
    if (left + tw > W - 6) left = px - tw - 16;
    left = clamp(left, 6, Math.max(6, W - tw - 6));
    let top = py - th - 14;
    if (top < 6) top = py + 16;
    top = clamp(top, 6, Math.max(6, H - th - 6));
    tool.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }

  function renderRatioChart() {
    const host = $('#ratio-chart');
    if (!host) return;
    const data = DATA.ratio.Canada;
    const W = Math.max(290, Math.round(host.clientWidth || 900));
    const narrow = W < 620;
    const H = narrow ? 300 : 392;
    const m = { top: 28, right: narrow ? 12 : 28, bottom: 34, left: narrow ? 34 : 44 };
    const innerW = W - m.left - m.right;
    const innerH = H - m.top - m.bottom;
    const n = data.length;
    const maxY = 4.5;
    const X = (i) => m.left + (i / (n - 1)) * innerW;
    const Y = (v) => m.top + innerH - (v / maxY) * innerH;
    const baselineY = Y(1);
    const bottomY = Y(0);

    const linePath = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${X(i).toFixed(1)} ${Y(d[1]).toFixed(1)}`).join(' ');
    const hatchArea = `${linePath} L${X(n - 1).toFixed(1)} ${baselineY.toFixed(1)} L${X(0).toFixed(1)} ${baselineY.toFixed(1)} Z`;

    const yTicks = [0, 1, 2, 3, 4];
    const grid = yTicks.map((t) => {
      const label = t === 0 ? '' : `<text x="${m.left - 7}" y="${(Y(t) + 3.5).toFixed(1)}" text-anchor="end" class="axis-label">${t}×</text>`;
      return `<line x1="${m.left}" y1="${Y(t).toFixed(1)}" x2="${W - m.right}" y2="${Y(t).toFixed(1)}" class="grid-line"/>${label}`;
    }).join('');

    const tickYears = narrow ? [2017, 2019, 2021, 2023, 2025] : [2016, 2018, 2020, 2022, 2024, 2026];
    const xTicks = tickYears.map((year) => {
      const idx = data.findIndex((d) => d[0] >= `${year}-01`);
      if (idx < 0) return '';
      return `<line x1="${X(idx).toFixed(1)}" y1="${H - m.bottom}" x2="${X(idx).toFixed(1)}" y2="${H - m.bottom + 5}" class="axis-base"/>
        <text x="${X(idx).toFixed(1)}" y="${H - 12}" text-anchor="middle" class="axis-label">${year}</text>`;
    }).join('');

    const minIdx = data.reduce((best, d, i) => (d[1] < data[best][1] ? i : best), 0);
    const minD = data[minIdx];
    const minX = X(minIdx);
    const minY = Y(minD[1]);
    const minLabel = narrow ? `${minD[1].toFixed(2)} · ${monthShort(minD[0])}` : `Closest ever: ${minD[1].toFixed(2)} · ${monthLong(minD[0])}`;

    const lastD = data[n - 1];
    const lastX = X(n - 1);
    const lastY = Y(lastD[1]);

    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" tabindex="0" aria-describedby="chart-hint-ratio"
      aria-label="Line chart of unemployed people per open job in Canada from April 2015 to ${monthLong(lastD[0])}. It starts near 3, peaks above 4 in 2016, falls to a low of ${minD[1].toFixed(2)} in ${monthLong(minD[0])}, and is now ${lastD[1].toFixed(2)}. The line never goes below 1.0.">
      <defs>
        <pattern id="ratio-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="#df4f2b" stroke-width="2.6" opacity="0.58"/>
        </pattern>
      </defs>
      ${grid}
      <rect x="${m.left}" y="${baselineY.toFixed(1)}" width="${innerW}" height="${(bottomY - baselineY).toFixed(1)}" fill="rgba(126,208,182,0.07)"/>
      <path d="${hatchArea}" fill="url(#ratio-hatch)" opacity="0.52"/>
      <line x1="${m.left}" y1="${baselineY.toFixed(1)}" x2="${W - m.right}" y2="${baselineY.toFixed(1)}" stroke="#7ed0b6" stroke-width="1.6" stroke-dasharray="6 5"/>
      <text x="${m.left + 4}" y="${(baselineY - 8).toFixed(1)}" class="chart-annotation" fill="#8fd6bf">${narrow ? 'Shortage line · 1.0' : 'Aggregate shortage line · 1.0'}</text>
      <text x="${W - m.right - 6}" y="${(bottomY - 8).toFixed(1)}" text-anchor="end" class="chart-annotation chart-zone-label" fill="#7ed0b6" opacity="0.86">${narrow ? 'SHORTAGE ZONE' : 'AGGREGATE SHORTAGE ZONE'}</text>
      ${xTicks}
      <path d="${linePath}" fill="none" stroke="#f08a68" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      <line x1="${minX.toFixed(1)}" y1="${(minY - 7).toFixed(1)}" x2="${minX.toFixed(1)}" y2="${(minY - 19).toFixed(1)}" stroke="#f08a68" stroke-width="1" opacity="0.7"/>
      <circle cx="${minX.toFixed(1)}" cy="${minY.toFixed(1)}" r="4" fill="#13221b" stroke="#7ed0b6" stroke-width="2"/>
      <text x="${minX.toFixed(1)}" y="${(minY - 25).toFixed(1)}" text-anchor="middle" class="chart-annotation annotation-halo">${minLabel}</text>
      <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="8" fill="rgba(240,138,104,0.25)"/>
      <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="4.4" fill="#f08a68" stroke="#13221b" stroke-width="2"/>
      <text x="${(lastX - 10).toFixed(1)}" y="${(lastY - (narrow ? 17 : 13)).toFixed(1)}" text-anchor="end" class="chart-annotation annotation-halo" style="font-weight:600">${lastD[1].toFixed(2)} · ${monthShort(lastD[0])}</text>
      <line class="js-crosshair" x1="${m.left}" y1="${m.top}" x2="${m.left}" y2="${m.top + innerH}" stroke="rgba(247,242,231,0.55)" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>
      <circle class="js-active-dot" cx="${m.left}" cy="${m.top}" r="5.5" fill="#fbf7ee" stroke="#13221b" stroke-width="2" opacity="0"/>
    </svg>
    <div class="chart-tooltip" id="ratio-tooltip" hidden></div>`;

    const svg = $('svg', host);
    const tool = $('#ratio-tooltip', host);
    const cross = $('.js-crosshair', svg);
    const activeDot = $('.js-active-dot', svg);
    let current = n - 1;

    function hide() {
      tool.hidden = true;
      cross.setAttribute('opacity', '0');
      activeDot.setAttribute('opacity', '0');
    }
    function showAt(index, announce = false) {
      current = clamp(index, 0, n - 1);
      const d = data[current];
      const px = X(current);
      const py = Y(d[1]);
      cross.setAttribute('x1', px.toFixed(1));
      cross.setAttribute('x2', px.toFixed(1));
      cross.setAttribute('opacity', '1');
      activeDot.setAttribute('cx', px.toFixed(1));
      activeDot.setAttribute('cy', py.toFixed(1));
      activeDot.setAttribute('opacity', '1');
      const urate = typeof d[4] === 'number' ? `${d[4].toFixed(1)}%` : 'n/a';
      const vrate = typeof d[5] === 'number' ? `${d[5].toFixed(1)}%` : 'n/a';
      tool.innerHTML = `
        <div class="tt-month">${monthLong(d[0])}</div>
        <div class="tt-main"><strong>${d[1].toFixed(2)}</strong><span>unemployed people per open job</span></div>
        <div class="tt-row"><span>Unemployed</span><strong>${fmtInt(d[2])}</strong></div>
        <div class="tt-row"><span>Open jobs</span><strong>${fmtInt(d[3])}</strong></div>
        <div class="tt-row"><span>Official rate (R4, SA)</span><strong class="tt-green">${urate}</strong></div>
        <div class="tt-row"><span>Job vacancy rate</span><strong>${vrate}</strong></div>`;
      tool.hidden = false;
      tool.style.left = '0px';
      tool.style.top = '0px';
      tooltipPosition(tool, px, py, W, H);
      if (announce) {
        setStatus('ratio-status', `${monthLong(d[0])}: ${d[1].toFixed(2)} unemployed people per open job. ${fmtInt(d[2])} unemployed, ${fmtInt(d[3])} open jobs. Official rate ${urate}, vacancy rate ${vrate}.`);
      }
    }

    svg.addEventListener('pointermove', (event) => {
      const loc = svgPoint(svg, event);
      const ratioPos = (loc.x - m.left) / innerW;
      showAt(Math.round(ratioPos * (n - 1)));
    });
    svg.addEventListener('pointerdown', (event) => {
      const loc = svgPoint(svg, event);
      const ratioPos = (loc.x - m.left) / innerW;
      showAt(Math.round(ratioPos * (n - 1)));
    });
    svg.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'touch') hide();
    });
    svg.addEventListener('focus', () => showAt(current, true));
    svg.addEventListener('blur', () => { hide(); setStatus('ratio-status', ''); });
    svg.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { hide(); return; }
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      if (event.key === 'ArrowLeft') current = Math.max(0, current - 1);
      if (event.key === 'ArrowRight') current = Math.min(n - 1, current + 1);
      if (event.key === 'Home') current = 0;
      if (event.key === 'End') current = n - 1;
      showAt(current, true);
    });
    if (host._outsideAbort) host._outsideAbort.abort();
    host._outsideAbort = new AbortController();
    document.addEventListener('pointerdown', (event) => {
      if (!host.contains(event.target) && !tool.hidden) hide();
    }, { signal: host._outsideAbort.signal });
  }

  function renderRatioTable() {
    const host = $('#ratio-table');
    if (!host) return;
    const data = DATA.ratio.Canada;
    const latestYear = last(data)[0].slice(0, 4);
    const byYear = new Map();
    data.forEach((d) => {
      const year = d[0].slice(0, 4);
      if (!byYear.has(year)) byYear.set(year, []);
      byYear.get(year).push(d);
    });
    const rows = Array.from(byYear.entries()).map(([year, points]) => {
      const ratios = points.map((p) => p[1]);
      const label = year === latestYear ? `${year} YTD` : year;
      return `<tr>
        <td>${label}</td>
        <td>${mean(ratios).toFixed(2)}</td>
        <td>${Math.min(...ratios).toFixed(2)}</td>
        <td>${Math.max(...ratios).toFixed(2)}</td>
        <td>${fmtInt(mean(points.map((p) => p[2])))}</td>
        <td>${fmtInt(mean(points.map((p) => p[3])))}</td>
      </tr>`;
    }).join('');
    host.innerHTML = `<table>
      <caption class="sr-only">Yearly average, low and high unemployed people per open job in Canada</caption>
      <thead><tr><th scope="col">Year</th><th scope="col">Avg ratio</th><th scope="col">Low</th><th scope="col">High</th><th scope="col">Avg unemployed</th><th scope="col">Avg open jobs</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }

  /* ───────────────────────── Long view chart ───────────────────────── */

  function renderHistoryChart() {
    const host = $('#history-chart');
    if (!host) return;
    const raw = DATA.rates.Canada;
    const r8 = rollingAvg(raw.R8);
    const r4 = rollingAvg(raw.R4);
    const r1 = rollingAvg(raw.R1);
    const map4 = new Map(r4);
    const map1 = new Map(r1);
    const dates = r8.map((p) => p[0]).filter((d) => d >= '1998-01' && map4.has(d) && map1.has(d));
    const pts = dates.map((date) => ({ date, r8: 0, r4: 0, r1: 0 }));
    const map8 = new Map(r8);
    pts.forEach((p) => { p.r8 = map8.get(p.date); p.r4 = map4.get(p.date); p.r1 = map1.get(p.date); });

    const W = Math.max(290, Math.round(host.clientWidth || 760));
    const narrow = W < 620;
    const H = narrow ? 320 : 404;
    const m = { top: 24, right: narrow ? 64 : 78, bottom: 34, left: narrow ? 38 : 44 };
    const innerW = W - m.left - m.right;
    const innerH = H - m.top - m.bottom;
    const n = pts.length;
    const maxY = Math.ceil((Math.max(...pts.map((p) => p.r8)) * 1.04) / 2) * 2;
    const X = (i) => m.left + (i / (n - 1)) * innerW;
    const Y = (v) => m.top + innerH - (v / maxY) * innerH;

    const pathFor = (key) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${X(i).toFixed(1)} ${Y(p[key]).toFixed(1)}`).join(' ');
    const p8 = pathFor('r8');
    const p4 = pathFor('r4');
    const p1 = pathFor('r1');
    const gapArea = `${p8} ${pts.slice().reverse().map((p, ri) => `L${X(n - 1 - ri).toFixed(1)} ${Y(p.r4).toFixed(1)}`).join(' ')} Z`;

    const yTicks = [];
    for (let t = 0; t <= maxY; t += 2) yTicks.push(t);
    const grid = yTicks.map((t) => `<line x1="${m.left}" y1="${Y(t).toFixed(1)}" x2="${W - m.right}" y2="${Y(t).toFixed(1)}" class="grid-line"/>
      <text x="${m.left - 7}" y="${(Y(t) + 3.5).toFixed(1)}" text-anchor="end" class="axis-label">${t}%</text>`).join('');

    const tickYears = narrow ? [2000, 2006, 2012, 2018, 2024] : [1998, 2002, 2006, 2010, 2014, 2018, 2022, 2026];
    const xTicks = tickYears.map((year) => {
      const idx = pts.findIndex((p) => p.date >= `${year}-01`);
      if (idx < 0) return '';
      return `<line x1="${X(idx).toFixed(1)}" y1="${H - m.bottom}" x2="${X(idx).toFixed(1)}" y2="${H - m.bottom + 5}" class="axis-base"/>
        <text x="${X(idx).toFixed(1)}" y="${H - 12}" text-anchor="middle" class="axis-label">${year}</text>`;
    }).join('');

    const end = pts[n - 1];
    const xEnd = X(n - 1);
    const labelX = xEnd + 9;
    const endLabels = [
      { key: 'r8', short: 'R8', color: '#df4f2b', y: Y(end.r8), value: end.r8 },
      { key: 'r4', short: 'R4', color: '#16705a', y: Y(end.r4), value: end.r4 },
      { key: 'r1', short: 'R1', color: '#b97f17', y: Y(end.r1), value: end.r1 },
    ].map((item) => `
      <line x1="${(xEnd + 1).toFixed(1)}" y1="${item.y.toFixed(1)}" x2="${(labelX - 2).toFixed(1)}" y2="${item.y.toFixed(1)}" stroke="${item.color}" stroke-width="2.5" stroke-linecap="round"/>
      <text x="${labelX.toFixed(1)}" y="${(item.y + 3.4).toFixed(1)}" class="chart-annotation" style="font-weight:600;fill:${item.color}">${item.short} ${item.value.toFixed(1)}%</text>`).join('');

    const gap = end.r8 - end.r4;
    const gapAnnotation = narrow ? '' : `<text x="${(m.left + 8).toFixed(1)}" y="${(m.top + 15).toFixed(1)}" class="chart-annotation annotation-halo" style="fill:var(--red-deep);font-weight:600">R8 − R4 = +${gap.toFixed(1)} pts</text>`;

    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" tabindex="0" aria-describedby="chart-hint-history"
      aria-label="Line chart of 12-month average unemployment rates in Canada from 1998 to ${monthShort(end.date)}. R8 broadest is ${end.r8.toFixed(1)} percent, R4 official is ${end.r4.toFixed(1)} percent, and R1 long-term is ${end.r1.toFixed(1)} percent.">
      ${grid}
      ${xTicks}
      <path d="${gapArea}" fill="rgba(223,79,43,0.15)"/>
      <path d="${p1}" fill="none" stroke="#b97f17" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      <path d="${p4}" fill="none" stroke="#16705a" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      <path d="${p8}" fill="none" stroke="#df4f2b" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      ${endLabels}
      ${gapAnnotation}
      <line class="js-crosshair" x1="${m.left}" y1="${m.top}" x2="${m.left}" y2="${m.top + innerH}" stroke="rgba(20,32,26,0.5)" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>
      <circle class="js-dot-r8" cx="${m.left}" cy="${m.top}" r="4.5" fill="#df4f2b" stroke="#fbf7ee" stroke-width="2" opacity="0"/>
      <circle class="js-dot-r4" cx="${m.left}" cy="${m.top}" r="4.5" fill="#16705a" stroke="#fbf7ee" stroke-width="2" opacity="0"/>
      <circle class="js-dot-r1" cx="${m.left}" cy="${m.top}" r="4.2" fill="#b97f17" stroke="#fbf7ee" stroke-width="2" opacity="0"/>
    </svg>
    <div class="chart-tooltip" id="history-tooltip" hidden></div>`;

    const svg = $('svg', host);
    const tool = $('#history-tooltip', host);
    const cross = $('.js-crosshair', svg);
    const dots = { r8: $('.js-dot-r8', svg), r4: $('.js-dot-r4', svg), r1: $('.js-dot-r1', svg) };
    let current = n - 1;

    function hide() {
      tool.hidden = true;
      cross.setAttribute('opacity', '0');
      Object.values(dots).forEach((dot) => dot.setAttribute('opacity', '0'));
    }
    function showAt(index, announce = false) {
      current = clamp(index, 0, n - 1);
      const p = pts[current];
      const px = X(current);
      cross.setAttribute('x1', px.toFixed(1));
      cross.setAttribute('x2', px.toFixed(1));
      cross.setAttribute('opacity', '1');
      Object.entries(dots).forEach(([key, dot]) => {
        dot.setAttribute('cx', px.toFixed(1));
        dot.setAttribute('cy', Y(p[key]).toFixed(1));
        dot.setAttribute('opacity', '1');
      });
      tool.innerHTML = `
        <div class="tt-month">${monthLong(p.date)} · 12-month average</div>
        <div class="tt-row"><span>R8 · broadest</span><strong class="tt-red">${p.r8.toFixed(1)}%</strong></div>
        <div class="tt-row"><span>R4 · official</span><strong class="tt-green">${p.r4.toFixed(1)}%</strong></div>
        <div class="tt-row"><span>R1 · long-term</span><strong class="tt-gold">${p.r1.toFixed(1)}%</strong></div>
        <div class="tt-row"><span>Gap (R8 − R4)</span><strong>+${(p.r8 - p.r4).toFixed(1)} pts</strong></div>`;
      tool.hidden = false;
      tool.style.left = '0px';
      tool.style.top = '0px';
      tooltipPosition(tool, px, Y(p.r8), W, H);
      if (announce) {
        setStatus('history-status', `${monthLong(p.date)}, 12-month average: R8 ${p.r8.toFixed(1)} percent, R4 ${p.r4.toFixed(1)} percent, R1 ${p.r1.toFixed(1)} percent, gap ${(p.r8 - p.r4).toFixed(1)} points.`);
      }
    }

    svg.addEventListener('pointermove', (event) => {
      const loc = svgPoint(svg, event);
      showAt(Math.round(((loc.x - m.left) / innerW) * (n - 1)));
    });
    svg.addEventListener('pointerdown', (event) => {
      const loc = svgPoint(svg, event);
      showAt(Math.round(((loc.x - m.left) / innerW) * (n - 1)));
    });
    svg.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'touch') hide();
    });
    svg.addEventListener('focus', () => showAt(current, true));
    svg.addEventListener('blur', () => { hide(); setStatus('history-status', ''); });
    svg.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { hide(); return; }
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      if (event.key === 'ArrowLeft') current = Math.max(0, current - 1);
      if (event.key === 'ArrowRight') current = Math.min(n - 1, current + 1);
      if (event.key === 'Home') current = 0;
      if (event.key === 'End') current = n - 1;
      showAt(current, true);
    });
    if (host._outsideAbort) host._outsideAbort.abort();
    host._outsideAbort = new AbortController();
    document.addEventListener('pointerdown', (event) => {
      if (!host.contains(event.target) && !tool.hidden) hide();
    }, { signal: host._outsideAbort.signal });
  }

  function renderHistoryTable() {
    const host = $('#history-table');
    if (!host) return;
    const raw = DATA.rates.Canada;
    const r8 = new Map(rollingAvg(raw.R8));
    const r4 = new Map(rollingAvg(raw.R4));
    const r1 = new Map(rollingAvg(raw.R1));
    const dates = Array.from(r8.keys()).filter((d) => d >= '1998-01' && r4.has(d) && r1.has(d));
    const byYear = new Map();
    dates.forEach((date) => {
      const year = date.slice(0, 4);
      if (!byYear.has(year)) byYear.set(year, []);
      byYear.get(year).push({ r8: r8.get(date), r4: r4.get(date), r1: r1.get(date) });
    });
    const years = Array.from(byYear.keys());
    const latestYear = last(years);
    const rows = years.map((year) => {
      const list = byYear.get(year);
      const avg8 = mean(list.map((x) => x.r8));
      const avg4 = mean(list.map((x) => x.r4));
      const avg1 = mean(list.map((x) => x.r1));
      const label = year === latestYear ? `${year} YTD` : year;
      return `<tr><td>${label}</td><td>${avg8.toFixed(1)}%</td><td>${avg4.toFixed(1)}%</td><td>${avg1.toFixed(1)}%</td><td>+${(avg8 - avg4).toFixed(1)}</td></tr>`;
    }).join('');
    host.innerHTML = `<table>
      <caption class="sr-only">Yearly average R8, R4 and R1 unemployment rates in Canada</caption>
      <thead><tr><th scope="col">Year</th><th scope="col">R8 · broadest</th><th scope="col">R4 · official</th><th scope="col">R1 · long-term</th><th scope="col">Gap R8−R4</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }

  /* ───────────────────────── Provinces ───────────────────────── */

  const PROVINCE_MAX = 4.6;

  function provinceOrder() {
    return ['Canada', ...SUMMARY.provinces.map((p) => p.geo)];
  }

  function renderProvinceList() {
    const host = $('#province-list');
    if (!host) return;
    host.setAttribute('role', 'radiogroup');
    host.setAttribute('aria-label', 'Provinces ranked by unemployed people per open job');
    const canada = { geo: 'Canada', ratio: last(DATA.ratio.Canada)[1] };
    const provinces = SUMMARY.provinces
      .map((p) => ({ geo: p.geo, ratio: p.point[1] }))
      .sort((a, b) => a.ratio - b.ratio);
    const rows = [canada, ...provinces];
    host.innerHTML = rows.map((row) => {
      const active = row.geo === state.selectedProvince;
      const width = clamp((row.ratio / PROVINCE_MAX) * 100, 0, 100);
      return `<button type="button" class="prov-row${active ? ' is-active' : ''}" data-geo="${escapeHtml(row.geo)}" role="radio" aria-checked="${active}" tabindex="${active ? '0' : '-1'}">
        <span class="prov-row-name">${escapeHtml(row.geo)}</span>
        <span class="prov-track">
          <span class="prov-bar" style="width:${width.toFixed(1)}%"></span>
          <span class="prov-track-line" style="left:${((1 / PROVINCE_MAX) * 100).toFixed(2)}%"></span>
        </span>
        <span class="prov-value">${row.ratio.toFixed(2)}</span>
      </button>`;
    }).join('');
  }

  function provinceSparkSvg(series, color) {
    const w = 400;
    const h = 112;
    const padX = 2;
    const padTop = 8;
    const padBottom = 10;
    const values = series.map((p) => p[1]);
    const max = Math.max(1.2, Math.ceil((Math.max(...values) * 1.05) * 2) / 2);
    const x = (i) => padX + (i / (values.length - 1)) * (w - padX * 2);
    const y = (v) => h - padBottom - (v / max) * (h - padTop - padBottom);
    let line = '';
    values.forEach((v, i) => { line += `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)} `; });
    const area = `${line}L${x(values.length - 1).toFixed(1)} ${h - padBottom} L${x(0).toFixed(1)} ${h - padBottom} Z`;
    const base = y(1);
    return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Unemployed people per open job in this province, 2015 to ${monthShort(last(series)[0])}. Dashed line marks 1.0." focusable="false">
      <path d="${area}" fill="${hexToRgba(color, 0.16)}"/>
      <line x1="${padX}" y1="${base.toFixed(1)}" x2="${w - padX}" y2="${base.toFixed(1)}" stroke="rgba(247,242,231,0.46)" stroke-width="1" stroke-dasharray="4 4"/>
      <path d="${line}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      <circle cx="${x(values.length - 1).toFixed(1)}" cy="${y(values[values.length - 1]).toFixed(1)}" r="3.4" fill="${color}" stroke="#0e4b3a" stroke-width="2"/>
    </svg>`;
  }

  function renderProvinceDetail() {
    const host = $('#province-detail');
    if (!host) return;
    const geo = state.selectedProvince;
    const series = DATA.ratio[geo];
    const latest = last(series);
    const national = last(DATA.ratio.Canada);
    const r4 = last(DATA.lfs[geo].unemployment_rate);
    const r8avg = avg12(DATA.rates[geo].R8);
    const r8latest = last(DATA.rates[geo].R8);
    const jv = last(DATA.jv[geo].vacancy_rate);
    const low = minPoint(series);
    const below = series.filter((p) => p[1] < 1).length;
    const isCanada = geo === 'Canada';

    let compare;
    if (isCanada) {
      const lowP = SUMMARY.lowestProvince;
      const highP = SUMMARY.highestProvince;
      compare = `<strong>National benchmark.</strong> Every province sits above the 1.0 line today. ${escapeHtml(lowP.geo)} is lowest at ${lowP.point[1].toFixed(2)}; ${escapeHtml(highP.geo)} is highest at ${highP.point[1].toFixed(2)}.`;
    } else {
      const delta = latest[1] - national[1];
      const relation = Math.abs(delta) < 0.005
        ? 'level with'
        : delta > 0
          ? `${delta.toFixed(2)} above`
          : `${Math.abs(delta).toFixed(2)} below`;
      compare = `<strong>${relation}</strong> the national ratio of ${national[1].toFixed(2)}.`;
    }

    const belowText = below === 0 ? 'none' : `${below} month${below === 1 ? '' : 's'}`;
    const order = provinceOrder();
    const index = Math.max(0, order.indexOf(geo));
    const prevGeo = order[(index - 1 + order.length) % order.length];
    const nextGeo = order[(index + 1) % order.length];

    host.dataset.selectedProvince = geo;
    host.innerHTML = `
      <div class="detail-nav" aria-label="Browse provinces">
        <button type="button" class="detail-nav-btn" data-prov-step="-1" aria-label="Previous: ${escapeHtml(prevGeo)}">← Previous</button>
        <button type="button" class="detail-nav-btn detail-nav-back" data-prov-back aria-label="Back to all provinces">All provinces</button>
        <button type="button" class="detail-nav-btn" data-prov-step="1" aria-label="Next: ${escapeHtml(nextGeo)}">Next →</button>
      </div>
      <div class="prov-kicker">
        <span>${isCanada ? 'Canada · national benchmark' : 'Province · selected'}</span>
        <span class="tag">${monthShort(latest[0])}</span>
      </div>
      <h3 class="prov-name">${escapeHtml(geo)}</h3>
      <div class="prov-ratio-line">
        <span class="prov-ratio">${latest[1].toFixed(2)}</span>
        <span class="prov-ratio-unit">unemployed people<br>per open job</span>
      </div>
      <p class="prov-compare">${compare}</p>
      <div class="prov-stats">
        <div class="prov-stat">
          <span class="prov-stat-value">${r4[1].toFixed(1)}%</span>
          <span class="prov-stat-label">R4 official<br>${monthShort(r4[0])} · seasonally adjusted</span>
        </div>
        <div class="prov-stat">
          <span class="prov-stat-value">${r8avg.value.toFixed(1)}%</span>
          <span class="prov-stat-label">R8 broadest<br>12-mo avg to ${monthShort(r8avg.asOf)}</span>
        </div>
        <div class="prov-stat">
          <span class="prov-stat-value">${jv[1].toFixed(1)}%</span>
          <span class="prov-stat-label">Vacancy rate<br>${monthShort(jv[0])} · SA</span>
        </div>
      </div>
      <div class="prov-spark">
        ${provinceSparkSvg(series, '#f08a68')}
        <div class="prov-spark-label"><span>Unemployed per open job</span><span>2015 – ${monthShort(latest[0])} · dashed = 1.0</span></div>
      </div>
      <p class="prov-record">
        Lowest since 2015: <strong>${low[1].toFixed(2)}</strong> (${monthShort(low[0])}) · Months below 1.0: <strong>${belowText}</strong> · R8 latest month: <strong>${r8latest[1].toFixed(1)}%</strong>
      </p>`;
    setStatus('province-status', `${isCanada ? 'Canada' : geo}: ${latest[1].toFixed(2)} unemployed people per open job, ${monthShort(latest[0])}. Official rate ${r4[1].toFixed(1)} percent, R8 12-month average ${r8avg.value.toFixed(1)} percent, vacancy rate ${jv[1].toFixed(1)} percent.`);
  }

  function selectProvince(geo, options = {}) {
    if (!DATA.ratio[geo]) return;
    const changed = state.selectedProvince !== geo;
    state.selectedProvince = geo;
    const list = $('#province-list');
    const rows = $$('.prov-row', list);
    rows.forEach((row) => {
      const active = row.dataset.geo === geo;
      row.classList.toggle('is-active', active);
      row.setAttribute('aria-checked', String(active));
      row.tabIndex = active ? 0 : -1;
    });
    if (changed) renderProvinceDetail();
    if (options.focusStep) {
      const btn = $(`[data-prov-step="${options.focusStep}"]`, $('#province-detail'));
      if (btn) btn.focus({ preventScroll: true });
    }
    if (options.scroll && isNarrow()) {
      const detail = $('#province-detail');
      setTimeout(() => {
        detail.scrollIntoView({ behavior: REDUCED.matches ? 'auto' : 'smooth', block: 'start' });
        if (options.focusDetail) detail.focus({ preventScroll: true });
      }, 30);
    }
  }

  function setupProvinceEvents() {
    const list = $('#province-list');
    if (!list) return;
    list.addEventListener('click', (event) => {
      const row = event.target.closest('.prov-row');
      if (!row) return;
      const keyboard = event.detail === 0;
      selectProvince(row.dataset.geo, { scroll: true, focusDetail: keyboard });
    });
    list.addEventListener('keydown', (event) => {
      const rows = $$('.prov-row', list);
      handleRadioArrows(event, rows, (row) => {
        selectProvince(row.dataset.geo);
        row.focus({ preventScroll: true });
      });
    });
    const detail = $('#province-detail');
    if (detail) {
      detail.addEventListener('click', (event) => {
        if (event.target.closest('[data-prov-back]')) {
          const activeRow = $$('.prov-row', list).find((row) => row.dataset.geo === state.selectedProvince);
          list.scrollIntoView({ behavior: REDUCED.matches ? 'auto' : 'smooth', block: 'start' });
          if (activeRow) activeRow.focus({ preventScroll: true });
          return;
        }
        const button = event.target.closest('[data-prov-step]');
        if (!button) return;
        const order = provinceOrder();
        const index = Math.max(0, order.indexOf(state.selectedProvince));
        const step = Number(button.dataset.provStep);
        const next = order[(index + step + order.length) % order.length];
        selectProvince(next, { focusStep: step });
      });
    }
  }

  /* ───────────────────────── Industries ───────────────────────── */

  function sectorCode(industry) {
    const match = industry.match(/\[([^\]]+)\]$/);
    return match ? match[1] : '';
  }
  function sectorFullName(industry) {
    return industry.replace(/\s*\[[^\]]+\]$/, '');
  }

  function renderSectorReadout() {
    const host = $('#sector-readout');
    if (!host) return;
    const sectors = DATA.sectors.industries;
    const totalRate = DATA.sectors.total.vacancy_rate;
    const sector = sectors.find((item) => sectorCode(item.industry) === state.selectedSector) || sectors[0];
    if (!sector) return;
    const rate = sector.vacancy_rate;
    const delta = rate - totalRate;
    const roundedDelta = Math.round(delta * 10) / 10;
    const deltaText = Math.abs(roundedDelta) < 0.05
      ? '0.0 pts'
      : `${roundedDelta > 0 ? '+' : '−'}${Math.abs(roundedDelta).toFixed(1)} pts`;
    host.innerHTML = `
      <div class="sector-readout-head">
        <span class="callout-kicker">Selected industry</span>
        <strong>${escapeHtml(sectorFullName(sector.industry))}</strong>
      </div>
      <div class="sector-readout-grid">
        <span><small>Vacancy rate</small><strong>${rate.toFixed(1)}%</strong></span>
        <span><small>Open jobs</small><strong>${fmtInt(sector.vacancies || 0)}</strong></span>
        <span><small>Offered wage</small><strong>${fmtWage(sector.wage)}</strong></span>
        <span><small>vs. ${totalRate.toFixed(1)}% all-industries</small><strong>${deltaText}</strong></span>
      </div>`;
  }

  function selectSector(code, options = {}) {
    const sectors = DATA.sectors.industries;
    if (!sectors.some((item) => sectorCode(item.industry) === code)) return;
    state.selectedSector = code;
    const listHost = $('#sector-list');
    const rows = $$('.sector-row', listHost);
    rows.forEach((row) => {
      const active = row.dataset.code === code;
      row.classList.toggle('is-selected', active);
      row.setAttribute('aria-checked', String(active));
      row.tabIndex = active ? 0 : -1;
      if (active && options.focus) row.focus({ preventScroll: true });
    });
    renderSectorReadout();
  }

  function setupSectorEvents() {
    const list = $('#sector-list');
    if (!list) return;
    list.addEventListener('click', (event) => {
      const row = event.target.closest('.sector-row');
      if (!row) return;
      selectSector(row.dataset.code);
    });
    list.addEventListener('keydown', (event) => {
      const rows = $$('.sector-row', list);
      handleRadioArrows(event, rows, (row) => selectSector(row.dataset.code, { focus: true }));
    });
  }

  function renderSectors() {
    const listHost = $('#sector-list');
    const aside = $('#industry-aside');
    if (!listHost || !aside) return;
    listHost.setAttribute('role', 'radiogroup');
    listHost.setAttribute('aria-label', 'Job vacancy rate by industry, highest to lowest');
    const sectors = DATA.sectors.industries;
    const total = DATA.sectors.total;
    const totalRate = total.vacancy_rate;
    const maxScale = 6;
    const lineLeft = `${((totalRate / maxScale) * 100).toFixed(2)}%`;
    if (!state.selectedSector || !sectors.some((item) => sectorCode(item.industry) === state.selectedSector)) {
      state.selectedSector = sectorCode(sectors[0].industry);
    }

    listHost.innerHTML = sectors.map((sector) => {
      const code = sectorCode(sector.industry);
      const shortName = SECTOR_SHORT[code] || sectorFullName(sector.industry);
      const rate = sector.vacancy_rate;
      const above = rate > totalRate;
      const active = code === state.selectedSector;
      const width = clamp((rate / maxScale) * 100, 0, 100);
      return `<button type="button" class="sector-row${above ? ' is-above' : ''}${active ? ' is-selected' : ''}" data-code="${escapeHtml(code)}" role="radio" aria-checked="${active}" tabindex="${active ? '0' : '-1'}">
        <span class="sector-name">${escapeHtml(shortName)}</span>
        <span class="sector-track">
          <span class="sector-bar" style="width:${width.toFixed(1)}%"></span>
          <span class="sector-line" style="left:${lineLeft}"></span>
        </span>
        <span class="sector-value">${rate.toFixed(1)}%</span>
      </button>`;
    }).join('');
    renderSectorReadout();

    const top = sectors[0];
    const most = sectors.reduce((best, sector) => ((sector.vacancies || 0) > (best.vacancies || 0) ? sector : best), sectors[0]);
    const lowest = sectors[sectors.length - 1];
    const quarter = quarterLabel(DATA.sectors.quarter);

    aside.innerHTML = `
      <div class="callout-card callout-card--red">
        <span class="callout-kicker">Highest vacancy rate</span>
        <h3>${escapeHtml(sectorFullName(top.industry))}</h3>
        <div class="callout-big">${top.vacancy_rate.toFixed(1)}<span>%</span></div>
        <p>${fmtInt(top.vacancies || 0)} open jobs · offered wage <strong>${fmtWage(top.wage)}</strong>, ${top.wage < total.wage ? `below the all-industries average of ${fmtWage(total.wage)}` : `against an all-industries average of ${fmtWage(total.wage)}`}.</p>
      </div>
      <div class="callout-card">
        <span class="callout-kicker">Most open jobs</span>
        <h3>${escapeHtml(sectorFullName(most.industry))}</h3>
        <div class="callout-big">${fmtInt(most.vacancies || 0)}</div>
        <p>${most.vacancy_rate.toFixed(1)}% vacancy rate · offered wage <strong>${fmtWage(most.wage)}</strong>. A staffing problem worth taking seriously.</p>
      </div>
      <div class="callout-card">
        <span class="callout-kicker">Lowest vacancy rate</span>
        <h3>${escapeHtml(sectorFullName(lowest.industry))}</h3>
        <div class="callout-big">${lowest.vacancy_rate.toFixed(1)}<span>%</span></div>
        <p>${fmtInt(lowest.vacancies || 0)} open jobs · offered wage <strong>${fmtWage(lowest.wage)}</strong> · ${quarter}, unadjusted.</p>
      </div>
      <p class="aside-note">
        High vacancies in a low-wage industry can be a pay problem wearing a shortage costume. High vacancies
        in health care are a different, harder problem. Neither is a national labour shortage.
      </p>`;
  }

  /* ───────────────────────── Copy the receipt ───────────────────────── */

  function receiptText() {
    const s = SUMMARY;
    const [ratioDate, ratio, people, jobs] = s.latestRatio;
    const r8 = s.rateAvg.R8.value;
    const r4 = s.rateAvg.R4.value;
    return [
      'Canada’s labour market, in three numbers:',
      `• ${ratio.toFixed(2)} unemployed people per open job (${monthLong(ratioDate)}, seasonally adjusted; ${fmtInt(people)} unemployed, ${fmtInt(jobs)} open jobs).`,
      `• Official unemployment (R4): ${s.latestLfsRate[1].toFixed(1)}% (${monthShort(s.lfsMonth)}, seasonally adjusted).`,
      `• Broadest measure (R8): ${r8.toFixed(1)}% (unadjusted 12-month average to ${monthShort(s.ratesMonth)}; latest month ${s.rateLatest.R8[1].toFixed(1)}%).`,
      `• R4 12-month average: ${r4.toFixed(1)}% (unadjusted). A real aggregate shortage would put the ratio below 1.0; it has never happened nationally since April 2015.`,
      'Source: Statistics Canada tables 14-10-0077-01, 14-10-0287-01 and 14-10-0432-01.',
    ].join('\n');
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    area.remove();
    return ok;
  }

  function showReceiptDialog(text) {
    const dialog = $('#receipt-dialog');
    const area = $('#receipt-text');
    if (!dialog || !area || typeof dialog.showModal !== 'function') return;
    area.value = text;
    dialog.showModal();
    area.focus();
    area.select();
  }

  function setupCopy() {
    const dialog = $('#receipt-dialog');
    const close = $('#receipt-dialog-close');
    if (dialog && close) {
      close.addEventListener('click', () => dialog.close());
      dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
    }
    const buttons = [$('#copy-receipt'), $('#copy-receipt-bottom')].filter(Boolean);
    buttons.forEach((button) => {
      if (button.id === 'copy-receipt') button.dataset.original = button.textContent;
      else button.dataset.original = button.innerHTML;
      button.addEventListener('click', async () => {
        const receipt = receiptText();
        let ok = false;
        try { ok = await copyText(receipt); } catch (_) { ok = false; }
        window.clearTimeout(Number(button.dataset.timer || 0));
        if (button.id === 'copy-receipt') {
          button.textContent = ok ? 'Copied ✓' : 'Could not copy — try again';
        } else {
          button.innerHTML = ok
            ? '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8.5 3.2 3.2L13 4.5"/></svg> Copied to clipboard'
            : 'Could not copy — try again';
        }
        setStatus('copy-status', ok ? 'Receipt copied to the clipboard.' : 'Could not copy. The receipt text is open so you can copy it manually.');
        button.classList.toggle('is-copied', ok);
        if (!ok) showReceiptDialog(receipt);
        button.dataset.timer = String(window.setTimeout(() => {
          button.innerHTML = button.dataset.original;
          button.classList.remove('is-copied');
        }, 2400));
      });
    });
  }

  /* ───────────────────────── Init & resize ───────────────────────── */

  function setupModeButtons() {
    $$('[data-rate-mode]').forEach((button) => {
      button.addEventListener('click', () => {
        if (state.rateMode === button.dataset.rateMode) return;
        state.rateMode = button.dataset.rateMode;
        renderRates();
      });
    });
  }

  function init(data) {
    DATA = data;
    state.data = data;
    SUMMARY = computeSummary();

    setupBindings();
    renderScoreSparks();
    setupModeButtons();
    setupRateEvents();
    renderRates();
    renderRatioChart();
    renderRatioTable();
    renderHistoryChart();
    renderHistoryTable();
    renderProvinceList();
    setupProvinceEvents();
    renderProvinceDetail();
    setupSectorEvents();
    renderSectors();
    setupCopy();

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        renderRatioChart();
        renderHistoryChart();
      }, 160);
    });
  }

  function setupNav() {
    const header = $('#site-header');
    const toggle = $('#nav-toggle');
    const panel = $('#mobile-nav');
    if (!header || !toggle || !panel) return;
    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close section menu' : 'Open section menu');
      panel.hidden = !open;
    };
    toggle.addEventListener('click', () => setOpen(panel.hidden));
    panel.addEventListener('click', (event) => { if (event.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !panel.hidden) { setOpen(false); toggle.focus(); }
    });
    document.addEventListener('pointerdown', (event) => {
      if (!panel.hidden && !header.contains(event.target)) setOpen(false);
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 1000 && !panel.hidden) setOpen(false);
    });

    const sectionIds = ['ladder', 'ratio', 'provinces', 'long-view', 'industries', 'claim-test', 'method'];
    const links = $$('.nav a[href^="#"], .mobile-nav a[href^="#"]');
    const status = $('.header-status');
    let ticking = false;
    const update = () => {
      ticking = false;
      let activeId = '';
      sectionIds.forEach((id) => {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 190) activeId = id;
      });
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (atBottom) activeId = 'method';
      links.forEach((link) => {
        if (link.getAttribute('href') === `#${activeId}`) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
      if (status) {
        if (activeId === 'method') status.setAttribute('aria-current', 'location');
        else status.removeAttribute('aria-current');
      }
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
  }

  let loading = false;

  async function boot() {
    if (loading) return;
    loading = true;
    const alert = $('#data-error');
    try {
      const response = await fetch('./data/labour.json', { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (alert) alert.hidden = true;
      init(data);
    } catch (error) {
      console.error('The Shortage Check: could not load labour.json', error);
      if (alert) alert.hidden = false;
    } finally {
      loading = false;
    }
  }

  function start() {
    setupNav();
    const retry = $('#data-retry');
    if (retry) retry.addEventListener('click', () => {
      const alert = $('#data-error');
      if (alert) alert.hidden = true;
      boot();
    });
    boot();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
