(function (PN) {
const formatMoney = PN.formatMoney;
const computeSidePots = PN.computeSidePots;
const splitPotEvenly = PN.splitPotEvenly;
const mountBlindTimer = PN.screens.tournament.mountBlindTimer;
const playCoinChime = PN.playCoinChime;
const vibrate = PN.vibrate;

function computeBlindSeats(players, dealerButtonIndex) {
  const seats = players.map((p, idx) => ({ p, idx })).filter(({ p }) => p.status !== 'out');
  if (seats.length < 2) return { sbIndex: -1, bbIndex: -1 };
  const dealerSeatPos = seats.findIndex(({ idx }) => idx === dealerButtonIndex);
  if (dealerSeatPos === -1) return { sbIndex: -1, bbIndex: -1 };
  const sbPos = (dealerSeatPos + 1) % seats.length;
  const bbPos = (dealerSeatPos + 2) % seats.length;
  return { sbIndex: seats[sbPos].idx, bbIndex: seats[bbPos].idx };
}

function mount(root, ctx) {
  const el = document.createElement('div');
  el.className = 'overview';
  root.appendChild(el);
  const cleanups = [];

  el.addEventListener('click', () => {
    const s = ctx.store.getState();
    if (!s.table.bettingClosed && s.players[s.table.currentPlayerIndex]) {
      ctx.scheduleOverviewAutoRevert();
    }
  });

  function render() {
    const state = ctx.state;
    el.innerHTML = '';

    const topbar = document.createElement('div');
    topbar.className = 'topbar';
    topbar.innerHTML = `
      <button class="icon-btn" data-back-btn title="Back to turn">‹</button>
      <div class="topbar__title">Hand #${state.table.handNumber}</div>
      <button class="icon-btn" data-undo-btn title="Undo last action" ${ctx.store.canUndo() ? '' : 'disabled'}>⟲</button>
    `;
    topbar.querySelector('[data-back-btn]').addEventListener('click', () => ctx.navigate('turn'));
    topbar.querySelector('[data-undo-btn]').addEventListener('click', () => ctx.dispatch({ type: 'UNDO' }));
    el.appendChild(topbar);

    const timerHost = document.createElement('div');
    el.appendChild(timerHost);
    const timerCleanup = mountBlindTimer(timerHost, ctx);
    if (timerCleanup) cleanups.push(timerCleanup);

    const pots = computeSidePots(state.players);
    const potTotal = pots.reduce((s, p) => s + p.amount, 0);

    const potBlock = document.createElement('div');
    potBlock.className = 'overview__pot';
    potBlock.innerHTML = `
      <div class="overview__pot-label">Pot</div>
      <div class="overview__pot-value">${formatMoney(potTotal)}</div>
      ${pots.length > 1 ? `<div class="overview__side-pots">${pots.map((p, i) => `${i === 0 ? 'Main' : `Side ${i}`}: ${formatMoney(p.amount)}`).join(' &nbsp;·&nbsp; ')}</div>` : ''}
    `;
    el.appendChild(potBlock);

    const { sbIndex, bbIndex } = computeBlindSeats(state.players, state.table.dealerButtonIndex);

    const grid = document.createElement('div');
    grid.className = 'overview__grid scroll-y';
    state.players.forEach((p, idx) => {
      const card = document.createElement('div');
      card.className = 'player-card';
      if (idx === state.table.currentPlayerIndex && !state.table.bettingClosed && p.status === 'active') card.classList.add('is-current');
      if (p.status === 'folded') card.classList.add('is-folded');
      if (p.status === 'out') card.classList.add('is-out');

      const badges = [];
      if (idx === state.table.dealerButtonIndex) badges.push('<span class="badge badge--dealer">D</span>');
      if (idx === sbIndex) badges.push('<span class="badge badge--sb">SB</span>');
      if (idx === bbIndex) badges.push('<span class="badge badge--bb">BB</span>');
      if (p.status === 'folded') badges.push('<span class="badge badge--folded">Folded</span>');
      if (p.status === 'all-in') badges.push('<span class="badge badge--allin">All-in</span>');
      if (p.status === 'out') badges.push('<span class="badge badge--out">Out</span>');

      card.innerHTML = `
        <div class="player-card__head">
          <div class="avatar player-card__avatar" style="background:${p.colorTag}">${p.avatarInitials}</div>
          <div>
            <div class="player-card__name" style="color:${p.colorTag}">${escapeHtml(p.name)}</div>
            <div class="player-card__badges">${badges.join('')}</div>
          </div>
        </div>
        <div class="player-card__stack">${formatMoney(p.stack)}</div>
        ${p.currentBet > 0 ? `<div class="player-card__bet">Bet ${formatMoney(p.currentBet)}</div>` : ''}
      `;
      grid.appendChild(card);
    });
    el.appendChild(grid);

    const toolbar = document.createElement('div');
    toolbar.className = 'overview__toolbar';
    el.appendChild(toolbar);

    const handInProgress = potTotal > 0 || state.players.some((p) => p.currentBet > 0);

    if (!handInProgress) {
      const startBtn = document.createElement('button');
      startBtn.className = 'btn btn--primary overview__toolbar-full';
      startBtn.textContent = '▶ Start Next Hand';
      startBtn.addEventListener('click', () => {
        ctx.dispatch({ type: 'START_HAND', payload: {} });
        ctx.navigate('handoff');
      });
      toolbar.appendChild(startBtn);
    } else {
      const nextStreetBtn = document.createElement('button');
      nextStreetBtn.className = 'btn';
      nextStreetBtn.textContent = 'Next Street ▸';
      nextStreetBtn.addEventListener('click', () => {
        ctx.dispatch({ type: 'END_BETTING_ROUND' });
        ctx.navigate('handoff');
      });

      const awardBtn = document.createElement('button');
      awardBtn.className = 'btn btn--primary';
      awardBtn.textContent = 'Award Pot';
      awardBtn.addEventListener('click', () => openAwardSheet(state, pots));

      toolbar.appendChild(nextStreetBtn);
      toolbar.appendChild(awardBtn);
    }

    if (state.meta.mode === 'cash') {
      const rebuyBtn = document.createElement('button');
      rebuyBtn.className = 'btn btn--ghost';
      rebuyBtn.textContent = '+ Rebuy';
      rebuyBtn.addEventListener('click', () => openRebuySheet(state));
      toolbar.appendChild(rebuyBtn);
    }

    const historyBtn = document.createElement('button');
    historyBtn.className = 'btn btn--ghost';
    historyBtn.textContent = 'History';
    historyBtn.addEventListener('click', () => ctx.navigate('history'));
    toolbar.appendChild(historyBtn);

    const endBtn = document.createElement('button');
    endBtn.className = 'btn btn--danger overview__toolbar-full';
    endBtn.textContent = 'End Session';
    endBtn.addEventListener('click', () => {
      const ok = window.confirm('End the session and save final results? This cannot be undone.');
      if (ok) ctx.navigate('summary');
    });
    toolbar.appendChild(endBtn);
  }

  function openAwardSheet(state, pots) {
    ctx.clearOverviewIdleTimer();
    const selections = new Map();
    pots.forEach((p) => {
      selections.set(p.id, new Set(p.autoReturn ? p.eligiblePlayerIds : []));
    });

    const overlay = document.createElement('div');
    overlay.className = 'award-panel';
    overlay.innerHTML = `<div class="award-panel__sheet"><h3 style="margin-bottom:0.8rem">Award Pot — Hand #${state.table.handNumber}</h3><div data-pots></div>
      <div class="raise-panel__confirm-row" style="margin-top:0.8rem">
        <button class="btn btn--ghost" data-cancel>Cancel</button>
        <button class="btn btn--primary" data-confirm>Confirm Award</button>
      </div>
    </div>`;
    document.body.appendChild(overlay);

    const potsHost = overlay.querySelector('[data-pots]');
    pots.forEach((pot) => {
      const block = document.createElement('div');
      block.className = 'pot-block';
      block.innerHTML = `<div class="pot-block__title">${pot.id === 'main' ? 'Main Pot' : `Side Pot ${pot.id.replace('side', '')}`} — ${formatMoney(pot.amount)}</div>
        <div data-winners></div>`;
      const winnersHost = block.querySelector('[data-winners]');
      pot.eligiblePlayerIds.forEach((pid) => {
        const p = state.players.find((pp) => pp.id === pid);
        const chip = document.createElement('button');
        chip.className = 'winner-chip' + (selections.get(pot.id).has(pid) ? ' selected' : '');
        chip.textContent = p.name;
        chip.style.borderColor = p.colorTag;
        chip.addEventListener('click', () => {
          const set = selections.get(pot.id);
          if (set.has(pid)) set.delete(pid); else set.add(pid);
          chip.classList.toggle('selected');
        });
        winnersHost.appendChild(chip);
      });
      potsHost.appendChild(block);
    });

    overlay.querySelector('[data-cancel]').addEventListener('click', () => {
      overlay.remove();
      ctx.scheduleOverviewAutoRevert();
    });
    overlay.querySelector('[data-confirm]').addEventListener('click', () => {
      const allChosen = pots.every((p) => selections.get(p.id).size > 0);
      if (!allChosen) return;
      const minChipUnit = Math.min(...state.settings.chipDenominations.map((d) => d.value), 1);
      const awards = pots.map((pot) => {
        const winnerIds = [...selections.get(pot.id)];
        const amounts = splitPotEvenly(pot.amount, winnerIds, state.players, state.table.dealerButtonIndex, minChipUnit);
        return { potId: pot.id, winners: winnerIds.map((id) => ({ playerId: id, amount: amounts[id] })) };
      });
      playCoinChime();
      vibrate([20, 30, 20]);
      ctx.dispatch({ type: 'AWARD_POT', payload: { awards } });
      overlay.remove();
    });
  }

  function openRebuySheet(state) {
    ctx.clearOverviewIdleTimer();
    const overlay = document.createElement('div');
    overlay.className = 'amount-sheet';
    overlay.innerHTML = `<div class="amount-sheet__body">
      <h3 style="margin-bottom:0.8rem">Rebuy</h3>
      <div class="field">
        <label>Player</label>
        <select data-player>${state.players.filter((p) => p.status !== 'folded').map((p) => `<option value="${p.id}">${escapeHtml(p.name)}${p.status === 'out' ? ' (out)' : ''}</option>`).join('')}</select>
      </div>
      <div class="field">
        <label>Rebuy amount</label>
        <input type="number" min="1" step="1" value="${state.players[0]?.totalBuyIns || 500}" data-amount />
      </div>
      <div class="raise-panel__confirm-row">
        <button class="btn btn--ghost" data-cancel>Cancel</button>
        <button class="btn btn--primary" data-confirm>Confirm Rebuy</button>
      </div>
    </div>`;
    document.body.appendChild(overlay);
    overlay.querySelector('[data-cancel]').addEventListener('click', () => { overlay.remove(); ctx.scheduleOverviewAutoRevert(); });
    overlay.querySelector('[data-confirm]').addEventListener('click', () => {
      const playerId = overlay.querySelector('[data-player]').value;
      const amount = Number(overlay.querySelector('[data-amount]').value) || 0;
      if (amount <= 0) return;
      ctx.dispatch({ type: 'REBUY', payload: { playerId, amount } });
      overlay.remove();
    });
  }

  function escapeHtml(s) {
    const div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  render();

  return () => {
    cleanups.forEach((fn) => fn());
    if (el.parentNode) root.removeChild(el);
  };
}

PN.screens = PN.screens || {};
PN.screens.overview = { mount };

})(window.PN = window.PN || {});
