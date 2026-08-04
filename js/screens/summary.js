(function (PN) {
const formatMoney = PN.formatMoney;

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
  const archived = { done: false };

  function renderCurrentSession() {
    el.innerHTML = `
      <div class="topbar">
        <button class="icon-btn" data-back>‹</button>
        <div class="topbar__title">Session Summary</div>
        <button class="icon-btn" data-all-time title="All-time leaderboard">☰</button>
      </div>
      <div class="summary__body scroll-y">
        <h2 style="margin-bottom:0.9rem">${state.meta.mode === 'tournament' ? 'Final Standings' : 'Net Results'}</h2>
        <div data-rows></div>
        <div style="margin-top:1.4rem" data-actions></div>
      </div>
    `;
    const rowsHost = el.querySelector('[data-rows]');
    rows.forEach((r, i) => {
      const row = document.createElement('div');
      row.className = 'leaderboard-row';
      const sign = r.netChips > 0 ? '+' : '';
      row.innerHTML = `
        <div class="leaderboard-row__rank">${i + 1}</div>
        <div class="avatar" style="width:34px;height:34px;font-size:0.85rem;background:${r.player.colorTag}">${r.player.avatarInitials}</div>
        <div class="leaderboard-row__name" style="color:${r.player.colorTag}">${escapeHtml(r.player.name)}</div>
        <div style="text-align:right">
          <div class="leaderboard-row__net ${r.netChips > 0 ? 'pos' : r.netChips < 0 ? 'neg' : ''}">${sign}${formatMoney(r.netChips)}</div>
          <div class="leaderboard-row__money">${sign}$${Math.abs(r.netMoney).toFixed(2)}</div>
        </div>
      `;
      rowsHost.appendChild(row);
    });

    const actions = el.querySelector('[data-actions]');
    if (!archived.done) {
      const endBtn = document.createElement('button');
      endBtn.className = 'btn btn--danger btn--block btn--lg';
      endBtn.textContent = 'Confirm & Archive Session';
      endBtn.addEventListener('click', () => {
        ctx.persistence.archiveSession(state);
        archived.done = true;
        renderCurrentSession();
      });
      actions.appendChild(endBtn);
    } else {
      const msg = document.createElement('div');
      msg.className = 'center-msg';
      msg.style.padding = '0.6rem 0 1rem';
      msg.textContent = 'Session archived to the all-time leaderboard.';
      actions.appendChild(msg);

      const newGameBtn = document.createElement('button');
      newGameBtn.className = 'btn btn--primary btn--block btn--lg';
      newGameBtn.textContent = 'New Game';
      newGameBtn.addEventListener('click', () => {
        window.location.reload();
      });
      actions.appendChild(newGameBtn);
    }

    el.querySelector('[data-back]').addEventListener('click', () => {
      if (archived.done) return;
      ctx.navigate('overview');
    });
    el.querySelector('[data-all-time]').addEventListener('click', renderAllTime);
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
        <button class="icon-btn" data-back>‹</button>
        <div class="topbar__title">All-Time Leaderboard</div>
        <div style="width:40px"></div>
      </div>
      <div class="summary__body scroll-y">
        ${list.length === 0 ? '<div class="center-msg" style="padding:2rem 0">No archived sessions yet.</div>' : ''}
        <div data-rows></div>
      </div>
    `;
    const rowsHost = el.querySelector('[data-rows]');
    list.forEach((r, i) => {
      const row = document.createElement('div');
      row.className = 'leaderboard-row';
      const sign = r.netMoney > 0 ? '+' : '';
      row.innerHTML = `
        <div class="leaderboard-row__rank">${i + 1}</div>
        <div class="leaderboard-row__name">${escapeHtml(r.name)}</div>
        <div style="text-align:right">
          <div class="leaderboard-row__net ${r.netMoney > 0 ? 'pos' : r.netMoney < 0 ? 'neg' : ''}">${sign}$${Math.abs(r.netMoney).toFixed(2)}</div>
          <div class="leaderboard-row__money">${r.sessions} session${r.sessions === 1 ? '' : 's'} &middot; ${r.wins} win${r.wins === 1 ? '' : 's'}</div>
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

  function escapeHtml(s) {
    const div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  renderCurrentSession();
  root.appendChild(el);
  return () => { root.removeChild(el); };
}

PN.screens = PN.screens || {};
PN.screens.summary = { mount };

})(window.PN = window.PN || {});
