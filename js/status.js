// "Who did what": player status labels, the avatar rail and the status sheet
// that can be opened at any point during a hand.
(function (PN) {
const { formatMoney, escapeHtml, avatarHtml, moodFor } = PN;

const STREET_LABELS = { preflop: 'Pre-flop', flop: 'Flop', turn: 'Turn', river: 'River' };

const DEAL_TEXT = { flop: 'Deal the flop: 3 cards', turn: 'Deal the turn: 1 card', river: 'Deal the river: 1 card' };

const ACTION_TEXT = {
  SB: (n) => `Small blind ${n}`,
  BB: (n) => `Big blind ${n}`,
  CHECK: () => 'Checked',
  CALL: (n) => `Called ${n}`,
  BET: (n) => `Bet ${n}`,
  RAISE: (n) => `Raised to ${n}`,
  ALL_IN: (n) => `All-in ${n}`,
  FOLD: () => 'Folded',
};

function actionLabel(type, amount) {
  return ACTION_TEXT[type] ? ACTION_TEXT[type](formatMoney(amount || 0)) : '';
}

// Same information squeezed under a small avatar, for crowded tables.
function shortStatus(state, idx) {
  const { tone } = playerStatus(state, idx);
  const p = state.players[idx];
  const amount = formatMoney(p.currentBet);
  return { raise: `↑ ${amount}`, call: p.currentBet ? amount : 'Check', allin: 'All-in', fold: 'Fold', now: '· · ·' }[tone] || '';
}

// { tone, label } for a seat. Tones map to .status--<tone> in the CSS.
function playerStatus(state, idx) {
  const p = state.players[idx];
  const { street, bettingClosed, currentPlayerIndex } = state.table;
  if (p.status === 'out') return { tone: 'out', label: 'Out' };
  if (p.status === 'sitting-out') return { tone: 'idle', label: 'In next hand' };
  if (!street) return { tone: 'idle', label: 'Ready' };
  if (p.status === 'folded') return { tone: 'fold', label: 'Folded' };
  if (p.status === 'all-in') return { tone: 'allin', label: `All-in ${formatMoney(p.totalCommittedThisHand)}` };
  if (idx === currentPlayerIndex && !bettingClosed && !p.hasActed) return { tone: 'now', label: 'Deciding' };
  if (p.lastAction) {
    const { type, amount } = p.lastAction;
    const tone = { BET: 'raise', RAISE: 'raise', CALL: 'call', CHECK: 'call' }[type] || 'idle';
    return { tone, label: actionLabel(type, amount) };
  }
  return { tone: 'idle', label: bettingClosed ? 'Still in' : 'Waiting' };
}

function seatBadges(state, idx) {
  const { dealerButtonIndex, sbIndex, bbIndex } = state.table;
  return [
    idx === dealerButtonIndex && '<span class="badge badge--dealer" title="Dealer">D</span>',
    idx === sbIndex && '<span class="badge" title="Small blind">SB</span>',
    idx === bbIndex && '<span class="badge" title="Big blind">BB</span>',
  ].filter(Boolean).join('');
}

// One tappable strip with everybody's avatar and a coloured status mark.
function createStatusRail(state) {
  const rail = document.createElement('button');
  rail.type = 'button';
  rail.className = 'rail';
  rail.setAttribute('aria-label', 'Show what everyone did');
  rail.innerHTML = state.players.map((p, i) => {
    const { tone } = playerStatus(state, i);
    return `<span class="rail__seat rail__seat--${tone}">${avatarHtml(p, { mood: moodFor(p) })}<i></i></span>`;
  }).join('');
  rail.addEventListener('click', () => openStatusSheet(state));
  return rail;
}

function openStatusSheet(state, { onClose } = {}) {
  const { street, handNumber, currentRoundHighestBet, bettingClosed } = state.table;
  const pot = state.players.reduce((s, p) => s + p.totalCommittedThisHand, 0);
  const where = street ? STREET_LABELS[street] : 'Between hands';
  const sheet = PN.openSheet({
    title: 'Who did what',
    subtitle: `Hand ${handNumber} · ${where} · Pot ${formatMoney(pot)}`,
    className: 'sheet--status',
    onClose,
  });

  const rows = state.players.map((p, i) => {
    const { tone, label } = playerStatus(state, i);
    const owes = currentRoundHighestBet - p.currentBet;
    const showOwes = street && !bettingClosed && p.status === 'active' && owes > 0;
    return `
      <li class="status-row status-row--${tone}">
        ${avatarHtml(p, { mood: moodFor(p) })}
        <div class="status-row__who">
          <div class="status-row__name"><span>${escapeHtml(p.name)}</span>${seatBadges(state, i)}</div>
          <div class="status-row__stack">${formatMoney(p.stack)} left${p.totalCommittedThisHand ? ` · ${formatMoney(p.totalCommittedThisHand)} in pot` : ''}</div>
        </div>
        <div class="status-row__what">
          <span class="status status--${tone}">${label}</span>
          ${showOwes ? `<small>${formatMoney(owes)} to call</small>` : ''}
        </div>
      </li>`;
  }).join('');

  const nameOf = (id) => escapeHtml(state.players.find((p) => p.id === id)?.name || '?');
  const log = state.actionHistory.filter((a) => a.handNumber === handNumber && ACTION_TEXT[a.type]);
  const feed = Object.keys(STREET_LABELS).map((s) => {
    const items = log.filter((a) => a.street === s);
    if (!items.length) return '';
    return `<div class="feed__street"><h3>${STREET_LABELS[s]}</h3><ol>${items.map((a) => `
      <li><b>${nameOf(a.payload.playerId)}</b> ${actionLabel(a.type, a.payload.amount).toLowerCase()}</li>`).join('')}</ol></div>`;
  }).join('');

  sheet.body.innerHTML = `<ul class="status-list">${rows}</ul>${feed ? `<div class="feed">${feed}</div>` : ''}`;
}

PN.STREET_LABELS = STREET_LABELS;
PN.DEAL_TEXT = DEAL_TEXT;
PN.shortStatus = shortStatus;
PN.playerStatus = playerStatus;
PN.actionLabel = actionLabel;
PN.seatBadges = seatBadges;
PN.createStatusRail = createStatusRail;
PN.openStatusSheet = openStatusSheet;

})(window.PN = window.PN || {});
