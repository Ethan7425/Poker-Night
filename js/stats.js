// For the maker of the app, on Discord: one card per game that keeps itself up
// to date, and what players write in the feedback form. Off unless filled in
// in config.js: PN.LAUNCH_HOOK for stats, PN.FEEDBACK_HOOK for feedback. The
// cards never have names or table codes in them; feedback is posted under the
// name of the player who wrote it.
(function (PN) {
const { t } = PN;

const MAX = 500;
const CARD_KEY = 'pokerNight.statsCard.v1'; // { session, id, sent } of the card being kept up to date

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

function duration(ms) {
  const min = Math.max(1, Math.round(ms / 60000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}

// Hands that were played to the end.
const handsDone = (state) => state.table.handNumber - (state.table.street ? 1 : 0);

function gameCard(state) {
  const { hostname } = window.location;
  const online = Boolean(PN.net.getRoom());
  const bots = state.players.filter((p) => PN.net.isBot(p.id)).length;
  const test = bots > 0 || !hostname || /^(localhost|127\.|192\.168\.|10\.)/.test(hostname);
  const over = state.meta.phase === 'summary';
  const now = Date.now();
  const started = state.meta.startedAt || now;
  const unix = (ms) => Math.floor(ms / 1000);
  const biggest = Math.max(0, ...state.handHistoryLog.map((h) => h.potTotal));
  const rebuys = state.players.filter((p) => p.totalBuyIns > p.initialStack).length;
  const field = (name, value) => ({ name, value: String(value), inline: true });
  return {
    embeds: [{
      title: `${test ? '🧪 Test: ' : ''}${over ? '🏁 Game over' : '🟢 Game in progress'}`,
      color: over ? 0x8ea398 : 0x63cb95,
      fields: [
        field('Players', `${state.players.length - bots}${bots ? ` + ${bots} virtual` : ''}`),
        field('Time played', duration(now - started)),
        field('Hands', handsDone(state)),
        field('Started', `<t:${unix(started)}:t>`),
        field(over ? 'Ended' : 'Last hand', `<t:${unix(now)}:${over ? 't' : 'R'}>`),
        field('Biggest pot', biggest || '-'),
        field('Type', state.meta.mode === 'tournament' ? 'Tournament' : 'Cash game'),
        field('Played on', `${online ? 'Own phones' : 'One phone'}, ${state.settings.appCards ? 'cards in the app' : 'real cards'}`),
        field('Rebought', `${rebuys} player${rebuys === 1 ? '' : 's'}`),
      ],
    }],
  };
}

function savedCard(session) {
  try {
    const card = JSON.parse(localStorage.getItem(CARD_KEY));
    return card?.session === session ? card : { session };
  } catch { return { session }; }
}

let timer = null;
let sending = Promise.resolve(); // one at a time, so a game never gets two cards

// Call whenever a game changes, on the phone that runs it.
function trackGame(state) {
  if (!PN.LAUNCH_HOOK || !state || !state.table.handNumber || !['playing', 'summary'].includes(state.meta.phase)) return;
  const session = state.meta.sessionId;
  const news = `${state.meta.phase}/${handsDone(state)}/${state.players.length}`;
  clearTimeout(timer);
  if (savedCard(session).sent === news) return;
  // A moment later: after a reload the finished hands come in one by one.
  timer = setTimeout(() => {
    sending = sending.then(async () => {
      const card = savedCard(session);
      const id = card.id || await PN.net.statsCard(); // another phone may have been host before
      const message = gameCard(state);
      let kept = id;
      try {
        kept = await post(message, PN.LAUNCH_HOOK, id) || id;
      } catch (e) {
        if (!id || e.status !== 404) throw e;
        kept = await post(message, PN.LAUNCH_HOOK); // somebody deleted the card
      }
      localStorage.setItem(CARD_KEY, JSON.stringify({ session, id: kept, sent: news }));
      if (kept && kept !== id) PN.net.statsCard(kept);
    }).catch((e) => console.warn('Stats not sent', e)); // must never get in the way of a game
  }, state.meta.phase === 'summary' ? 200 : 1200);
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

Object.assign(PN, { trackGame, openFeedback, canSendFeedback: () => Boolean(feedbackHook()) });

})(window.PN = window.PN || {});
