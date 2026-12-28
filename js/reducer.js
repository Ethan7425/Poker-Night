(function (PN) {
const createPlayer = PN.createPlayer;
const createInitialState = PN.createInitialState;

// ---- pure selectors / helpers (exported for UI use too) ----

function getActiveBlinds(state) {
  if (state.meta.mode === 'tournament') {
    const level = state.settings.tournament.blindSchedule[
      state.settings.tournament.currentLevelIndex
    ] || state.settings.tournament.blindSchedule[state.settings.tournament.blindSchedule.length - 1];
    return level;
  }
  return { small: state.settings.cash.smallBlind, big: state.settings.cash.bigBlind, ante: 0 };
}

function getNextActivePlayerIndex(players, fromIndex) {
  const n = players.length;
  if (n === 0) return null;
  for (let i = 1; i <= n; i += 1) {
    const idx = (fromIndex + i) % n;
    if (players[idx].status === 'active') return idx;
  }
  return null;
}

function getNextDealerIndex(players, fromIndex) {
  const n = players.length;
  if (n === 0) return fromIndex;
  for (let i = 1; i <= n; i += 1) {
    const idx = (fromIndex + i) % n;
    if (isDealtIn(players[idx])) return idx;
  }
  return fromIndex;
}

const isDealtIn = (p) => p.status !== 'out' && p.status !== 'sitting-out';

// Who gets cards when the next hand starts.
function nextHandPlayers(state) {
  return state.players.filter((p) => p.status !== 'out' && !p.kicked && !p.skipNext && !p.away);
}

// Seats posting the blinds. Heads-up the dealer is the small blind.
function getBlindSeats(players, dealerButtonIndex) {
  const seats = players.map((p, idx) => ({ p, idx })).filter(({ p }) => isDealtIn(p));
  const dealerPos = seats.findIndex(({ idx }) => idx === dealerButtonIndex);
  if (seats.length < 2 || dealerPos === -1) return { sbIndex: -1, bbIndex: -1 };
  const sbPos = seats.length === 2 ? dealerPos : (dealerPos + 1) % seats.length;
  return { sbIndex: seats[sbPos].idx, bbIndex: seats[(sbPos + 1) % seats.length].idx };
}

// ---- betting round progress ----

const STREETS = ['preflop', 'flop', 'turn', 'river'];

function nextStreet(street) {
  return STREETS[STREETS.indexOf(street) + 1] || null;
}

function hasMatched(state, p) {
  return p.currentBet >= state.table.currentRoundHighestBet;
}

// True when nobody is left who could still bet against someone else.
function isBettingOver(state) {
  const active = state.players.filter((p) => p.status === 'active');
  const allIn = state.players.filter((p) => p.status === 'all-in');
  if (active.length + allIn.length <= 1) return true;
  return active.length === 0 || (active.length === 1 && hasMatched(state, active[0]));
}

function isRoundComplete(state) {
  return isBettingOver(state)
    || state.players.every((p) => p.status !== 'active' || (p.hasActed && hasMatched(state, p)));
}

function closeBetting(state) {
  return { ...state, table: { ...state.table, bettingClosed: true } };
}

// Moves to the next street. The small blind opens every street after the
// preflop round (or, if they folded / are all-in, the next active player to
// their left). Heads-up the dealer is the small blind, and by the rules the
// other player opens.
function advanceStreet(state) {
  const street = nextStreet(state.table.street);
  if (!street) return closeBetting(state);
  let next = updateAllPlayers(state, () => ({ currentBet: 0, hasActed: false, lastAction: null }));
  const firstToAct = getNextActivePlayerIndex(next.players, next.table.dealerButtonIndex);
  next = {
    ...next,
    table: {
      ...next.table,
      street,
      currentRoundHighestBet: 0,
      minRaiseIncrement: getActiveBlinds(state).big,
      currentPlayerIndex: firstToAct === null ? next.table.currentPlayerIndex : firstToAct,
      bettingClosed: false,
    },
  };
  next = logAction(next, 'END_BETTING_ROUND', {});
  return isBettingOver(next) ? closeBetting(next) : next;
}

// Records what a player just did. When the price went up, everyone else has
// to act again.
function markActed(state, playerId, type, priceBefore) {
  const reopened = state.table.currentRoundHighestBet > priceBefore;
  return {
    ...state,
    players: state.players.map((p) => {
      if (p.id !== playerId) return reopened ? { ...p, hasActed: false } : p;
      return { ...p, hasActed: true, lastAction: { type, amount: p.currentBet } };
    }),
  };
}

function getLevelElapsedMs(state) {
  const t = state.settings.tournament.levelTimer;
  if (!t.running) return t.accumulatedMs;
  return t.accumulatedMs + (Date.now() - t.startedAt);
}

function computePotSizedRaiseTo(state, playerId) {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return 0;
  const toCall = Math.max(0, state.table.currentRoundHighestBet - player.currentBet);
  const sumCurrentBets = state.players.reduce((s, p) => s + p.currentBet, 0);
  const potIfCalled = state.pot.main + sumCurrentBets + toCall;
  return player.currentBet + toCall + potIfCalled;
}

function computeMinRaiseTo(state) {
  return state.table.currentRoundHighestBet + state.table.minRaiseIncrement;
}

// Everything a bet needs to respect, as totals for this betting round. The
// minimum follows hold'em rules, rounded up to what the chips can pay.
function getBetLimits(state, player) {
  const denominations = state.settings.chipDenominations;
  const highest = state.table.currentRoundHighestBet;
  const isBet = highest === 0;
  const alreadyIn = player.currentBet;
  const maxTo = alreadyIn + player.stack;
  const rawMin = isBet ? Math.max(getActiveBlinds(state).big, 1) : computeMinRaiseTo(state);
  const minTo = Math.min(maxTo, PN.roundToChipUnit(rawMin, denominations, 'up'));
  const rawPot = computePotSizedRaiseTo(state, player.id);
  const potTo = Math.min(maxTo, Math.max(minTo, PN.roundToChipUnit(rawPot, denominations, 'nearest')));
  return { highest, isBet, alreadyIn, minTo, potTo, maxTo };
}

// ---- immutable update helpers ----

function updatePlayer(state, playerId, patch) {
  return {
    ...state,
    players: state.players.map((p) => (p.id === playerId
      ? { ...p, ...(typeof patch === 'function' ? patch(p) : patch) }
      : p)),
  };
}

function updateAllPlayers(state, fn) {
  return { ...state, players: state.players.map((p) => ({ ...p, ...fn(p) })) };
}

function logAction(state, type, payload) {
  const entry = {
    seq: state.actionHistory.length,
    type,
    payload,
    handNumber: state.table.handNumber,
    street: state.table.street,
    timestamp: Date.now(),
  };
  return { ...state, actionHistory: [...state.actionHistory, entry] };
}

// Folds for a player who isn't there. It may not be their turn, so play only
// moves on if it was. `why` goes in the log.
function foldAway(state, playerId, why = {}) {
  const { street, bettingClosed, currentPlayerIndex } = state.table;
  const idx = state.players.findIndex((p) => p.id === playerId);
  if (!street || bettingClosed || state.players[idx]?.status !== 'active') return state;
  const next = logAction(updatePlayer(state, playerId, { status: 'folded' }), 'FOLD', { playerId, byHost: true, ...why });
  if (isBettingOver(next)) return closeBetting(next);
  if (isRoundComplete(next)) return advanceStreet(next);
  return idx === currentPlayerIndex ? reducer(next, { type: 'PASS_TURN' }) : next;
}

// ---- blind posting (used internally by START_HAND) ----

function postBlind(state, playerId, amount) {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return state;
  const posted = Math.min(amount, player.stack);
  return updatePlayer(state, playerId, (p) => ({
    stack: p.stack - posted,
    currentBet: p.currentBet + posted,
    totalCommittedThisHand: p.totalCommittedThisHand + posted,
    status: p.stack - posted <= 0 ? 'all-in' : p.status,
  }));
}

// Posts blinds and returns { state, bbIndex } where bbIndex is the actual
// players-array index of the big blind — the caller uses it to find who
// acts first preflop (next active player after the BB).
//
// Heads-up (exactly 2 active seats) is a special case in real hold'em: the
// dealer/button IS the small blind (acts first preflop, last on every
// postflop street), and the other player is the big blind. With 3+ players
// the dealer posts nothing and SB/BB are the next two seats to their left.
function applyPostBlinds(state) {
  const blinds = getActiveBlinds(state);
  const seats = state.players
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => isDealtIn(p));
  if (seats.length < 2) return { state, bbIndex: state.table.currentPlayerIndex };

  const { sbIndex, bbIndex } = getBlindSeats(state.players, state.table.dealerButtonIndex);
  const sbPlayer = state.players[sbIndex];
  const bbPlayer = state.players[bbIndex];

  let next = state;
  if (blinds.ante > 0) {
    seats.forEach(({ p }) => {
      next = postBlind(next, p.id, Math.min(blinds.ante, p.stack));
    });
  }
  next = postBlind(next, sbPlayer.id, blinds.small);
  next = postBlind(next, bbPlayer.id, blinds.big);

  next = updatePlayer(next, sbPlayer.id, (p) => ({ lastAction: { type: 'SB', amount: p.currentBet } }));
  next = updatePlayer(next, bbPlayer.id, (p) => ({ lastAction: { type: 'BB', amount: p.currentBet } }));

  const bbAfter = next.players.find((p) => p.id === bbPlayer.id);
  next = {
    ...next,
    table: {
      ...next.table,
      currentRoundHighestBet: bbAfter.currentBet,
      minRaiseIncrement: blinds.big,
      sbIndex,
      bbIndex,
    },
  };
  return { state: next, bbIndex };
}

// Between hands, players the host kicked leave the table. In a tournament
// they finish right behind everyone still playing.
function seatKicked(state) {
  const leaving = state.players.filter((p) => p.kicked && p.status !== 'out');
  let place = state.players.filter((p) => p.status !== 'out').length;
  const places = new Map(leaving.sort((a, b) => a.stack - b.stack).map((p) => { place -= 1; return [p.id, place + 1]; }));
  return updateAllPlayers(state, (p) => (!places.has(p.id) ? {} : {
    status: 'out',
    ...(state.meta.mode === 'tournament' ? { eliminated: true, eliminatedAtHand: state.table.handNumber, finishPlace: places.get(p.id) } : {}),
  }));
}

// ---- reducer ----

function reducer(state, action) {
  switch (action.type) {
    case 'ADD_PLAYER': {
      const player = {
        ...createPlayer(action.payload),
        seatIndex: state.players.length,
        // Someone who sits down mid-hand waits for the next deal.
        ...(state.table.street ? { status: 'sitting-out' } : {}),
      };
      return { ...state, players: [...state.players, player] };
    }

    case 'REMOVE_PLAYER': {
      return updatePlayer(state, action.payload.playerId, { status: 'out' });
    }

    // Out of the game until the host lets them back in. Chips they already
    // put in this hand stay in the pot; if they are all-in they still play it.
    case 'KICK': {
      const { playerId } = action.payload;
      const player = state.players.find((p) => p.id === playerId);
      if (!player || player.kicked) return state;
      let next = foldAway(updatePlayer(state, playerId, { kicked: true }), playerId);
      if (!next.table.street) next = seatKicked(next);
      return logAction(next, 'KICK', { playerId });
    }

    // During a hand: folds for them. Between hands: leaves them out of the next.
    case 'SKIP_HAND': {
      const { playerId } = action.payload;
      if (!state.table.street) return updatePlayer(state, playerId, { skipNext: true });
      const next = foldAway(state, playerId);
      return next === state ? state : updatePlayer(next, playerId, { skipped: true });
    }

    // A break: no cards and no blinds until they say they are back.
    case 'SIT_OUT': {
      const { playerId } = action.payload;
      const player = state.players.find((p) => p.id === playerId);
      if (!player || player.away || player.kicked || player.status === 'out') return state;
      const next = foldAway(updatePlayer(state, playerId, { away: true }), playerId, { away: true });
      return logAction(next, 'SIT_OUT', { playerId, byHost: true });
    }

    case 'COME_BACK': {
      const { playerId } = action.payload;
      if (!state.players.find((p) => p.id === playerId)?.away) return state;
      return logAction(updatePlayer(state, playerId, { away: false }), 'COME_BACK', { playerId, byHost: true });
    }

    case 'LET_BACK': {
      const { playerId } = action.payload;
      return updatePlayer(state, playerId, (p) => ({
        kicked: false,
        skipNext: false,
        away: false,
        ...(p.kicked && p.status === 'out' && p.stack > 0
          ? { status: state.table.street ? 'sitting-out' : 'active', eliminated: false, eliminatedAtHand: null, finishPlace: null } : {}),
      }));
    }

    case 'START_HAND': {
      if (nextHandPlayers(state).length < 2) return state;
      let next = updateAllPlayers(state, (p) => (p.status === 'out' ? {} : {
        status: p.skipNext || p.away || p.kicked ? 'sitting-out' : 'active',
        skipNext: false,
        skipped: Boolean(p.skipNext), // sits this one out, for the status
        currentBet: 0,
        totalCommittedThisHand: 0,
        handStartStack: p.stack,
        hasActed: false,
        lastAction: null,
      }));

      const handNumber = state.table.handNumber + 1;
      const lastDealer = state.table.dealerButtonIndex;
      let dealerButtonIndex = getNextDealerIndex(next.players, lastDealer);
      if (handNumber === 1) dealerButtonIndex = next.players.findIndex(isDealtIn);
      // A cancelled hand is dealt again by the same dealer.
      else if (state.table.voided && isDealtIn(next.players[lastDealer])) dealerButtonIndex = lastDealer;

      next = {
        ...next,
        meta: { ...next.meta, phase: 'playing', startedAt: next.meta.startedAt || Date.now() },
        table: {
          ...next.table,
          handNumber,
          dealerButtonIndex: dealerButtonIndex === -1 ? 0 : dealerButtonIndex,
          bettingClosed: false,
          street: STREETS[0],
          voided: false,
        },
        cards: action.payload.cards ? { ...action.payload.cards, board: [], shown: {} } : null,
        pot: { main: 0, sidePots: [] },
        actionHistory: [], // only the current hand is ever shown
      };

      const postBlinds = applyPostBlinds(next);
      next = postBlinds.state;
      const bbIndex = postBlinds.bbIndex;
      const firstToAct = getNextActivePlayerIndex(next.players, bbIndex);
      next = {
        ...next,
        table: {
          ...next.table,
          currentPlayerIndex: firstToAct === null ? bbIndex : firstToAct,
        },
      };

      next = logAction(next, 'START_HAND', {});
      return isBettingOver(next) ? closeBetting(next) : next;
    }

    // Cards dealt by the app (see dealer.js).
    case 'DEAL_BOARD':
      return { ...state, cards: { ...state.cards, board: action.payload.board } };

    case 'SHOW_CARDS':
      return { ...state, cards: { ...state.cards, shown: action.payload.shown } };

    // Calls the hand off: everyone gets back what they put in.
    case 'VOID_HAND': {
      const next = updateAllPlayers(state, (p) => ({
        stack: p.stack + p.totalCommittedThisHand,
        status: p.status === 'out' ? 'out' : 'active',
        currentBet: 0,
        totalCommittedThisHand: 0,
        hasActed: false,
        lastAction: null,
      }));
      return {
        ...seatKicked(next),
        actionHistory: [],
        cards: null,
        table: { ...next.table, street: null, bettingClosed: false, currentRoundHighestBet: 0, minRaiseIncrement: 0, handNumber: next.table.handNumber - 1, voided: true },
      };
    }

    case 'CHECK': {
      const { playerId } = action.payload;
      const next = markActed(state, playerId, 'CHECK', state.table.currentRoundHighestBet);
      return logAction(next, 'CHECK', action.payload);
    }

    case 'CALL': {
      const { playerId } = action.payload;
      const player = state.players.find((p) => p.id === playerId);
      if (!player) return state;
      const toCall = state.table.currentRoundHighestBet - player.currentBet;

      const amountMoved = Math.max(0, Math.min(toCall, player.stack));
      let next = updatePlayer(state, playerId, (p) => ({
        stack: p.stack - amountMoved,
        currentBet: p.currentBet + amountMoved,
        totalCommittedThisHand: p.totalCommittedThisHand + amountMoved,
        status: p.stack - amountMoved <= 0 ? 'all-in' : p.status,
      }));
      next = markActed(next, playerId, 'CALL', state.table.currentRoundHighestBet);
      return logAction(next, 'CALL', { ...action.payload, amountMoved, amount: player.currentBet + amountMoved });
    }

    case 'BET': {
      const { playerId, amount } = action.payload;
      const player = state.players.find((p) => p.id === playerId);
      if (!player) return state;
      const delta = Math.min(amount - player.currentBet, player.stack);
      const newCurrentBet = player.currentBet + delta;
      let next = updatePlayer(state, playerId, (p) => ({
        stack: p.stack - delta,
        currentBet: newCurrentBet,
        totalCommittedThisHand: p.totalCommittedThisHand + delta,
        status: p.stack - delta <= 0 ? 'all-in' : p.status,
      }));
      next = {
        ...next,
        table: { ...next.table, currentRoundHighestBet: newCurrentBet, minRaiseIncrement: newCurrentBet },
      };
      next = markActed(next, playerId, 'BET', state.table.currentRoundHighestBet);
      return logAction(next, 'BET', { ...action.payload, delta });
    }

    case 'RAISE':
    case 'ALL_IN': {
      const { playerId } = action.payload;
      const player = state.players.find((p) => p.id === playerId);
      if (!player) return state;

      const amount = action.type === 'ALL_IN'
        ? player.currentBet + player.stack
        : Math.min(action.payload.amount, player.currentBet + player.stack);

      const delta = amount - player.currentBet;
      let next = updatePlayer(state, playerId, (p) => ({
        stack: p.stack - delta,
        currentBet: amount,
        totalCommittedThisHand: p.totalCommittedThisHand + delta,
        status: p.stack - delta <= 0 ? 'all-in' : p.status,
      }));

      if (amount > state.table.currentRoundHighestBet) {
        const raiseSize = amount - state.table.currentRoundHighestBet;
        next = {
          ...next,
          table: {
            ...next.table,
            currentRoundHighestBet: amount,
            minRaiseIncrement: raiseSize >= state.table.minRaiseIncrement
              ? raiseSize
              : state.table.minRaiseIncrement,
          },
        };
      }
      next = markActed(next, playerId, action.type, state.table.currentRoundHighestBet);
      return logAction(next, action.type, { ...action.payload, amount, delta });
    }

    case 'FOLD': {
      const { playerId } = action.payload;
      const next = markActed(
        updatePlayer(state, playerId, { status: 'folded' }), playerId, 'FOLD', state.table.currentRoundHighestBet,
      );
      return logAction(next, 'FOLD', action.payload);
    }

    // A player's action plus passing the phone, as a single undo step.
    case 'TAKE_TURN': {
      return reducer(reducer(state, action.payload), { type: 'PASS_TURN' });
    }

    case 'PASS_TURN': {
      if (isBettingOver(state)) return closeBetting(state);
      if (isRoundComplete(state)) return advanceStreet(state);
      const nextIdx = getNextActivePlayerIndex(state.players, state.table.currentPlayerIndex);
      return {
        ...state,
        table: {
          ...state.table,
          currentPlayerIndex: nextIdx === null ? state.table.currentPlayerIndex : nextIdx,
          bettingClosed: nextIdx === null,
        },
      };
    }

    case 'END_BETTING_ROUND': {
      return advanceStreet(state);
    }

    case 'REBUY': {
      const { playerId, amount } = action.payload;
      const next = updatePlayer(state, playerId, (p) => ({
        stack: p.stack + amount,
        totalBuyIns: p.totalBuyIns + amount,
        // Buying back in mid-hand means sitting out until the next deal.
        status: p.status === 'out' ? (state.table.street ? 'sitting-out' : 'active') : p.status,
      }));
      return logAction(next, 'REBUY', action.payload);
    }

    case 'AWARD_POT': {
      const { awards } = action.payload;
      let next = state;
      const winnerAmounts = {};
      awards.forEach(({ winners }) => {
        winners.forEach(({ playerId, amount }) => {
          winnerAmounts[playerId] = (winnerAmounts[playerId] || 0) + amount;
          next = updatePlayer(next, playerId, (p) => ({ stack: p.stack + amount }));
        });
      });

      const potTotal = awards.reduce(
        (sum, a) => sum + a.winners.reduce((s, w) => s + w.amount, 0),
        0,
      );
      const stacksAfter = Object.fromEntries(next.players.map((p) => [p.id, p.stack]));

      next = {
        ...next,
        handHistoryLog: [
          ...next.handHistoryLog,
          {
            handNumber: next.table.handNumber,
            timestamp: Date.now(),
            potTotal,
            handName: action.payload.handName || null,
            winners: awards.flatMap((a) => a.winners.map((w) => ({ ...w, potId: a.potId }))),
            stacksAfter,
            folded: next.players.filter((p) => p.status === 'folded').map((p) => p.id),
            // Only what everyone saw: cards nobody showed stay secret.
            ...(state.cards ? { board: state.cards.board, shown: state.cards.shown || {} } : {}),
          },
        ],
      };

      next = updateAllPlayers(next, (p) => ({
        netHistory: [
          ...p.netHistory,
          { handNumber: next.table.handNumber, net: p.stack - p.handStartStack, stackAfter: p.stack },
        ],
        lastNet: ['out', 'sitting-out'].includes(p.status) ? 0 : p.stack - p.handStartStack, // what this hand brought them
        status: p.status === 'out' ? 'out' : 'active',
        currentBet: 0,
        totalCommittedThisHand: 0,
        hasActed: false,
        lastAction: null,
      }));

      // auto-elimination (tournament mode)
      if (next.meta.mode === 'tournament') {
        const stillIn = next.players.filter((p) => p.status !== 'out' && !p.eliminated);
        let remaining = stillIn.length;
        next = {
          ...next,
          players: next.players.map((p) => {
            if (p.stack === 0 && p.status !== 'out' && !p.eliminated) {
              const finishPlace = remaining;
              remaining -= 1;
              return {
                ...p,
                status: 'out',
                eliminated: true,
                eliminatedAtHand: next.table.handNumber,
                finishPlace,
              };
            }
            return p;
          }),
        };
      } else {
        next = {
          ...next,
          players: next.players.map((p) => (p.stack === 0 && p.status !== 'out'
            ? { ...p, status: 'out' }
            : p)),
        };
      }

      next = seatKicked(next);
      next = {
        ...next,
        pot: { main: 0, sidePots: [] },
        table: { ...next.table, currentRoundHighestBet: 0, minRaiseIncrement: 0, bettingClosed: false },
      };
      next = logAction(next, 'AWARD_POT', action.payload);
      // No street = between hands.
      return { ...next, table: { ...next.table, street: null } };
    }

    case 'ADVANCE_BLIND_LEVEL': {
      const schedule = state.settings.tournament.blindSchedule;
      const nextIndex = Math.min(
        state.settings.tournament.currentLevelIndex + 1,
        schedule.length - 1,
      );
      const wasRunning = state.settings.tournament.levelTimer.running;
      return {
        ...state,
        settings: {
          ...state.settings,
          tournament: {
            ...state.settings.tournament,
            currentLevelIndex: nextIndex,
            levelTimer: { running: wasRunning, startedAt: wasRunning ? Date.now() : null, accumulatedMs: 0 },
          },
        },
      };
    }

    case 'PAUSE_LEVEL_TIMER': {
      const t = state.settings.tournament.levelTimer;
      if (!t.running) return state;
      return {
        ...state,
        settings: {
          ...state.settings,
          tournament: {
            ...state.settings.tournament,
            levelTimer: { running: false, startedAt: null, accumulatedMs: t.accumulatedMs + (Date.now() - t.startedAt) },
          },
        },
      };
    }

    case 'RESUME_LEVEL_TIMER': {
      const t = state.settings.tournament.levelTimer;
      if (t.running) return state;
      return {
        ...state,
        settings: {
          ...state.settings,
          tournament: {
            ...state.settings.tournament,
            levelTimer: { ...t, running: true, startedAt: Date.now() },
          },
        },
      };
    }

    case 'CONFIGURE_SETTINGS': {
      const { mode, buyInAmount, cash, tournament, chipDenominations, appCards } = action.payload;
      return {
        ...state,
        meta: { ...state.meta, mode: mode ?? state.meta.mode },
        settings: {
          ...state.settings,
          buyInAmount: buyInAmount ?? state.settings.buyInAmount,
          cash: cash ? { ...state.settings.cash, ...cash } : state.settings.cash,
          tournament: tournament ? { ...state.settings.tournament, ...tournament } : state.settings.tournament,
          chipDenominations: chipDenominations ?? state.settings.chipDenominations,
          appCards: appCards ?? state.settings.appCards ?? false,
        },
      };
    }

    case 'END_SESSION': {
      // Stopping mid-hand gives everyone back what they put in the pot.
      const next = updateAllPlayers(state, (p) => ({
        stack: p.stack + p.totalCommittedThisHand,
        currentBet: 0,
        totalCommittedThisHand: 0,
      }));
      return { ...next, meta: { ...next.meta, phase: 'summary' } };
    }

    case 'RESET_GAME': {
      return createInitialState();
    }

    default:
      return state;
  }
}

PN.STREETS = STREETS;
PN.nextStreet = nextStreet;
PN.getBlindSeats = getBlindSeats;
PN.getActiveBlinds = getActiveBlinds;
PN.getNextActivePlayerIndex = getNextActivePlayerIndex;
PN.nextHandPlayers = nextHandPlayers;
PN.getNextDealerIndex = getNextDealerIndex;
PN.getLevelElapsedMs = getLevelElapsedMs;
PN.computePotSizedRaiseTo = computePotSizedRaiseTo;
PN.computeMinRaiseTo = computeMinRaiseTo;
PN.getBetLimits = getBetLimits;
PN.reducer = reducer;

})(window.PN = window.PN || {});
