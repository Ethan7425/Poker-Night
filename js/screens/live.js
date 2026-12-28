// The main screen of an online game: you, sitting at the table. Your own 3D
// chips on the felt, the other players in a row above it, your controls below.
// Every part has its own space, so nothing can cover anything else. Stays
// mounted for the whole game and redraws through update(), touching only what
// changed. When the app deals, the board lies on the felt and your two cards
// next to your stack.
(function (PN) {
const {
  t, net, avatarHtml, escapeHtml, formatMoney, icon, moodFor, playerStatus, seatBadges,
  spreadStack, playableStack, takeChips, addChips, countValue, breakdownStack, getBetLimits, vibrate, setHtml,
} = PN;

let lastDealt = null; // the hand whose cards already flew in, across visits

function mount(root, ctx) {
  const el = document.createElement('div');
  el.className = 'live';
  el.innerHTML = `
    <div class="topbar">
      <div class="topbar__title" data-title></div>
      <div class="topbar__group" data-tools>
        <button class="icon-btn" data-undo aria-label="${t('Undo last action')}" hidden>${icon('undo')}</button>
        <button class="icon-btn" data-menu aria-label="${t('Menu')}">${icon('menu')}</button>
      </div>
    </div>
    <div data-timer></div>
    <div class="live__cols">
      <div class="live__table" data-area>
        <div class="live__seats" data-seats></div>
        <div class="live__felt" data-felt>
          <div class="live__mid" data-mid>
            <div class="live__pot" data-pot aria-live="polite"><span></span><div><b></b><small></small></div></div>
            <div class="board" data-board hidden></div>
          </div>
        </div>
        <div data-result hidden></div>
      </div>
      <div class="live__dock">
        <div class="live__me">
          <div class="live__mine"><div class="live__name" data-name></div><div class="live__stack" data-stack></div></div>
          <div class="live__hole" data-hole></div>
          <div class="live__side" data-side></div>
        </div>
        <div class="raise-panel__chip-picker" data-picker hidden></div>
        <div class="live__row live__row--tools" data-tools-row></div>
        <div class="live__row live__row--main" data-main-row></div>
      </div>
    </div>
  `;
  root.appendChild(el);
  const $ = (sel) => el.querySelector(sel);
  $('[data-tools]').insertBefore(PN.chatButton(), $('[data-menu]'));
  $('[data-undo]').addEventListener('click', () => ctx.dispatch({ type: 'UNDO' }));
  $('[data-menu]').addEventListener('click', () => PN.openMenu([
    { id: 'table', icon: 'table', label: t(net.isHost() ? 'Table, rebuys, end the game' : 'Table overview'), run: () => ctx.navigate('overview') },
    ...(net.isHost() ? [{ id: 'people', icon: 'people', label: t('Players: kick, skip, change host'), run: () => PN.openPlayers(ctx, { onPlayFor: playFor }) }] : []),
    { id: 'history', icon: 'clock', label: t('Hand history'), run: () => ctx.navigate('history', { from: 'live' }) },
    { id: 'list', icon: 'list', label: t('Who did what'), run: () => PN.openStatusSheet(net.getState()) },
    { id: 'hands', icon: 'cards', label: t('Poker hands'), run: () => PN.openHandsPage({ mine: myHandName() }) },
    ...breakItem(),
    ...(PN.canSendFeedback() ? [{ id: 'feedback', icon: 'pencil', label: t('Send feedback'), run: () => PN.openFeedback() }] : []),
    { id: 'leave', icon: 'exit', label: t('Leave the table'), danger: true, run: () => { if (window.confirm(t('Leave the table? Your seat stays, and you can come back with the code.'))) ctx.leaveTable(); } },
  ]));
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
  let actor = null; // whose seat chips fly from: { x, y } on the rim
  const drawn = {}; // what each part last showed, to animate only changes

  // After a hand the result covers the table, until you put it away.
  let dealTimer = null; // counts down on the deal button
  let hidden = null; // the hand it was put away for
  const drawResult = PN.createResult($('[data-result]'), { onHide: () => { hidden = state.table.handNumber; update(); } });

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
    makeChange(p);
    known = { key, stack: p.stack, bet: p.currentBet };
  }

  // The bank swaps chips whenever one is missing that you could still bet, so
  // any amount can be put together at any time.
  function makeChange(p) {
    const denoms = state.settings.chipDenominations;
    const left = p.stack - pendingAmount(p);
    const pushed = countValue(pending);
    const rest = addChips(stack, pushed, -1) || {};
    const missing = (chips) => denoms.map((d) => d.value).filter((v) => v > 0 && v <= left && !chips[v]);
    const lacks = missing(rest);
    if (!lacks.length) return;
    const swapped = playableStack(left, denoms);
    const still = missing(swapped);
    // When they can't all be there, it's the biggest that has to go.
    if (still.length < lacks.length || (still.length === lacks.length && Math.max(...still) > Math.max(...lacks))) stack = addChips(swapped, pushed);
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
          top: $('[data-mid]'),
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
    makeChange(p);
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
    makeChange(p);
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

  // Clockwise from your left: the order in which the others act after you.
  function othersInOrder() {
    const n = state.players.length;
    const meIdx = state.players.findIndex((p) => p.id === viewer()?.id);
    return Array.from({ length: n }, (_, k) => (meIdx + 1 + k + n) % n).filter((i) => i !== meIdx);
  }

  // Where a player's chips come from, as x and y seen from the pot.
  function seatSpot(i) {
    const others = othersInOrder();
    const k = others.indexOf(i);
    return { x: others.length < 2 ? 0 : (k / (others.length - 1)) * 1.6 - 0.8, y: 0.9 };
  }

  // The seat that last put chips in, or the one that just won them.
  function lastActor() {
    const last = [...state.actionHistory].reverse().find((a) => (a.payload?.playerId && !['KICK', 'SIT_OUT', 'COME_BACK'].includes(a.type)) || a.type === 'AWARD_POT');
    const id = last?.type === 'AWARD_POT' ? last.payload.awards[0]?.winners[0]?.playerId : last?.payload.playerId;
    const i = state.players.findIndex((p) => p.id === id);
    return i < 0 || id === viewer()?.id ? null : seatSpot(i);
  }

  // ---- the other players ----

  // One row if it can be, then the biggest tiles that leave enough felt.
  function seatFormat(n) {
    const wide = $('[data-seats]').clientWidth;
    const high = $('[data-area]').clientHeight;
    const feltNeeds = state.cards ? 225 : 185;
    const plan = (name, w, h, felt = feltNeeds) => {
      const rows = Math.ceil(n / Math.max(1, Math.floor(wide / w)));
      return { name, rows, cols: Math.ceil(n / rows), fits: rows * h <= high - felt };
    };
    const normal = plan('normal', 86, 118);
    const small = plan('small', 66, 88);
    const single = [normal, small].find((p) => p.rows === 1 && p.fits);
    return single || [plan('normal', 86, 118, 380), small].find((p) => p.fits) || plan('tiny', 56, 60);
  }

  function drawSeats() {
    const host = $('[data-seats]');
    const others = othersInOrder();
    const { name: size, cols } = seatFormat(others.length);
    const winners = state.table.street ? [] : lastWinners().map((w) => w.id);
    host.className = `live__seats live__seats--${size}`;
    host.style.setProperty('--cols', cols);
    const tiles = new Map([...host.children].map((c) => [c.dataset.seat, c]));
    others.forEach((i, k) => {
      const p = state.players[i];
      let tile = tiles.get(p.id);
      tiles.delete(p.id);
      if (!tile) {
        tile = document.createElement('button');
        tile.type = 'button';
        tile.dataset.seat = p.id;
        tile.innerHTML = '<span class="tile__name"></span><span class="tile__face"></span><span class="tile__stack"></span><span class="tile__status"></span>';
      }
      if (host.children[k] !== tile) host.insertBefore(tile, host.children[k] || null);
      const { tone, label } = playerStatus(state, i);
      const said = size === 'normal' && state.players.length < 6 ? label : PN.shortStatus(state, i);
      const shown = state.cards?.shown[p.id];
      const winner = winners.includes(p.id);
      const seat = net.getRoom().seats[p.id];
      const away = !p.kicked && !net.isOnline(p.id) && !seat?.guest;
      tile.className = `tile tile--${tone} ${away ? 'is-away' : ''} ${winner ? 'is-winner' : ''}`;
      tile.setAttribute('aria-label', `${p.name}, ${formatMoney(p.stack)}, ${away ? t('Offline') : label}`);
      const [name, face, chips, status] = tile.children;
      setHtml(name, escapeHtml(p.name));
      setHtml(face, shown ? shown.map((c) => PN.cardHtml(c)).join('')
        : `${avatarHtml(p, { mood: winner ? 'joy' : moodFor(p), live: tone === 'now' || winner })}<span class="tile__badges">${seatBadges(state, i)}</span>`);
      // Tiny tiles have one line for both.
      const pill = (state.table.street || tone === 'skip') && said ? `<span class="status status--${tone}">${said}</span>` : '';
      const gone = away ? `<span class="status status--away">${t('Offline')}</span>` : '';
      const line = size === 'tiny' ? (gone || pill || formatMoney(p.stack)) : (gone || pill);
      setHtml(chips, formatMoney(p.stack));
      if (setHtml(status, line) && drawn[p.id] !== undefined && !PN.calm()) face.firstElementChild?.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], 420);
      drawn[p.id] = true;
    });
    tiles.forEach((left) => left.remove());
  }

  $('[data-seats]').addEventListener('click', (e) => {
    const id = e.target.closest('[data-seat]')?.dataset.seat;
    if (!id) return;
    if (net.isHost()) PN.openPlayers(ctx, { only: id, onPlayFor: playFor });
    else PN.openStatusSheet(net.getState());
  });

  function playFor(id) {
    if (current()?.id !== id || !net.isHost()) return;
    playingFor = id;
    update();
  }

  const lastWinners = () => PN.lastWinners(state);

  // The five cards in the middle, when the app deals them.
  function boardHtml() {
    const { board } = state.cards;
    const before = drawn.hand === state.table.handNumber ? drawn.board || 0 : board.length;
    drawn.board = board.length;
    drawn.hand = state.table.handNumber;
    const best = !state.table.street && Object.keys(state.cards.shown).length ? winningCards() : null;
    return Array.from({ length: 5 }, (_, i) => (board[i]
      ? PN.cardHtml(board[i], `${i >= before ? 'is-dealt' : ''} ${best ? (best.includes(board[i]) ? 'is-best' : 'is-idle') : ''}`).replace('class="', `style="--i:${Math.max(0, i - before)}" class="`)
      : '<span class="card card--slot"></span>')).join('');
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
    let made = '';
    if (street && !bettingClosed && !state.cards && state.players.every((p) => !p.hasActed)) note = t('{name} deals', { name: escapeHtml(state.players[state.table.dealerButtonIndex]?.name || '') });
    if (!street) {
      const winners = lastWinners();
      if (winners.length) {
        note = winners.length > 1 ? t('{names} share the pot', { names: winners.map((w) => escapeHtml(w.name)).join(' + ') })
          : winners[0].id === net.me ? t('You win') : t('{name} wins', { name: escapeHtml(winners[0].name) });
        const { handName } = [...state.actionHistory].reverse().find((a) => a.type === 'AWARD_POT').payload;
        if (handName) made = t(handName);
        big = winners[0].amount;
      }
    }
    const host = $('[data-pot]');
    host.classList.toggle('is-won', !street && big !== null);
    const [line, sum] = host.children;
    if (setHtml(line, note)) line.animate?.([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], PN.calm() ? 1 : 260);
    sum.style.visibility = big === null ? 'hidden' : ''; // keeps its place
    if (big !== null) rollTo(sum.children[0], big, street ? '' : '+');
    setHtml(sum.children[1], made);
    const board = $('[data-board]');
    board.hidden = !state.settings.appCards;
    if (state.cards) {
      const cards = boardHtml();
      const same = `${state.table.handNumber}/${state.cards.board}/${state.table.street}`;
      if (drawn.boardFor !== same) { board.innerHTML = cards; drawn.boardFor = same; }
    } else if (!board.firstChild) board.innerHTML = '<span class="card card--slot"></span>'.repeat(5);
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
    if (p?.away) return t('You’re on a break');
    if (!street) return net.isHost() ? t(state.settings.appCards ? 'Ready for the next hand' : 'Shuffle, then deal') : t('Waiting for {name} to deal', { name: hostName });
    if (!cur && state.cards) return t('Revealing the cards');
    if (!cur) return net.isHost() ? t('Betting is done') : t('Waiting for {name} to award the pot', { name: hostName });
    if (!PN.dealer.boardReady(state)) return t('Dealing');
    if (p?.status === 'sitting-out') return p.skipped ? t('You skip this hand, you’re in the next one') : t('You’re in next hand');
    return t('{name} is deciding', { name: escapeHtml(cur.name) });
  }

  // The two rows under your name: what to do while waiting, and the main
  // button or a line saying what everybody waits for.
  function waitingRows(p) {
    const button = (what, label, tone = 'btn--primary') => `<button class="btn ${tone}" data-do="${what}">${label}</button>`;
    const text = (html) => `<p class="live__line">${html}</p>`;
    const { street, bettingClosed } = state.table;
    const cur = current();
    let main = text(statusLine(p));
    if (net.isHost()) {
      if (!street) {
        const enough = PN.nextHandPlayers(state).length >= 2;
        const wait = PN.dealWait(state);
        clearTimeout(dealTimer);
        if (wait) dealTimer = setTimeout(() => { if (el.isConnected && state) drawDock(); }, 250);
        const label = !enough ? t('Not enough players') : wait ? t('Next hand in {n}', { n: wait }) : t('Deal next hand');
        main = `<button class="btn btn--primary" data-do="deal" ${enough && !wait ? '' : 'disabled'}>${label}</button>`;
      } else if (bettingClosed && !state.cards) main = button('award', t('Award the pot'));
      else if (cur && !net.isOnline(cur.id) && PN.dealer.boardReady(state)) {
        main = button('playfor', t('Play for {name}', { name: escapeHtml(cur.name) }));
        if (!net.getRoom().seats[cur.id]?.guest) main = button('skip', t('Skip hand'), '') + main;
      }
    }
    // Room for one more next to a single button or a line of text.
    if (!main.includes('data-do="skip"')) {
      if (p.away) main += button('back', t('I’m back'), 'btn--light');
      else if (canBreak(p) && !inHand(p)) main += button('break', t('Back later'), 'btn--ghost');
    }
    return takeoverRows(button, text) || { tools: ggRow() || playHtml(p), main };
  }

  const inHand = (p) => Boolean(state.table.street) && ['active', 'all-in'].includes(p.status);
  const canBreak = (p) => !playingFor && !p.away && p.status !== 'out';

  function breakItem() {
    const p = net.getState().players.find((x) => x.id === net.me);
    if (!p || p.status === 'out') return [];
    return [{ id: 'break', icon: 'clock', label: p.away ? t('I’m back') : t('Come back later'), run: () => run(p.away ? 'back' : 'break') }];
  }

  function takeBreak() {
    const p = state.players.find((x) => x.id === net.me);
    if (!p || p.away) return;
    if (p.status === 'active' && inHand(p) && !window.confirm(t('Fold this hand and skip the next ones until you’re back?'))) return;
    ctx.dispatch({ type: 'SIT_OUT', payload: { playerId: net.me } });
  }

  // The host is gone: wait a little, ask, and let the others agree or not.
  function takeoverRows(button, text) {
    const now = net.takeover();
    if (!now) return null;
    const line = text(statusLine(viewer()));
    if (now.waitMs) return { tools: text(t('The host is offline. You can ask to take over in {n} s.', { n: Math.ceil(now.waitMs / 1000) })), main: line };
    const count = { n: now.votes, m: now.needed };
    if (now.by === net.me) return { tools: text(t('Waiting for the others to agree ({n} of {m})', count)), main: button('unclaim', t('Cancel'), '') };
    if (now.by) {
      const name = escapeHtml(state.players.find((p) => p.id === now.by)?.name || '?');
      if (now.voted === undefined) return { tools: text(t('{name} wants to run the table', { name })), main: button('decline', t('Decline'), '') + button('agree', t('Agree')) };
      return { tools: text(now.voted ? t('You agreed ({n} of {m})', count) : t('You declined {name}', { name })), main: line };
    }
    if (now.declinedMs) return { tools: text(t('The others said no. You can ask again in {n} s.', { n: Math.ceil(now.declinedMs / 1000) })), main: line };
    return { tools: text(t('The host is offline.')), main: button('claim', t('Ask to take over as host')) };
  }

  const resultShown = () => PN.hasResult(state) && hidden !== state.table.handNumber;

  // While the result covers the chips: a GG for the winner, and for the
  // winner who sent one.
  function ggRow() {
    if (state.table.street || playingFor || !resultShown()) return '';
    const winners = lastWinners();
    const from = net.ggs();
    const line = (text) => `<p class="live__line live__gg">${text}</p>`;
    if (winners.some((w) => w.id === net.me)) return from.length ? line(t('GG from {names}', { names: from.map((p) => escapeHtml(p.name)).join(', ') })) : '';
    if (from.some((p) => p.id === net.me)) return line(t('GG sent'));
    return `<button class="btn btn--sm" data-do="gg"><span>${winners.length > 1 ? t('Say GG to the winners') : t('Say GG to {name}', { name: escapeHtml(winners[0].name) })}</span></button>`;
  }

  // New ones float up over the result, on every phone.
  let ggSeen = null;
  function flyGGs() {
    const from = net.ggs();
    const key = (p) => `${state.table.handNumber}/${p.id}`;
    const fresh = ggSeen ? from.filter((p) => !ggSeen.has(key(p))) : [];
    ggSeen = new Set(from.map(key));
    if (!fresh.length || !resultShown()) return;
    if (lastWinners().some((w) => w.id === net.me)) { PN.playChipTick(); vibrate(20); }
    if (PN.calm()) return;
    fresh.forEach((p) => {
      const bubble = document.createElement('div');
      bubble.className = 'gg';
      bubble.style.left = `${[12, 66, 38, 24, 54][from.indexOf(p) % 5]}%`;
      bubble.innerHTML = `${PN.avatarHtml(p, { mood: 'joy' })}<b>GG</b>`;
      $('[data-result]').appendChild(bubble);
      setTimeout(() => bubble.remove(), 2400);
    });
  }

  // Something to do with your hands while the others think.
  function playHtml(p) {
    if (sceneFailed || !p || p.stack <= 0) return '';
    const button = (name, label) => `<button class="live__toy" data-play="${name}" aria-label="${label}">${icon(name)}<span>${label}</span></button>`;
    return button('shuffle', t('Shuffle')) + button('spiral', t('Spiral')) + button('burst', t('Blow up')) + button('tidy', t('Tidy up'));
  }

  function myCardsHtml() {
    if (!state.cards || playingFor || !state.cards.hands[net.me]) return '';
    const mine = myCards();
    return PN.holeHtml(state, mine);
  }

  function bettingRows(p) {
    const main = mainAction(p);
    const limits = getBetLimits(state, p);
    const owed = limits.highest - limits.alreadyIn;
    const add = (amount, label) => `<button class="btn btn--sm" data-add="${amount}">${label}</button>`;
    return {
      // Puts the call in front of you without sending it: confirm, or add more
      // chips to raise on top.
      tools: `${owed > 0 && owed < p.stack ? add(owed, t('Call')) : ''}${add(limits.minTo - limits.alreadyIn, t('Min'))}${add(limits.potTo - limits.alreadyIn, t('Pot'))}${add(p.stack, t('All-in'))}
        <button class="btn btn--sm btn--ghost" data-do="clear" aria-label="${t('Take back')}" ${pending.length ? '' : 'disabled'}>${icon('undo')}</button>`,
      main: `<button class="btn action-btn--fold" data-do="fold">${t('Fold')}</button>
        <button class="btn action-btn--${main.tone}" data-do="main" ${main.disabled ? 'disabled' : ''}>${main.label}</button>`,
    };
  }

  function drawDock() {
    const p = viewer();
    const mine = Boolean(p) && canAct();
    const i = state.players.indexOf(p);
    let rows;
    if (!p) {
      const canSit = state.meta.mode === 'cash' && state.players.length < 10;
      rows = { tools: '', main: canSit ? `<button class="btn btn--primary" data-do="sit">${t('Sit down with {n}', { n: formatMoney(net.getRoom().config?.startingStack || 0) })}</button>` : '' };
    } else rows = mine ? bettingRows(p) : waitingRows(p);

    setHtml($('[data-name]'), p ? `<span>${playingFor ? t('Playing for {name}', { name: escapeHtml(p.name) }) : t('Your chips')}</span>${seatBadges(state, i)}` : `<span>${t('You’re watching this table')}</span>`);
    const amount = $('[data-stack]');
    if (p) {
      if (drawn.stackOf !== p.id) delete amount.dataset.value;
      drawn.stackOf = p.id;
      rollTo(amount, p.stack - (mine ? pendingAmount(p) : 0));
    } else amount.textContent = '';

    const hole = $('[data-hole]');
    hole.classList.toggle('is-folded', p?.status === 'folded');
    setHtml(hole, p ? myCardsHtml() : '');
    const cards = state.cards && !playingFor && myCards();
    const hand = `${state.meta.sessionId}/${state.table.handNumber}`;
    if (cards && lastDealt !== hand) { // fly in once per hand
      lastDealt = hand;
      hole.classList.remove('is-fresh');
      void hole.offsetWidth; // restarts the animation
      hole.classList.add('is-fresh');
      setTimeout(() => hole.classList.remove('is-fresh'), 800); // turning them over is not a new deal
    }
    const open = cards && PN.peek.isOpen(state);
    const made = open && p?.status !== 'folded' ? myHandName() : null;
    const name = made === 'High card' && !state.cards.board.length ? null : made;
    const status = p && playerStatus(state, i);
    const { highest, alreadyIn } = mine ? getBetLimits(state, p) : {};
    // One short line under the status: what to do next, else what you hold.
    const called = mine && pending.length > 0 && highest > alreadyIn && alreadyIn + pendingAmount(p) === highest && pendingAmount(p) < p.stack;
    const tip = called ? t('+ chips = raise') : name ? t(name) : cards && !open && p?.status !== 'folded' ? t('Tap to look') : '';
    setHtml($('[data-side]'), !p ? '' : playingFor ? `<button class="btn btn--sm" data-do="stopfor">${t('Back to my seat')}</button>`
      : `${mine ? `<span class="live__turn">${t('Your turn')}</span>` : `<span class="status status--${status.tone}">${status.label}</span>`}${tip ? `<span class="live__made ${name && !called ? '' : 'is-tip'}">${tip}</span>` : ''}`);

    const tools = $('[data-tools-row]');
    const main = $('[data-main-row]');
    tools.classList.toggle('is-betting', mine);
    main.classList.toggle('is-betting', mine);
    // Fades, never slides: Chrome can keep the place of a moving row for taps,
    // so that a button in plain sight doesn't react.
    const enter = drawn.mine !== mine;
    drawn.mine = mine;
    [tools, main].forEach((row, k) => {
      if (setHtml(row, k ? rows.main : rows.tools)) row.classList.toggle('is-entering', enter);
    });
    drawPicker(mine);
  }

  // Flat chips to tap, only on phones that can't show the 3D ones.
  function drawPicker(mine) {
    const picker = $('[data-picker]');
    picker.hidden = !(sceneFailed && mine);
    if (picker.hidden) return;
    picker.innerHTML = '';
    state.settings.chipDenominations.filter((d) => (stack[d.value] || 0) > 0).forEach((d) => {
      const b = document.createElement('button');
      b.className = 'chip-picker-btn';
      b.setAttribute('aria-label', t('Add {n}', { n: d.value }));
      b.appendChild(PN.createChipEl(d, 40));
      b.addEventListener('click', () => pushChip(d.value));
      picker.appendChild(b);
    });
  }

  $('.live__dock').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.do) run(b.dataset.do);
    if (b.dataset.add) pushAmount(Number(b.dataset.add));
    if (b.dataset.play) {
      scene?.play(b.dataset.play);
      PN.playChipTick();
      vibrate(b.dataset.play === 'burst' ? [30, 20, 60] : 12);
    }
  });

  function run(what) {
    if (what === 'fold') act('FOLD');
    if (what === 'main') { const m = mainAction(viewer()); act(m.type, m.to); }
    if (what === 'clear') { pending = []; drawChips(); drawDock(); }
    if (what === 'deal' && !PN.dealWait(state)) ctx.dispatch({ type: 'START_HAND', payload: {} });
    if (what === 'award') PN.openAwardSheet(ctx, state);
    if (what === 'playfor') playFor(current()?.id);
    if (what === 'skip') ctx.dispatch({ type: 'SKIP_HAND', payload: { playerId: current()?.id } });
    if (what === 'stopfor') { playingFor = null; update(); }
    if (what === 'gg') { net.sendGG(); vibrate(20); }
    if (what === 'break') takeBreak();
    if (what === 'back') ctx.dispatch({ type: 'COME_BACK', payload: { playerId: net.me } });
    if (what === 'claim') net.askForHost();
    if (what === 'agree') net.voteForHost(true);
    if (what === 'decline') net.voteForHost(false);
    if (what === 'unclaim') net.stopAsking();
    if (what === 'peek') { PN.peek.toggle(state); vibrate(15); }
    if (what === 'sit') ctx.dispatch({ type: 'ADD_PLAYER', payload: { ...ctx.persistence.loadProfile(), id: net.me, startingStack: net.getRoom().config.startingStack } });
  }

  function update() {
    state = net.getState();
    if (!state) return;
    if (playingFor && current()?.id !== playingFor) playingFor = null;
    const p = viewer();
    const { street, handNumber } = state.table;

    setHtml($('[data-title]'), `<small>${net.getRoom().code}</small>${street ? t(PN.STREET_LABELS[street]) : t('Hand {n}', { n: handNumber })}`);
    actor = lastActor();
    if (canAct()) scene?.tidy(); // playtime is over
    $('[data-undo]').hidden = !net.canUndo();
    el.classList.toggle('is-offline', !net.getRoom().connected);
    if (p) syncChips(p);
    drawChips();
    drawSeats();
    drawPot();
    drawDock();
    const over = resultShown();
    $('[data-result]').hidden = !over;
    $('[data-area]').classList.toggle('has-result', over);
    $('[data-seats]').inert = over;
    $('[data-felt]').inert = over;
    if (over) drawResult(state, net.me);
    flyGGs();
    const mine = myCards();
    if (mine) PN.rememberCards(state, mine);

    const myTurn = current()?.id === net.me;
    el.classList.toggle('is-my-turn', canAct());
    if (myTurn && !wasMyTurn) { PN.playHandoffChime(); vibrate([40, 60, 90]); }
    wasMyTurn = myTurn;
    if (lastStreet && !street && lastWinners().some((w) => w.id === net.me)) {
      if (!Object.keys(state.cards?.shown || {}).length) { // a showdown has its own
        PN.burstConfetti(el);
        PN.playAwardChime();
      }
      vibrate([30, 40, 30, 40, 90]);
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
  // Turning the phone changes how the others are laid out.
  const resized = new ResizeObserver(() => { if (state) drawSeats(); });
  resized.observe($('[data-area]'));
  const stopPeek = PN.peek.watch(() => { if (state) drawDock(); });

  return {
    update,
    unmount: () => {
      document.removeEventListener('visibilitychange', keepAwake);
      clearTimeout(dealTimer);
      resized.disconnect();
      stopPeek();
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
