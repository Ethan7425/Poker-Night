// Front door: one big button to play, a code to join friends, and your player.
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
      <div class="home__top">
        <button class="home__me" data-profile aria-label="${t('Edit name and avatar')}">
          ${avatarHtml(look, { live: true })}
          <b>${profile ? escapeHtml(profile.name) : t('Create your player')}</b>
          ${icon('pencil')}
        </button>
        <div data-lang></div>
      </div>
      <h1 class="home__brand"><span class="home__fan">${['As', 'Kh', 'Qs', 'Jd'].map((c, i) => PN.cardHtml(c).replace('class="', `style="--i:${i}" class="`)).join('')}</span>Poker Night</h1>
      <div class="home__do">
        ${ctx.params.error ? `<p class="notice" role="alert">${escapeHtml(ctx.params.error)}</p>` : ''}
        ${saved ? `<button class="btn btn--light btn--lg btn--block" data-resume>${t('Resume the game in progress')}</button>` : ''}
        <button class="btn btn--primary btn--lg btn--block home__create" data-create>${t('New game')}</button>
        ${online ? `
        <form class="home__join" data-join>
          <label for="home-code">${t('A friend already opened a table?')}</label>
          <input id="home-code" type="text" maxlength="4" placeholder="${t('CODE')}" aria-label="${t('Table code')}" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${escapeHtml(ctx.params.code || '')}" />
          <button class="btn">${t('Join')}</button>
        </form>` : ''}
        <div class="home__links">
          <button class="home__link" data-hands>${icon('cards')} ${t('Poker hands')}</button>
          ${PN.canSendFeedback() ? `<button class="home__link" data-feedback>${icon('pencil')} ${t('Feedback')}</button>` : ''}
        </div>
      </div>
    </div>
  `;
  root.appendChild(el);
  el.querySelector('[data-lang]').appendChild(PN.langSwitch(ctx.redraw));

  const on = (sel, ev, fn) => el.querySelector(sel)?.addEventListener(ev, fn);
  on('[data-profile]', 'click', () => ctx.navigate('profile'));
  on('[data-create]', 'click', () => ctx.navigate('setup'));
  on('[data-join]', 'submit', (e) => {
    e.preventDefault();
    ctx.joinTable(el.querySelector('[data-join] input[type="text"]').value);
  });
  on('[data-hands]', 'click', () => PN.openHandsPage());
  on('[data-feedback]', 'click', () => PN.openFeedback());
  on('[data-resume]', 'click', () => ctx.navigate('turn'));
  return () => el.remove();
}

PN.screens = PN.screens || {};
PN.screens.home = { mount };

})(window.PN = window.PN || {});
