// Your name and avatar, remembered on this phone.
(function (PN) {
const { t, icon, escapeHtml } = PN;

function mount(root, ctx) {
  const saved = ctx.persistence.loadProfile();
  const me = saved || {
    name: '',
    avatar: PN.randomAvatar(),
    colorTag: PN.PLAYER_PALETTE[Math.floor(Math.random() * PN.PLAYER_PALETTE.length)],
  };
  const { joinCode, next } = ctx.params;

  const el = document.createElement('form');
  el.className = 'profile';
  el.innerHTML = `
    <div class="topbar">
      <button type="button" class="icon-btn" data-back aria-label="${t('Back')}">${icon('back')}</button>
      <div class="topbar__title">${joinCode ? t('Joining table {code}', { code: escapeHtml(joinCode) }) : t('Your player')}</div>
      <span class="icon-btn-gap"></span>
    </div>
    <div class="profile__body scroll-y">
      <input type="text" class="profile__name" placeholder="${t('Your name')}" aria-label="${t('Your name')}" maxlength="18" autocomplete="off" value="${escapeHtml(me.name)}" />
      <div data-editor></div>
    </div>
    <div class="profile__footer">
      <button class="btn btn--primary btn--lg btn--block">${joinCode ? t('Take a seat') : t('Save')}</button>
    </div>
  `;
  root.appendChild(el);
  PN.mountAvatarEditor(el.querySelector('[data-editor]'), me);

  const input = el.querySelector('.profile__name');
  el.querySelector('[data-back]').addEventListener('click', () => ctx.navigate(next || 'home'));
  el.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = input.value.trim();
    if (!name) { input.focus(); input.placeholder = t('You need a name'); return; }
    ctx.persistence.saveProfile({ name, avatar: me.avatar, colorTag: me.colorTag });
    if (joinCode) ctx.joinTable(joinCode);
    else ctx.navigate(next || 'home', ctx.params);
  });

  return () => el.remove();
}

PN.screens = PN.screens || {};
PN.screens.profile = { mount };

})(window.PN = window.PN || {});
