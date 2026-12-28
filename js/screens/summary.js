(function (PN) {
const { t, formatMoney, escapeHtml, icon, avatarHtml } = PN;

function dollarsPerChip(state) {
  const ref = state.players.length
    ? state.players.reduce((s, p) => s + p.initialStack, 0) / state.players.length
    : 1;
  return ref > 0 ? state.settings.buyInAmount / ref : 0;
}

function buildLeaderboard(state) {
  const rate = dollarsPerChip(state);
  return state.players
    .map((p) => {
      const netChips = p.stack - p.totalBuyIns;
      return { player: p, netChips, netMoney: netChips * rate };
    })
    .sort((a, b) => b.netChips - a.netChips);
}

function mount(root, ctx) {
  const el = document.createElement('div');
  el.className = 'summary';
  const state = ctx.state;
  const rows = buildLeaderboard(state);

  // The session is over the moment this screen is reached (Overview's "End
  // Session" already asked for confirmation) — archive immediately so the
  // result is never in a confusing not-yet-saved limbo state.
  ctx.persistence.archiveSession(state);
  if (!ctx.online) ctx.persistence.clearActiveGame();

  function renderCurrentSession() {
    el.innerHTML = `
      <div class="topbar">
        <span class="icon-btn-gap"></span>
        <div class="topbar__title">${state.meta.mode === 'tournament' ? t('Final standings') : t('Session summary')}</div>
        <span class="icon-btn-gap"></span>
      </div>
      <div class="summary__body scroll-y">
        ${rows.length ? `<div class="podium">
          ${avatarHtml(rows[0].player, { mood: 'joy', live: true })}
          <h1>${t('{name} wins the night', { name: escapeHtml(rows[0].player.name) })}</h1>
          <p>${t('Saved to the all-time leaderboard')}</p>
        </div>` : ''}
        <div data-rows></div>
        <div class="summary__actions" data-actions></div>
      </div>
    `;
    const rowsHost = el.querySelector('[data-rows]');
    rows.forEach((r, i) => {
      const row = document.createElement('div');
      row.className = 'leaderboard-row';
      // formatMoney() already prints its own "-" for negative chip counts,
      // so only a "+" needs adding; the dollar line uses Math.abs() and
      // needs an explicit sign in both directions.
      const chipSign = r.netChips > 0 ? '+' : '';
      const moneySign = r.netMoney > 0 ? '+' : r.netMoney < 0 ? '-' : '';
      row.innerHTML = `
        <div class="leaderboard-row__rank">${i + 1}</div>
        ${avatarHtml(r.player, { mood: r.netChips < 0 ? 'sweat' : null })}
        <div class="leaderboard-row__name">${escapeHtml(r.player.name)}</div>
        <div style="text-align:right">
          <div class="leaderboard-row__net ${r.netChips > 0 ? 'pos' : r.netChips < 0 ? 'neg' : ''}">${chipSign}${formatMoney(r.netChips)}</div>
          <div class="leaderboard-row__money">${moneySign}$${Math.abs(r.netMoney).toFixed(2)}</div>
        </div>
      `;
      rowsHost.appendChild(row);
    });

    const actions = el.querySelector('[data-actions]');

    const leaderboardBtn = document.createElement('button');
    leaderboardBtn.className = 'btn btn--block btn--lg';
    leaderboardBtn.textContent = t('All-time leaderboard');
    leaderboardBtn.addEventListener('click', renderAllTime);
    actions.appendChild(leaderboardBtn);

    if (state.handHistoryLog.length) {
      const historyBtn = document.createElement('button');
      historyBtn.className = 'btn btn--block btn--lg';
      historyBtn.textContent = t('Hand history');
      historyBtn.addEventListener('click', () => ctx.navigate('history'));
      actions.appendChild(historyBtn);
    }

    const newGameBtn = document.createElement('button');
    newGameBtn.className = 'btn btn--primary btn--block btn--lg';
    newGameBtn.textContent = t('Back to the start');
    newGameBtn.addEventListener('click', () => {
      if (ctx.online) { ctx.leaveTable(); return; }
      // Navigate away first so the reset (which fires a store notification)
      // never re-renders this now-stale summary screen against fresh state.
      ctx.navigate('home');
      ctx.dispatch({ type: 'RESET_GAME' });
    });
    actions.appendChild(newGameBtn);

    if (PN.canSendFeedback()) {
      const feedbackBtn = document.createElement('button');
      feedbackBtn.className = 'btn btn--ghost btn--block';
      feedbackBtn.textContent = t('How was the app? Send feedback');
      feedbackBtn.addEventListener('click', () => PN.openFeedback());
      actions.appendChild(feedbackBtn);
    }
  }

  function renderAllTime() {
    const sessions = ctx.persistence.loadSessions();
    const totals = new Map();
    sessions.forEach((s) => {
      s.players.forEach((p) => {
        const key = p.name.trim().toLowerCase();
        const cur = totals.get(key) || { name: p.name, netMoney: 0, sessions: 0, wins: 0 };
        cur.netMoney += (p.net || 0) * dollarsPerChipFromSession(s);
        cur.sessions += 1;
        if (p.finishPlace === 1) cur.wins += 1;
        totals.set(key, cur);
      });
    });
    const list = [...totals.values()].sort((a, b) => b.netMoney - a.netMoney);

    el.innerHTML = `
      <div class="topbar">
        <button class="icon-btn" data-back aria-label="${t('Back')}">${icon('back')}</button>
        <div class="topbar__title">${t('All-time leaderboard')}</div>
        <span class="icon-btn-gap"></span>
      </div>
      <div class="summary__body scroll-y">
        ${list.length === 0 ? `<div class="center-msg" style="padding:2rem 0">${t('No archived sessions yet.')}</div>` : ''}
        <div data-rows></div>
      </div>
    `;
    const rowsHost = el.querySelector('[data-rows]');
    list.forEach((r, i) => {
      const row = document.createElement('div');
      row.className = 'leaderboard-row';
      const sign = r.netMoney > 0 ? '+' : r.netMoney < 0 ? '-' : '';
      row.innerHTML = `
        <div class="leaderboard-row__rank">${i + 1}</div>
        <div class="leaderboard-row__name">${escapeHtml(r.name)}</div>
        <div style="text-align:right">
          <div class="leaderboard-row__net ${r.netMoney > 0 ? 'pos' : r.netMoney < 0 ? 'neg' : ''}">${sign}$${Math.abs(r.netMoney).toFixed(2)}</div>
          <div class="leaderboard-row__money">${t('{n} session(s) · {w} win(s)', { n: r.sessions, w: r.wins }).replace(/(\d+) (\S+)\(s\)/g, (m, n, word) => `${n} ${word}${n < 2 ? '' : 's'}`)}</div>
        </div>
      `;
      rowsHost.appendChild(row);
    });
    el.querySelector('[data-back]').addEventListener('click', renderCurrentSession);
  }

  function dollarsPerChipFromSession(session) {
    const ref = session.players.length
      ? session.players.reduce((s, p) => s + (p.initialStack || p.totalBuyIns || 1), 0) / session.players.length
      : 1;
    return ref > 0 ? (session.buyInAmount || 0) / ref : 0;
  }

  renderCurrentSession();
  root.appendChild(el);
  return () => { root.removeChild(el); };
}

PN.screens = PN.screens || {};
PN.screens.summary = { mount };

})(window.PN = window.PN || {});
