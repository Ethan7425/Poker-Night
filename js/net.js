// Online tables: one phone per player, kept in sync through a Firebase
// Realtime Database. The only module that talks to the network.
//
// rooms/<CODE>
//   meta    { host, owner, createdAt }  owner = who opened the table
//   config  JSON of the host's game settings
//   seats   { <playerId>: { name, avatar, colorTag, order, guest, bot } }  lobby
//   online  { <clientId>: true }  who is connected right now
//   keys    { <clientId>: public key }  for cards dealt in the app
//   claim   { by, votes }         somebody asking to replace an absent host;
//                                 votes { id: true to agree, false to decline }
//   chat    { <key>: { by, name, text, at } }  only with cards in the app
//   gg      { <playerId>: handNumber }  who congratulated the winner of which hand
//   game    { rev, prev, s }      s = JSON of the game state, minus history
//   undo    { <rev>: { s, prev } } recent states, read only when undoing
//   log     { <handNumber>: JSON } one entry per finished hand
//   statsCard  id of the Discord message about this game
//
// Every action runs the normal reducer inside a transaction on `game`, and is
// dropped if the table moved on since the phone last drew it, so two phones
// can never both act on the same turn.
(function (PN) {
const { t } = PN;

const CLIENT_KEY = 'pokerNight.clientId.v1';
const ROOM_KEY = 'pokerNight.room.v1';
const HOSTED_KEY = 'pokerNight.hostedRoom.v1';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const UNDO_DEPTH = 20;
const TIMEOUT_MS = 10000;
const DECLINED_MS = 60000; // wait before asking again after the others said no
const CHAT_KEEP = 60; // messages a phone loads
const CHAT_MAX = 200; // letters per message
const HOST_GRACE_MS = 30000; // how long a host may be away before anyone can take over
const HOST_ONLY = ['START_HAND', 'AWARD_POT', 'END_BETTING_ROUND', 'REBUY', 'END_SESSION', 'DEAL_BOARD', 'SHOW_CARDS', 'VOID_HAND', 'KICK', 'SKIP_HAND', 'LET_BACK'];
// About yourself, at any moment. The host may do it for anyone.
const ANYTIME = ['SIT_OUT', 'COME_BACK'];
// With cards in the app, going back past these would show or change cards.
const NO_WAY_BACK = ['START_HAND', 'AWARD_POT', 'DEAL_BOARD', 'SHOW_CARDS', 'VOID_HAND'];

function clientId() {
  let id = localStorage.getItem(CLIENT_KEY);
  if (!id) {
    id = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(CLIENT_KEY, id);
  }
  return id;
}

const me = clientId();
let db = null;
let room = null; // { code, ref, meta, config, seats, online, game, log, connected }
let state = null; // composed game state, or null while in the lobby
let onChange = () => {};
let stopListening = () => {};
let onChat = () => {};
let onDeclined = () => {};
let declinedAt = 0;

function isAvailable() {
  return Boolean(PN.DATABASE_URL && window.firebase);
}

function database() {
  if (!db) db = window.firebase.initializeApp({ databaseURL: PN.DATABASE_URL }).database();
  return db;
}

function withTimeout(promise) {
  return Promise.race([
    promise,
    new Promise((_, reject) => { setTimeout(() => reject(new Error(t('Can’t reach the table. Check your internet.'))), TIMEOUT_MS); }),
  ]);
}

// ---- state <-> database ----

// History is stored apart (one entry per hand), so each action only sends the
// few kB that actually change.
function pack(s) {
  return JSON.stringify({ ...s, handHistoryLog: [], players: s.players.map((p) => ({ ...p, netHistory: [] })) });
}

function compose() {
  if (!room?.game) return null;
  const s = JSON.parse(room.game.s);
  const lastDone = s.table.street ? s.table.handNumber - 1 : s.table.handNumber;
  const hands = Object.values(room.log).map((j) => JSON.parse(j))
    .filter((h) => h.entry.handNumber <= lastDone)
    .sort((a, b) => a.entry.handNumber - b.entry.handNumber);
  return {
    ...s,
    handHistoryLog: hands.map((h) => h.entry),
    players: s.players.map((p) => ({
      ...p,
      netHistory: hands.filter((h) => h.nets[p.id]).map((h) => h.nets[p.id]),
    })),
  };
}

let graceTimer = null;
function changed() {
  state = compose();
  watchHost();
  onChange();
  if (!state) return;
  const now = { state, rev: room.game.rev, isHost: isHost(), me, send };
  PN.dealer.run(now);
  PN.bots.run({ ...now, isBot });
}

// ---- joining and leaving ----

function listen(code) {
  stopListening();
  const ref = database().ref(`rooms/${code}`);
  room = { code, ref, meta: null, config: null, seats: {}, online: {}, keys: {}, gg: {}, claim: null, game: null, log: {}, chat: [], connected: false, hostAwaySince: null };
  const current = room;
  const subs = [];
  const on = (target, event, fn) => {
    const cb = (snap) => { if (room === current) { fn(snap); changed(); } };
    target.on(event, cb);
    subs.push(() => target.off(event, cb));
  };
  on(ref.child('meta'), 'value', (s) => { current.gone = !s.exists(); current.meta = s.val(); });
  on(ref.child('config'), 'value', (s) => { current.config = s.val() && JSON.parse(s.val()); });
  on(ref.child('seats'), 'value', (s) => { current.seats = s.val() || {}; current.seatsLoaded = true; });
  on(ref.child('online'), 'value', (s) => { current.online = s.val() || {}; });
  on(ref.child('keys'), 'value', (s) => { current.keys = s.val() || {}; });
  on(ref.child('gg'), 'value', (s) => { current.gg = s.val() || {}; });
  on(ref.child('claim'), 'value', (s) => { current.claim = s.val(); });
  on(ref.child('game'), 'value', (s) => { current.game = s.val(); current.gameLoaded = true; });
  ['child_added', 'child_changed'].forEach((ev) => on(ref.child('log'), ev, (s) => { current.log[s.key] = s.val(); }));
  // Chat doesn't touch the game, so it doesn't redraw it either.
  const chat = ref.child('chat').limitToLast(CHAT_KEEP);
  const hear = (s) => {
    const { by, name, text, at } = s.val() || {};
    if (room !== current || !text) return;
    current.chat = [...current.chat, { key: s.key, by, name: String(name || '?'), text: String(text).slice(0, CHAT_MAX), at }].slice(-CHAT_KEEP);
    onChat();
  };
  chat.on('child_added', hear);
  subs.push(() => chat.off('child_added', hear));
  // Firebase drops this flag by itself when the phone goes away.
  const mine = ref.child(`online/${me}`);
  on(database().ref('.info/connected'), 'value', (s) => {
    current.connected = Boolean(s.val());
    if (current.connected) mine.onDisconnect().remove().then(() => { if (room === current) mine.set(true); });
  });
  if (PN.dealer.isSupported()) PN.dealer.publicKey().then((pub) => { if (room === current) ref.child(`keys/${me}`).set(pub); });
  stopListening = () => { subs.forEach((off) => off()); clearTimeout(graceTimer); stopListening = () => {}; };
  localStorage.setItem(ROOM_KEY, code);
}

function seatFrom(profile, order, extra = {}) {
  return { name: profile.name, avatar: profile.avatar, colorTag: profile.colorTag, order, ...extra };
}

async function createRoom(config, profile) {
  const oldRoom = localStorage.getItem(HOSTED_KEY);
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
    const ref = database().ref(`rooms/${code}`);
    // eslint-disable-next-line no-await-in-loop
    const res = await withTimeout(ref.child('meta').transaction((cur) => (cur ? undefined : { host: me, owner: me, createdAt: Date.now() })));
    if (res.committed) {
      // eslint-disable-next-line no-await-in-loop
      await withTimeout(ref.update({ config: JSON.stringify(config), [`seats/${me}`]: seatFrom(profile, 0) }));
      // A finished table has no other clean-up, so its host drops it here.
      if (oldRoom) {
        database().ref(`rooms/${oldRoom}`).remove();
        PN.closeCards((c) => c.code === oldRoom);
      }
      localStorage.setItem(HOSTED_KEY, code);
      listen(code);
      return code;
    }
  }
  throw new Error(t('No free table code found. Try again.'));
}

async function join(rawCode, profile) {
  const code = String(rawCode).trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) throw new Error(t('A table code is 4 letters.'));
  const ref = database().ref(`rooms/${code}`);
  const [meta, seats, game] = await withTimeout(Promise.all(
    ['meta', 'seats', 'game'].map((k) => ref.child(k).once('value').then((s) => s.val())),
  ));
  if (!meta) throw new Error(t('There is no table {code}.', { code }));
  if (!game && !seats?.[me]) {
    const taken = Object.values(seats || {});
    if (taken.length >= 10) throw new Error(t('This table is full.'));
    await withTimeout(ref.child(`seats/${me}`).set(seatFrom(profile, 1 + Math.max(-1, ...taken.map((s) => s.order)))));
  }
  listen(code);
}

function leave() {
  PN.dealer.run({}); // stops anything they still had planned
  PN.bots.run({});
  if (room) {
    const { ref, game } = room;
    ref.child(`online/${me}`).onDisconnect().cancel();
    ref.child(`online/${me}`).remove();
    if (!game && !isHost()) ref.child(`seats/${me}`).remove();
  }
  stopListening();
  room = null;
  state = null;
  localStorage.removeItem(ROOM_KEY);
}

// ---- lobby ----

function isHost() {
  return room?.meta?.host === me;
}

function seatList() {
  return Object.entries(room?.seats || {}).map(([id, s]) => ({ id, ...s })).sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
}

function addGuest(profile) {
  const order = 1 + Math.max(-1, ...seatList().map((s) => s.order));
  return room.ref.child(`seats/${PN.nextId('g')}`).set(seatFrom(profile, order, { guest: true }));
}

const isBot = (id) => Boolean(room?.seats[id]?.bot);

function addBot() {
  const taken = seatList();
  if (!isHost() || !room.config?.appCards || taken.length >= 10) return;
  const order = 1 + Math.max(-1, ...taken.map((s) => s.order));
  room.ref.child(`seats/${PN.nextId('b')}`).set(seatFrom(PN.bots.profile(taken), order, { bot: true }));
}

function updateSeat(profile) {
  return room.ref.child(`seats/${me}`).update({ name: profile.name, avatar: profile.avatar, colorTag: profile.colorTag });
}

function removeSeat(id) {
  return room.ref.child(`seats/${id}`).remove();
}

// Two people joining at once can get the same number, so every seat is
// numbered again. Ignores anyone who left meanwhile.
function setSeatOrder(ids) {
  const here = ids.filter((id) => room.seats[id]);
  return room.ref.child('seats').update(Object.fromEntries(here.map((id, i) => [`${id}/order`, i])));
}

// ---- congratulating the winner ----

const sendGG = () => room?.ref.child(`gg/${me}`).set(state.table.handNumber);
// Who did, for the hand that just ended.
const ggs = () => (state ? state.players.filter((p) => room.gg[p.id] === state.table.handNumber) : []);

// ---- chat ----

const canChat = () => Boolean(room?.config?.appCards && (room.seats[me] || state?.players.some((p) => p.id === me)));

async function say(raw) {
  const text = String(raw).trim().slice(0, CHAT_MAX);
  if (!text || !canChat()) return false;
  const name = state?.players.find((p) => p.id === me)?.name || room.seats[me]?.name || '?';
  const ref = room.ref.child('chat');
  // Long evenings: the oldest messages go once everyone has plenty to scroll.
  if (room.chat.length >= CHAT_KEEP) ref.child(room.chat[0].key).remove();
  await withTimeout(ref.push({ by: me, name, text, at: window.firebase.database.ServerValue.TIMESTAMP }));
  return true;
}

// ---- who is host ----
//
// The host's phone deals and awards pots, so it can't be grabbed: the host
// has to be gone for a while and most of the players still here must agree.
// Once enough of them decline, the question goes away for a minute.
// Whoever opened the table can always take it back.

function hostOnline() {
  return Boolean(room?.meta && room.online[room.meta.host]);
}

function watchHost() {
  if (!room.connected || !room.meta || hostOnline()) {
    room.hostAwaySince = null;
    clearTimeout(graceTimer);
    // A host who is back ends any vote about replacing them.
    if (room.claim && room.meta && isHost()) room.ref.child('claim').remove();
    return;
  }
  if (room.hostAwaySince) { finishClaim(); return; }
  room.hostAwaySince = Date.now();
  clearTimeout(graceTimer);
  const tick = () => {
    if (!room?.hostAwaySince) return;
    onChange();
    const quietUntil = Math.max(room.hostAwaySince + HOST_GRACE_MS, declinedAt + DECLINED_MS);
    if (Date.now() < quietUntil + 1000) graceTimer = setTimeout(tick, 1000);
  };
  graceTimer = setTimeout(tick, 1000);
  room.tickGrace = tick;
}

// Players at the table whose phone is connected.
function voters() {
  return (state?.players || []).filter((p) => room.online[p.id] && !p.kicked && p.id !== room.meta.host).map((p) => p.id);
}

// null while the host is around, else where taking over stands.
function takeover() {
  if (!room?.hostAwaySince || !state?.players.some((p) => p.id === me)) return null;
  const here = voters();
  const claim = room.claim && room.online[room.claim.by] ? room.claim : null;
  return {
    waitMs: Math.max(0, HOST_GRACE_MS - (Date.now() - room.hostAwaySince)),
    declinedMs: Math.max(0, DECLINED_MS - (Date.now() - declinedAt)),
    by: claim?.by || null,
    voted: claim?.votes?.[me], // true, false or undefined
    votes: here.filter((id) => claim?.votes?.[id] === true).length,
    against: here.filter((id) => claim?.votes?.[id] === false).length,
    voters: here.length,
    needed: Math.floor(here.length / 2) + 1,
  };
}

function askForHost() {
  const now = takeover();
  if (!now || now.waitMs || now.declinedMs) return null;
  return room.ref.child('claim').transaction((cur) => (cur && room.online[cur.by] ? undefined : { by: me, votes: { [me]: true } }))
    .catch((e) => { if (e.message !== 'set') throw e; }); // alone at the table: agreed and cleared before it was saved
}

function voteForHost(agree) {
  if (room.claim) room.ref.child(`claim/votes/${me}`).set(Boolean(agree));
}

function stopAsking() {
  if (room.claim?.by === me) room.ref.child('claim').remove();
}

// Runs on the phone of the player who asked.
function finishClaim() {
  const now = takeover();
  if (!now || now.waitMs || now.by !== me) return;
  if (now.voters - now.against < now.needed) {
    declinedAt = Date.now();
    clearTimeout(graceTimer);
    graceTimer = setTimeout(room.tickGrace, 1000);
    stopAsking();
    onDeclined();
    return;
  }
  if (now.votes < now.needed) return;
  setHost(me, room.meta.host);
}

async function setHost(id, old = room.meta.host) {
  const { ref } = room;
  const res = await ref.child('meta/host').transaction((cur) => (cur === null || cur === old ? id : undefined));
  if (res.committed) ref.child('claim').remove();
}

const isOwner = () => room?.meta?.owner === me;
// The new host can't open cards the old one dealt, so not during such a hand.
const canPassHost = () => !(state?.cards && state.table.street);

function passHost(id) {
  if ((isHost() || isOwner()) && canPassHost() && !isBot(id)) setHost(id);
}

async function startGame() {
  const { startingStack, ...settings } = room.config;
  let s = PN.createInitialState();
  s = PN.reducer(s, { type: 'CONFIGURE_SETTINGS', payload: settings });
  if (settings.mode === 'tournament') s = PN.reducer(s, { type: 'RESUME_LEVEL_TIMER' });
  seatList().forEach((seat) => {
    s = PN.reducer(s, { type: 'ADD_PLAYER', payload: { ...seat, startingStack } });
  });
  s = PN.reducer(s, await withCards(s, { type: 'START_HAND', payload: {} }));
  await room.ref.child('game').transaction((cur) => (cur ? undefined : { rev: 1, prev: 0, s: pack(s) }));
}

// ---- playing ----

async function withCards(s, action) {
  if (action.type !== 'START_HAND' || !s.settings.appCards) return action;
  return { ...action, payload: { ...action.payload, cards: await PN.dealer.deal(s, room.keys, me) } };
}

function isAllowed(s, action) {
  if (action.type !== 'TAKE_TURN') return true;
  const current = s.players[s.table.currentPlayerIndex];
  return Boolean(s.table.street) && !s.table.bettingClosed && PN.dealer.boardReady(s) && current?.id === action.payload.payload.playerId;
}

// Resolves to true when the action went through, false when the table had
// already moved on.
async function send(request) {
  if (!room?.game) return false;
  if (request.type === 'UNDO') return canUndo() && undo();
  if (HOST_ONLY.includes(request.type) && !isHost()) return false;
  const anytime = ANYTIME.includes(request.type);
  if (anytime && request.payload.playerId !== me && !isHost()) return false;
  const { ref } = room;
  let { rev } = room.game;
  const action = await withCards(state, request);
  const final = state?.settings.appCards && NO_WAY_BACK.includes(action.type);
  let before = null;
  let after = null;
  const res = await ref.child('game').transaction((cur) => {
    if (!cur) return cur;
    // Going on a break works whatever the others did meanwhile.
    if (anytime) rev = cur.rev;
    if (cur.rev !== rev) return undefined;
    const s = JSON.parse(cur.s);
    if (!isAllowed(s, action)) return undefined;
    before = cur;
    after = PN.reducer(s, action);
    if (after === s) return undefined;
    return { rev: rev + 1, prev: final ? 0 : rev, s: pack(after) };
  });
  if (!res.committed || !after) return false;
  const extra = { [`undo/${rev}`]: final ? null : { s: before.s, prev: before.prev }, [`undo/${rev - UNDO_DEPTH}`]: null };
  if (action.type === 'AWARD_POT') {
    extra[`log/${after.table.handNumber}`] = JSON.stringify({
      entry: after.handHistoryLog[0],
      nets: Object.fromEntries(after.players.map((p) => [p.id, p.netHistory[0]])),
    });
  }
  ref.update(extra);
  return true;
}

async function undo() {
  const { ref, game: { rev, prev } } = room;
  if (!prev) return false;
  const old = (await ref.child(`undo/${prev}`).once('value')).val();
  if (!old) return false;
  const res = await ref.child('game').transaction((cur) => {
    if (!cur) return cur;
    return cur.rev === rev ? { rev: rev + 1, prev: old.prev, s: old.s } : undefined;
  });
  return res.committed;
}

// The host can always undo; anyone else only what they just did themselves.
function canUndo() {
  if (!room?.game?.prev || !state) return false;
  if (isHost() && !state.cards) return true;
  const last = [...state.actionHistory].reverse().find((a) => a.type !== 'END_BETTING_ROUND');
  return Boolean(state.table.street) && last?.payload?.playerId === me && !last.payload.byHost && last.type !== 'KICK';
}

// Which Discord message is this game's card (see stats.js), for whoever is host.
async function statsCard(code, id = null) {
  if (id) {
    // Writing to a table that was deleted would bring a piece of it back.
    if (room?.code === code && room.meta) room.ref.child('statsCard').set(id);
    return id;
  }
  return (await withTimeout(database().ref(`rooms/${code}/statsCard`).once('value'))).val();
}

const tableExists = async (code) => (await withTimeout(database().ref(`rooms/${code}/meta`).once('value'))).exists();

PN.net = {
  statsCard,
  tableExists,
  me,
  isAvailable,
  savedRoom: () => localStorage.getItem(ROOM_KEY),
  subscribe: (fn) => { onChange = fn; },
  onChat: (fn) => { onChat = fn; },
  onDeclined: (fn) => { onDeclined = fn; },
  sendGG,
  ggs,
  canChat,
  say,
  CHAT_MAX,
  getRoom: () => room,
  getState: () => state,
  isHost,
  isOnline: (id) => Boolean(room?.online[id]) || isBot(id),
  isBot,
  seatList,
  createRoom,
  join,
  leave,
  addGuest,
  addBot,
  updateSeat,
  removeSeat,
  setSeatOrder,
  takeover,
  askForHost,
  voteForHost,
  stopAsking,
  passHost,
  canPassHost,
  isOwner,
  startGame,
  send,
  canUndo,
};

})(window.PN = window.PN || {});
