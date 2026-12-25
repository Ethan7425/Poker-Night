// The only module that touches localStorage. Swapping in a live-sync
// backend later means changing only the bodies of these functions.
(function (PN) {

const ACTIVE_GAME_KEY = 'pokerNight.activeGame.v1';
const SESSIONS_KEY = 'pokerNight.sessions.v1';
const PROFILE_KEY = 'pokerNight.profile.v1';
const DEBOUNCE_MS = 300;
let saveTimer = null;

function load() {
  try {
    const raw = localStorage.getItem(ACTIVE_GAME_KEY);
    if (!raw) return null;
    return migrate(JSON.parse(raw));
  } catch (e) {
    console.error('persistence.load failed', e);
    return null;
  }
}

function save(state) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveImmediate(state), DEBOUNCE_MS);
}

function saveImmediate(state) {
  clearTimeout(saveTimer);
  try {
    localStorage.setItem(ACTIVE_GAME_KEY, JSON.stringify(state));
  } catch (e) {
    console.error('persistence.saveImmediate failed', e);
  }
}

function clearActiveGame() {
  clearTimeout(saveTimer);
  localStorage.removeItem(ACTIVE_GAME_KEY);
}

function loadSessions() {
  try {
    return JSON.parse(localStorage.getItem(SESSIONS_KEY)) ?? [];
  } catch {
    return [];
  }
}

// Safe to call more than once for the same session.
function archiveSession(state) {
  const sessions = loadSessions();
  if (sessions.some((s) => s.sessionId === state.meta.sessionId)) return;
  sessions.push(buildSessionSummary(state));
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
}

// Who you are on this phone: { name, avatar, colorTag }.
function loadProfile() {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY));
  } catch {
    return null;
  }
}

function saveProfile(profile) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

function migrate(parsed) {
  if (!parsed?.table || parsed.table.street !== undefined) return parsed;
  // Games saved before streets and avatars existed.
  const inHand = parsed.players.some((p) => p.totalCommittedThisHand > 0);
  const streetsDone = parsed.actionHistory
    .filter((a) => a.type === 'END_BETTING_ROUND' && a.handNumber === parsed.table.handNumber).length;
  return {
    ...parsed,
    players: parsed.players.map((p, i) => ({ hasActed: false, lastAction: null, avatar: PN.defaultAvatar(i), ...p })),
    table: {
      ...parsed.table,
      ...PN.getBlindSeats(parsed.players, parsed.table.dealerButtonIndex),
      street: inHand ? PN.STREETS[Math.min(streetsDone, PN.STREETS.length - 1)] : null,
    },
  };
}

function buildSessionSummary(state) {
  return {
    sessionId: state.meta.sessionId,
    date: new Date(state.meta.createdAt).toISOString().slice(0, 10),
    mode: state.meta.mode,
    handsPlayed: state.table.handNumber,
    buyInAmount: state.settings.buyInAmount,
    players: state.players.map((p) => ({
      name: p.name,
      colorTag: p.colorTag,
      initialStack: p.initialStack,
      totalBuyIns: p.totalBuyIns,
      finalStack: p.stack,
      net: p.stack - p.totalBuyIns,
      finishPlace: p.finishPlace,
      eliminated: p.eliminated,
    })),
  };
}

PN.persistence = { load, save, saveImmediate, clearActiveGame, loadSessions, archiveSession, loadProfile, saveProfile };

})(window.PN = window.PN || {});
