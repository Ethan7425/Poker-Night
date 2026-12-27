// "You deal now": a full screen for whoever holds the dealer button, saying
// exactly which cards to put down. Real cards only; the app deals its own.
(function (PN) {
const { t, avatarHtml, escapeHtml, cardHtml } = PN;

const ON_BOARD = { preflop: 0, flop: 3, turn: 4, river: 5 };

// What has to be dealt right now, or null. `key` names the moment, so a phone
// can remember it already showed it.
function dealInfo(state) {
  const { street, bettingClosed, handNumber, dealerButtonIndex, sbIndex } = state.table;
  if (!street || state.cards) return null;
  const dealer = state.players[dealerButtonIndex];
  const key = `${state.meta.sessionId}/${handNumber}/${street}${bettingClosed ? '/end' : ''}`;
  const alive = state.players.filter((p) => p.status === 'active' || p.status === 'all-in').length;
  if (bettingClosed) {
    const left = 5 - ON_BOARD[street];
    if (alive < 2 || !left) return null;
    return { key, dealer, cards: left, title: t('All-in! Deal the rest'), what: left === 1 ? t('1 card face up') : t('{n} cards face up', { n: left }), tip: t('Nobody can bet any more. Time to see who wins.') };
  }
  if (state.players.some((p) => p.hasActed)) return null; // they already play, so it was dealt
  if (street === 'preflop') {
    return { key, dealer, cards: 2, down: true, title: t('Shuffle and deal'), what: t('2 cards each'), tip: t('Start with {name}, then go clockwise.', { name: state.players[sbIndex]?.name || '' }) };
  }
  const titles = { flop: t('Deal the flop'), turn: t('Deal the turn'), river: t('Deal the river') };
  return { key, dealer, cards: street === 'flop' ? 3 : 1, title: titles[street], what: street === 'flop' ? t('3 cards face up') : t('1 card face up'), tip: t('Burn one card first.') };
}

const FACES = ['Ah', 'Ks', 'Qd', 'Jc', 'Th'];

function dealHtml(info, { mine }) {
  return `
    <div class="deal__who">${avatarHtml(info.dealer, { live: true })}<span>${mine ? t('You’re the dealer') : t('{name} is the dealer', { name: escapeHtml(info.dealer.name) })}</span></div>
    <div class="deal__cards deal__cards--${info.cards}">${Array.from({ length: info.cards }, (_, i) => cardHtml(info.down ? null : FACES[i]).replace('class="card', `style="--i:${i};--n:${info.cards}" class="card`)).join('')}</div>
    <h1 class="deal__title">${info.title}</h1>
    <p class="deal__what">${info.what}</p>
    <p class="deal__tip">${escapeHtml(info.tip)}</p>
    <button class="btn btn--primary btn--lg btn--block" data-dealt>${t('Cards are out')}</button>`;
}

// The screen can pop up right under a finger, so very quick taps don't count.
function onDealt(el, fn) {
  const shownAt = Date.now();
  el.querySelector('[data-dealt]').addEventListener('click', () => { if (Date.now() - shownAt > 450) fn(); });
}

// ---- one phone passed around: a normal screen between two turns ----

function mount(root, ctx) {
  const info = dealInfo(ctx.state);
  const el = document.createElement('div');
  el.className = 'deal';
  const next = () => ctx.navigate(ctx.store.getState().table.bettingClosed ? 'overview' : 'handoff');
  el.innerHTML = info ? dealHtml(info, { mine: false }) : '';
  root.appendChild(el);
  if (!info) { const timer = setTimeout(next); return () => { clearTimeout(timer); el.remove(); }; }
  PN.vibrate([30, 40, 30]);
  onDealt(el, next);
  return () => el.remove();
}

// Where the shared phone goes after someone acted.
function nextScreen(state) {
  if (dealInfo(state)) return 'deal';
  return state.table.bettingClosed ? 'overview' : 'handoff';
}

// ---- own phones: covers whatever the dealer is looking at ----

let overlay = null;
let doneKey = null;

function hideDealCall() {
  overlay?.el.remove();
  overlay = null;
}

function updateDealCall(state, mine) {
  const info = state && state.meta.phase === 'playing' ? dealInfo(state) : null;
  if (!info || !mine(info.dealer) || info.key === doneKey) { hideDealCall(); return; }
  if (overlay?.key === info.key) return;
  hideDealCall();
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  const el = document.createElement('div');
  el.className = 'deal deal--call';
  el.innerHTML = `<div class="topbar"><div class="topbar__title"></div></div>${dealHtml(info, { mine: info.dealer.id === PN.net.me })}`;
  onDealt(el, () => { doneKey = info.key; hideDealCall(); });
  document.body.appendChild(el);
  overlay = { el, key: info.key };
  PN.playHandoffChime();
  PN.vibrate([30, 40, 30]);
}

Object.assign(PN, { dealInfo, nextScreen, updateDealCall, hideDealCall });
PN.screens = PN.screens || {};
PN.screens.deal = { mount };

})(window.PN = window.PN || {});
