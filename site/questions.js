/* ═══════════════════════════════════════════════════════════════
   The Shortage Check — "Who is left out?" section bindings
   Data: ./data/questions.json (Statistics Canada tables + LFS PUMF)
   ═══════════════════════════════════════════════════════════════ */

(() => {
  'use strict';

  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const INT = new Intl.NumberFormat('en-CA', { maximumFractionDigits: 0 });

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function ym(value) {
    const [y, m] = String(value).split('-').map(Number);
    return { y, m };
  }

  function monthShort(value) {
    const { y, m } = ym(value);
    return `${MONTHS_SHORT[m - 1]} ${y}`;
  }

  function rangeLabel(start, end) {
    if (!start || !end) return '';
    const a = ym(start);
    const b = ym(end);
    if (a.y === b.y) return `${MONTHS_SHORT[a.m - 1]}–${MONTHS_SHORT[b.m - 1]} ${b.y}`;
    return `${MONTHS_SHORT[a.m - 1]} ${a.y}–${MONTHS_SHORT[b.m - 1]} ${b.y}`;
  }

  const pct1 = (value) => `${Number(value).toFixed(1)}%`;
  const pct2 = (value) => `${Number(value).toFixed(2)}%`;
  const pct3 = (value) => `${Number(value).toFixed(3)}%`;
  const int = (value) => INT.format(Math.round(Number(value) || 0));
  const millions = (value) => {
    const n = Number(value) / 1e6;
    return `${n >= 10 ? n.toFixed(2) : n.toFixed(1)} million`;
  };

  function buildBindings(q) {
    const b = {};
    const imm = q.immigrant_landing;
    const age = q.age_context;
    const gender = q.gender_context;

    const groups = Object.fromEntries(imm.groups.map((g) => [g.key, g]));
    const rate = (key) => groups[key].rates['25_54'];
    const landedAll = imm.aggregates.landed_all.rates;
    const born = imm.aggregates.born_canada.rates;
    const born25 = rate('born_canada').unemployment;

    b['imm-month'] = monthShort(imm.month);
    b['imm-window'] = rangeLabel(imm.window_start, imm.window_end);
    b['imm-gap-le5'] = (rate('landed_le_5').unemployment - born25).toFixed(1);
    b['imm-gap-5-10'] = (rate('landed_5_10').unemployment - born25).toFixed(1);
    b['imm-gap-gt10'] = (rate('landed_gt_10').unemployment - born25).toFixed(1);
    b['imm-emp-15'] = pct1(landedAll['15_plus'].employment);
    b['imm-born-emp-15'] = pct1(born['15_plus'].employment);
    b['imm-emp-25'] = pct1(landedAll['25_54'].employment);
    b['imm-born-emp-25'] = pct1(born['25_54'].employment);
    b['imm-unemp-25'] = pct1(landedAll['25_54'].unemployment);
    b['imm-born-unemp-25'] = pct1(born['25_54'].unemployment);
    b['imm-unemp-le5'] = pct1(rate('landed_le_5').unemployment);
    b['imm-unemp-5-10'] = pct1(rate('landed_5_10').unemployment);
    b['imm-unemp-gt10'] = pct1(rate('landed_gt_10').unemployment);
    b['imm-share-landed-2554'] = pct1(imm.age_shares_15_plus.landed_all['25_54']);
    b['imm-share-born-2554'] = pct1(imm.age_shares_15_plus.born_canada['25_54']);
    b['imm-share-landed-1524'] = pct1(imm.age_shares_15_plus.landed_all['15_24']);
    b['imm-share-born-1524'] = pct1(imm.age_shares_15_plus.born_canada['15_24']);
    b['imm-std-landed-emp'] = pct1(imm.standardized_15_plus.landed_all.employment);
    b['imm-std-born-emp'] = pct1(imm.standardized_15_plus.born_canada.employment);
    b['imm-outside-pop'] = millions(imm.outside_comparison_groups.population_15_plus);
    b['imm-outside-share'] = pct1(imm.outside_comparison_groups.share_15_plus);
    b['imm-born-pop'] = millions(imm.aggregates.born_canada.population_15_plus);

    if (q.pumf_r5 && q.why_r5_moves) {
      const pumf = q.pumf_r5;
      const why = q.why_r5_moves;
      const g25 = pumf.scopes['25_54'].groups;
      const check = pumf.published_check;
      const keys = ['landed_le_10', 'landed_gt_10', 'non_immigrant'];
      b['pumf-month'] = monthShort(pumf.month);
      b['pumf-title'] = pumf.source.title;
      b['pumf-doi-text'] = pumf.source.doi;
      b['pumf-w-r4'] = pct3(check.pumf_weighted_r4_3dp);
      b['pumf-w-r5'] = pct3(check.pumf_weighted_r5_3dp);
      b['pumf-pub-r4'] = pct1(check.r4);
      b['pumf-pub-r5'] = pct1(check.r5);
      b['r5-gap-r4'] = g25.landed_le_10.gap_r4_vs_non_immigrant.toFixed(1);
      b['r5-gap-r5'] = g25.landed_le_10.gap_r5_vs_non_immigrant.toFixed(1);
      b['r5-gap-r4-exact'] = g25.landed_le_10.gap_r4_vs_non_immigrant.toFixed(2);
      b['r5-gap-r5-exact'] = g25.landed_le_10.gap_r5_vs_non_immigrant.toFixed(2);
      b['r5-delta-le10'] = '<0.1';
      b['pumf-sample-25'] = keys
        .map((k) => pumf.scopes['25_54'].groups[k].sample.discouraged)
        .join(' / ');
      b['pumf-sample-15'] = keys
        .map((k) => pumf.scopes['15_plus'].groups[k].sample.discouraged)
        .join(' / ');
      b['pumf-nonimm-pop'] = millions(pumf.scopes['15_plus'].groups.non_immigrant.weighted.population);
      b['pumf-disc-w-le10'] = int(g25.landed_le_10.weighted.discouraged);
      b['pumf-disc-w-gt10'] = int(g25.landed_gt_10.weighted.discouraged);
      b['why-month'] = monthShort(why.month);
      b['why-window'] = rangeLabel(why.window_start, why.window_end);
      b['why-r4-avg12'] = pct1(why.rates_avg12.R4);
      b['why-r8-avg12'] = pct1(why.rates_avg12.R8);
      b['why-disc'] = int(why.discouraged);
      b['why-nilf'] = int(why.nilf_wanted_work);
      b['why-disc-share'] = pct2(why.discouraged_share_of_lf);
      b['why-disc-share-nilf'] = pct1(why.discouraged_share_of_nilf_wanted_work);
      b['why-invol'] = int(why.involuntary_part_time);
      b['why-r4'] = pct1(why.rates_latest.R4);
      b['why-r5'] = pct1(why.rates_latest.R5);
      b['why-r8'] = pct1(why.rates_latest.R8);
    }

    b['age-month'] = monthShort(age.month);
    b['age-window'] = rangeLabel(age.window_start, age.window_end);
    b['age-emp-window'] = rangeLabel(age.employment_window_start, age.employment_month);
    const ageGroups = Object.fromEntries(age.groups.map((g) => [g.key, g]));
    b['age-old-r4'] = pct1(ageGroups['55_plus'].r4_avg12);
    b['age-prime-r4'] = pct1(ageGroups['25_54'].r4_avg12);
    b['age-old-emp'] = pct1(ageGroups['55_plus'].employment_rate);
    if (age.older_55_64) {
      b['age-old-5564-sa'] = pct1(age.older_55_64.seasonally_adjusted.employment_rate);
      b['age-old-5564-unadj'] = pct1(age.older_55_64.unadjusted.employment_rate);
    }

    b['gender-month'] = monthShort(gender.month);
    const gg = gender.groups;
    b['gender-w-unemp'] = pct1(gg.women.unemployment_rate);
    b['gender-m-unemp'] = pct1(gg.men.unemployment_rate);
    b['gender-w-part'] = pct1(gg.women.participation_rate);
    b['gender-m-part'] = pct1(gg.men.participation_rate);
    b['gender-w-emp'] = pct1(gg.women.employment_rate);
    b['gender-m-emp'] = pct1(gg.men.employment_rate);

    return b;
  }

  function applyBindings(map) {
    $$('[data-q]').forEach((el) => {
      const key = el.dataset.q;
      if (Object.prototype.hasOwnProperty.call(map, key)) el.textContent = map[key];
    });
  }

  function applyLinks(q) {
    if (q.pumf_r5 && q.pumf_r5.source && q.pumf_r5.source.doi_url) {
      $$('[data-q-href="pumf-doi"]').forEach((link) => {
        link.href = q.pumf_r5.source.doi_url;
      });
    }
  }

  function renderLandingBars(q) {
    const host = $('#q-landing-bars');
    if (!host) return;
    const groups = q.immigrant_landing.groups;
    const bornRate = groups.find((g) => g.key === 'born_canada').rates['25_54'].unemployment;
    const max = Math.max(...groups.map((g) => g.rates['25_54'].unemployment), 1);
    const scaleMax = max * 1.15;
    const fills = {
      landed_le_5: 'q-fill--red',
      landed_5_10: 'q-fill--red-mid',
      landed_gt_10: 'q-fill--red-pale',
      born_canada: 'q-fill--green',
    };
    host.innerHTML = groups.map((group) => {
      const value = group.rates['25_54'].unemployment;
      const delta = value - bornRate;
      const note = group.key === 'born_canada' ? 'baseline' : `+${delta.toFixed(1)} pts`;
      const width = Math.max(3, (value / scaleMax) * 100).toFixed(1);
      return `<div class="q-bar-row">
        <span class="q-bar-label">${escapeHtml(group.short)}</span>
        <span class="q-bar-track" aria-hidden="true"><span class="q-bar-fill ${fills[group.key] || 'q-fill--red'}" style="width:${width}%"></span></span>
        <span class="q-bar-value">${value.toFixed(1)}%<small>${escapeHtml(note)}</small></span>
      </div>`;
    }).join('');
  }

  function renderWhyBars(q) {
    const host = $('#q-why-bars');
    const why = q.why_r5_moves;
    if (!host || !why) return;
    const rates = why.rates_latest;
    const rows = [
      { code: 'R4', label: 'R4 · Official', value: rates.R4, fill: 'q-fill--green' },
      { code: 'R5', label: 'R5 · + discouraged', value: rates.R5, fill: 'q-fill--red' },
      { code: 'R6', label: 'R6 · + waiting group', value: rates.R6, fill: 'q-fill--red-mid' },
      { code: 'R7', label: 'R7 · + involuntary PT', value: rates.R7, fill: 'q-fill--red-deep' },
      { code: 'R8', label: 'R8 · Broadest', value: rates.R8, fill: 'q-fill--ink' },
    ];
    const max = Math.max(...rows.map((row) => row.value), 1);
    const scaleMax = max * 1.12;
    host.innerHTML = rows.map((row) => {
      const delta = row.value - rates.R4;
      const note = row.code === 'R4' ? 'R4 base' : `+${delta.toFixed(1)} pts`;
      const width = Math.max(3, (row.value / scaleMax) * 100).toFixed(1);
      return `<div class="q-bar-row">
        <span class="q-bar-label">${escapeHtml(row.label)}</span>
        <span class="q-bar-track" aria-hidden="true"><span class="q-bar-fill ${row.fill}" style="width:${width}%"></span></span>
        <span class="q-bar-value">${row.value.toFixed(1)}%<small>${escapeHtml(note)}</small></span>
      </div>`;
    }).join('');
  }

  let QDATA = null;

  function renderR5Table(scopeKey) {
    if (!QDATA || !QDATA.pumf_r5) return;
    const pumf = QDATA.pumf_r5;
    const scope = pumf.scopes[scopeKey];
    const body = $('#q-r5-body');
    if (!body) return;
    body.innerHTML = pumf.categories.map((cat) => {
      const entry = scope.groups[cat.key];
      const isBase = cat.key === 'non_immigrant';
      const delta = entry.r5_minus_r4 > 0 && entry.r5_minus_r4 < 0.1
        ? '&lt;0.1'
        : `+${entry.r5_minus_r4.toFixed(1)}`;
      const gap = isBase
        ? '<td>—</td>'
        : `<td><strong>+${entry.gap_r4_vs_non_immigrant.toFixed(1)}</strong> / +${entry.gap_r5_vs_non_immigrant.toFixed(1)}</td>`;
      return `<tr>
        <th scope="row">${escapeHtml(cat.label)}</th>
        <td>${pct1(entry.r4)}</td>
        <td>${pct1(entry.r5)}</td>
        <td>${delta}</td>
        ${gap}
      </tr>`;
    }).join('');

    const note = $('#q-r5-note');
    const g25 = pumf.scopes['25_54'].groups.landed_le_10;
    const check = pumf.published_check;
    if (note) {
      note.innerHTML = `Rounded to one decimal; indicative estimates. Ages ${escapeHtml(scope.label)} · ${escapeHtml(monthShort(pumf.month))} only · unadjusted · weighted with FINALWT. R4 = unemployed ÷ labour force; R5 = (unemployed + discouraged) ÷ (labour force + discouraged). Derived point estimates (25–54, landed ≤10 vs non-immigrant): R4 gap ${g25.gap_r4_vs_non_immigrant.toFixed(2)} pts → R5 gap ${g25.gap_r5_vs_non_immigrant.toFixed(2)} pts. Weighted totals (15+): R4 ${pct3(check.pumf_weighted_r4_3dp)} → published ${pct1(check.r4)}; R5 ${pct3(check.pumf_weighted_r5_3dp)} → published ${pct1(check.r5)}.`;
    }
  }

  function setupR5Toggle() {
    const buttons = $$('[data-q-scope]');
    buttons.forEach((button) => {
      button.addEventListener('click', () => {
        const scopeKey = button.dataset.qScope;
        if (!QDATA || !QDATA.pumf_r5 || !QDATA.pumf_r5.scopes[scopeKey]) return;
        buttons.forEach((other) => {
          const active = other === button;
          other.classList.toggle('is-active', active);
          other.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        renderR5Table(scopeKey);
        const body = $('#q-r5-body');
        if (body) body.parentElement.scrollLeft = 0;
      });
    });
  }

  function renderAgeCards(q) {
    const host = $('#q-age-grid');
    if (!host) return;
    const age = q.age_context;
    const older = age.older_55_64;
    const notes = {
      '15_24': 'Highest unemployment; R8 adds a large involuntary part-time margin.',
      '25_54': 'Lowest unemployment and highest attachment; the core of the labour market.',
      '55_plus': older
        ? `Low unemployment, low employment rate: mostly reflects retirees and the 65+ share. For ages 55–64, employment is ${pct1(older.seasonally_adjusted.employment_rate)} (SA; ${pct1(older.unadjusted.employment_rate)} unadjusted).`
        : 'Low unemployment, low employment rate: mostly reflects retirees and the 65+ share.',
    };
    const max = Math.max(
      ...age.groups.flatMap((g) => [g.r4_avg12, g.r8_avg12]),
      1,
    );
    const scaleMax = max * 1.05;
    host.innerHTML = age.groups.map((group) => {
      const r4Width = Math.max(2, (group.r4_avg12 / scaleMax) * 100).toFixed(1);
      const r8Width = Math.max(2, (group.r8_avg12 / scaleMax) * 100).toFixed(1);
      return `<article class="q-age-tile">
        <div class="q-age-head"><span class="q-age-label">${escapeHtml(group.label)}</span><span class="q-age-tag">${escapeHtml(group.short)}</span></div>
        <div class="q-age-rates">
          <div><span class="q-age-metric">R4 official</span><strong class="q-num-r4">${pct1(group.r4_avg12)}</strong></div>
          <div><span class="q-age-metric">R8 broadest</span><strong class="q-num-r8">${pct1(group.r8_avg12)}</strong></div>
        </div>
        <div class="q-age-bars" aria-hidden="true">
          <div class="q-age-bar-row"><span>R4</span><span class="q-age-bar-track"><span class="q-age-bar-fill q-age-bar-fill--r4" style="width:${r4Width}%"></span></span></div>
          <div class="q-age-bar-row"><span>R8</span><span class="q-age-bar-track"><span class="q-age-bar-fill q-age-bar-fill--r8" style="width:${r8Width}%"></span></span></div>
        </div>
        <dl class="q-age-facts">
          <div><dt>Employment rate</dt><dd>${pct1(group.employment_rate)}</dd></div>
          <div><dt>Participation</dt><dd>${pct1(group.participation_rate)}</dd></div>
        </dl>
        <p class="q-age-note">${escapeHtml(notes[group.key] || '')}</p>
      </article>`;
    }).join('');
  }

  function renderGenderPanel(q) {
    const host = $('#q-gender-panel');
    if (!host) return;
    const group = q.gender_context.groups;
    const women = group.women;
    const men = group.men;
    const metrics = [
      { label: 'Unemployment rate', key: 'unemployment_rate' },
      { label: 'Employment rate', key: 'employment_rate' },
      { label: 'Participation rate', key: 'participation_rate' },
    ];
    host.innerHTML = `<div class="q-gender-metrics">${metrics.map((metric) => {
      const w = women[metric.key];
      const m = men[metric.key];
      const scale = Math.max(w, m, 0.1) * 1.15;
      const wWidth = Math.max(2, (w / scale) * 100).toFixed(1);
      const mWidth = Math.max(2, (m / scale) * 100).toFixed(1);
      return `<div class="q-gender-metric">
        <div class="q-gender-metric-label">${metric.label}</div>
        <div class="q-gender-pair">
          <div class="q-gender-row">
            <span class="q-gender-name">Women+</span>
            <span class="q-gender-track" aria-hidden="true"><span class="q-gender-fill q-gender-fill--women" style="width:${wWidth}%"></span></span>
            <span class="q-gender-value">${pct1(w)}</span>
          </div>
          <div class="q-gender-row">
            <span class="q-gender-name">Men+</span>
            <span class="q-gender-track" aria-hidden="true"><span class="q-gender-fill q-gender-fill--men" style="width:${mWidth}%"></span></span>
            <span class="q-gender-value">${pct1(m)}</span>
          </div>
        </div>
      </div>`;
    }).join('')}</div>`;
  }

  function initQuestions(q) {
    QDATA = q;
    applyBindings(buildBindings(q));
    applyLinks(q);
    renderLandingBars(q);
    renderWhyBars(q);
    setupR5Toggle();
    if (q.pumf_r5) renderR5Table(q.pumf_r5.age_primary || '25_54');
    renderAgeCards(q);
    renderGenderPanel(q);
  }

  async function boot() {
    try {
      const response = await fetch('./data/questions.json', { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      initQuestions(data);
    } catch (error) {
      console.error('The Shortage Check: could not load questions.json', error);
      const warning = $('#q-load-warning');
      if (warning) warning.hidden = false;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
