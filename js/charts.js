// Tiny dependency-free chart kit. Each function returns an HTML string (a
// <figure>) that a view drops straight into the DOM. Charts are inline SVG
// sized by a viewBox and stretched to 100% width, so they stay crisp and
// need no library. Themed to the site's palette.

import { esc } from './format.js';
import { openModal } from './modal.js';

// Distinct colours for up to ~20 series, spread around the colour wheel.
export function palette(n) {
  return Array.from({ length: n }, (_, i) => `hsl(${Math.round((360 * i) / Math.max(1, n))} 65% 42%)`);
}

const VB = { w: 820, h: 360, top: 16, right: 16, bottom: 42, left: 46 };
const plotW = VB.w - VB.left - VB.right;
const plotH = VB.h - VB.top - VB.bottom;

function yTicks(min, max, count = 5) {
  if (!(max > min)) return [min];
  const step = (max - min) / count;
  return Array.from({ length: count + 1 }, (_, i) => min + i * step);
}

// series: [{ name, color, values: (number|null)[] aligned to xLabels }]
// opts: { invertY (bump charts), yFormat, integerY, title }
function lineLike(xLabels, series, opts = {}) {
  const { invertY = false, yFormat = (v) => Math.round(v), title = '', dots = true } = opts;
  const flat = series.flatMap((s) => s.values).filter((v) => v != null);
  if (!flat.length) return `<figure class="chart"><figcaption>${esc(title)}</figcaption><p class="muted">Not enough data yet.</p></figure>`;

  let min = Math.min(...flat);
  let max = Math.max(...flat);
  if (min === max) { min -= 1; max += 1; }
  else { const pad = (max - min) * 0.08; min -= pad; max += pad; }
  if (opts.integerY) { min = Math.floor(min); max = Math.ceil(max); }

  const n = xLabels.length;
  const xAt = (i) => (n <= 1 ? VB.left + plotW / 2 : VB.left + (i / (n - 1)) * plotW);
  const yAt = (v) => (invertY
    ? VB.top + ((v - min) / (max - min)) * plotH
    : VB.top + ((max - v) / (max - min)) * plotH);

  const ticks = yTicks(min, max).map((t) => {
    const y = yAt(t).toFixed(1);
    return `<line x1="${VB.left}" y1="${y}" x2="${VB.left + plotW}" y2="${y}" class="grid"/>
      <text x="${VB.left - 6}" y="${y}" class="y-lab" dy="0.32em" text-anchor="end">${esc(String(yFormat(t)))}</text>`;
  }).join('');

  // Show at most ~12 x labels so they don't collide.
  const everyX = Math.max(1, Math.ceil(n / 12));
  const xAxis = xLabels.map((lab, i) => {
    if (i !== 0 && i !== n - 1 && i % everyX !== 0) return '';
    const x = xAt(i).toFixed(1);
    return `<text x="${x}" y="${VB.top + plotH + 16}" class="x-lab" text-anchor="middle">${esc(lab)}</text>`;
  }).join('');

  const paths = series.map((s) => {
    // Break the line wherever a value is missing.
    let d = '';
    let pen = false;
    s.values.forEach((v, i) => {
      if (v == null) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)} `;
      pen = true;
    });
    const name = esc(s.name);
    const marks = dots
      ? s.values.map((v, i) => {
          if (v == null) return '';
          const cx = xAt(i).toFixed(1);
          const cy = yAt(v).toFixed(1);
          const val = esc(`${yFormat(v)}`);
          // A visible dot plus a larger invisible hit target that carries the
          // hover info for the custom tooltip.
          return `<circle cx="${cx}" cy="${cy}" r="2.6" fill="${s.color}"/>`
            + `<circle class="pt-hit" cx="${cx}" cy="${cy}" r="7" fill="transparent" data-name="${name}" data-value="${val}"/>`;
        }).join('')
      : '';
    return `<path d="${d.trim()}" fill="none" stroke="${s.color}" stroke-width="2"/>${marks}`;
  }).join('');

  const legend = series.map((s) => `<span class="legend-item"><span class="swatch" style="background:${s.color}"></span>${esc(s.name)}</span>`).join('');

  return `<figure class="chart">
    <figcaption>${esc(title)}</figcaption>
    <div class="chart-svg-wrap"><svg viewBox="0 0 ${VB.w} ${VB.h}" class="chart-svg" role="img" aria-label="${esc(title)}">
      <line x1="${VB.left}" y1="${VB.top}" x2="${VB.left}" y2="${VB.top + plotH}" class="axis"/>
      <line x1="${VB.left}" y1="${VB.top + plotH}" x2="${VB.left + plotW}" y2="${VB.top + plotH}" class="axis"/>
      ${ticks}${xAxis}${paths}
    </svg></div>
    <div class="legend">${legend}</div>
  </figure>`;
}

// A standard multi-line chart (higher = up, unless invertY puts low at top).
export function lineChart({ title, xLabels, series, yFormat, integerY, invertY }) {
  return lineLike(xLabels, series, { title, yFormat, integerY, invertY });
}

// A bump chart: integer positions with 1 at the top.
export function bumpChart({ title, xLabels, series }) {
  return lineLike(xLabels, series, { title, invertY: true, integerY: true, yFormat: (v) => Math.round(v) });
}

// Add a cursor-following tooltip to any line/bump chart points inside `root`.
// Uses event delegation, so it keeps working when the chart is swapped out.
export function wireChartTooltips(root) {
  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.hidden = true;
  root.append(tip);
  root.addEventListener('pointermove', (e) => {
    const hit = e.target.closest?.('[data-name]');
    if (!hit) { tip.hidden = true; return; }
    tip.textContent = `${hit.getAttribute('data-name')}: ${hit.getAttribute('data-value')}`;
    tip.hidden = false;
    tip.style.left = `${e.clientX}px`;
    tip.style.top = `${e.clientY}px`;
  });
  root.addEventListener('pointerleave', () => { tip.hidden = true; });
}

// Open one chart at a time in a popup with a dropdown to switch between them.
// charts: [{ label, html }] where html is a string from the renderers above.
export function chartPicker({ title = 'Charts', charts }) {
  if (!charts.length) return;
  const wrap = document.createElement('div');
  wrap.className = 'chart-picker';
  const label = document.createElement('label');
  label.className = 'chart-picker-label';
  const select = document.createElement('select');
  select.innerHTML = charts.map((c, i) => `<option value="${i}">${esc(c.label)}</option>`).join('');
  label.append('Chart ', select);
  const holder = document.createElement('div');
  holder.className = 'chart-picker-body';
  const show = (i) => { holder.innerHTML = charts[i].html; };
  show(0);
  select.addEventListener('change', () => show(Number(select.value)));
  wrap.append(label, holder);
  wireChartTooltips(wrap);
  return openModal({ title, content: wrap, className: 'wide', actions: [{ label: 'Close', value: true, variant: 'primary' }] });
}

// Horizontal bars, drawn in the order given (caller sorts). items: [{name, value}].
export function barChart({ title, items, color = 'var(--cat-yellow)', valueFormat = (v) => v }) {
  if (!items.length) return `<figure class="chart"><figcaption>${esc(title)}</figcaption><p class="muted">Not enough data yet.</p></figure>`;
  const max = Math.max(1, ...items.map((i) => i.value));
  const rows = items.map((i) => `<div class="bar-row">
    <span class="bar-label">${esc(i.name)}</span>
    <span class="bar-track"><span class="bar-fill" style="width:${((i.value / max) * 100).toFixed(1)}%;background:${color}"></span></span>
    <span class="bar-value">${esc(String(valueFormat(i.value)))}</span>
  </div>`).join('');
  return `<figure class="chart"><figcaption>${esc(title)}</figcaption><div class="bar-chart">${rows}</div></figure>`;
}
