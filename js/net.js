// Online tables: one phone per player, kept in sync through a Firebase
// Realtime Database. The only module that talks to the network.
//
// rooms/<CODE>
//   meta    { host, owner, createdAt }  owner = who opened the table
//   config  JSON of the host's game settings
//   seats   { <playerId>: { name, avatar, colorTag, order, guest } }  lobby
//   online  { <clientId>: true }  who is connected right now
//   keys    { <clientId>: public key }  for cards dealt in the app
//   claim   { by, votes }         somebody asking to replace an absent host
//   game    { rev, prev, s }      s = JSON of the game state, minus history
//   undo    { <rev>: { s, prev } } recent states, read only when undoing
//   log     { <handNumber>: JSON } one entry per finished hand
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
const HOST_GRACE_MS = 30000; // how long a host may be away before anyone can take over
const HOST_ONLY = ['START_HAND', 'AWARD_POT', 'END_BETTING_ROUND', 'REBUY', 'END_SESSION', 'DEAL_BOARD', 'SHOW_CARDS', 'VOID_HAND'];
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
  if (state) PN.dealer.run({ state, rev: room.game.rev, isHost: isHost(), me, send });
}

// ---- joining and leaving ----

function listen(code) {
  stopListening();
  const ref = database().ref(`rooms/${code}`);
  room = { code, ref, meta: null, config: null, seats: {}, online: {}, keys: {}, claim: null, game: null, log: {}, connected: false, hostAwaySince: null };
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
  on(ref.child('claim'), 'value', (s) => { current.claim = s.val(); });
  on(ref.child('game'), 'value', (s) => { current.game = s.val(); current.gameLoaded = true; });
  ['child_added', 'child_changed'].forEach((ev) => on(ref.child('log'), ev, (s) => { current.log[s.key] = s.val(); }));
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
      if (oldRoom) database().ref(`rooms/${oldRoom}`).remove();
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
  PN.dealer.run({}); // stops anything it still had planned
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

// ---- who is host ----
//
// The host's phone deals and awards pots, so it can't be grabbed: the host
// has to be gone for a while and most of the players still here must agree.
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
    if (Date.now() - room.hostAwaySince < HOST_GRACE_MS + 1000) graceTimer = setTimeout(tick, 1000);
  };
  graceTimer = setTimeout(tick, 1000);
}

// Players at the table whose phone is connected.
function voters() {
  return (state?.players || []).filter((p) => room.online[p.id] && p.id !== room.meta.host).map((p) => p.id);
}

// null while the host is around, else where taking over stands.
function takeover() {
  if (!room?.hostAwaySince || !state?.players.some((p) => p.id === me)) return null;
  const here = voters();
  const claim = room.claim && room.online[room.claim.by] ? room.claim : null;
  return {
    waitMs: Math.max(0, HOST_GRACE_MS - (Date.now() - room.hostAwaySince)),
    by: claim?.by || null,
    voted: Boolean(claim?.votes?.[me]),
    votes: here.filter((id) => claim?.votes?.[id]).length,
    needed: Math.floor(here.length / 2) + 1,
  };
}

function askForHost() {
  const now = takeover();
  if (!now || now.waitMs) return null;
  return room.ref.child('claim').transaction((cur) => (cur && room.online[cur.by] ? undefined : { by: me, votes: { [me]: true } }));
}

function voteForHost() {
  if (room.claim) room.ref.child(`claim/votes/${me}`).set(true);
}

// Runs on the phone of the player who asked.
function finishClaim() {
  const now = takeover();
  if (!now || now.waitMs || now.by !== me || now.votes < now.needed) return;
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
  if ((isHost() || isOwner()) && canPassHost()) setHost(id);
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
  const res = await room.ref.child('game').transaction((cur) => (cur ? undefined : { rev: 1, prev: 0, s: pack(s) }));
  if (res.committed) PN.reportLaunch(s);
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
  const { ref, game: { rev } } = room;
  const action = await withCards(state, request);
  const final = state?.settings.appCards && NO_WAY_BACK.includes(action.type);
  let before = null;
  let after = null;
  const res = await ref.child('game').transaction((cur) => {
    if (!cur) return cur;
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
  return Boolean(state.table.street) && last?.payload?.playerId === me;
}

PN.net = {
  me,
  isAvailable,
  savedRoom: () => localStorage.getItem(ROOM_KEY),
  subscribe: (fn) => { onChange = fn; },
  getRoom: () => room,
  getState: () => state,
  isHost,
  isOnline: (id) => Boolean(room?.online[id]),
  seatList,
  createRoom,
  join,
  leave,
  addGuest,
  updateSeat,
  removeSeat,
  setSeatOrder,
  takeover,
  askForHost,
  voteForHost,
  passHost,
  canPassHost,
  isOwner,
  startGame,
  send,
  canUndo,
};

})(window.PN = window.PN || {});
