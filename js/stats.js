// For the maker of the app, on Discord: one card per game that keeps itself up
// to date, and what players write in the feedback form. Off unless filled in
// in config.js: PN.LAUNCH_HOOK for stats, PN.FEEDBACK_HOOK for feedback. The
// cards have the players' names but no table codes; feedback is posted under
// the name of the player who wrote it.
(function (PN) {
const { t } = PN;

const MAX = 500;
const CARD_KEY = 'pokerNight.statsCard.v1';
const LONG_BREAK_MS = 30 * 60000;
const STATUS = {
  playing: { title: '🟢 Game in progress', color: 0x63cb95 },
  paused: { title: '⏸️ Not playing right now', color: 0xe6bd55 }, // the app is closed, or its phone locked
  over: { title: '🏁 Game over', color: 0x8ea398 },
};

// Feedback has its own channel, or shares the one for stats.
const feedbackHook = () => PN.FEEDBACK_HOOK || PN.LAUNCH_HOOK;

// `id`: change that message instead of posting a new one.
async function post(message, hook, id = null) {
  const res = await fetch(id ? `${hook}/messages/${id}` : `${hook}?wait=true`, {
    method: id ? 'PATCH' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...message, allowed_mentions: { parse: [] } }),
    keepalive: true,
  });
  if (!res.ok) throw Object.assign(new Error(`Discord answered ${res.status}`), { status: res.status });
  return (await res.json().catch(() => ({}))).id || null;
}

// ---- one card per game ----

const TEST = '🧪 Test: ';

function duration(ms) {
  const min = Math.max(1, Math.round(ms / 60000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}

// Hands that were played to the end.
const handsDone = (state) => state.table.handNumber - (state.table.street ? 1 : 0);

const look = (status, test) => ({
  title: `${test ? TEST : ''}${STATUS[status].title}`,
  color: STATUS[status].color,
  // Discord counts on by itself: "3 hours ago".
  description: status === 'paused' ? `App closed or phone locked <t:${Math.floor(Date.now() / 1000)}:R>` : undefined,
});

function gameCard(state, status) {
  const { hostname } = window.location;
  const online = Boolean(PN.net.getRoom());
  const bots = state.players.filter((p) => PN.net.isBot(p.id)).length;
  const test = bots > 0 || !hostname || /^(localhost|127\.|192\.168\.|10\.)/.test(hostname);
  const over = status === 'over';
  const started = state.meta.startedAt || Date.now();
  const lastHand = Math.max(started, ...state.handHistoryLog.map((h) => h.timestamp || 0));
  // Opening the app again the next day doesn't make it a 20-hour game.
  const end = Date.now() - lastHand > LONG_BREAK_MS ? lastHand : Date.now();
  const unix = (ms) => Math.floor(ms / 1000);
  const biggest = Math.max(0, ...state.handHistoryLog.map((h) => h.potTotal));
  const rebuys = state.players.filter((p) => p.totalBuyIns > p.initialStack).length;
  // Without the signs Discord would read as formatting.
  const names = state.players.filter((p) => !PN.net.isBot(p.id)).map((p) => p.name.replace(/[\\*_~`|<>[\]]/g, '').trim() || '?').join(', ');
  const field = (name, value) => ({ name, value: String(value), inline: true });
  return {
    embeds: [{
      ...look(status, test),
      fields: [
        field('Players', `${state.players.length - bots}${bots ? ` + ${bots} virtual` : ''}`),
        field('Time played', duration(end - started)),
        field('Hands', handsDone(state)),
        field('Started', `<t:${unix(started)}:t>`),
        field(over ? 'Ended' : 'Last hand', `<t:${unix(over ? end : lastHand)}:${over ? 't' : 'R'}>`),
        field('Biggest pot', biggest || '-'),
        field('Type', state.meta.mode === 'tournament' ? 'Tournament' : 'Cash game'),
        field('Played on', `${online ? 'Own phones' : 'One phone'}, ${state.settings.appCards ? 'cards in the app' : 'real cards'}`),
        field('Rebought', `${rebuys} player${rebuys === 1 ? '' : 's'}`),
        { name: 'Who played', value: names.slice(0, 1000) || '-' },
      ],
    }],
  };
}

// The cards this phone looks after, newest last:
// { session, code, id, status, sent, message }. `code` is the online table,
// `sent` what Discord knows, null when it has to be told again.
function savedCards() {
  try {
    return [].concat(JSON.parse(localStorage.getItem(CARD_KEY)) || []);
  } catch { return []; }
}

const savedCard = (session) => savedCards().find((c) => c.session === session) || { session };

function saveCard(session, changes) {
  const card = { ...savedCard(session), ...changes };
  localStorage.setItem(CARD_KEY, JSON.stringify([...savedCards().filter((c) => c.session !== session), card].slice(-10)));
}

async function sendCard(session) {
  const { id: mine, code, message, sent } = savedCard(session);
  if (!message || !PN.LAUNCH_HOOK) return;
  try {
    const id = mine || (code && await PN.net.statsCard(code)); // another phone may have been host before
    let kept = id;
    try {
      kept = await post(message, PN.LAUNCH_HOOK, id) || id;
    } catch (e) {
      if (!id || e.status !== 404) throw e;
      // Somebody deleted the card. Only a game still going gets a new one.
      if (savedCard(session).status !== 'playing') return;
      kept = await post(message, PN.LAUNCH_HOOK);
    }
    if (kept !== mine) saveCard(session, { id: kept });
    if (code && kept !== id) PN.net.statsCard(code, kept);
  } catch (e) {
    console.warn('Stats not sent', e); // must never get in the way of a game
    if (savedCard(session).sent === sent) saveCard(session, { sent: null });
  }
}

const waiting = {}; // session -> { timer, save } of news about to be sent
let sending = Promise.resolve(); // one at a time, so a game never gets two cards
const queue = (session) => { sending = sending.then(() => sendCard(session)); };

function forget(session) {
  clearTimeout(waiting[session]?.timer);
  delete waiting[session];
}

// Phones stop an app they hide, so that is the last moment to say anything. A
// computer keeps it running.
const isAsleep = () => document.hidden && window.matchMedia('(pointer: coarse)').matches;

// Call whenever a game changes, on the phone that runs it.
function trackGame(state) {
  if (!PN.LAUNCH_HOOK || !state || !state.table.handNumber || !['playing', 'summary'].includes(state.meta.phase)) return;
  const session = state.meta.sessionId;
  const code = PN.net.getRoom()?.code || null;
  const status = state.meta.phase === 'summary' ? 'over' : isAsleep() ? 'paused' : 'playing';
  const news = `${status}/${handsDone(state)}/${state.players.length}`;
  forget(session);
  const known = savedCard(session);
  if (known.message && known.sent === news) return;
  const message = gameCard(state, status);
  const save = () => { forget(session); saveCard(session, { code, status, sent: news, message }); };
  // A moment later: after a reload the finished hands come in one by one.
  if (status === 'over') { save(); queue(session); } else waiting[session] = { session, code, save, timer: setTimeout(() => { save(); queue(session); }, 1200) };
}

// Changes only what the card says about the game: paused or over.
function setStatus(card, status) {
  const [embed] = card.message.embeds;
  const message = { embeds: [{ ...embed, ...look(status, embed.title.startsWith(TEST)) }] };
  saveCard(card.session, { status, sent: status, message });
  // Not in the queue if possible: the app may be gone in a moment.
  if (card.id) sendCard(card.session);
  else queue(card.session);
}

// The app is being closed or put away.
function pauseCards() {
  Object.values(waiting).forEach((w) => w.save());
  savedCards().filter((c) => c.message && c.status === 'playing').forEach((c) => setStatus(c, 'paused'));
}

// Games that were quit or no longer exist: those `which` says yes to. Going
// on with one after all opens its card again.
function closeCards(which) {
  Object.values(waiting).filter(which).forEach((w) => w.save());
  savedCards().filter((c) => c.message && c.status !== 'over' && which(c)).forEach((c) => setStatus(c, 'over'));
}

// Another phone runs this game now, and its card.
function dropCard(session) {
  forget(session);
  const cards = savedCards();
  if (cards.some((c) => c.session === session)) localStorage.setItem(CARD_KEY, JSON.stringify(cards.filter((c) => c.session !== session)));
}

// When the app opens: says what couldn't be sent, and closes the cards of
// online tables that were deleted in the meantime.
async function checkCards() {
  if (!PN.LAUNCH_HOOK) return;
  savedCards().filter((c) => c.message && !c.sent).forEach((c) => queue(c.session));
  const open = savedCards().filter((c) => c.message && c.code && c.status !== 'over');
  await Promise.all(open.map(async (card) => {
    try {
      if (!await PN.net.tableExists(card.code)) closeCards((c) => c.session === card.session);
    } catch { /* offline: next time */ }
  }));
}

// ---- feedback ----

let draft = ''; // kept if your turn closes the form

// Discord shows it like a chat message: name, time, text. It refuses names
// with its own in them, so those go in the text.
function signed(text) {
  const name = PN.persistence.loadProfile()?.name?.trim() || t('Player');
  return /discord|clyde/i.test(name) ? { username: t('Player'), content: `${name}: ${text}` } : { username: name, content: text };
}

function openFeedback() {
  const sheet = PN.openSheet({ title: t('Feedback'), subtitle: t('Sent with your name to the person who makes this app'), className: 'sheet--feedback' });
  sheet.body.innerHTML = `
    <form>
      <textarea rows="5" maxlength="${MAX}" placeholder="${t('What should change? What went wrong?')}" aria-label="${t('Your message')}" required></textarea>
      <button class="btn btn--primary btn--lg btn--block" data-send>${t('Send')}</button>
    </form>`;
  const area = sheet.body.querySelector('textarea');
  const send = sheet.body.querySelector('[data-send]');
  area.value = draft;
  area.addEventListener('input', () => { draft = area.value; });
  sheet.body.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || send.disabled) return;
    send.disabled = true;
    try {
      await post(signed(text), feedbackHook());
      draft = '';
      sheet.close();
      PN.toast(t('Sent, thank you!'), { tone: 'call' });
    } catch (err) {
      console.error(err);
      send.disabled = false;
      send.textContent = t('Not sent. Try again');
    }
  });
}

Object.assign(PN, { trackGame, pauseCards, closeCards, dropCard, checkCards, openFeedback, canSendFeedback: () => Boolean(feedbackHook()) });

})(window.PN = window.PN || {});
