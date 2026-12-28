// Little messages about what just happened, one at a time. They take the place
// of the title in the top bar, so they never cover the game.
(function (PN) {
const { t, escapeHtml, formatMoney, avatarHtml } = PN;

const SHOW_MS = 2300;
const BUSY_MS = 1000; // when more are waiting
const MAX_WAITING = 3;
let host = null;
let showing = null; // { el, slot, since, timer }
const waiting = [];

// `text` is plain text. `player` adds their avatar, `tone` a status colour.
function toast(text, { player = null, tone = 'idle' } = {}) {
  waiting.push({ tone, html: `${player ? avatarHtml(player, { mood: PN.moodFor(player) }) : ''}<span>${escapeHtml(text)}</span>` });
  while (waiting.length > MAX_WAITING) waiting.shift();
  if (!showing) next();
  else plan();
}

function plan() {
  clearTimeout(showing.timer);
  const left = (waiting.length ? BUSY_MS : SHOW_MS) - (Date.now() - showing.since);
  showing.timer = setTimeout(leave, Math.max(0, left));
}

function leave() {
  const { el } = showing;
  el.classList.add('is-leaving');
  showing.timer = setTimeout(() => {
    el.remove();
    document.querySelectorAll('.is-toasting').forEach((x) => x.classList.remove('is-toasting'));
    showing = null;
    next();
  }, 200);
}

function next() {
  const item = waiting.shift();
  if (!item) return;
  if (!host) {
    host = document.createElement('div');
    host.className = 'toasts';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
    window.addEventListener('resize', place);
  }
  const el = document.createElement('div');
  el.className = `toast toast--${item.tone}`;
  el.innerHTML = item.html;
  host.appendChild(el);
  showing = { el, since: Date.now() };
  place();
  plan();
}

// Where an element sits once its screen has finished sliding in:
// getBoundingClientRect would give the place it has halfway.
function restingPlace(node) {
  let left = 0;
  let top = 0;
  for (let n = node; n; n = n.offsetParent) { left += n.offsetLeft; top += n.offsetTop; }
  return { left, top };
}

// Over the title of whatever is on screen. Screens can be redrawn meanwhile,
// so app.js calls this again after every change.
function place() {
  if (!showing) return;
  const slot = document.querySelector('.deal--call .topbar__title') || document.querySelector('#app .topbar__title');
  if (slot === showing.slot && slot?.classList.contains('is-toasting') && slot.offsetWidth === showing.width) return;
  document.querySelectorAll('.is-toasting').forEach((x) => x.classList.remove('is-toasting'));
  showing.slot = slot;
  showing.width = slot?.offsetWidth;
  const bar = slot?.closest('.topbar');
  Object.assign(host.style, bar ? { left: `${restingPlace(slot).left}px`, width: `${slot.offsetWidth}px`, top: `${restingPlace(bar).top}px`, height: `${bar.offsetHeight}px` }
    : { left: '5vw', width: '90vw', top: 'env(safe-area-inset-top, 0px)', height: '60px' });
  slot?.classList.add('is-toasting');
}

const TEXT = {
  CHECK: ['{name} checks', 'call'],
  CALL: ['{name} calls {n}', 'call'],
  BET: ['{name} bets {n}', 'raise'],
  RAISE: ['{name} raises to {n}', 'raise'],
  FOLD: ['{name} folds', 'fold'],
  REBUY: ['{name} buys {n} more chips', 'idle'],
};

// Compares two states of the same game and announces what is new.
// `me` never gets told about their own moves.
function announce(before, after, me = null) {
  if (!before || !after || before.meta.sessionId !== after.meta.sessionId || after.meta.phase !== 'playing') return;
  const find = (id) => after.players.find((p) => p.id === id);
  after.players.slice(before.players.length).forEach((p) => {
    if (p.id !== me) toast(t('{name} sat down', { name: p.name }), { player: p });
  });
  const sameHand = before.table.handNumber === after.table.handNumber;
  if (after.table.handNumber < before.table.handNumber || (sameHand && after.actionHistory.length < before.actionHistory.length)) {
    toast(after.table.voided ? t('New host: hand cancelled, chips returned') : t('Last action undone'));
    return;
  }
  if (!sameHand && after.table.handNumber - before.table.handNumber > 1) return; // was away for a while
  after.actionHistory.slice(sameHand ? before.actionHistory.length : 0).forEach((a) => {
    const player = find(a.payload?.playerId);
    if (a.type === 'KICK' && player) { toast(t('{name} was removed from the game', { name: player.name }), { player, tone: 'fold' }); return; }
    if (a.payload?.away) return; // said by SIT_OUT
    if (['SIT_OUT', 'COME_BACK'].includes(a.type) && player) {
      if (player.id !== me) toast(t(a.type === 'SIT_OUT' ? '{name} will be back later' : '{name} is back', { name: player.name }), { player });
      return;
    }
    if (a.payload?.byHost && player) {
      if (player.id === me) toast(t('The host skipped you this hand'), { tone: 'fold' });
      else if (!player.kicked) toast(t('{name} is skipped this hand', { name: player.name }), { player, tone: 'fold' });
      return;
    }
    if (!TEXT[a.type] || !player || (player.id === me && a.type !== 'REBUY')) return;
    const [text, tone] = TEXT[a.type];
    const vars = { name: player.name, n: formatMoney(a.payload.amount || 0) };
    if (player.status === 'all-in' && a.type !== 'REBUY') toast(t('{name} is all-in: {n}', { ...vars, n: formatMoney(player.totalCommittedThisHand) }), { player, tone: 'allin' });
    else toast(t(text, vars), { player, tone });
  });
}

PN.toast = toast;
PN.placeToast = place;
PN.announce = announce;

})(window.PN = window.PN || {});
