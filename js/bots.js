// Virtual players, to try a table with cards in the app without other phones.
// They have a normal seat (`bot: true`) and the host's phone plays their
// turns. They pick at random and never look at any cards.
(function (PN) {

const DEBUG_KEY = 'pokerNight.debug.v1';
const NAMES = ['Bluffy', 'Chipette', 'Foldo', 'Rivera', 'Tilt', 'Jackpot', 'Lucky', 'Domino', 'Pixel'];

const isDebug = () => localStorage.getItem(DEBUG_KEY) === '1';
function toggleDebug() {
  if (isDebug()) localStorage.removeItem(DEBUG_KEY);
  else localStorage.setItem(DEBUG_KEY, '1');
  return isDebug();
}

// Looks and name for a new one, unlike the `taken` seats.
function profile(taken) {
  return {
    name: NAMES.find((n) => !taken.some((s) => s.name === n)) || NAMES[0],
    avatar: PN.randomAvatar(taken.map((s) => s.avatar.character)),
    colorTag: PN.PLAYER_PALETTE.find((c) => !taken.some((s) => s.colorTag === c)) || PN.PLAYER_PALETTE[0],
  };
}

// Mostly checks and calls, so that hands reach the river.
function choose(state, player) {
  const { highest, isBet, alreadyIn, minTo, potTo, maxTo } = PN.getBetLimits(state, player);
  const payload = { playerId: player.id };
  const owed = highest - alreadyIn;
  const dice = Math.random();
  // Fewer raises at a big table, or a round would never end.
  const raises = Math.min(0.2, 0.6 / state.players.filter((p) => p.status === 'active').length);
  if (owed > 0 && dice < 0.15) return { type: 'FOLD', payload };
  if (maxTo > highest && dice > 1 - raises) {
    const amount = dice > 1 - raises * 0.08 ? maxTo : dice > 1 - raises * 0.35 ? potTo : minTo;
    return { type: isBet ? 'BET' : 'RAISE', payload: { ...payload, amount } };
  }
  return { type: owed > 0 ? 'CALL' : 'CHECK', payload };
}

let timer = null;
let planned = null;

// Call whenever the table changes. `rev` identifies the exact state.
function run({ state, rev, isHost, isBot, me, send }) {
  const player = state?.players[state.table.currentPlayerIndex];
  const theirs = isHost && player && isBot(player.id) && state.table.street && !state.table.bettingClosed && PN.dealer.boardReady(state)
    && state.cards?.dealer === me; // a new host cancels the old hand first
  const key = theirs ? `${state.meta.sessionId}/${rev}` : null;
  if (key === planned) return;
  planned = key;
  clearTimeout(timer);
  if (!key) return;
  const action = { type: 'TAKE_TURN', payload: choose(state, player) };
  const go = async (tries) => {
    if (planned !== key) return;
    try {
      if (await send(action)) return;
    } catch (e) { console.error(e); }
    // Lost the connection: try again unless the table moved on.
    if (planned === key && tries < 20) timer = setTimeout(() => go(tries + 1), 1500);
  };
  timer = setTimeout(() => go(0), 450 + Math.random() * 450); // time to see it happen
}

PN.bots = { isDebug, toggleDebug, profile, run };

})(window.PN = window.PN || {});
