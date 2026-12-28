// Chip-count math + DOM rendering for chip tokens and player stacks.
(function (PN) {

function breakdownStack(amount, denominations) {
  const sorted = [...denominations].filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
  let remaining = Math.round(amount);
  const counts = [];
  for (const d of sorted) {
    if (remaining <= 0) break;
    const count = Math.floor(remaining / d.value);
    if (count > 0) {
      counts.push({ ...d, count });
      remaining -= count * d.value;
    }
  }
  if (remaining > 0 && sorted.length) {
    const smallest = sorted[sorted.length - 1];
    const existing = counts.find((c) => c.value === smallest.value);
    if (existing) existing.count += 1;
    else counts.push({ ...smallest, count: 1 });
  }
  return counts;
}

function chipTextColor(hexColor) {
  const hex = hexColor.replace('#', '');
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#1a1a1a' : '#f5f5f5';
}

function createChipEl(denomination, size = 40) {
  const chip = document.createElement('div');
  chip.className = 'chip';
  chip.style.setProperty('--chip-size', `${size}px`);
  chip.style.setProperty('--chip-color', denomination.color);
  chip.style.setProperty('--chip-text-color', chipTextColor(denomination.color));
  chip.innerHTML = `
    <span class="chip-rim"></span>
    <span class="chip-value">${formatChipValue(denomination.value)}</span>
  `;
  return chip;
}

function formatChipValue(v) {
  if (v >= 1000) return `${(v / 1000).toString().replace(/\.0$/, '')}k`;
  return String(v);
}

// Renders a player's stack as grouped columns of stacked chip tokens plus a
// numeric total. `denominations` should be sorted high-to-low already isn't
// required — breakdownStack sorts internally.
function renderChipStack(amount, denominations, { compact = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'chip-stack' + (compact ? ' chip-stack--compact' : '');

  const breakdown = breakdownStack(amount, denominations);
  const columns = document.createElement('div');
  columns.className = 'chip-stack__columns';

  const maxValue = breakdown.length ? breakdown[0].value : 1;
  breakdown.forEach((d) => {
    const col = document.createElement('div');
    col.className = 'chip-column';
    const prominence = d.value === maxValue ? 1 : 0.8;
    const size = compact ? 22 * prominence : 34 * prominence;
    const visibleCount = Math.min(d.count, 6);
    for (let i = 0; i < visibleCount; i += 1) {
      const chipEl = createChipEl(d, size);
      chipEl.style.setProperty('--chip-offset', `${i}`);
      col.appendChild(chipEl);
    }
    const label = document.createElement('div');
    label.className = 'chip-column__count';
    label.textContent = `×${d.count}`;
    col.appendChild(label);
    columns.appendChild(col);
  });

  const total = document.createElement('div');
  total.className = 'chip-stack__total';
  total.textContent = formatMoney(amount);

  wrap.appendChild(columns);
  if (!compact) wrap.appendChild(total);
  return wrap;
}

function formatMoney(n) {
  return Math.round(n).toLocaleString(PN.getLang?.() === 'fr' ? 'fr-FR' : 'en-US');
}

// The smallest chip denomination in play — no bet/raise can be sized in
// increments finer than this (e.g. can't put in $3 if the smallest chip
// on the table is $5).
function smallestChipValue(denominations) {
  const values = (denominations || []).filter((d) => d.value > 0).map((d) => d.value);
  return values.length ? Math.min(...values) : 1;
}

// Rounds `amount` to the nearest amount actually payable with the available
// chip denominations. `direction` is 'up' | 'down' | 'nearest'.
function roundToChipUnit(amount, denominations, direction = 'nearest') {
  const unit = smallestChipValue(denominations);
  if (direction === 'up') return Math.ceil(amount / unit) * unit;
  if (direction === 'down') return Math.floor(amount / unit) * unit;
  return Math.round(amount / unit) * unit;
}

// ---- piles as { [value]: count } ----

// Splits an amount into a nice playable pile: about `small` of every low chip
// first, the rest in the biggest ones. (breakdownStack gives the fewest chips.)
function spreadStack(amount, denominations, small = 5) {
  const desc = [...denominations].filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
  const counts = {};
  let left = Math.round(amount);
  desc.forEach((d, i) => {
    const keep = desc.slice(i + 1).reduce((s, x) => s + x.value * small, 0);
    const last = i === desc.length - 1;
    const n = last ? Math.ceil(left / d.value) : Math.max(0, Math.floor((left - keep) / d.value));
    if (n > 0) counts[d.value] = n;
    left -= n * d.value;
  });
  return counts;
}

// Like spreadStack, but with at least one of every chip the amount can hold.
// When they don't all fit together, the biggest are left out.
function playableStack(amount, denominations) {
  const usable = denominations.filter((d) => d.value > 0 && d.value <= amount).sort((a, b) => a.value - b.value);
  for (; usable.length > 1; usable.pop()) {
    for (let small = 5; small > 0; small -= 1) {
      const counts = spreadStack(amount, usable, small);
      if (usable.every((d) => counts[d.value])) return counts;
    }
  }
  return spreadStack(amount, denominations);
}

function countValue(values) {
  const counts = {};
  values.forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
  return counts;
}

// a + sign * b, or null if that would leave a negative count.
function addChips(a, b, sign = 1) {
  const out = { ...a };
  for (const [v, n] of Object.entries(b)) {
    out[v] = (out[v] || 0) + sign * n;
    if (out[v] < 0) return null;
  }
  return out;
}

// The chips from `counts` that make exactly `amount`, or null.
function takeChips(counts, amount) {
  const taken = {};
  let left = amount;
  Object.keys(counts).map(Number).sort((a, b) => b - a).forEach((v) => {
    const n = Math.min(counts[v], Math.floor(left / v));
    if (n > 0) { taken[v] = n; left -= n * v; }
  });
  return left === 0 ? taken : null;
}

PN.spreadStack = spreadStack;
PN.playableStack = playableStack;
PN.countValue = countValue;
PN.addChips = addChips;
PN.takeChips = takeChips;
PN.smallestChipValue = smallestChipValue;
PN.roundToChipUnit = roundToChipUnit;

PN.breakdownStack = breakdownStack;
PN.chipTextColor = chipTextColor;
PN.createChipEl = createChipEl;
PN.renderChipStack = renderChipStack;
PN.formatMoney = formatMoney;

})(window.PN = window.PN || {});
