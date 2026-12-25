// Waiting room of an online table: code, QR and who has arrived.
(function (PN) {
const { avatarHtml, escapeHtml, icon, net } = PN;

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
      <button class="icon-btn" data-leave aria-label="Leave the table">${icon('back')}</button>
      <div class="topbar__title">Waiting for players</div>
      <span class="icon-btn-gap"></span>
    </div>
    <div class="lobby__body scroll-y">
      <div class="lobby__ticket">
        <div class="lobby__qr">${qrSvg(joinUrl(code))}</div>
        <div>
          <div class="lobby__hint">Scan, or enter this code</div>
          <div class="lobby__code">${code}</div>
          <button class="btn btn--sm" data-share>Send the link</button>
        </div>
      </div>
      <div data-seats></div>
    </div>
    <div class="lobby__footer" data-footer></div>
  `;
  root.appendChild(el);

  el.querySelector('[data-leave]').addEventListener('click', () => ctx.leaveTable());
  el.querySelector('[data-share]').addEventListener('click', async (e) => {
    const url = joinUrl(code);
    try {
      if (navigator.share) await navigator.share({ title: 'Poker Night', text: `Join table ${code}`, url });
      else { await navigator.clipboard.writeText(url); e.target.textContent = 'Link copied'; }
    } catch { /* closed the share sheet */ }
  });

  function addGuest() {
    const taken = net.seatList();
    const guest = {
      name: '',
      avatar: PN.randomAvatar(taken.map((s) => s.avatar.character)),
      colorTag: PN.PLAYER_PALETTE.find((c) => !taken.some((s) => s.colorTag === c)) || PN.PLAYER_PALETTE[0],
    };
    const sheet = PN.openSheet({ title: 'Player without a phone', subtitle: 'You will play their turns from your phone.' });
    sheet.body.innerHTML = `
      <form><div class="field"><input type="text" placeholder="Name" aria-label="Name" maxlength="18" autocomplete="off" required /></div>
      <button class="btn btn--primary btn--lg btn--block">Add</button></form>`;
    sheet.body.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = sheet.body.querySelector('input').value.trim();
      if (!name) return;
      net.addGuest({ ...guest, name });
      sheet.close();
    });
  }

  function update() {
    const host = net.isHost();
    const seats = net.seatList();
    const { meta, config } = net.getRoom();
    const list = el.querySelector('[data-seats]');
    list.innerHTML = `
      <h2 class="lobby__title">${seats.length} at the table</h2>
      <p class="lobby__hint">${host ? 'Use the arrows to match who sits where, going clockwise. The first one deals.' : 'The host puts everyone in table order.'}</p>
      <ul>${seats.map((s, i) => `
        <li class="lobby__seat">
          ${avatarHtml(s)}
          <div class="lobby__who"><b>${escapeHtml(s.name)}</b><small>${[
            s.id === meta?.host && 'Host', s.id === net.me && 'You', s.guest && 'No phone',
            !s.guest && !net.isOnline(s.id) && 'Offline',
          ].filter(Boolean).join(' · ')}</small></div>
          ${host && i > 0 ? `<button class="icon-btn" data-up="${s.id}" aria-label="Move ${escapeHtml(s.name)} up">${icon('up')}</button>` : ''}
          ${host && s.id !== net.me ? `<button class="remove-btn" data-remove="${s.id}" aria-label="Remove ${escapeHtml(s.name)}">${icon('close')}</button>` : ''}
        </li>`).join('')}
      </ul>
      ${host && seats.length < 10 ? '<button class="btn btn--ghost btn--block" data-guest>Add someone without a phone</button>' : ''}
    `;
    list.querySelectorAll('[data-up]').forEach((b) => b.addEventListener('click', () => net.moveSeatUp(b.dataset.up)));
    list.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', () => net.removeSeat(b.dataset.remove)));
    list.querySelector('[data-guest]')?.addEventListener('click', addGuest);

    const footer = el.querySelector('[data-footer]');
    const blinds = config && (config.mode === 'cash' ? config.cash : null);
    const rules = config ? `${PN.formatMoney(config.startingStack)} chips each · blinds ${blinds ? `${blinds.smallBlind}/${blinds.bigBlind}` : `${config.tournament.blindSchedule[0].small}/${config.tournament.blindSchedule[0].big}, going up`}` : '';
    footer.innerHTML = `<p>${rules}</p>${host
      ? `<button class="btn btn--primary btn--lg btn--block" data-start ${seats.length < 2 ? 'disabled' : ''}>${seats.length < 2 ? 'Waiting for one more player' : 'Deal the first hand'}</button>`
      : `<div class="lobby__wait">Waiting for ${escapeHtml(seats.find((s) => s.id === meta?.host)?.name || 'the host')} to deal</div>`}`;
    footer.querySelector('[data-start]')?.addEventListener('click', (e) => { e.target.disabled = true; net.startGame(); });
  }

  update();
  return { update, unmount: () => el.remove() };
}

PN.screens = PN.screens || {};
PN.screens.lobby = { mount };

})(window.PN = window.PN || {});
