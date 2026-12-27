// Front door: your profile, start or join a table, or play on one phone.
(function (PN) {
const { t, avatarHtml, escapeHtml, icon, net } = PN;

function mount(root, ctx) {
  const el = document.createElement('div');
  el.className = 'home scroll-y';
  const profile = ctx.persistence.loadProfile();
  const look = profile || { avatar: PN.defaultAvatar(0), colorTag: PN.PLAYER_PALETTE[0] };
  const online = net.isAvailable();
  const saved = ctx.store.getState().meta.phase === 'playing';

  el.innerHTML = `
    <div class="home__inner">
      <div class="home__top" data-lang></div>
      <h1 class="home__brand"><span class="home__fan">${['As', 'Kh', 'Qs', 'Jd'].map((c, i) => PN.cardHtml(c).replace('class="', `style="--i:${i}" class="`)).join('')}</span>Poker Night</h1>
      <button class="home__me" data-profile>
        ${avatarHtml(look, { live: true })}
        <span><b>${profile ? escapeHtml(profile.name) : t('Create your player')}</b><small>${profile ? t('Edit name and avatar') : t('Pick a name and a face')}</small></span>
        <i>${icon('pencil')}</i>
      </button>
      ${ctx.params.error ? `<p class="notice" role="alert">${escapeHtml(ctx.params.error)}</p>` : ''}
      <section class="home__online">
        <h2>${t('Everyone on their phone')}</h2>
        ${online ? `
          <button class="btn btn--primary btn--lg btn--block" data-host>${t('Start a table')}</button>
          <form class="home__join" data-join>
            <input type="text" maxlength="4" placeholder="${t('CODE')}" aria-label="${t('Table code')}" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${escapeHtml(ctx.params.code || '')}" />
            <button class="btn btn--lg">${t('Join')}</button>
          </form>` : `<p class="home__off">${t('Not connected yet. Add the Firebase address in js/config.js (steps in FIREBASE.md).')}</p>`}
      </section>
      <section class="home__solo">
        <h2>${t('One phone, passed around')}</h2>
        ${saved ? `<button class="btn btn--block" data-resume>${t('Resume the game in progress')}</button>` : ''}
        <button class="btn btn--ghost btn--block" data-solo>${t('New one-phone game')}</button>
      </section>
      <button class="btn btn--ghost btn--block" data-hands>${icon('cards')} ${t('Poker hands')}</button>
    </div>
  `;
  root.appendChild(el);
  el.querySelector('[data-lang]').appendChild(PN.langSwitch(ctx.redraw));

  const on = (sel, ev, fn) => el.querySelector(sel)?.addEventListener(ev, fn);
  on('[data-profile]', 'click', () => ctx.navigate('profile'));
  on('[data-host]', 'click', () => ctx.navigate(profile ? 'setup' : 'profile', { online: true, next: 'setup' }));
  on('[data-join]', 'submit', (e) => {
    e.preventDefault();
    ctx.joinTable(el.querySelector('[data-join] input').value);
  });
  on('[data-hands]', 'click', () => PN.openHandsPage());
  on('[data-resume]', 'click', () => ctx.navigate('turn'));
  on('[data-solo]', 'click', () => {
    if (saved && !window.confirm(t('This replaces the one-phone game in progress. Continue?'))) return;
    ctx.dispatch({ type: 'RESET_GAME' });
    ctx.navigate('setup');
  });

  return () => el.remove();
}

PN.screens = PN.screens || {};
PN.screens.home = { mount };

})(window.PN = window.PN || {});
