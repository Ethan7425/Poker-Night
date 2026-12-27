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
    setTimeout(sheet.close, 900);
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
      <div class="topbar__group">
        <button class="icon-btn" data-status-btn aria-label="${t('Who did what')}">${icon('list')}</button>
        <button class="icon-btn" data-hands aria-label="${t('Poker hands')}">${icon('cards')}</button>
        <button class="icon-btn" data-undo-btn aria-label="${t('Undo last action')}" ${ctx.store.canUndo() ? '' : 'disabled'}>${icon('undo')}</button>
      </div>
    `;
    topbar.querySelector('[data-status-btn]').addEventListener('click', () => PN.openStatusSheet(state));
    topbar.querySelector('[data-hands]').addEventListener('click', () => { ctx.clearOverviewIdleTimer(); PN.openHandsPage(); });
    topbar.querySelector('[data-back-btn]').addEventListener('click', () => ctx.navigate('turn'));
    topbar.querySelector('[data-undo-btn]').addEventListener('click', () => ctx.dispatch({ type: 'UNDO' }));
    el.appendChild(topbar);

    const timerHost = document.createElement('div');
    el.appendChild(timerHost);
    const timerCleanup = mountBlindTimer(timerHost, ctx);
    if (timerCleanup) cleanups.push(timerCleanup);

    const pots = computeSidePots(state.players);
    const potTotal = pots.reduce((s, p) => s + p.amount, 0);

    const table = document.createElement('div');
    table.className = `table ${state.players.length > 7 ? 'table--full' : ''}`;
    table.innerHTML = `
      <div class="table__felt"></div>
      <div class="table__center">
        <div class="table__note">${tableNote(state)}</div>
        ${street ? `<div class="table__pot">${formatMoney(potTotal)}</div>` : ''}
        ${pots.length > 1 ? `<div class="table__side-pots">${pots.map((p, i) => `<span>${i === 0 ? t('Main') : t('Side {n}', { n: i })} ${formatMoney(p.amount)}</span>`).join('')}</div>` : ''}
      </div>
    `;
    const n = state.players.length;
    state.players.forEach((p, idx) => {
      // Seats run clockwise from the bottom, in playing order.
      const angle = Math.PI / 2 + (idx / n) * Math.PI * 2;
      const { tone, label } = playerStatus(state, idx);
      const seat = document.createElement('div');
      seat.className = `seat seat--${tone}`;
      seat.style.setProperty('--x', Math.cos(angle).toFixed(3));
      seat.style.setProperty('--y', Math.sin(angle).toFixed(3));
      seat.innerHTML = `
        <div class="seat__name">${escapeHtml(p.name)}</div>
        <div class="seat__face">${avatarHtml(p, { mood: moodFor(p), live: tone === 'now' })}<div class="seat__badges">${seatBadges(state, idx)}</div></div>
        <div class="seat__stack">${formatMoney(p.stack)}</div>
        ${street ? `<span class="status status--${tone}">${label}</span>` : ''}
      `;
      table.appendChild(seat);
    });
    const main = document.createElement('div');
    main.className = 'overview__main';
    main.appendChild(table);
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
      const canDeal = state.players.filter((p) => p.status !== 'out').length >= 2;
      const startBtn = document.createElement('button');
      startBtn.className = 'btn btn--primary overview__toolbar-full';
      startBtn.textContent = canDeal ? t('Deal next hand') : t('Not enough players');
      startBtn.disabled = !canDeal;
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

    if (ctx.online && PN.net.canPassHost()) {
      const passBtn = document.createElement('button');
      passBtn.className = 'btn btn--ghost';
      passBtn.textContent = t('Change host');
      passBtn.addEventListener('click', () => openHostSheet(state));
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

  function openHostSheet(state) {
    const sheet = openSheet({ title: t('Who runs the table?'), subtitle: t('They will deal, award pots and add rebuys.') });
    const others = state.players.filter((p) => p.id !== PN.net.me && PN.net.isOnline(p.id));
    sheet.body.innerHTML = others.length ? '<div class="pot-block__winners"></div>' : `<p class="live__line">${t('Nobody else is online.')}</p>`;
    others.forEach((p) => {
      const card = document.createElement('button');
      card.className = 'winner-card';
      card.innerHTML = `${avatarHtml(p)}<span>${escapeHtml(p.name)}</span>`;
      card.addEventListener('click', () => { PN.net.passHost(p.id); sheet.close(); });
      sheet.body.firstElementChild.appendChild(card);
    });
  }

  function openRebuySheet(state) {
    ctx.clearOverviewIdleTimer();
    const sheet = openSheet({ title: t('Rebuy'), onClose: () => ctx.scheduleOverviewAutoRevert() });
    const overlay = sheet.body;
    overlay.innerHTML = `
      <div class="field">
        <label for="rebuy-player">${t('Player')}</label>
        <select id="rebuy-player" data-player>${state.players.filter((p) => p.status !== 'folded').map((p) => `<option value="${p.id}">${escapeHtml(p.name)}${p.status === 'out' ? ` (${t('out')})` : ''}</option>`).join('')}</select>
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
