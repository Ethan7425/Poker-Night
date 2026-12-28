// Deals the cards when a table plays with cards in the app.
//
// Everyone at the table can read the database, so cards never go there in the
// clear. Each phone has its own key pair. The host's phone shuffles, then
// locks every player's two cards with a key only that player's phone can
// work out, and locks the full deck for itself. It opens the board, the
// showdown and the pot as the hand moves on.
//
// state.cards { dealer, eph, deck, hands: { id: locked }, board, shown }
(function (PN) {

const KEY = 'pokerNight.cardKey.v1';
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
const BOARD_SIZE = { preflop: 0, flop: 3, turn: 4, river: 5 };

// How long a showdown lasts: the hands turn over one by one, then a moment of
// suspense, then the winner. result.js plays it.
const TURN_MS = 550;
const DRUM_MS = 2600;
const revealMs = (hands) => 500 + Math.min(hands, 6) * TURN_MS;

const isSupported = () => Boolean(window.crypto?.subtle); // needs https

const toText = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

let myKeys = null;
function keys() {
  if (!myKeys) {
    myKeys = (async () => {
      let saved = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!saved) {
        const pair = await crypto.subtle.generateKey(CURVE, true, ['deriveKey']);
        saved = {
          priv: await crypto.subtle.exportKey('jwk', pair.privateKey),
          pub: toText(await crypto.subtle.exportKey('raw', pair.publicKey)),
        };
        localStorage.setItem(KEY, JSON.stringify(saved));
      }
      return { pub: saved.pub, priv: await crypto.subtle.importKey('jwk', saved.priv, CURVE, false, ['deriveKey']) };
    })();
  }
  return myKeys;
}

async function sharedKey(priv, pubText) {
  const pub = await crypto.subtle.importKey('raw', toBytes(pubText), CURVE, false, []);
  return crypto.subtle.deriveKey({ name: 'ECDH', public: pub }, priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// Every hand has fresh keys, so a fixed number per use is safe here:
// 0 for a player's cards, 1 for the host's copy of the deck.
const iv = (use) => { const a = new Uint8Array(12); a[0] = use; return a; };

async function lock(key, use, value) {
  return toText(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv(use) }, key, new TextEncoder().encode(JSON.stringify(value))));
}
async function unlock(key, use, text) {
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv(use) }, key, toBytes(text))));
}

// The locked cards for a new hand. `pubKeys` is { clientId: public key }.
async function deal(state, pubKeys, me) {
  const ids = PN.nextHandPlayers(state).map((p) => p.id);
  const deck = PN.shuffledDeck();
  const hole = Object.fromEntries(ids.map((id, i) => [id, [deck[i], deck[i + ids.length]]]));
  const board = deck.slice(ids.length * 2, ids.length * 2 + 5);
  const eph = await crypto.subtle.generateKey(CURVE, false, ['deriveKey']);
  const hands = {};
  await Promise.all(ids.map(async (id) => {
    if (pubKeys[id]) hands[id] = await lock(await sharedKey(eph.privateKey, pubKeys[id]), 0, hole[id]);
  }));
  return {
    dealer: me,
    eph: toText(await crypto.subtle.exportKey('raw', eph.publicKey)),
    deck: await lock(await sharedKey(eph.privateKey, (await keys()).pub), 1, { hole, board }),
    hands,
  };
}

const opened = new Map(); // locked text -> its content, once opened
async function open(cards, use, text) {
  if (!opened.has(text)) {
    if (opened.size > 40) opened.clear();
    opened.set(text, unlock(await sharedKey((await keys()).priv, cards.eph), use, text));
  }
  return opened.get(text);
}

// Your own two cards. Opening them takes a moment: returns null at first and
// calls `onReady` when they are there.
let mine = { text: null, cards: null };
function myCards(state, me, onReady) {
  const text = state?.cards?.hands[me];
  if (!text) return null;
  if (mine.text !== text) {
    mine = { text, cards: null };
    open(state.cards, 0, text).then((cards) => { if (mine.text === text) { mine.cards = cards; onReady(); } }, (e) => console.error(e));
  }
  return mine.cards;
}

// Is the board complete enough for the current betting round?
const boardReady = (state) => !state.cards || state.cards.board.length >= BOARD_SIZE[state.table.street || 'preflop'];

// ---- the host's phone acting as dealer ----

// What the dealer does next: { type, wait, ... } or null while players bet.
function nextStep(state, me) {
  const { cards, table } = state;
  if (!cards || !table.street) return null;
  if (cards.dealer !== me) return { type: 'VOID_HAND', wait: 400 }; // a new host can't open the old deck
  const alive = state.players.filter((p) => p.status === 'active' || p.status === 'all-in');
  const out = cards.board.length;
  if (!table.bettingClosed) return boardReady(state) ? null : { type: 'DEAL_BOARD', upTo: BOARD_SIZE[table.street], wait: 450 };
  if (alive.length <= 1) return { type: 'AWARD_POT', wait: 1100 };
  if (!Object.keys(cards.shown).length) return { type: 'SHOW_CARDS', wait: 700 };
  // All-in before the river: the rest of the board comes card by card.
  const already = BOARD_SIZE[table.street];
  if (out < 5) return { type: 'DEAL_BOARD', upTo: Math.max(3, out + 1), wait: out === already ? revealMs(alive.length) + 700 : out === 4 ? 2300 : 1700 };
  return { type: 'AWARD_POT', wait: (already === 5 ? revealMs(alive.length) : 700) + DRUM_MS };
}

async function buildAction(state, step) {
  if (step.type === 'VOID_HAND') return { type: 'VOID_HAND' };
  const alive = state.players.filter((p) => p.status === 'active' || p.status === 'all-in').map((p) => p.id);
  const { hole, board } = await open(state.cards, 1, state.cards.deck);
  const show = Object.fromEntries(alive.map((id) => [id, hole[id]]));
  if (step.type === 'DEAL_BOARD') return { type: 'DEAL_BOARD', payload: { board: board.slice(0, step.upTo) } };
  if (step.type === 'SHOW_CARDS') return { type: 'SHOW_CARDS', payload: { shown: show } };
  return { type: 'AWARD_POT', payload: PN.decidePots(state, alive.length > 1 ? show : {}, board) };
}

let timer = null;
let planned = null;

// Call whenever the table changes. `rev` identifies the exact state.
function run({ state, rev, isHost, me, send }) {
  const key = state && isHost ? `${state.meta.sessionId}/${rev}` : null;
  if (key === planned) return;
  planned = key;
  clearTimeout(timer);
  const step = key && nextStep(state, me);
  if (!step) return;
  const go = async (tries) => {
    if (planned !== key) return;
    try {
      if (await send(await buildAction(state, step))) return;
    } catch (e) { console.error(e); }
    // Lost a race or the connection: try again unless the table moved on.
    if (planned === key && tries < 20) timer = setTimeout(() => go(tries + 1), 1500);
  };
  timer = setTimeout(() => go(0), step.wait);
}

PN.dealer = { TURN_MS, DRUM_MS, revealMs, isSupported, publicKey: async () => (await keys()).pub, deal, myCards, boardReady, run };

})(window.PN = window.PN || {});
