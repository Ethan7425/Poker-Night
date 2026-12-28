// The host's tools for people: skip somebody who left, kick, let back in, hand
// over the host role. Opened for everyone, or for the one player you tapped.
(function (PN) {
const { t, net, escapeHtml, avatarHtml, formatMoney, icon, setHtml } = PN;

let open = null; // { sheet, only, ctx, onPlayFor }

const guest = (id) => Boolean(net.getRoom()?.seats[id]?.guest);

function whereabouts(p) {
  if (p.id === net.me) return t('You');
  if (p.kicked) return t('Removed from the game');
  if (guest(p.id)) return t('No phone');
  if (net.isBot(p.id)) return t('Virtual');
  return net.isOnline(p.id) ? t('Online') : t('Offline');
}

function buttonsFor(state, p) {
  if (p.id === net.me) return '';
  const { street, bettingClosed, currentPlayerIndex } = state.table;
  const button = (what, label, { tone = 'btn--ghost', off = false } = {}) => `<button class="btn btn--sm ${tone}" data-act="${what}" data-id="${escapeHtml(p.id)}" ${off ? 'disabled' : ''}>${label}</button>`;
  if (p.kicked) return button('LET_BACK', t('Let back in'), { tone: '' });
  const online = net.isOnline(p.id);
  const list = [];
  if (p.away) list.push(button('COME_BACK', t('Deal them in after all')));
  if (open.onPlayFor && street && !bettingClosed && state.players[currentPlayerIndex]?.id === p.id) list.push(button('playfor', t('Play this turn for them'), { tone: '' }));
  if (!online && p.status !== 'out') {
    if (street) list.push(button('SKIP_HAND', t('Skip this hand'), { tone: '', off: p.status !== 'active' || bettingClosed }));
    else if (!p.away) list.push(p.skipNext ? button('LET_BACK', t('Deal them in after all')) : button('SKIP_HAND', t('Skip the next hand'), { tone: '' }));
  }
  if (online && !net.isBot(p.id) && net.canPassHost()) list.push(button('host', t('Make host')));
  // Whoever opened the table can only be kicked once they are gone.
  if (!(online && net.getRoom().meta?.owner === p.id)) list.push(button('KICK', online ? t('Kick') : t('Kick from the game'), { tone: 'btn--ghost btn--quiet-danger' }));
  return list.join('');
}

function draw() {
  const state = net.getState();
  if (!open || !state) return;
  if (!net.isHost()) { open.sheet.close(); return; }
  const shown = state.players.filter((p) => !open.only || p.id === open.only);
  setHtml(open.sheet.body, `<ul class="people">${shown.map((p) => {
    const { tone, label } = PN.playerStatus(state, state.players.indexOf(p));
    const actions = buttonsFor(state, p);
    return `<li class="person ${!p.kicked && (net.isOnline(p.id) || guest(p.id)) ? '' : 'is-away'}">
      ${avatarHtml(p)}
      <div class="person__who"><b>${escapeHtml(p.name)}</b><small>${whereabouts(p)} · ${formatMoney(p.stack)}</small></div>
      <span class="status status--${tone}">${label}</span>
      ${actions ? `<div class="person__do">${actions}</div>` : ''}
    </li>`;
  }).join('')}</ul>${net.canPassHost() ? '' : `<p class="people__note">${t('The host can change between hands.')}</p>`}`);
}

function act(what, id) {
  const { ctx, sheet, onPlayFor, only } = open;
  const name = net.getState().players.find((p) => p.id === id)?.name || '?';
  if (what === 'playfor') { sheet.close(); onPlayFor(id); return; }
  if (what === 'host') { net.passHost(id); sheet.close(); return; }
  if (what === 'KICK' && !window.confirm(t('Kick {name} from the game? You can let them back in later.', { name }))) return;
  ctx.dispatch({ type: what, payload: { playerId: id } });
  if (only) sheet.close();
}

// `only`: a player's id, to show just them. `onPlayFor(id)`: offered for the
// player whose turn it is.
function openPlayers(ctx, { only = null, onPlayFor = null } = {}) {
  const name = only && net.getState().players.find((p) => p.id === only)?.name;
  const sheet = PN.openSheet({ title: name || t('Players'), subtitle: name ? '' : t('Kick, skip, or pick another host'), onClose: () => { open = null; } });
  open = { sheet, only, ctx, onPlayFor };
  sheet.body.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b && open) act(b.dataset.act, b.dataset.id);
  });
  draw();
}

// One phone for everybody: who sits out until they are back.
function openBreaks(ctx) {
  const sheet = PN.openSheet({ title: t('Who is on a break'), subtitle: t('No cards and no blinds until they’re back') });
  const redraw = () => {
    const state = ctx.store.getState();
    setHtml(sheet.body, `<ul class="people">${state.players.filter((p) => p.status !== 'out').map((p) => {
      const { tone, label } = PN.playerStatus(state, state.players.indexOf(p));
      return `<li class="person">${avatarHtml(p)}
        <div class="person__who"><b>${escapeHtml(p.name)}</b><small><span class="status status--${tone}">${label}</span></small></div>
        <button class="btn btn--sm ${p.away ? 'btn--primary' : 'btn--ghost'}" data-who="${escapeHtml(p.id)}">${p.away ? t('Is back') : t('Back later')}</button></li>`;
    }).join('')}</ul>${state.table.street ? `<p class="people__note">${t('Someone still in this hand folds it.')}</p>` : ''}`);
  };
  sheet.body.addEventListener('click', (e) => {
    const id = e.target.closest('[data-who]')?.dataset.who;
    const p = id && ctx.store.getState().players.find((x) => x.id === id);
    if (!p) return;
    ctx.dispatch({ type: p.away ? 'COME_BACK' : 'SIT_OUT', payload: { playerId: id } });
    redraw();
  });
  redraw();
}

// A labelled list of places to go. `items`: { icon, label, run, danger }.
function openMenu(items) {
  const sheet = PN.openSheet({ title: t('Menu'), className: 'sheet--menu' });
  sheet.body.innerHTML = `<div class="menu">${items.map((it, i) => `<button data-i="${i}" ${it.id ? `data-${it.id}` : ''} class="${it.danger ? 'is-danger' : ''}">${icon(it.icon)}<span>${it.label}</span></button>`).join('')}</div>`;
  sheet.body.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { sheet.close(); items[b.dataset.i].run(); }));
}

Object.assign(PN, { openPlayers, updatePlayers: draw, openBreaks, openMenu });

})(window.PN = window.PN || {});
