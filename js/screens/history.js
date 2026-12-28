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

// Your own cards of every hand, also the ones you folded. They stay on this
// phone: nobody else ever gets to see those.
const MINE_KEY = 'pokerNight.myCards.v1'; // { session, hands: { <handNumber>: [card, card] } }
let kept = null;

function myPastCards(session) {
  try {
    const saved = JSON.parse(localStorage.getItem(MINE_KEY));
    return saved?.session === session ? saved.hands : {};
  } catch { return {}; }
}

function rememberCards(state, cards) {
  const { sessionId } = state.meta;
  const { handNumber } = state.table;
  if (kept === `${sessionId}/${handNumber}`) return;
  kept = `${sessionId}/${handNumber}`;
  localStorage.setItem(MINE_KEY, JSON.stringify({ session: sessionId, hands: { ...myPastCards(sessionId), [handNumber]: cards } }));
}

const signed = (n) => `<span class="hand__net ${n > 0 ? 'is-up' : n < 0 ? 'is-down' : ''}">${n > 0 ? '+' : ''}${formatMoney(n)}</span>`;

function mount(root, ctx) {
  const el = document.createElement('div');
  el.className = 'history';
  const me = ctx.online ? PN.net.me : null;
  let state = ctx.state;
  let drawn = null; // how many hands the list shows
  let opened = null; // hand numbers unfolded

  el.innerHTML = `
    <div class="topbar">
      <button class="icon-btn" data-back aria-label="${t('Back')}">${icon('back')}</button>
      <div class="topbar__title">${t('Hand history')}</div>
      <span class="icon-btn-gap"></span>
    </div>
    <div class="history__body scroll-y">
      <details class="history__graph" data-graph><summary>${t('Chips over time')}</summary><div></div></details>
      <div data-log></div>
    </div>
  `;
  root.appendChild(el);

  el.querySelector('[data-back]').addEventListener('click', () => {
    if (ctx.store.getState().meta.phase !== 'playing') ctx.navigate('summary');
    else ctx.navigate(ctx.params?.from === 'live' ? 'live' : 'overview');
  });

  const graph = el.querySelector('[data-graph]');
  graph.addEventListener('toggle', () => {
    if (!graph.open) return;
    const legend = state.players.map((p) => `<div class="legend-item">${avatarHtml(p)}${escapeHtml(p.name)}</div>`).join('');
    graph.lastElementChild.innerHTML = `<div class="history__legend">${legend}</div>`;
    graph.lastElementChild.prepend(renderGraph(state));
  });

  const netOf = (p, h) => p.netHistory.find((x) => x.handNumber === h.handNumber)?.net || 0;

  // Somebody who only got back chips nobody called didn't win anything.
  function winnersOf(h) {
    const all = state.players.filter((p) => h.winners.some((w) => w.playerId === p.id));
    const gained = all.filter((p) => netOf(p, h) > 0);
    return gained.length ? gained : all;
  }

  function headHtml(h) {
    const winners = winnersOf(h);
    const title = winners.length > 1 ? t('Split pot') : winners[0]?.id === me && me ? t('You win') : t('{name} wins', { name: escapeHtml(winners[0]?.name || '?') });
    const how = h.handName ? t(h.handName) : h.shown ? t('everyone else folded') : '';
    const mine = state.players.find((p) => p.id === me);
    return `<span class="past__faces">${winners.slice(0, 2).map((p) => avatarHtml(p)).join('')}</span>
      <span class="past__what"><b>${title}</b><small>${t('Hand {n}', { n: h.handNumber })}${how ? ` · ${how}` : ''}</small></span>
      <span class="past__sum"><b>${formatMoney(h.potTotal)}</b>${mine ? `<small>${t('You')} ${signed(netOf(mine, h))}</small>` : ''}</span>`;
  }

  function bodyHtml(h) {
    const board = h.board || [];
    const winners = winnersOf(h).map((p) => p.id);
    const secret = myPastCards(state.meta.sessionId)[h.handNumber];
    const cardsOf = (p) => h.shown?.[p.id] || (p.id === me ? secret : null);
    const first = h.shown?.[winners[0]];
    const best = first && board.length === 5 ? PN.bestHand([...first, ...board]).cards : null;
    const list = state.players
      .filter((p) => winners.includes(p.id) || cardsOf(p) || netOf(p, h) || h.folded?.includes(p.id))
      .sort((a, b) => winners.includes(b.id) - winners.includes(a.id) || Boolean(h.shown?.[b.id]) - Boolean(h.shown?.[a.id]));
    const rows = list.map((p) => {
      const won = winners.includes(p.id);
      const cards = cardsOf(p);
      const folded = h.folded?.includes(p.id);
      const words = [folded ? t('Folded') : '', cards && board.length ? t(PN.handName([...cards, ...board])) : ''].filter(Boolean).join(' · ');
      return `<li class="hand ${won ? 'is-won' : ''}" style="--i:0;--c:${p.colorTag}">${avatarHtml(p)}
        <div class="hand__who"><b>${p.id === me ? t('You') : escapeHtml(p.name)}</b><small>${words ? `<span>${words}</span>` : ''}${signed(netOf(p, h))}</small>
          ${cards && !h.shown?.[p.id] ? `<small class="past__secret">${t('Only you see these')}</small>` : ''}</div>
        ${cards ? `<div class="hand__cards">${cards.map((c) => PN.cardHtml(c, won && best?.includes(c) ? 'is-best' : '')).join('')}</div>` : h.shown ? `<div class="hand__cards is-hidden">${PN.cardHtml(null)}${PN.cardHtml(null)}</div>` : ''}</li>`;
    }).join('');
    return `${board.length ? `<div class="board past__board">${board.map((c) => PN.cardHtml(c, best ? (best.includes(c) ? 'is-best' : 'is-idle') : '')).join('')}</div>` : ''}<ul>${rows}</ul>`;
  }

  function draw() {
    const hands = [...state.handHistoryLog].reverse();
    if (drawn === hands.length) return;
    drawn = hands.length;
    const host = el.querySelector('[data-log]');
    if (!hands.length) { host.innerHTML = `<div class="center-msg" style="padding:2rem 0">${t('No hands recorded yet.')}</div>`; return; }
    const show = opened || new Set([hands[0].handNumber]); // the last hand, until you choose
    host.innerHTML = '';
    hands.forEach((h) => {
      const item = document.createElement('details');
      item.className = 'past';
      item.innerHTML = `<summary>${headHtml(h)}</summary><div class="past__body"></div>`;
      const fill = () => { if (item.open) PN.setHtml(item.lastElementChild, bodyHtml(h)); };
      item.open = show.has(h.handNumber);
      fill();
      item.addEventListener('toggle', fill);
      item.querySelector('summary').addEventListener('click', () => {
        opened = opened || new Set(show);
        if (item.open) opened.delete(h.handNumber); else opened.add(h.handNumber); // about to change
      });
      host.appendChild(item);
    });
  }
  draw();

  return {
    update: () => { state = ctx.store.getState(); if (state) draw(); },
    unmount: () => { root.removeChild(el); },
  };
}

PN.rememberCards = rememberCards;
PN.screens = PN.screens || {};
PN.screens.history = { mount };

})(window.PN = window.PN || {});
