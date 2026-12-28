// "Who did what": player status labels, the avatar rail and the status sheet
// that can be opened at any point during a hand.
(function (PN) {
const { t, formatMoney, escapeHtml, avatarHtml, moodFor } = PN;

const STREET_LABELS = { preflop: 'Pre-flop', flop: 'Flop', turn: 'Turn', river: 'River' };

const ACTION_TEXT = {
  SB: (n) => t('Small blind {n}', { n }),
  BB: (n) => t('Big blind {n}', { n }),
  CHECK: () => t('Checked'),
  CALL: (n) => t('Called {n}', { n }),
  BET: (n) => t('Bet {n}', { n }),
  RAISE: (n) => t('Raised to {n}', { n }),
  ALL_IN: (n) => t('All-in {n}', { n }),
  FOLD: () => t('Folded'),
};

function actionLabel(type, amount) {
  return ACTION_TEXT[type] ? ACTION_TEXT[type](formatMoney(amount || 0)) : '';
}

// Same information squeezed under a small avatar, for crowded tables.
function shortStatus(state, idx) {
  const { tone, label } = playerStatus(state, idx);
  const p = state.players[idx];
  const amount = formatMoney(p.currentBet);
  if (tone === 'skip') return t(p.away ? 'Break' : 'Skipped');
  return { raise: `↑ ${amount}`, call: p.currentBet ? amount : t('Check'), allin: t('All-in'), fold: t('fold (short)'), now: '· · ·', out: label }[tone] || (p.status === 'sitting-out' ? t('Waits') : p.currentBet ? amount : '');
}

// { tone, label } for a seat. Tones map to .status--<tone> in the CSS.
function playerStatus(state, idx) {
  const p = state.players[idx];
  const { street, bettingClosed, currentPlayerIndex } = state.table;
  if (p.kicked && (p.status === 'out' || p.status === 'folded')) return { tone: 'out', label: t('Removed') };
  if (p.status === 'out') return { tone: 'out', label: t('Out') };
  const dealtIn = street && p.status !== 'sitting-out' && p.status !== 'folded';
  if (p.away && !dealtIn) return { tone: 'skip', label: t('On a break') };
  if (p.skipped && street && !dealtIn) return { tone: 'skip', label: t('Skips this hand') };
  if (p.status === 'sitting-out') return { tone: 'idle', label: t('In next hand') };
  if (!street) return p.skipNext ? { tone: 'skip', label: t('Skips a hand') } : { tone: 'idle', label: t('Ready') };
  if (p.status === 'folded') return { tone: 'fold', label: t('Folded') };
  if (p.status === 'all-in') return { tone: 'allin', label: t('All-in {n}', { n: formatMoney(p.totalCommittedThisHand) }) };
  if (idx === currentPlayerIndex && !bettingClosed && !p.hasActed) return { tone: 'now', label: t('Deciding') };
  if (p.lastAction) {
    const { type, amount } = p.lastAction;
    const tone = { BET: 'raise', RAISE: 'raise', CALL: 'call', CHECK: 'call' }[type] || 'idle';
    return { tone, label: actionLabel(type, amount) };
  }
  return { tone: 'idle', label: bettingClosed ? t('Still in') : t('Waiting') };
}

function seatBadges(state, idx) {
  const { dealerButtonIndex, sbIndex, bbIndex } = state.table;
  return [
    idx === dealerButtonIndex && `<span class="badge badge--dealer" title="${t('Dealer')}">D</span>`,
    idx === sbIndex && `<span class="badge" title="${t('Small blind')}">SB</span>`,
    idx === bbIndex && `<span class="badge" title="${t('Big blind')}">BB</span>`,
  ].filter(Boolean).join('');
}

// One tappable strip with everybody's avatar and a coloured status mark.
function createStatusRail(state) {
  const rail = document.createElement('button');
  rail.type = 'button';
  rail.className = 'rail';
  rail.setAttribute('aria-label', t('Show what everyone did'));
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
  const where = street ? t(STREET_LABELS[street]) : t('Between hands');
  const sheet = PN.openSheet({
    title: t('Who did what'),
    subtitle: `${t('Hand {n}', { n: handNumber })} · ${where} · ${t('Pot {n}', { n: formatMoney(pot) })}`,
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
          <div class="status-row__stack">${t('{n} left', { n: formatMoney(p.stack) })}${p.totalCommittedThisHand ? ` · ${t('{n} in pot', { n: formatMoney(p.totalCommittedThisHand) })}` : ''}</div>
        </div>
        <div class="status-row__what">
          <span class="status status--${tone}">${label}</span>
          ${showOwes ? `<small>${t('{n} to call', { n: formatMoney(owes) })}</small>` : ''}
        </div>
      </li>`;
  }).join('');

  const nameOf = (id) => escapeHtml(state.players.find((p) => p.id === id)?.name || '?');
  const log = state.actionHistory.filter((a) => a.handNumber === handNumber && ACTION_TEXT[a.type]);
  const feed = Object.keys(STREET_LABELS).map((s) => {
    const items = log.filter((a) => a.street === s);
    if (!items.length) return '';
    return `<div class="feed__street"><h3>${t(STREET_LABELS[s])}</h3><ol>${items.map((a) => `
      <li><b>${nameOf(a.payload.playerId)}</b> ${actionLabel(a.type, a.payload.amount).toLowerCase()}</li>`).join('')}</ol></div>`;
  }).join('');

  sheet.body.innerHTML = `<ul class="status-list">${rows}</ul>${feed ? `<div class="feed">${feed}</div>` : ''}`;
}

PN.STREET_LABELS = STREET_LABELS;
PN.shortStatus = shortStatus;
PN.playerStatus = playerStatus;
PN.actionLabel = actionLabel;
PN.seatBadges = seatBadges;
PN.createStatusRail = createStatusRail;
PN.openStatusSheet = openStatusSheet;

})(window.PN = window.PN || {});
