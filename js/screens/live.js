// The main screen of an online game: you, sitting at the table. Your own 3D
// chips in front, the other players around the far side. Stays mounted for
// the whole game and redraws through update().
(function (PN) {
const {
  net, avatarHtml, escapeHtml, formatMoney, icon, moodFor, playerStatus, seatBadges,
  spreadStack, takeChips, addChips, countValue, breakdownStack, getBetLimits, vibrate,
} = PN;

function mount(root, ctx) {
  const el = document.createElement('div');
  el.className = 'live';
  el.innerHTML = `
    <div class="topbar">
      <button class="icon-btn" data-leave aria-label="Leave the table">${icon('back')}</button>
      <div class="topbar__title" data-title></div>
      <div class="topbar__group">
        <button class="icon-btn" data-undo aria-label="Undo last action">${icon('undo')}</button>
        <button class="icon-btn" data-list aria-label="Who did what">${icon('list')}</button>
        <button class="icon-btn" data-table aria-label="Table overview">${icon('table')}</button>
      </div>
    </div>
    <div data-timer></div>
    <div class="live__cols">
      <div class="live__felt" data-felt>
        <div class="live__seats" data-seats></div>
        <div class="live__pot" data-pot aria-live="polite"></div>
      </div>
      <div class="live__dock" data-dock></div>
    </div>
  `;
  root.appendChild(el);
  const $ = (sel) => el.querySelector(sel);
  $('[data-leave]').addEventListener('click', () => {
    if (window.confirm('Leave the table? Your seat stays, and you can come back with the code.')) ctx.leaveTable();
  });
  $('[data-undo]').addEventListener('click', () => ctx.dispatch({ type: 'UNDO' }));
  $('[data-list]').addEventListener('click', () => PN.openStatusSheet(net.getState()));
  $('[data-table]').addEventListener('click', () => ctx.navigate('overview'));
  const stopTimer = PN.screens.tournament.mountBlindTimer($('[data-timer]'), ctx);

  let state = net.getState();
  let playingFor = null; // host acting for somebody without a (working) phone
  let sending = false;
  let wasMyTurn = false;
  let lastStreet;

  // What the 3D scene shows. The amounts always come from the game state;
  // these only remember which physical chips make them up.
  let stack = {};
  let bet = {};
  let pending = []; // chip values pushed forward but not confirmed yet
  let known = null; // { key, stack, bet } the piles above were built for
  let scene = null;
  let sceneFailed = false;

  const viewer = () => state.players.find((p) => p.id === (playingFor || net.me));
  const current = () => (state.table.street && !state.table.bettingClosed ? state.players[state.table.currentPlayerIndex] : null);
  const pendingAmount = (p) => Math.min(pending.reduce((a, b) => a + b, 0), p.stack);
  const canAct = () => { const p = viewer(); return Boolean(p) && current()?.id === p.id && !sending; };

  function syncChips(p) {
    const denoms = state.settings.chipDenominations;
    const key = `${p.id}/${state.table.handNumber}`;
    if (!known || known.key !== key) {
      // New hand or new seat: the bank makes change so there is always small stuff.
      stack = spreadStack(p.stack, denoms);
      bet = spreadStack(p.currentBet, denoms, 1);
      pending = [];
    } else {
      const paid = known.stack - p.stack;
      if (paid > 0) {
        const pushed = countValue(pending);
        const exact = pending.length && Object.entries(pushed).reduce((a, [v, n]) => a + v * n, 0) === paid;
        const chips = exact ? pushed : takeChips(stack, paid);
        const left = chips && addChips(stack, chips, -1);
        stack = left || spreadStack(p.stack, denoms);
        bet = addChips(bet, chips || countValue(breakdownStack(paid, denoms).flatMap((d) => Array(d.count).fill(d.value))));
        pending = [];
      } else if (paid < 0) {
        stack = addChips(stack, spreadStack(-paid, denoms, 2));
        pending = [];
      }
      if (p.currentBet < known.bet) bet = spreadStack(p.currentBet, denoms, 1);
    }
    if (current()?.id !== p.id) pending = [];
    known = { key, stack: p.stack, bet: p.currentBet };
  }

  function drawChips() {
    const p = viewer();
    if (!p) return;
    if (!scene && !sceneFailed) {
      try {
        scene = PN.createChipScene($('[data-felt]'), {
          denominations: state.settings.chipDenominations,
          onChip: pushChip,
          onBet: pullChip,
        });
      } catch (e) { sceneFailed = true; console.warn('3D chips unavailable', e); }
    }
    const pushed = countValue(pending);
    const pot = state.players.reduce((s, x) => s + x.totalCommittedThisHand, 0) - p.currentBet;
    scene?.layout({
      stack: addChips(stack, pushed, -1) || {},
      bet: addChips(bet, pushed),
      pot: potPile(Math.max(0, pot)),
    });
  }

  // One row of chips: the three biggest values that make up the pot.
  function potPile(amount) {
    const pile = Object.entries(spreadStack(amount, state.settings.chipDenominations, 1));
    return Object.fromEntries(pile.sort((a, b) => b[0] - a[0]).slice(0, 3));
  }

  // Returns whether the chip was accepted.
  function pushChip(value) {
    const p = viewer();
    PN.playChipTick();
    if (!canAct() || pendingAmount(p) >= p.stack) return false;
    if ((stack[value] || 0) <= (countValue(pending)[value] || 0)) return false;
    pending.push(value);
    vibrate(10);
    drawChips();
    drawDock();
    return true;
  }

  function pullChip() {
    if (!pending.length || !canAct()) return;
    pending.pop();
    PN.playChipTick();
    drawChips();
    drawDock();
  }

  // Pushes exactly `amount`, making change if your chips can't do it.
  function pushAmount(amount) {
    const denoms = state.settings.chipDenominations;
    const p = viewer();
    let chips = amount >= p.stack ? stack : takeChips(stack, amount);
    if (!chips) {
      chips = countValue(breakdownStack(amount, denoms).flatMap((d) => Array(d.count).fill(d.value)));
      stack = addChips(spreadStack(p.stack - amount, denoms), chips);
    }
    pending = Object.entries(chips).flatMap(([v, n]) => Array(n).fill(Number(v)));
    PN.playChipTick();
    drawChips();
    drawDock();
  }

  async function act(type, amount) {
    if (!canAct()) return;
    sending = true;
    const playerId = viewer().id;
    ({ FOLD: PN.playFoldChime, CHECK: PN.playCheckChime, CALL: PN.playCheckChime }[type] || PN.playRaiseChime)();
    vibrate(20);
    try {
      await ctx.dispatch({ type: 'TAKE_TURN', payload: { type, payload: { playerId, amount } } });
    } finally {
      sending = false;
      if (el.isConnected) update();
    }
  }

  // ---- the other players ----
  function drawSeats() {
    const meIdx = state.players.findIndex((p) => p.id === viewer()?.id);
    const n = state.players.length;
    const full = n > 7;
    // Clockwise from your left, the order in which they act after you.
    const others = Array.from({ length: n }, (_, k) => (meIdx + 1 + k + n) % n).filter((i) => i !== meIdx);
    $('[data-seats]').className = `live__seats ${full ? 'live__seats--full' : ''}`;
    $('[data-seats]').innerHTML = others.map((i, k) => {
      const p = state.players[i];
      const { tone, label: longLabel } = playerStatus(state, i);
      const label = full ? PN.shortStatus(state, i) : longLabel;
      const spread = others.length === 1 ? 0.5 : k / (others.length - 1);
      // Few players sit across from you; more of them wrap around the sides.
      const reach = Math.min(1, 0.45 + others.length * 0.11) * Math.PI;
      const angle = Math.PI - (Math.PI - reach) / 2 - spread * reach;
      const away = !net.isOnline(p.id) && net.getRoom().seats[p.id] && !net.getRoom().seats[p.id].guest;
      return `<div class="seat seat--${tone} ${away ? 'is-away' : ''}" style="--x:${Math.cos(angle).toFixed(3)};--y:${Math.sin(angle).toFixed(3)}">
        <div class="seat__face">${avatarHtml(p, { mood: moodFor(p), live: tone === 'now' })}<div class="seat__badges">${seatBadges(state, i)}</div></div>
        ${full && label ? '' : `<div class="seat__name">${escapeHtml(p.name)}</div>`}
        <div class="seat__stack">${away ? 'Offline' : formatMoney(p.stack)}</div>
        ${state.table.street && label ? `<span class="status status--${tone}">${label}</span>` : ''}
      </div>`;
    }).join('');
  }

  function lastWinners() {
    const award = [...state.actionHistory].reverse().find((a) => a.type === 'AWARD_POT');
    const sums = new Map();
    award?.payload.awards.forEach((a) => a.winners.forEach((w) => sums.set(w.playerId, (sums.get(w.playerId) || 0) + w.amount)));
    return [...sums].map(([id, amount]) => ({ id, amount, name: state.players.find((p) => p.id === id)?.name || '?' }));
  }

  function drawPot() {
    const { street, bettingClosed } = state.table;
    const pot = state.players.reduce((s, p) => s + p.totalCommittedThisHand, 0);
    let note = PN.tableNote(state);
    let big = street ? formatMoney(pot) : '';
    if (street && !bettingClosed && PN.DEAL_TEXT[street] && state.players.every((p) => !p.hasActed)) note = PN.DEAL_TEXT[street];
    if (!street) {
      const winners = lastWinners();
      if (winners.length) {
        note = winners.map((w) => (w.id === net.me ? 'You win' : `${escapeHtml(w.name)} wins`)).join(' · ');
        big = `+${formatMoney(winners[0].amount)}`;
      }
    }
    $('[data-pot]').innerHTML = `<span>${note}</span><b>${big}</b>`;
  }

  // ---- bottom of the screen ----
  function mainAction(p) {
    const { alreadyIn, highest, minTo, maxTo, isBet } = getBetLimits(state, p);
    const added = pendingAmount(p);
    const to = alreadyIn + added;
    const toCall = Math.max(0, highest - alreadyIn);
    if (!added) {
      if (!toCall) return { label: 'Check', type: 'CHECK', tone: 'call' };
      return { label: `${toCall >= p.stack ? 'All-in' : 'Call'} ${formatMoney(Math.min(toCall, p.stack))}`, type: 'CALL', tone: 'call' };
    }
    if (to >= maxTo) return { label: `All-in ${formatMoney(maxTo)}`, type: to <= highest ? 'CALL' : isBet ? 'BET' : 'RAISE', to, tone: 'raise' };
    if (to === highest) return { label: `Call ${formatMoney(toCall)}`, type: 'CALL', tone: 'call' };
    if (to >= minTo) return { label: `${isBet ? 'Bet' : 'Raise to'} ${formatMoney(to)}`, type: isBet ? 'BET' : 'RAISE', to, tone: 'raise' };
    return { label: to < highest ? `${formatMoney(highest - to)} more to call` : `Minimum ${formatMoney(minTo)}`, disabled: true, tone: 'raise' };
  }

  function statusLine(p) {
    const { street } = state.table;
    const cur = current();
    const hostName = escapeHtml(state.players.find((x) => x.id === net.getRoom().meta?.host)?.name || 'the host');
    if (p?.status === 'out') return `You’re out of chips.${state.meta.mode === 'cash' ? ` Ask ${net.isHost() ? 'yourself' : hostName} for a rebuy.` : ''}`;
    if (!street) return net.isHost() ? 'Shuffle, then deal' : `Waiting for ${hostName} to deal`;
    if (!cur) return net.isHost() ? 'Betting is done' : `Waiting for ${hostName} to award the pot`;
    if (p?.status === 'sitting-out') return 'You’re in next hand';
    return `${escapeHtml(cur.name)} is deciding`;
  }

  function hostButtons() {
    const { street, bettingClosed } = state.table;
    const cur = current();
    if (net.isHost()) {
      if (!street) {
        const enough = state.players.filter((p) => p.status !== 'out').length >= 2;
        return `<button class="btn btn--primary btn--lg btn--block" data-do="deal" ${enough ? '' : 'disabled'}>${enough ? 'Deal next hand' : 'Not enough players'}</button>`;
      }
      if (bettingClosed) return '<button class="btn btn--primary btn--lg btn--block" data-do="award">Award the pot</button>';
      if (cur && cur.id !== net.me) return `<button class="btn ${net.isOnline(cur.id) ? 'btn--ghost' : 'btn--primary btn--lg'} btn--block" data-do="playfor">Play for ${escapeHtml(cur.name)}</button>`;
      return '';
    }
    const { meta, connected } = net.getRoom();
    if (connected && meta && !net.isOnline(meta.host) && viewer()) return '<button class="btn btn--block" data-do="claim">Host is offline. Take over</button>';
    return '';
  }

  function drawDock() {
    const p = viewer();
    const dock = $('[data-dock]');
    if (!p) {
      const canSit = state.meta.mode === 'cash' && state.players.length < 10;
      dock.innerHTML = `<p class="live__line">You’re watching this table</p>
        ${canSit ? `<button class="btn btn--primary btn--lg btn--block" data-do="sit">Sit down with ${formatMoney(net.getRoom().config?.startingStack || 0)}</button>` : ''}`;
    } else {
      const mine = canAct();
      const i = state.players.indexOf(p);
      const main = mine && mainAction(p);
      const limits = mine && getBetLimits(state, p);
      dock.innerHTML = `
        <div class="live__me">
          <div>
            <div class="live__name">${playingFor ? `Playing for ${escapeHtml(p.name)}` : 'Your chips'} ${seatBadges(state, i)}</div>
            <div class="live__stack">${formatMoney(p.stack - (mine ? pendingAmount(p) : 0))}</div>
          </div>
          ${mine ? '<div class="live__turn">Your turn</div>' : `<span class="status status--${playerStatus(state, i).tone}">${playerStatus(state, i).label}</span>`}
        </div>
        ${mine ? `
          ${sceneFailed ? '<div class="raise-panel__chip-picker" data-picker></div>' : ''}
          <div class="live__quick">
            <button class="btn btn--sm" data-add="${limits.minTo - limits.alreadyIn}">Min</button>
            <button class="btn btn--sm" data-add="${limits.potTo - limits.alreadyIn}">Pot</button>
            <button class="btn btn--sm" data-add="${p.stack}">All-in</button>
            <button class="btn btn--sm btn--ghost" data-do="clear" ${pending.length ? '' : 'disabled'}>Take back</button>
          </div>
          <div class="live__actions">
            <button class="btn btn--lg action-btn--fold" data-do="fold">Fold</button>
            <button class="btn btn--lg action-btn--${main.tone}" data-do="main" ${main.disabled ? 'disabled' : ''}>${main.label}</button>
          </div>`
    : `<p class="live__line">${statusLine(p)}</p>${hostButtons()}`}
        ${playingFor ? '<button class="btn btn--ghost btn--block" data-do="stopfor">Back to my seat</button>' : ''}
      `;
      dock.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => pushAmount(Number(b.dataset.add))));
      const picker = dock.querySelector('[data-picker]');
      if (picker) {
        state.settings.chipDenominations.filter((d) => (stack[d.value] || 0) > 0).forEach((d) => {
          const b = document.createElement('button');
          b.className = 'chip-picker-btn';
          b.setAttribute('aria-label', `Add ${d.value}`);
          b.appendChild(PN.createChipEl(d, 46));
          b.addEventListener('click', () => pushChip(d.value));
          picker.appendChild(b);
        });
      }
    }
    dock.querySelectorAll('[data-do]').forEach((b) => b.addEventListener('click', () => run(b.dataset.do)));
  }

  function run(what) {
    if (what === 'fold') act('FOLD');
    if (what === 'main') { const m = mainAction(viewer()); act(m.type, m.to); }
    if (what === 'clear') { pending = []; drawChips(); drawDock(); }
    if (what === 'deal') ctx.dispatch({ type: 'START_HAND', payload: {} });
    if (what === 'award') PN.openAwardSheet(ctx, state);
    if (what === 'playfor') { playingFor = current().id; update(); }
    if (what === 'stopfor') { playingFor = null; update(); }
    if (what === 'claim') net.claimHost();
    if (what === 'sit') ctx.dispatch({ type: 'ADD_PLAYER', payload: { ...ctx.persistence.loadProfile(), id: net.me, startingStack: net.getRoom().config.startingStack } });
  }

  function update() {
    state = net.getState();
    if (!state) return;
    if (playingFor && current()?.id !== playingFor) playingFor = null;
    const p = viewer();
    const { street, handNumber } = state.table;

    $('[data-title]').textContent = `${net.getRoom().code} · ${street ? PN.STREET_LABELS[street] : `Hand ${handNumber}`}`;
    $('[data-undo]').disabled = !net.canUndo();
    el.classList.toggle('is-offline', !net.getRoom().connected);
    if (p) syncChips(p);
    drawChips();
    drawSeats();
    drawPot();
    drawDock();

    const myTurn = current()?.id === net.me;
    el.classList.toggle('is-my-turn', canAct());
    if (myTurn && !wasMyTurn) { PN.playHandoffChime(); vibrate([40, 60, 90]); }
    wasMyTurn = myTurn;
    if (lastStreet && !street && lastWinners().some((w) => w.id === net.me)) {
      PN.burstConfetti(el);
      PN.playAwardChime();
    }
    lastStreet = street;
  }

  // Keep the screen on: a locked phone drops off the table.
  let lock = null;
  const keepAwake = async () => {
    if (document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    try {
      const l = await navigator.wakeLock.request('screen');
      if (el.isConnected) lock = l; else l.release();
    } catch { /* low battery mode, ignore */ }
  };
  document.addEventListener('visibilitychange', keepAwake);
  keepAwake();
  update();

  return {
    update,
    unmount: () => {
      document.removeEventListener('visibilitychange', keepAwake);
      lock?.release();
      if (stopTimer) stopTimer();
      scene?.destroy();
      el.remove();
    },
  };
}

PN.screens = PN.screens || {};
PN.screens.live = { mount };

})(window.PN = window.PN || {});
