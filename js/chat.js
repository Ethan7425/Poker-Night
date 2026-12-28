// Table talk for games with cards in the app, where people may not be in the
// same room. A red dot on the button says there is something new to read.
(function (PN) {
const { t, net, icon, escapeHtml, avatarHtml } = PN;

const READ_KEY = 'pokerNight.chatRead.v1'; // { code, key } of the last message seen

let sheet = null;
let draft = ''; // survives the sheet closing because it's your turn
const buttons = new Set();

function lastRead() {
  try {
    const saved = JSON.parse(localStorage.getItem(READ_KEY));
    return saved?.code === net.getRoom()?.code ? saved.key : '';
  } catch { return ''; }
}

const messages = () => net.getRoom()?.chat || [];
// Firebase keys sort by time.
const unread = () => { const seen = lastRead(); return messages().filter((m) => m.key > seen && m.by !== net.me).length; };

function markRead() {
  const last = messages()[messages().length - 1];
  if (last) localStorage.setItem(READ_KEY, JSON.stringify({ code: net.getRoom().code, key: last.key }));
}

// A round button for a top bar. Hidden at tables without chat.
function chatButton() {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'icon-btn';
  el.dataset.chat = '';
  el.innerHTML = `${icon('chat')}<i class="dot" hidden></i>`;
  el.addEventListener('click', openChat);
  buttons.add(el);
  paint(el);
  return el;
}

function paint(el) {
  const n = unread();
  const dot = el.querySelector('.dot');
  if (n && dot.hidden) dot.animate?.([{ transform: 'scale(0)' }, { transform: 'scale(1.5)' }, { transform: 'scale(1)' }], PN.calm() ? 1 : 350);
  dot.hidden = !n;
  el.hidden = !net.canChat();
  el.setAttribute('aria-label', n ? t('Chat, {n} new', { n }) : t('Chat'));
}

// Call when messages came in or the screen changed.
function updateChat() {
  if (sheet) { drawMessages(); markRead(); }
  buttons.forEach((el) => { if (el.isConnected) paint(el); });
}
// Buttons of screens that are gone.
const forget = () => buttons.forEach((el) => { if (!el.isConnected) buttons.delete(el); });

function clock(at) {
  if (!at) return '';
  const time = new Date(at).toLocaleTimeString(PN.getLang() === 'fr' ? 'fr-FR' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  return `<time>${time}</time>`;
}

function drawMessages() {
  const list = sheet.body.querySelector('[data-messages]');
  const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
  const people = new Map([...net.seatList(), ...(net.getState()?.players || [])].map((p) => [p.id, p]));
  const all = messages();
  const html = all.length ? all.map((m, i) => {
    const mine = m.by === net.me;
    const first = all[i - 1]?.by !== m.by;
    const who = people.get(m.by);
    return `<li class="msg ${mine ? 'msg--mine' : ''} ${first ? 'is-first' : ''}">
      ${mine ? '' : `<span class="msg__face">${first && who ? avatarHtml(who) : ''}</span>`}
      <div class="msg__bubble">${first && !mine ? `<b>${escapeHtml(who?.name || m.name)}</b>` : ''}${escapeHtml(m.text)}${clock(m.at)}</div></li>`;
  }).join('') : `<li class="chat__empty">${t('Nobody said anything yet.')}</li>`;
  if (PN.setHtml(list, html) && atEnd) list.scrollTop = list.scrollHeight;
}

function openChat() {
  if (sheet || !net.canChat()) return;
  const view = window.visualViewport;
  // Keeps the text field above the keyboard, which covers the page on iPhone.
  const fit = () => {
    const hidden = Math.max(0, window.innerHeight - view.height - view.offsetTop);
    sheet?.el.style.setProperty('--keyboard', `${hidden}px`);
    sheet?.el.style.setProperty('--room', `${view.height}px`);
  };
  forget();
  sheet = PN.openSheet({
    title: t('Chat'),
    className: 'sheet--chat',
    onClose: () => {
      sheet = null;
      view?.removeEventListener('resize', fit);
      view?.removeEventListener('scroll', fit);
      updateChat();
    },
  });
  sheet.body.innerHTML = `
    <ol class="chat__list" data-messages aria-live="polite"></ol>
    <form class="chat__form">
      <input type="text" maxlength="${net.CHAT_MAX}" placeholder="${t('Say something')}" aria-label="${t('Say something')}" autocomplete="off" enterkeyhint="send" />
      <button class="icon-btn chat__send" aria-label="${t('Send')}">${icon('send')}</button>
    </form>`;
  const input = sheet.body.querySelector('input[type="text"]');
  input.value = draft;
  input.addEventListener('input', () => { draft = input.value; });
  sheet.body.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value;
    if (!text.trim()) return;
    input.value = ''; draft = '';
    try { await net.say(text); } catch (err) {
      console.error(err);
      if (!draft) draft = text;
      if (input.isConnected && !input.value) input.value = text;
      PN.toast(t('Message not sent'), { tone: 'allin' });
    }
  });
  if (view) { view.addEventListener('resize', fit); view.addEventListener('scroll', fit); fit(); }
  drawMessages();
  const list = sheet.body.querySelector('[data-messages]');
  list.scrollTop = list.scrollHeight;
  markRead();
  updateChat();
}

Object.assign(PN, { chatButton, updateChat });

})(window.PN = window.PN || {});
