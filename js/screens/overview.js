(function (PN) {
const formatMoney = PN.formatMoney;
const renderChipStack = PN.renderChipStack;
const computeSidePots = PN.computeSidePots;
const splitPotEvenly = PN.splitPotEvenly;
const mountBlindTimer = PN.screens.tournament.mountBlindTimer;
const playAwardChime = PN.playAwardChime;
const vibrate = PN.vibrate;
const { t, escapeHtml, icon, avatarHtml, moodFor, playerStatus, seatBadges, openSheet } = PN;
const CONFETTI_COLORS = ['#d4af37', '#e05348', '#4caf7d', '#457b9d', '#9b5de5', '#f4a300'];

// One line for the middle of the table.
function tableNote(state) {
  const contenders = state.players.filter((p) => p.status === 'active' || p.status === 'all-in');
  const { street, bettingClosed } = state.table;
  if (!street) return state.settings.appCards ? t('Ready for the next hand') : t('Shuffle up and deal');
  if (!bettingClosed) return t('Pot');
  if (contenders.length === 1) return t('{name} takes it', { name: escapeHtml(contenders[0].name) });
  if (state.cards) return t('Showdown');
  return street === 'river' ? t('Showdown! Who won?') : t('All-in! Deal the rest');
}

function openAwardSheet(ctx, state) {
  const pots = computeSidePots(state.players);
  ctx.clearOverviewIdleTimer();
  const selections = new Map();
  pots.forEach((p) => {
    selections.set(p.id, new Set(p.autoReturn ? p.eligiblePlayerIds : []));
  });
  const minChipUnit = Math.min(...state.settings.chipDenominations.map((d) => d.value), 1);
  const potTotal = pots.reduce((s, p) => s + p.amount, 0);

  const sheet = openSheet({
    title: t('Who won?'),
    subtitle: t('Hand {h} · {n} in the pot', { h: state.table.handNumber, n: formatMoney(potTotal) }),
    className: 'sheet--award',
    onClose: () => ctx.scheduleOverviewAutoRevert(),
  });
  const overlay = sheet.el;
  sheet.body.innerHTML = `
    <div data-pots></div>
    <button class="btn btn--primary btn--lg btn--block" data-confirm disabled>${t('Hand over the chips')}</button>
  `;

  const potsHost = overlay.querySelector('[data-pots]');
  const confirmBtn = overlay.querySelector('[data-confirm]');

  function renderPot(pot) {
    const block = document.createElement('div');
    block.className = 'pot-block';

    const chipsHost = document.createElement('div');
    chipsHost.className = 'pot-block__chips';
    chipsHost.appendChild(renderChipStack(pot.amount, state.settings.chipDenominations, { compact: true }));

    const header = document.createElement('div');
    header.className = 'pot-block__header';
    header.appendChild(chipsHost);
    const headText = document.createElement('div');
    headText.innerHTML = `
      <div class="pot-block__title">${pot.id === 'main' ? t('Main pot') : t('Side pot {n}', { n: pot.id.replace('side', '') })}</div>
      <div class="pot-block__amount">${formatMoney(pot.amount)}</div>
    `;
    header.appendChild(headText);
    block.appendChild(header);

    const winnersHost = document.createElement('div');
    winnersHost.className = 'pot-block__winners';
    pot.eligiblePlayerIds.forEach((pid) => {
      const p = state.players.find((pp) => pp.id === pid);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'winner-card';
      const draw = () => {
        const won = selections.get(pot.id).has(pid);
        card.setAttribute('aria-pressed', String(won));
        card.innerHTML = `${avatarHtml(p, { mood: won ? 'joy' : null })}<span>${escapeHtml(p.name)}</span>`;
      };
      draw();
      card.addEventListener('click', () => {
        const set = selections.get(pot.id);
        if (set.has(pid)) set.delete(pid); else set.add(pid);
        draw();
        updatePreview();
        updateConfirmState();
      });
      winnersHost.appendChild(card);
    });
    block.appendChild(winnersHost);

    const preview = document.createElement('div');
    preview.className = 'pot-block__preview';
    preview.dataset.previewFor = pot.id;
    block.appendChild(preview);

    potsHost.appendChild(block);
  }

  function updatePreview() {
    pots.forEach((pot) => {
      const preview = potsHost.querySelector(`[data-preview-for="${pot.id}"]`);
      const winnerIds = [...selections.get(pot.id)];
      if (winnerIds.length === 0) { preview.textContent = ''; return; }
      const amounts = splitPotEvenly(pot.amount, winnerIds, state.players, state.table.dealerButtonIndex, minChipUnit);
      if (winnerIds.length === 1) {
        const p = state.players.find((pp) => pp.id === winnerIds[0]);
        preview.textContent = t('{name} wins {n}', { name: p.name, n: formatMoney(amounts[winnerIds[0]]) });
      } else {
        preview.textContent = winnerIds.map((id) => {
          const p = state.players.find((pp) => pp.id === id);
          return `${p.name} ${formatMoney(amounts[id])}`;
        }).join(' · ');
      }
    });
  }

  function updateConfirmState() {
    confirmBtn.disabled = !pots.every((p) => selections.get(p.id).size > 0);
  }

  pots.forEach(renderPot);
  updatePreview();
  updateConfirmState();

  confirmBtn.addEventListener('click', () => {
    if (confirmBtn.disabled) return;
    const awards = pots.map((pot) => {
      const winnerIds = [...selections.get(pot.id)];
      const amounts = splitPotEvenly(pot.amount, winnerIds, state.players, state.table.dealerButtonIndex, minChipUnit);
      return { potId: pot.id, winners: winnerIds.map((id) => ({ playerId: id, amount: amounts[id] })) };
    });

    const winningColors = [...new Set(awards.flatMap((a) => a.winners.map((w) => state.players.find((p) => p.id === w.playerId)?.colorTag)))].filter(Boolean);
    overlay.querySelectorAll('.winner-card[aria-pressed="true"]').forEach((c) => c.classList.add('winner-card--celebrate'));
    burstConfetti(overlay, winningColors.length ? winningColors : undefined);
    playAwardChime();
    vibrate([20, 30, 20, 30, 60]);
    confirmBtn.disabled = true;

    ctx.dispatch({ type: 'AWARD_POT', payload: { awards } });
    setTimeout(() => {
      sheet.close();
      if (!ctx.online) PN.openResult(ctx.store.getState());
    }, 900);
  });
}

function burstConfetti(container, colors = CONFETTI_COLORS) {
  for (let i = 0; i < 22; i += 1) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.background = colors[Math.floor(Math.random() * colors.length)];
    piece.style.left = `${5 + Math.random() * 90}%`;
    piece.style.animationDelay = `${Math.random() * 180}ms`;
    piece.style.animationDuration = `${650 + Math.random() * 500}ms`;
    piece.style.setProperty('--rot', `${Math.random() > 0.5 ? '' : '-'}${300 + Math.random() * 300}deg`);
    container.appendChild(piece);
    setTimeout(() => piece.remove(), 1400);
  }
}

function mount(root, ctx) {
  const el = document.createElement('div');
  el.className = 'overview';
  root.appendChild(el);
  const cleanups = [];

  el.addEventListener('click', () => {
    const s = ctx.store.getState();
    if (s.table.street && !s.table.bettingClosed && s.players[s.table.currentPlayerIndex]) {
      ctx.scheduleOverviewAutoRevert();
    }
  });

  function render() {
    const state = ctx.state;
    el.innerHTML = '';

    const { street, bettingClosed } = state.table;

    const topbar = document.createElement('div');
    topbar.className = 'topbar';
    topbar.innerHTML = `
      <button class="icon-btn" data-back-btn aria-label="${t('Back to turn')}" ${ctx.online || (street && !bettingClosed) ? '' : 'disabled'}>${icon('back')}</button>
      <div class="topbar__title">${t('Hand {n}', { n: state.table.handNumber })}${street ? ` · ${t(PN.STREET_LABELS[street])}` : ''}</div>
      <div class="topbar__group" data-tools>
        <button class="icon-btn" data-undo-btn aria-label="${t('Undo last action')}" ${ctx.store.canUndo() ? '' : 'hidden'}>${icon('undo')}</button>
        <button class="icon-btn" data-menu aria-label="${t('Menu')}">${icon('menu')}</button>
      </div>
    `;
    if (ctx.online) topbar.querySelector('[data-tools]').insertBefore(PN.chatButton(), topbar.querySelector('[data-menu]'));
    topbar.querySelector('[data-menu]').addEventListener('click', () => {
      ctx.clearOverviewIdleTimer();
      PN.openMenu([
        { id: 'list', icon: 'list', label: t('Who did what'), run: () => PN.openStatusSheet(state) },
        { id: 'hands', icon: 'cards', label: t('Poker hands'), run: () => PN.openHandsPage() },
        { id: 'history', icon: 'clock', label: t('Hand history'), run: () => ctx.navigate('history') },
        ...(ctx.online ? [] : [{ id: 'breaks', icon: 'people', label: t('Who is on a break'), run: () => PN.openBreaks(ctx) }]),
        ...(PN.canSendFeedback() ? [{ id: 'feedback', icon: 'pencil', label: t('Send feedback'), run: () => PN.openFeedback() }] : []),
        ...(ctx.online ? [] : [{ id: 'home', icon: 'exit', label: t('Back to the start'), run: () => ctx.navigate('home') }]),
      ]);
    });
    topbar.querySelector('[data-back-btn]').addEventListener('click', () => ctx.navigate('turn'));
    topbar.querySelector('[data-undo-btn]').addEventListener('click', () => ctx.dispatch({ type: 'UNDO' }));
    el.appendChild(topbar);

    const timerHost = document.createElement('div');
    el.appendChild(timerHost);
    const timerCleanup = mountBlindTimer(timerHost, ctx);
    if (timerCleanup) cleanups.push(timerCleanup);

    const pots = computeSidePots(state.players);
    const potTotal = pots.reduce((s, p) => s + p.amount, 0);

    // Down both sides of the felt, clockwise from the bottom left, so ten
    // players fit on a small phone without touching.
    const tile = (p, idx) => {
      const { tone, label: full } = playerStatus(state, idx);
      const label = (street && state.players.length > 6 && PN.shortStatus(state, idx)) || full;
      const away = ctx.online && !p.kicked && !PN.net.isOnline(p.id) && !PN.net.getRoom().seats[p.id]?.guest;
      return `<div class="tile tile--${tone} ${away ? 'is-away' : ''}">
        <span class="tile__face">${state.cards?.shown[p.id] ? state.cards.shown[p.id].map((c) => PN.cardHtml(c)).join('') : `${avatarHtml(p, { mood: moodFor(p), live: tone === 'now' })}<span class="tile__badges">${seatBadges(state, idx)}</span>`}</span>
        <span class="tile__text"><span class="tile__name">${escapeHtml(p.name)}</span><span class="tile__stack">${formatMoney(p.stack)}</span>
        <span class="tile__status">${away ? `<span class="status status--away">${t('Offline')}</span>` : street || p.kicked || p.skipNext || p.away || p.status === 'out' ? `<span class="status status--${tone}">${label}</span>` : ''}</span></span>
      </div>`;
    };
    const tiles = state.players.map(tile);
    const half = Math.ceil(tiles.length / 2);
    const table = document.createElement('div');
    table.className = `table ${state.players.length > 6 ? 'table--full' : ''}`;
    table.innerHTML = `
      <div class="table__side">${tiles.slice(0, half).reverse().join('')}</div>
      <div class="table__felt">
        <div class="table__note">${tableNote(state)}</div>
        ${street ? `<div class="table__pot">${formatMoney(potTotal)}</div>` : ''}
        ${pots.length > 1 ? `<div class="table__side-pots">${pots.map((p, i) => `<span>${i === 0 ? t('Main') : t('Side {n}', { n: i })} ${formatMoney(p.amount)}</span>`).join('')}</div>` : ''}
      </div>
      <div class="table__side">${tiles.slice(half).join('')}</div>
    `;
    const main = document.createElement('div');
    main.className = 'overview__main';
    const left = document.createElement('div');
    left.className = 'overview__table';
    if (state.settings.appCards) left.appendChild(cardStrip(state));
    left.appendChild(table);
    main.appendChild(left);
    el.appendChild(main);

    const toolbar = document.createElement('div');
    toolbar.className = 'overview__toolbar';
    main.appendChild(toolbar);

    // Online, the dealer tools belong to the host's phone.
    if (!ctx.isHost) {
      toolbar.appendChild(historyButton('overview__toolbar-full'));
      if (PN.net.isOwner()) {
        const back = document.createElement('button');
        back.className = 'btn overview__toolbar-full';
        back.disabled = !PN.net.canPassHost();
        back.textContent = back.disabled ? t('You can take it back between hands.') : t('Take the host role back');
        back.addEventListener('click', () => PN.net.passHost(PN.net.me));
        toolbar.appendChild(back);
      }
      return;
    }

    if (!street) {
      const canDeal = PN.nextHandPlayers(state).length >= 2;
      const startBtn = document.createElement('button');
      startBtn.className = 'btn btn--primary overview__toolbar-full';
      const countDown = () => {
        const wait = PN.dealWait(state);
        startBtn.textContent = !canDeal ? t('Not enough players') : wait ? t('Next hand in {n}', { n: wait }) : t('Deal next hand');
        startBtn.disabled = !canDeal || wait > 0;
        if (!wait) clearInterval(clock);
      };
      const clock = setInterval(countDown, 250);
      cleanups.push(() => clearInterval(clock));
      countDown();
      startBtn.addEventListener('click', () => {
        ctx.dispatch({ type: 'START_HAND', payload: {} });
        goToNextPlayer();
      });
      toolbar.appendChild(startBtn);
    } else if (!state.cards) { // the app runs its own hands
      // Streets advance on their own once everyone has acted; this is the
      // manual override for when the table agrees to move on.
      const upcoming = bettingClosed ? null : PN.nextStreet(street);
      if (upcoming) {
        const skipBtn = document.createElement('button');
        skipBtn.className = 'btn';
        skipBtn.textContent = t('Skip to {street}', { street: t(PN.STREET_LABELS[upcoming]).toLowerCase() });
        skipBtn.addEventListener('click', () => {
          ctx.dispatch({ type: 'END_BETTING_ROUND' });
          goToNextPlayer();
        });
        toolbar.appendChild(skipBtn);
      }

      const awardBtn = document.createElement('button');
      awardBtn.className = `btn ${bettingClosed ? 'btn--primary btn--lg' : ''} ${upcoming ? '' : 'overview__toolbar-full'}`;
      awardBtn.textContent = t('Award the pot');
      awardBtn.addEventListener('click', () => openAwardSheet(ctx, state));

      toolbar.appendChild(awardBtn);
    }

    if (state.meta.mode === 'cash') {
      const rebuyBtn = document.createElement('button');
      rebuyBtn.className = 'btn btn--ghost';
      rebuyBtn.textContent = t('Rebuy');
      rebuyBtn.addEventListener('click', () => openRebuySheet(state));
      toolbar.appendChild(rebuyBtn);
    }

    toolbar.appendChild(historyButton());

    if (ctx.online) {
      const passBtn = document.createElement('button');
      passBtn.className = 'btn btn--ghost';
      passBtn.textContent = t('Players');
      passBtn.addEventListener('click', () => PN.openPlayers(ctx));
      toolbar.appendChild(passBtn);
    }

    const endBtn = document.createElement('button');
    endBtn.className = `btn btn--ghost btn--quiet-danger ${toolbar.querySelectorAll('.btn:not(.overview__toolbar-full)').length % 2 ? '' : 'overview__toolbar-full'}`;
    endBtn.textContent = t('End session');
    endBtn.addEventListener('click', () => {
      const ok = window.confirm(t('End the session and save final results? This cannot be undone.'));
      if (!ok) return;
      ctx.dispatch({ type: 'END_SESSION' });
      if (!ctx.online) ctx.navigate('summary'); // online, every phone follows the table
    });
    toolbar.appendChild(endBtn);
  }

  // The board, and your own two cards. Real cards lie on the real table: the app
  // never sees those.
  function cardStrip(state) {
    const strip = document.createElement('div');
    strip.className = 'overview__cards';
    const board = state.cards?.board || [];
    strip.innerHTML = `<div class="board">${Array.from({ length: 5 }, (_, i) => (board[i] ? PN.cardHtml(board[i]) : '<span class="card card--slot"></span>')).join('')}</div><div data-mine></div>`;
    const host = strip.querySelector('[data-mine]');
    const draw = () => {
      if (!state.cards?.hands[PN.net.me]) return;
      PN.setHtml(host, PN.holeHtml(state, PN.dealer.myCards(state, PN.net.me, draw)));
    };
    host.addEventListener('click', () => { PN.peek.toggle(state); vibrate(15); });
    cleanups.push(PN.peek.watch(draw));
    draw();
    return strip;
  }

  function historyButton(className = '') {
    const btn = document.createElement('button');
    btn.className = `btn btn--ghost ${className}`;
    btn.textContent = t('History');
    btn.addEventListener('click', () => ctx.navigate('history'));
    return btn;
  }

  function goToNextPlayer() {
    if (ctx.online) { ctx.navigate('live'); return; }
    ctx.navigate(PN.nextScreen(ctx.store.getState()));
  }

  function openRebuySheet(state) {
    ctx.clearOverviewIdleTimer();
    const sheet = openSheet({ title: t('Rebuy'), onClose: () => ctx.scheduleOverviewAutoRevert() });
    const overlay = sheet.body;
    overlay.innerHTML = `
      <div class="field">
        <label for="rebuy-player">${t('Player')}</label>
        <select id="rebuy-player" data-player>${state.players.filter((p) => p.status !== 'folded' && !p.kicked).map((p) => `<option value="${p.id}">${escapeHtml(p.name)}${p.status === 'out' ? ` (${t('out')})` : ''}</option>`).join('')}</select>
      </div>
      <div class="field">
        <label for="rebuy-amount">${t('Chips')}</label>
        <input id="rebuy-amount" type="number" inputmode="numeric" min="1" step="1" value="${state.players[0]?.initialStack || 500}" data-amount />
      </div>
      <button class="btn btn--primary btn--lg btn--block" data-confirm>${t('Add chips')}</button>`;
    overlay.querySelector('[data-confirm]').addEventListener('click', () => {
      const playerId = overlay.querySelector('[data-player]').value;
      const amount = Number(overlay.querySelector('[data-amount]').value) || 0;
      if (amount <= 0) return;
      ctx.dispatch({ type: 'REBUY', payload: { playerId, amount } });
      sheet.close();
    });
  }

  render();

  return () => {
    cleanups.forEach((fn) => fn());
    if (el.parentNode) root.removeChild(el);
  };
}

PN.tableNote = tableNote;
PN.openAwardSheet = openAwardSheet;
PN.burstConfetti = burstConfetti;
PN.screens = PN.screens || {};
PN.screens.overview = { mount };

})(window.PN = window.PN || {});
