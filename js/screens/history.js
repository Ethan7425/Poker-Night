(function (PN) {
const { t, formatMoney, escapeHtml, icon, avatarHtml } = PN;

const SVG_NS = 'http://www.w3.org/2000/svg';
const W = 600;
const H = 220;
const PAD = 24;

function buildSeries(player) {
  const points = [];
  if (player.netHistory.length) {
    const first = player.netHistory[0];
    points.push({ hand: 0, stack: first.stackAfter - first.net });
  } else {
    points.push({ hand: 0, stack: player.stack });
  }
  player.netHistory.forEach((h) => points.push({ hand: h.handNumber, stack: h.stackAfter }));
  return points;
}

function renderGraph(state) {
  const seriesByPlayer = state.players.map((p) => ({ player: p, points: buildSeries(p) }));
  const maxHand = Math.max(1, ...seriesByPlayer.map((s) => s.points[s.points.length - 1]?.hand || 0));
  const allStacks = seriesByPlayer.flatMap((s) => s.points.map((pt) => pt.stack));
  const minStack = Math.min(0, ...allStacks);
  const maxStack = Math.max(1, ...allStacks);

  const x = (hand) => PAD + (hand / maxHand) * (W - PAD * 2);
  const y = (stack) => H - PAD - ((stack - minStack) / (maxStack - minStack || 1)) * (H - PAD * 2);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('width', '100%');
  svg.style.display = 'block';

  const baseline = document.createElementNS(SVG_NS, 'line');
  baseline.setAttribute('x1', PAD); baseline.setAttribute('x2', W - PAD);
  baseline.setAttribute('y1', H - PAD); baseline.setAttribute('y2', H - PAD);
  baseline.setAttribute('stroke', 'rgba(255,255,255,0.15)');
  svg.appendChild(baseline);

  seriesByPlayer.forEach(({ player, points }) => {
    if (points.length < 1) return;
    const d = points.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${x(pt.hand).toFixed(1)} ${y(pt.stack).toFixed(1)}`).join(' ');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', player.colorTag);
    path.setAttribute('stroke-width', '2.5');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('stroke-linecap', 'round');
    svg.appendChild(path);

    const last = points[points.length - 1];
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', x(last.hand)); dot.setAttribute('cy', y(last.stack)); dot.setAttribute('r', '3.5');
    dot.setAttribute('fill', player.colorTag);
    svg.appendChild(dot);
  });

  return svg;
}

function mount(root, ctx) {
  const el = document.createElement('div');
  el.className = 'history';
  const state = ctx.state;

  const backTarget = state.meta.phase === 'playing' ? 'overview' : 'summary';

  el.innerHTML = `
    <div class="topbar">
      <button class="icon-btn" data-back aria-label="${t('Back')}">${icon('back')}</button>
      <div class="topbar__title">${t('Hand history')}</div>
      <span class="icon-btn-gap"></span>
    </div>
    <div class="history__body scroll-y">
      <div class="history__graph" data-graph></div>
      <div data-log></div>
    </div>
  `;
  root.appendChild(el);

  el.querySelector('[data-back]').addEventListener('click', () => ctx.navigate(backTarget));

  const graphHost = el.querySelector('[data-graph]');
  graphHost.appendChild(renderGraph(state));
  const legend = document.createElement('div');
  legend.className = 'history__legend';
  state.players.forEach((p) => {
    const item = document.createElement('div');
    item.className = 'legend-item';
    item.innerHTML = `${avatarHtml(p)}${escapeHtml(p.name)}`;
    legend.appendChild(item);
  });
  graphHost.appendChild(legend);

  const logHost = el.querySelector('[data-log]');
  if (!state.handHistoryLog.length) {
    logHost.innerHTML = `<div class="center-msg" style="padding:2rem 0">${t('No hands recorded yet.')}</div>`;
  } else {
    [...state.handHistoryLog].reverse().forEach((h) => {
      const item = document.createElement('div');
      item.className = 'hand-log-item';
      const winnerText = h.winners.map((w) => {
        const p = state.players.find((pp) => pp.id === w.playerId);
        return `${p ? escapeHtml(p.name) : '?'} +${formatMoney(w.amount)}`;
      }).join(', ');
      item.innerHTML = `
        <div class="hand-log-item__title">${t('Hand {n}', { n: h.handNumber })}<span>${t('Pot {n}', { n: formatMoney(h.potTotal) })}</span></div>
        <div class="hand-log-item__winners">${winnerText}${h.handName ? ` · ${t(h.handName)}` : ''}</div>
      `;
      logHost.appendChild(item);
    });
  }

  return () => { root.removeChild(el); };
}

PN.screens = PN.screens || {};
PN.screens.history = { mount };

})(window.PN = window.PN || {});
