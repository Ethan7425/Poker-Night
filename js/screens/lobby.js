// Waiting room of an online table: code, QR, who has arrived and who sits
// where. The host drags players into table order.
(function (PN) {
const { t, avatarHtml, escapeHtml, icon, net } = PN;

function joinUrl(code) {
  return `${window.location.href.split('#')[0]}#join=${code}`;
}

function qrSvg(text) {
  const qr = window.qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}

function mount(root, ctx) {
  const el = document.createElement('div');
  el.className = 'lobby';
  const { code } = net.getRoom();
  el.innerHTML = `
    <div class="topbar">
      <button class="icon-btn" data-leave aria-label="${t('Leave the table')}">${icon('back')}</button>
      <div class="topbar__title">${t('Waiting for players')}</div>
      <div class="topbar__group" data-tools><button class="icon-btn" data-hands aria-label="${t('Poker hands')}">${icon('cards')}</button></div>
    </div>
    <div class="lobby__body scroll-y">
      <div class="lobby__ticket">
        <div class="lobby__qr">${qrSvg(joinUrl(code))}</div>
        <div>
          <div class="lobby__hint">${t('Scan, or enter this code')}</div>
          <div class="lobby__code">${[...code].map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}</div>
          <button class="btn btn--sm" data-share>${t('Send the link')}</button>
        </div>
      </div>
      <div data-seats></div>
    </div>
    <div class="lobby__footer" data-footer></div>
  `;
  root.appendChild(el);

  el.querySelector('[data-tools]').prepend(PN.chatButton());
  el.querySelector('[data-leave]').addEventListener('click', () => ctx.leaveTable());
  el.querySelector('[data-hands]').addEventListener('click', () => PN.openHandsPage());
  el.querySelector('[data-share]').addEventListener('click', async (e) => {
    const url = joinUrl(code);
    try {
      if (navigator.share) await navigator.share({ title: 'Poker Night', text: t('Join table {code}', { code }), url });
      else { await navigator.clipboard.writeText(url); e.target.textContent = t('Link copied'); }
    } catch { /* closed the share sheet */ }
  });

  // Debug: five quick taps on the title show or hide the virtual players button.
  let taps = [];
  el.querySelector('.topbar__title').addEventListener('click', () => {
    if (!net.isHost() || !net.getRoom().config?.appCards) return;
    taps = [...taps.filter((at) => Date.now() - at < 2500), Date.now()];
    if (taps.length < 5) return;
    taps = [];
    PN.toast(PN.bots.toggleDebug() ? t('Debug on') : t('Debug off'));
    update();
  });

  function addGuest() {
    const taken = net.seatList();
    const guest = {
      name: '',
      avatar: PN.randomAvatar(taken.map((s) => s.avatar.character)),
      colorTag: PN.PLAYER_PALETTE.find((c) => !taken.some((s) => s.colorTag === c)) || PN.PLAYER_PALETTE[0],
    };
    const sheet = PN.openSheet({ title: t('Player without a phone'), subtitle: t('You will play their turns from your phone.') });
    sheet.body.innerHTML = `
      <form><div class="field"><input type="text" placeholder="${t('Name')}" aria-label="${t('Name')}" maxlength="18" autocomplete="off" required /></div>
      <button class="btn btn--primary btn--lg btn--block">${t('Add')}</button></form>`;
    sheet.body.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = sheet.body.querySelector('input[type="text"]').value.trim();
      if (!name) return;
      net.addGuest({ ...guest, name });
      sheet.close();
    });
  }

  // ---- drag a player to another seat ----
  let dragging = false;

  function startDrag(e, row) {
    if (dragging) return; // a second finger
    e.preventDefault();
    const list = row.parentElement;
    const step = row.offsetHeight;
    const rows = [...list.children];
    const from = rows.indexOf(row);
    let to = from;
    const startY = e.clientY;
    const startScroll = el.querySelector('.lobby__body').scrollTop;
    dragging = true;
    row.classList.add('is-dragged');
    row.setPointerCapture(e.pointerId);
    PN.vibrate(10);

    const move = (ev) => {
      const pulled = ev.clientY - startY + el.querySelector('.lobby__body').scrollTop - startScroll;
      // Never further than the first or the last place.
      const dy = Math.max(-from * step, Math.min((rows.length - 1 - from) * step, pulled));
      row.style.transform = `translateY(${dy}px)`;
      const next = Math.max(0, Math.min(rows.length - 1, from + Math.round(dy / step)));
      if (next === to) return;
      to = next;
      PN.vibrate(5);
      rows.forEach((r, i) => {
        if (r === row) return;
        const shift = i > from && i <= to ? -step : i < from && i >= to ? step : 0;
        r.style.transform = shift ? `translateY(${shift}px)` : '';
      });
    };
    const end = (ev) => {
      row.removeEventListener('pointermove', move);
      row.removeEventListener('pointerup', end);
      row.removeEventListener('pointercancel', end);
      row.removeEventListener('lostpointercapture', end);
      if (!dragging) return;
      dragging = false;
      if (ev.type === 'pointerup' && to !== from) moveSeat(from, to);
      update();
    };
    row.addEventListener('pointermove', move);
    row.addEventListener('pointerup', end);
    row.addEventListener('pointercancel', end);
    row.addEventListener('lostpointercapture', end);
  }

  function moveSeat(from, to) {
    const ids = net.seatList().map((s) => s.id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    net.setSeatOrder(ids);
  }

  function shuffleSeats() {
    const ids = net.seatList().map((s) => s.id);
    for (let i = ids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    net.setSeatOrder(ids);
  }

  let known = new Set();
  function update() {
    if (dragging) return; // the row under the finger must stay
    const host = net.isHost();
    const seats = net.seatList();
    const { meta, config, keys } = net.getRoom();
    const appCards = config?.appCards;
    const list = el.querySelector('[data-seats]');
    const hadFocus = document.activeElement?.closest('[data-seats]') ? document.activeElement.dataset : null;
    list.innerHTML = `
      <div class="lobby__heading"><h2 class="lobby__title">${t('{n} at the table', { n: seats.length })}</h2>
        ${host && seats.length > 2 ? `<button class="btn btn--sm btn--ghost" data-mix>${icon('shuffle')} ${t('Shuffle seats')}</button>` : ''}</div>
      <p class="lobby__hint">${host ? t('Drag to match who sits where, clockwise. The first one deals.') : t('The host puts everyone in table order.')}</p>
      <ol class="lobby__list">${seats.map((s, i) => `
        <li class="lobby__seat ${known.has(s.id) ? '' : 'is-new'}" data-seat="${escapeHtml(s.id)}">
          <span class="lobby__place">${i + 1}</span>
          ${avatarHtml(s)}
          <div class="lobby__who"><b>${escapeHtml(s.name)}</b><small>${[
            i === 0 && t('Deals first'), s.id === meta?.host && t('Host'), s.id === net.me && t('You'), s.guest && t('No phone'), s.bot && t('Virtual'),
            !s.guest && !net.isOnline(s.id) && t('Offline'),
          ].filter(Boolean).join(' · ')}</small></div>
          ${host && s.id !== net.me ? `<button class="remove-btn" data-remove="${escapeHtml(s.id)}" aria-label="${t('Remove {name}', { name: escapeHtml(s.name) })}">${icon('close')}</button>` : ''}
          ${host && seats.length > 1 ? `<span class="lobby__move">
            <button data-move="${i}" data-by="-1" ${i === 0 ? 'disabled' : ''} aria-label="${t('Move {name} up', { name: escapeHtml(s.name) })}">${icon('up')}</button>
            <button data-move="${i}" data-by="1" ${i === seats.length - 1 ? 'disabled' : ''} aria-label="${t('Move {name} down', { name: escapeHtml(s.name) })}">${icon('down')}</button></span>
            <span class="lobby__grip" data-grip aria-hidden="true">${icon('grip')}</span>` : ''}
        </li>`).join('')}
      </ol>
      ${host && !appCards && seats.length < 10 ? `<button class="btn btn--ghost btn--block" data-guest>${t('Add someone without a phone')}</button>` : ''}
      ${host && appCards && PN.bots.isDebug() && seats.length < 10 ? `<button class="btn btn--ghost btn--block" data-bot>${t('Add a virtual player')}</button>` : ''}
    `;
    known = new Set(seats.map((s) => s.id));
    list.querySelectorAll('[data-move]').forEach((b) => b.addEventListener('click', () => {
      const from = Number(b.dataset.move);
      moveSeat(from, from + Number(b.dataset.by));
    }));
    list.querySelectorAll('[data-grip]').forEach((g) => g.addEventListener('pointerdown', (e) => startDrag(e, g.closest('.lobby__seat'))));
    list.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', () => net.removeSeat(b.dataset.remove)));
    list.querySelector('[data-guest]')?.addEventListener('click', addGuest);
    list.querySelector('[data-bot]')?.addEventListener('click', net.addBot);
    list.querySelector('[data-mix]')?.addEventListener('click', shuffleSeats);
    if (hadFocus?.move) list.querySelector(`[data-move="${hadFocus.move}"][data-by="${hadFocus.by}"]`)?.focus();

    const footer = el.querySelector('[data-footer]');
    let rules = '';
    if (config) {
      const first = config.tournament.blindSchedule[0];
      const blinds = config.mode === 'cash' ? `${config.cash.smallBlind}/${config.cash.bigBlind}` : t('{blinds}, going up', { blinds: `${first.small}/${first.big}` });
      rules = t('Blinds {blinds}', { blinds });
      if (appCards) rules += ` · ${t('Cards dealt in the app')}`;
    }
    const keysMissing = appCards && seats.some((s) => !s.bot && !keys[s.id]);
    const startLabel = seats.length < 2 ? t('Waiting for one more player') : keysMissing ? t('Getting the cards ready') : t('Deal the first hand');
    footer.innerHTML = `<p>${rules}</p>${host
      ? `<button class="btn btn--primary btn--lg btn--block" data-start ${seats.length < 2 || keysMissing ? 'disabled' : ''}>${startLabel}</button>`
      : `<div class="lobby__wait">${t('Waiting for {name} to deal', { name: escapeHtml(seats.find((s) => s.id === meta?.host)?.name || t('the host')) })}</div>`}`;
    footer.querySelector('[data-start]')?.addEventListener('click', (e) => { e.target.disabled = true; net.startGame(); });
  }

  update();
  return { update, unmount: () => el.remove() };
}

PN.screens = PN.screens || {};
PN.screens.lobby = { mount };

})(window.PN = window.PN || {});
