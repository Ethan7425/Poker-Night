(function (PN) {
const PLAYER_PALETTE = PN.PLAYER_PALETTE;
const DEFAULT_CHIP_DENOMINATIONS = PN.DEFAULT_CHIP_DENOMINATIONS;
const renderChipStack = PN.renderChipStack;
const { escapeHtml, icon, avatarHtml, randomAvatar, openAvatarEditor } = PN;


function paletteColor(i) {
  return PLAYER_PALETTE[i % PLAYER_PALETTE.length];
}

// A new seat gets its own colour and a random look nobody else has yet.
function newPlayer(existing) {
  const color = PLAYER_PALETTE.find((c) => !existing.some((p) => p.colorTag === c)) || paletteColor(existing.length);
  return {
    name: '',
    colorTag: color,
    startingStack: 500,
    avatar: randomAvatar(existing.map((p) => p.avatar.character)),
  };
}

function makeDefaultWizard(profile) {
  const first = { ...newPlayer([]), ...profile };
  return {
    step: 0,
    players: [first, newPlayer([first])],
    chipDenominations: DEFAULT_CHIP_DENOMINATIONS.map((d) => ({ ...d })),
    startingStack: 500, // online: the same for everyone
    buyInAmount: 20,
    mode: 'cash',
    cash: { smallBlind: 1, bigBlind: 2 },
    tournament: {
      levelDurationMinutes: 15,
      blindSchedule: [
        { small: 25, big: 50, ante: 0 },
        { small: 50, big: 100, ante: 0 },
        { small: 75, big: 150, ante: 0 },
        { small: 100, big: 200, ante: 25 },
      ],
    },
  };
}

function mount(root, ctx) {
  // Online, players set themselves up on their own phone.
  const { online } = ctx.params;
  const STEPS = online ? ['Chips', 'Rules'] : ['Players', 'Chips', 'Rules'];
  const RENDER = { Players: renderPlayersStep, Chips: renderChipsStep, Rules: renderRulesStep };
  const wizard = makeDefaultWizard(ctx.persistence.loadProfile());

  const el = document.createElement('div');
  el.className = 'setup';
  el.innerHTML = `
    <div class="setup__header">
      <div class="setup__brand">Poker Night</div>
      <ol class="setup__steps" data-steps></ol>
    </div>
    <div class="setup__body scroll-y" data-body></div>
    <div class="setup__footer" data-footer></div>
  `;
  root.appendChild(el);

  const body = el.querySelector('[data-body]');
  const footer = el.querySelector('[data-footer]');
  const stepsEl = el.querySelector('[data-steps]');

  function renderStep() {
    stepsEl.innerHTML = STEPS.map((s, i) => `<li class="${i < wizard.step ? 'done' : ''}" ${i === wizard.step ? 'aria-current="step"' : ''}>${s}</li>`).join('');
    body.scrollTop = 0;
    RENDER[STEPS[wizard.step]]();
    renderFooter();
  }

  // ---------------- Step 1: Players ----------------
  function renderPlayersStep() {
    body.innerHTML = `
      <h1 class="setup__title">Who’s playing?</h1>
      <p class="setup__hint">Tap a face to change it. Seat players in table order: the first one deals.</p>
      <div>
        <div class="player-row player-row--head"><span>Name</span><span>Chips</span></div>
        <div data-player-list></div>
        <button class="btn btn--ghost btn--block" data-add-player ${wizard.players.length >= 10 ? 'disabled' : ''}>+ Add player</button>
      </div>
    `;
    const list = body.querySelector('[data-player-list]');
    wizard.players.forEach((p, i) => {
      const row = document.createElement('div');
      row.className = 'player-row';
      row.innerHTML = `
        <button type="button" class="player-row__avatar" data-avatar aria-label="Change avatar">${avatarHtml(p)}<i>${icon('pencil')}</i></button>
        <input type="text" placeholder="Player ${i + 1}" value="${escapeHtml(p.name)}" data-name maxlength="18" aria-label="Name" autocomplete="off" />
        <input type="number" min="0" step="1" inputmode="numeric" value="${p.startingStack}" data-stack aria-label="Starting chips" />
        <button class="remove-btn" data-remove aria-label="Remove player" ${wizard.players.length <= 2 ? 'disabled' : ''}>${icon('close')}</button>
      `;
      row.querySelector('[data-avatar]').addEventListener('click', () => {
        openAvatarEditor(p, { title: p.name.trim() || `Player ${i + 1}`, onDone: renderPlayersStep });
      });
      row.querySelector('[data-name]').addEventListener('input', (e) => { p.name = e.target.value; });
      row.querySelector('[data-stack]').addEventListener('input', (e) => { p.startingStack = Number(e.target.value) || 0; });
      row.querySelector('[data-remove]').addEventListener('click', () => {
        wizard.players.splice(i, 1);
        renderPlayersStep();
      });
      list.appendChild(row);
    });
    body.querySelector('[data-add-player]')?.addEventListener('click', () => {
      if (wizard.players.length >= 10) return;
      wizard.players.push(newPlayer(wizard.players));
      renderPlayersStep();
      body.scrollTop = body.scrollHeight;
    });
  }

  // ---------------- Step 2: Chips ----------------
  function renderChipsStep() {
    body.innerHTML = `
      <h1 class="setup__title">What’s in the chip box?</h1>
      <p class="setup__hint">Match the colors and values to your real chips.</p>
      <div class="field">
        <div data-denom-list></div>
        <button class="btn btn--ghost btn--block" data-add-denom ${wizard.chipDenominations.length >= 8 ? 'disabled' : ''}>+ Add denomination</button>
      </div>
      <div class="field">
        <label>A starting stack looks like this</label>
        <div class="chip-preview-row" data-preview></div>
      </div>
    `;
    const list = body.querySelector('[data-denom-list]');
    wizard.chipDenominations
      .sort((a, b) => a.value - b.value)
      .forEach((d, i) => {
        const row = document.createElement('div');
        row.className = 'denom-row';
        row.innerHTML = `
          <input type="color" value="${d.color}" data-color />
          <input type="number" min="1" step="1" value="${d.value}" data-value style="flex:1" />
          <button class="remove-btn" aria-label="Remove" data-remove ${wizard.chipDenominations.length <= 1 ? 'disabled' : ''}>${icon('close')}</button>
        `;
        row.querySelector('[data-color]').addEventListener('change', (e) => { d.color = e.target.value; renderChipsStep(); });
        row.querySelector('[data-value]').addEventListener('input', (e) => { d.value = Number(e.target.value) || 1; });
        row.querySelector('[data-remove]').addEventListener('click', () => {
          wizard.chipDenominations.splice(i, 1);
          renderChipsStep();
        });
        list.appendChild(row);
      });
    body.querySelector('[data-add-denom]')?.addEventListener('click', () => {
      const maxVal = Math.max(1, ...wizard.chipDenominations.map((d) => d.value));
      wizard.chipDenominations.push({ value: maxVal * 5, color: '#8892f4', label: 'Custom' });
      renderChipsStep();
    });

    const avgStack = online ? wizard.startingStack
      : wizard.players.reduce((s, p) => s + (p.startingStack || 0), 0) / wizard.players.length;
    const preview = body.querySelector('[data-preview]');
    preview.appendChild(renderChipStack(avgStack, wizard.chipDenominations, { compact: false }));
  }

  // ---------------- Step 3: Rules ----------------
  function renderRulesStep() {
    body.innerHTML = `
      <h1 class="setup__title">House rules</h1>
      <div class="segmented segmented--lg" data-mode-toggle>
        <button data-mode="cash" aria-pressed="${wizard.mode === 'cash'}">Cash game</button>
        <button data-mode="tournament" aria-pressed="${wizard.mode === 'tournament'}">Tournament</button>
      </div>
      ${online ? `<div class="field">
        <label>Chips each player starts with</label>
        <input type="number" inputmode="numeric" min="1" step="1" value="${wizard.startingStack}" data-stack />
      </div>` : ''}
      <div class="field">
        <label>Buy-in amount ($ per starting stack)</label>
        <input type="number" min="0" step="0.01" value="${wizard.buyInAmount}" data-buyin />
      </div>
      <div class="field field-row">
        <div>
          <label>Small blind</label>
          <input type="number" min="0" step="1" value="${wizard.mode === 'cash' ? wizard.cash.smallBlind : wizard.tournament.blindSchedule[0].small}" data-sb />
        </div>
        <div>
          <label>Big blind</label>
          <input type="number" min="0" step="1" value="${wizard.mode === 'cash' ? wizard.cash.bigBlind : wizard.tournament.blindSchedule[0].big}" data-bb />
        </div>
      </div>
      <div data-tournament-fields></div>
    `;

    el.querySelectorAll('[data-mode-toggle] button').forEach((btn) => {
      btn.addEventListener('click', () => { wizard.mode = btn.dataset.mode; renderRulesStep(); });
    });
    body.querySelector('[data-stack]')?.addEventListener('input', (e) => { wizard.startingStack = Math.max(1, Math.round(Number(e.target.value)) || 1); });
    body.querySelector('[data-buyin]').addEventListener('input', (e) => { wizard.buyInAmount = Number(e.target.value) || 0; });
    body.querySelector('[data-sb]').addEventListener('input', (e) => {
      const v = Number(e.target.value) || 0;
      if (wizard.mode === 'cash') wizard.cash.smallBlind = v;
      else wizard.tournament.blindSchedule[0].small = v;
    });
    body.querySelector('[data-bb]').addEventListener('input', (e) => {
      const v = Number(e.target.value) || 0;
      if (wizard.mode === 'cash') wizard.cash.bigBlind = v;
      else wizard.tournament.blindSchedule[0].big = v;
    });

    if (wizard.mode === 'tournament') {
      const tf = body.querySelector('[data-tournament-fields]');
      tf.innerHTML = `
        <div class="field">
          <label>Blind level duration (minutes)</label>
          <input type="number" min="1" step="1" value="${wizard.tournament.levelDurationMinutes}" data-level-dur />
        </div>
        <div class="field">
          <label>Blind schedule</label>
          <div data-schedule></div>
          <div class="field-row" style="margin-top:0.4rem">
            <button class="btn btn--ghost" data-regen>Double each level</button>
            <button class="btn btn--ghost" data-add-level>+ Level</button>
          </div>
        </div>
      `;
      tf.querySelector('[data-level-dur]').addEventListener('input', (e) => {
        wizard.tournament.levelDurationMinutes = Number(e.target.value) || 15;
      });
      renderSchedule(tf.querySelector('[data-schedule]'));
      tf.querySelector('[data-regen]').addEventListener('click', () => {
        const base = wizard.tournament.blindSchedule[0];
        const levels = [];
        let small = base.small || 25;
        let big = base.big || small * 2;
        for (let i = 0; i < 8; i += 1) {
          levels.push({ small, big, ante: i >= 3 ? Math.round(small / 2) : 0 });
          small *= 2; big *= 2;
        }
        wizard.tournament.blindSchedule = levels;
        renderRulesStep();
      });
      tf.querySelector('[data-add-level]').addEventListener('click', () => {
        const last = wizard.tournament.blindSchedule[wizard.tournament.blindSchedule.length - 1];
        wizard.tournament.blindSchedule.push({ small: last.small * 2, big: last.big * 2, ante: last.ante });
        renderRulesStep();
      });
    }
  }

  function renderSchedule(container) {
    container.innerHTML = '';
    wizard.tournament.blindSchedule.forEach((lvl, i) => {
      const row = document.createElement('div');
      row.className = 'level-row';
      row.innerHTML = `
        <span>L${i + 1}</span>
        <input type="number" min="0" value="${lvl.small}" data-lvl-small title="Small" />
        <input type="number" min="0" value="${lvl.big}" data-lvl-big title="Big" />
        <input type="number" min="0" value="${lvl.ante}" data-lvl-ante title="Ante" />
        <button class="remove-btn" aria-label="Remove" data-lvl-remove ${wizard.tournament.blindSchedule.length <= 1 ? 'disabled' : ''}>${icon('close')}</button>
      `;
      row.querySelector('[data-lvl-small]').addEventListener('input', (e) => { lvl.small = Number(e.target.value) || 0; });
      row.querySelector('[data-lvl-big]').addEventListener('input', (e) => { lvl.big = Number(e.target.value) || 0; });
      row.querySelector('[data-lvl-ante]').addEventListener('input', (e) => { lvl.ante = Number(e.target.value) || 0; });
      row.querySelector('[data-lvl-remove]').addEventListener('click', () => {
        wizard.tournament.blindSchedule.splice(i, 1);
        renderRulesStep();
      });
      container.appendChild(row);
    });
  }

  // ---------------- Footer / navigation ----------------
  function renderFooter() {
    footer.innerHTML = '';
    {
      const back = document.createElement('button');
      back.className = 'btn btn--lg';
      back.textContent = 'Back';
      back.addEventListener('click', () => {
        if (wizard.step === 0) { ctx.navigate('home'); return; }
        wizard.step -= 1;
        renderStep();
      });
      footer.appendChild(back);
    }
    if (wizard.step < STEPS.length - 1) {
      const next = document.createElement('button');
      next.className = 'btn btn--primary btn--lg';
      next.textContent = 'Next';
      next.addEventListener('click', () => {
        if (!online && wizard.step === 0) {
          wizard.players.forEach((p, i) => { if (!p.name.trim()) p.name = `Player ${i + 1}`; });
        }
        wizard.step += 1;
        renderStep();
      });
      footer.appendChild(next);
    } else {
      const start = document.createElement('button');
      start.className = 'btn btn--primary btn--lg';
      start.textContent = online ? 'Open the table' : 'Deal the first hand';
      start.addEventListener('click', startGame);
      footer.appendChild(start);
    }
  }

  function startGame() {
    if (online) {
      const { startingStack, mode, buyInAmount, cash, tournament, chipDenominations } = wizard;
      ctx.openTable({ startingStack, mode, buyInAmount, cash, tournament, chipDenominations });
      return;
    }
    wizard.players.forEach((p) => {
      ctx.dispatch({
        type: 'ADD_PLAYER',
        payload: { name: p.name.trim() || 'Player', colorTag: p.colorTag, avatar: p.avatar, startingStack: Math.max(0, p.startingStack) },
      });
    });
    ctx.dispatch({
      type: 'CONFIGURE_SETTINGS',
      payload: {
        mode: wizard.mode,
        buyInAmount: wizard.buyInAmount,
        cash: wizard.cash,
        tournament: {
          levelDurationMinutes: wizard.tournament.levelDurationMinutes,
          blindSchedule: wizard.tournament.blindSchedule,
          currentLevelIndex: 0,
          levelTimer: { running: true, startedAt: Date.now(), accumulatedMs: 0 },
        },
        chipDenominations: wizard.chipDenominations,
      },
    });
    ctx.dispatch({ type: 'START_HAND', payload: {} });
    ctx.navigate(ctx.store.getState().table.bettingClosed ? 'overview' : 'handoff');
  }

  renderStep();

  return () => { root.removeChild(el); };
}

PN.screens = PN.screens || {};
PN.screens.setup = { mount };

})(window.PN = window.PN || {});
