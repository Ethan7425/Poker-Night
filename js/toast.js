// Little messages about what just happened, on top of any screen.
(function (PN) {
const { t, escapeHtml, formatMoney, avatarHtml } = PN;

const SHOW_MS = 2400;
const MAX = 2;
let host = null;

// `text` is plain text. `player` adds their avatar, `tone` a status colour.
function toast(text, { player = null, tone = 'idle' } = {}) {
  if (!host) {
    host = document.createElement('div');
    host.className = 'toasts';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
  }
  const el = document.createElement('div');
  el.className = `toast toast--${tone}`;
  el.innerHTML = `${player ? avatarHtml(player, { mood: PN.moodFor(player) }) : ''}<span>${escapeHtml(text)}</span>`;
  host.appendChild(el);
  while (host.children.length > MAX) host.firstChild.remove();
  setTimeout(() => {
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 250);
  }, SHOW_MS);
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
    if (!TEXT[a.type] || !player || (player.id === me && a.type !== 'REBUY')) return;
    const [text, tone] = TEXT[a.type];
    const vars = { name: player.name, n: formatMoney(a.payload.amount || 0) };
    if (player.status === 'all-in' && a.type !== 'REBUY') toast(t('{name} is all-in: {n}', { ...vars, n: formatMoney(player.totalCommittedThisHand) }), { player, tone: 'allin' });
    else toast(t(text, vars), { player, tone });
  });
}

PN.toast = toast;
PN.announce = announce;

})(window.PN = window.PN || {});
