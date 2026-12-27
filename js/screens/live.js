// The main screen of an online game: you, sitting at the table. Your own 3D
// chips in front, the other players around the far side. Stays mounted for
// the whole game and redraws through update(). When the app deals, your two
// cards sit next to your stack and the board in the middle.
(function (PN) {
const {
  t, net, avatarHtml, escapeHtml, formatMoney, icon, moodFor, playerStatus, seatBadges,
  spreadStack, takeChips, addChips, countValue, breakdownStack, getBetLimits, vibrate,
} = PN;

let lastDealt = null; // the hand whose cards already flew in, across visits

function mount(root, ctx) {
  const el = document.createElement('div');
  el.className = 'live';
  el.innerHTML = `
    <div class="topbar">
      <button class="icon-btn" data-leave aria-label="${t('Leave the table')}">${icon('back')}</button>
      <div class="topbar__title" data-title></div>
      <div class="topbar__group">
        <button class="icon-btn" data-undo aria-label="${t('Undo last action')}">${icon('undo')}</button>
        <button class="icon-btn" data-list aria-label="${t('Who did what')}">${icon('list')}</button>
        <button class="icon-btn" data-hands aria-label="${t('Poker hands')}">${icon('cards')}</button>
        <button class="icon-btn" data-table aria-label="${t('Table overview')}">${icon('table')}</button>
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
    if (window.confirm(t('Leave the table? Your seat stays, and you can come back with the code.'))) ctx.leaveTable();
  });
  $('[data-undo]').addEventListener('click', () => ctx.dispatch({ type: 'UNDO' }));
  $('[data-list]').addEventListener('click', () => PN.openStatusSheet(net.getState()));
  $('[data-hands]').addEventListener('click', () => PN.openHandsPage({ mine: myHandName() }));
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
  let peek = true; // your cards face up on your own screen
  let actor = null; // whose seat chips fly from: { x, y } on the rim
  const drawn = {}; // what each part last showed, to animate only changes

  const viewer = () => state.players.find((p) => p.id === (playingFor || net.me));
  const current = () => (state.table.street && !state.table.bettingClosed ? state.players[state.table.currentPlayerIndex] : null);
  const pendingAmount = (p) => Math.min(pending.reduce((a, b) => a + b, 0), p.stack);
  const canAct = () => { const p = viewer(); return Boolean(p) && current()?.id === p.id && !sending && PN.dealer.boardReady(state); };
  const myCards = () => PN.dealer.myCards(state, net.me, () => { if (el.isConnected) update(); });

  function myHandName() {
    const mine = myCards();
    return mine && state.cards ? PN.handName([...mine, ...state.cards.board]) : null;
  }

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
          canPlay: () => !canAct(),
        });
      } catch (e) { sceneFailed = true; console.warn('3D chips unavailable', e); }
    }
    const pushed = countValue(pending);
    const pot = state.players.reduce((s, x) => s + x.totalCommittedThisHand, 0) - p.currentBet;
    scene?.layout({
      stack: addChips(stack, pushed, -1) || {},
      bet: addChips(bet, pushed),
      pot: potPile(Math.max(0, pot)),
    }, { from: actor });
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

  // Where a player sits around the far rim, as x and y on the unit circle.
  function seatSpot(i) {
    const n = state.players.length;
    const meIdx = state.players.findIndex((p) => p.id === viewer()?.id);
    const others = n - (meIdx >= 0 ? 1 : 0);
    const k = meIdx >= 0 ? (i - meIdx - 1 + n) % n : i;
    const spread = others === 1 ? 0.5 : k / (others - 1);
    // Few players sit across from you; more of them wrap around the sides.
    // With a board in the middle they keep further up, clear of the cards.
    const reach = (state.cards ? Math.min(1, 0.28 + others * 0.09) : Math.min(1, 0.45 + others * 0.11)) * Math.PI;
    const angle = Math.PI - (Math.PI - reach) / 2 - spread * reach;
    return { x: Math.cos(angle), y: Math.sin(angle) };
  }

  // The seat that last put chips in, or the one that just won them.
  function lastActor() {
    const last = [...state.actionHistory].reverse().find((a) => a.payload?.playerId || a.type === 'AWARD_POT');
    const id = last?.type === 'AWARD_POT' ? last.payload.awards[0]?.winners[0]?.playerId : last?.payload.playerId;
    const i = state.players.findIndex((p) => p.id === id);
    return i < 0 || id === viewer()?.id ? null : seatSpot(i);
  }

  // ---- the other players ----
  function drawSeats() {
    const meIdx = state.players.findIndex((p) => p.id === viewer()?.id);
    const n = state.players.length;
    const full = n > 7;
    // Clockwise from your left, the order in which they act after you.
    const others = Array.from({ length: n }, (_, k) => (meIdx + 1 + k + n) % n).filter((i) => i !== meIdx);
    $('[data-seats]').className = `live__seats ${full ? 'live__seats--full' : ''} ${state.cards ? 'live__seats--cards' : ''}`;
    $('[data-seats]').innerHTML = others.map((i) => {
      const p = state.players[i];
      const { tone, label: longLabel } = playerStatus(state, i);
      const label = full ? PN.shortStatus(state, i) : longLabel;
      const { x, y } = seatSpot(i);
      const shown = state.cards?.shown[p.id];
      const winner = !state.table.street && lastWinners().some((w) => w.id === p.id);
      const look = `${tone}/${label}/${p.stack}`;
      const isNew = drawn[p.id] !== undefined && drawn[p.id] !== look;
      drawn[p.id] = look;
      const away = !net.isOnline(p.id) && net.getRoom().seats[p.id] && !net.getRoom().seats[p.id].guest;
      return `<div class="seat seat--${tone} ${away ? 'is-away' : ''} ${isNew ? 'is-fresh' : ''} ${winner ? 'is-winner' : ''}" style="--x:${x.toFixed(3)};--y:${y.toFixed(3)}">
        <div class="seat__name">${escapeHtml(p.name)}</div>
        <div class="seat__face">${avatarHtml(p, { mood: winner ? 'joy' : moodFor(p), live: tone === 'now' || winner })}<div class="seat__badges">${seatBadges(state, i)}</div>
          ${shown ? `<div class="seat__cards">${shown.map((c) => PN.cardHtml(c)).join('')}</div>` : ''}</div>
        <div class="seat__stack">${away ? t('Offline') : formatMoney(p.stack)}</div>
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


  // The five cards in the middle, when the app deals them.
  function boardHtml() {
    const { board } = state.cards;
    const before = drawn.hand === state.table.handNumber ? drawn.board || 0 : board.length;
    drawn.board = board.length;
    drawn.hand = state.table.handNumber;
    const best = !state.table.street && Object.keys(state.cards.shown).length ? winningCards() : null;
    return `<div class="board">${Array.from({ length: 5 }, (_, i) => (board[i]
      ? PN.cardHtml(board[i], `${i >= before ? 'is-dealt' : ''} ${best ? (best.includes(board[i]) ? 'is-best' : 'is-idle') : ''}`).replace('class="', `style="--i:${Math.max(0, i - before)}" class="`)
      : '<span class="card card--slot"></span>')).join('')}</div>`;
  }

  function winningCards() {
    const { shown, board } = state.cards;
    const id = lastWinners()[0]?.id;
    return shown[id] && board.length === 5 ? PN.bestHand([...shown[id], ...board]).cards : null;
  }

  // Counts a number up or down to its new value.
  function rollTo(node, value, sign = '') {
    const from = node.dataset.value === undefined ? value : Number(node.dataset.value);
    node.dataset.value = value;
    cancelAnimationFrame(node.roll);
    if (from === value || PN.calm()) { node.textContent = sign + formatMoney(value); return; }
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 450);
      node.textContent = sign + formatMoney(from + (value - from) * (1 - (1 - k) ** 3));
      if (k < 1) node.roll = requestAnimationFrame(step);
    };
    step(t0);
  }

  function drawPot() {
    const { street, bettingClosed } = state.table;
    const pot = state.players.reduce((s, p) => s + p.totalCommittedThisHand, 0);
    let note = PN.tableNote(state);
    let big = street ? pot : null;
    if (street && !bettingClosed && !state.cards && state.players.every((p) => !p.hasActed)) note = t('{name} deals', { name: escapeHtml(state.players[state.table.dealerButtonIndex]?.name || '') });
    if (!street) {
      const winners = lastWinners();
      if (winners.length) {
        note = winners.map((w) => (w.id === net.me ? t('You win') : t('{name} wins', { name: escapeHtml(w.name) }))).join(' · ');
        const { handName } = [...state.actionHistory].reverse().find((a) => a.type === 'AWARD_POT').payload;
        if (handName) note += `<small>${t(handName)}</small>`;
        big = winners[0].amount;
      }
    }
    const host = $('[data-pot]');
    host.classList.toggle('live__pot--cards', Boolean(state.cards));
    host.classList.toggle('is-won', !street && big !== null);
    if (!host.firstChild) host.innerHTML = '<span></span><b></b><div></div>';
    const [line, amount, board] = host.children;
    if (line.innerHTML !== note) { line.innerHTML = note; line.animate?.([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], PN.calm() ? 1 : 260); }
    amount.hidden = big === null;
    if (big !== null) rollTo(amount, big, street ? '' : '+');
    const cards = state.cards ? boardHtml() : '';
    if (drawn.boardHtml !== cards) { board.innerHTML = cards; drawn.boardHtml = cards; }
  }

  // ---- bottom of the screen ----
  function mainAction(p) {
    const { alreadyIn, highest, minTo, maxTo, isBet } = getBetLimits(state, p);
    const added = pendingAmount(p);
    const to = alreadyIn + added;
    const toCall = Math.max(0, highest - alreadyIn);
    if (!added) {
      if (!toCall) return { label: t('Check'), type: 'CHECK', tone: 'call' };
      return { label: t(toCall >= p.stack ? 'All-in {n}' : 'Call {n}', { n: formatMoney(Math.min(toCall, p.stack)) }), type: 'CALL', tone: 'call' };
    }
    if (to >= maxTo) return { label: t('All-in {n}', { n: formatMoney(maxTo) }), type: to <= highest ? 'CALL' : isBet ? 'BET' : 'RAISE', to, tone: 'raise' };
    if (to === highest) return { label: t('Call {n}', { n: formatMoney(toCall) }), type: 'CALL', tone: 'call' };
    if (to >= minTo) return { label: t(isBet ? 'Bet {n}' : 'Raise to {n}', { n: formatMoney(to) }), type: isBet ? 'BET' : 'RAISE', to, tone: 'raise' };
    return { label: to < highest ? t('{n} more to call', { n: formatMoney(highest - to) }) : t('Minimum {n}', { n: formatMoney(minTo) }), disabled: true, tone: 'raise' };
  }

  function statusLine(p) {
    const { street } = state.table;
    const cur = current();
    const hostName = escapeHtml(state.players.find((x) => x.id === net.getRoom().meta?.host)?.name || t('the host'));
    if (p?.status === 'out') return `${t('You’re out of chips.')} ${state.meta.mode !== 'cash' ? '' : net.isHost() ? t('You can add a rebuy from the table view.') : t('Ask {name} for a rebuy.', { name: hostName })}`;
    if (!street) return net.isHost() ? t(state.settings.appCards ? 'Ready for the next hand' : 'Shuffle, then deal') : t('Waiting for {name} to deal', { name: hostName });
    if (!cur && state.cards) return t('Revealing the cards');
    if (!cur) return net.isHost() ? t('Betting is done') : t('Waiting for {name} to award the pot', { name: hostName });
    if (!PN.dealer.boardReady(state)) return t('Dealing');
    if (p?.status === 'sitting-out') return t('You’re in next hand');
    return t('{name} is deciding', { name: escapeHtml(cur.name) });
  }

  function hostButtons() {
    const { street, bettingClosed } = state.table;
    const cur = current();
    if (net.isHost()) {
      if (!street) {
        const enough = state.players.filter((p) => p.status !== 'out').length >= 2;
        return `<button class="btn btn--primary btn--lg btn--block" data-do="deal" ${enough ? '' : 'disabled'}>${enough ? t('Deal next hand') : t('Not enough players')}</button>`;
      }
      if (state.cards && (bettingClosed || net.isOnline(cur?.id))) return '';
      if (bettingClosed) return `<button class="btn btn--primary btn--lg btn--block" data-do="award">${t('Award the pot')}</button>`;
      if (cur && cur.id !== net.me) return `<button class="btn ${net.isOnline(cur.id) ? 'btn--ghost' : 'btn--primary btn--lg'} btn--block" data-do="playfor">${t('Play for {name}', { name: escapeHtml(cur.name) })}</button>`;
      return '';
    }
    return takeoverHtml();
  }

  // The host is gone: wait a little, ask, and let the others agree.
  function takeoverHtml() {
    const now = net.takeover();
    if (!now) return '';
    const line = (text) => `<p class="live__line">${text}</p>`;
    if (now.waitMs) return line(t('The host is offline. You can ask to take over in {n} s.', { n: Math.ceil(now.waitMs / 1000) }));
    const count = { n: now.votes, m: now.needed };
    if (now.by === net.me) return line(t('Waiting for the others to agree ({n} of {m})', count));
    if (now.by) {
      const name = escapeHtml(state.players.find((p) => p.id === now.by)?.name || '?');
      return now.voted ? line(t('You agreed ({n} of {m})', count))
        : `${line(t('{name} wants to run the table', { name }))}<button class="btn btn--primary btn--block" data-do="agree">${t('Agree')}</button>`;
    }
    return `<button class="btn btn--block" data-do="claim">${t('Ask to take over as host')}</button>`;
  }

  // Something to do with your hands while the others think.
  function playHtml(p) {
    if (sceneFailed || p.stack <= 0) return '';
    const button = (name, label) => `<button data-play="${name}" aria-label="${label}">${icon(name)}<span>${label}</span></button>`;
    return `<div class="live__play">${button('shuffle', t('Shuffle'))}${button('spiral', t('Spiral'))}${button('burst', t('Blow up'))}${button('tidy', t('Tidy up'))}</div>`;
  }

  function myCardsHtml(p) {
    if (!state.cards || playingFor) return '';
    if (!state.cards.hands[net.me]) return '';
    const mine = myCards();
    const hand = `${state.meta.sessionId}/${state.table.handNumber}`;
    const fresh = mine && lastDealt !== hand;
    if (mine) lastDealt = hand;
    const made = mine && peek ? myHandName() : null;
    const name = made === 'High card' && !state.cards.board.length ? null : made;
    return `<button class="hole ${fresh ? 'is-fresh' : ''} ${p.status === 'folded' ? 'is-folded' : ''}" data-do="peek" aria-label="${t(peek ? 'Hide your cards' : 'Show your cards')}">
      ${[0, 1].map((i) => PN.cardHtml(mine && peek ? mine[i] : null)).join('')}${name ? `<span>${t(name)}</span>` : ''}</button>`;
  }

  function drawDock() {
    const p = viewer();
    const dock = $('[data-dock]');
    if (!p) {
      const canSit = state.meta.mode === 'cash' && state.players.length < 10;
      dock.innerHTML = `<p class="live__line">${t('You’re watching this table')}</p>
        ${canSit ? `<button class="btn btn--primary btn--lg btn--block" data-do="sit">${t('Sit down with {n}', { n: formatMoney(net.getRoom().config?.startingStack || 0) })}</button>` : ''}`;
    } else {
      const mine = canAct();
      const i = state.players.indexOf(p);
      const main = mine && mainAction(p);
      const limits = mine && getBetLimits(state, p);
      dock.innerHTML = `
        <div class="live__me">
          <div>
            <div class="live__name">${playingFor ? t('Playing for {name}', { name: escapeHtml(p.name) }) : t('Your chips')} ${seatBadges(state, i)}</div>
            <div class="live__stack" data-stack></div>
          </div>
          ${myCardsHtml(p)}
          ${mine ? `<div class="live__turn">${t('Your turn')}</div>` : `<span class="status status--${playerStatus(state, i).tone}">${playerStatus(state, i).label}</span>`}
        </div>
        ${mine ? `
          ${sceneFailed ? '<div class="raise-panel__chip-picker" data-picker></div>' : ''}
          <div class="live__quick">
            <button class="btn btn--sm" data-add="${limits.minTo - limits.alreadyIn}">${t('Min')}</button>
            <button class="btn btn--sm" data-add="${limits.potTo - limits.alreadyIn}">${t('Pot')}</button>
            <button class="btn btn--sm" data-add="${p.stack}">${t('All-in')}</button>
            <button class="btn btn--sm btn--ghost" data-do="clear" ${pending.length ? '' : 'disabled'}>${t('Take back')}</button>
          </div>
          <div class="live__actions">
            <button class="btn btn--lg action-btn--fold" data-do="fold">${t('Fold')}</button>
            <button class="btn btn--lg action-btn--${main.tone}" data-do="main" ${main.disabled ? 'disabled' : ''}>${main.label}</button>
          </div>${net.isHost() || net.takeover()?.waitMs ? '' : takeoverHtml()}`
    : `<p class="live__line">${statusLine(p)}</p>${playHtml(p)}${hostButtons()}`}
        ${playingFor ? `<button class="btn btn--ghost btn--block" data-do="stopfor">${t('Back to my seat')}</button>` : ''}
      `;
      const amount = dock.querySelector('[data-stack]');
      if (drawn.stackOf === p.id) amount.dataset.value = drawn.stack;
      drawn.stackOf = p.id;
      drawn.stack = p.stack - (mine ? pendingAmount(p) : 0);
      rollTo(amount, drawn.stack);
      dock.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', () => {
        scene?.play(b.dataset.play);
        PN.playChipTick();
        vibrate(b.dataset.play === 'burst' ? [30, 20, 60] : 12);
      }));
      dock.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => pushAmount(Number(b.dataset.add))));
      const picker = dock.querySelector('[data-picker]');
      if (picker) {
        state.settings.chipDenominations.filter((d) => (stack[d.value] || 0) > 0).forEach((d) => {
          const b = document.createElement('button');
          b.className = 'chip-picker-btn';
          b.setAttribute('aria-label', t('Add {n}', { n: d.value }));
          b.appendChild(PN.createChipEl(d, 46));
          b.addEventListener('click', () => pushChip(d.value));
          picker.appendChild(b);
        });
      }
    }
    dock.querySelectorAll('[data-do]').forEach((b) => b.addEventListener('click', () => run(b.dataset.do)));
    const showing = p && canAct() ? `${state.table.handNumber}/${state.table.street}/${p.id}` : null;
    dock.classList.toggle('is-steady', drawn.dock === showing);
    drawn.dock = showing;
  }

  function run(what) {
    if (what === 'fold') act('FOLD');
    if (what === 'main') { const m = mainAction(viewer()); act(m.type, m.to); }
    if (what === 'clear') { pending = []; drawChips(); drawDock(); }
    if (what === 'deal') ctx.dispatch({ type: 'START_HAND', payload: {} });
    if (what === 'award') PN.openAwardSheet(ctx, state);
    if (what === 'playfor') { playingFor = current().id; update(); }
    if (what === 'stopfor') { playingFor = null; update(); }
    if (what === 'claim') net.askForHost();
    if (what === 'agree') net.voteForHost();
    if (what === 'peek') { peek = !peek; drawDock(); }
    if (what === 'sit') ctx.dispatch({ type: 'ADD_PLAYER', payload: { ...ctx.persistence.loadProfile(), id: net.me, startingStack: net.getRoom().config.startingStack } });
  }

  function update() {
    state = net.getState();
    if (!state) return;
    if (playingFor && current()?.id !== playingFor) playingFor = null;
    const p = viewer();
    const { street, handNumber } = state.table;

    $('[data-title]').innerHTML = `<small>${net.getRoom().code}</small>${street ? t(PN.STREET_LABELS[street]) : t('Hand {n}', { n: handNumber })}`;
    actor = lastActor();
    if (canAct()) scene?.tidy(); // playtime is over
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
  el.dataset.offline = t('Reconnecting');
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
