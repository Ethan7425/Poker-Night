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
    if (players[idx].status !== 'out') return idx;
  }
  return fromIndex;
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
    timestamp: Date.now(),
  };
  return { ...state, actionHistory: [...state.actionHistory, entry] };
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
    .filter(({ p }) => p.status !== 'out');
  if (seats.length < 2) return { state, bbIndex: state.table.currentPlayerIndex };

  const dealerSeatPos = seats.findIndex(({ idx }) => idx === state.table.dealerButtonIndex);
  const headsUp = seats.length === 2;
  const sbPos = headsUp ? dealerSeatPos : (dealerSeatPos + 1) % seats.length;
  const bbPos = (dealerSeatPos + (headsUp ? 1 : 2)) % seats.length;
  const sbPlayer = seats[sbPos].p;
  const bbPlayer = seats[bbPos].p;

  let next = state;
  if (blinds.ante > 0) {
    seats.forEach(({ p }) => {
      next = postBlind(next, p.id, Math.min(blinds.ante, p.stack));
    });
  }
  next = postBlind(next, sbPlayer.id, blinds.small);
  next = postBlind(next, bbPlayer.id, blinds.big);

  const bbAfter = next.players.find((p) => p.id === bbPlayer.id);
  next = {
    ...next,
    table: {
      ...next.table,
      currentRoundHighestBet: bbAfter.currentBet,
      minRaiseIncrement: blinds.big,
    },
  };
  return { state: next, bbIndex: seats[bbPos].idx };
}

// ---- reducer ----

function reducer(state, action) {
  switch (action.type) {
    case 'ADD_PLAYER': {
      const { name, colorTag, startingStack } = action.payload;
      const player = { ...createPlayer({ name, colorTag, startingStack }), seatIndex: state.players.length };
      return { ...state, players: [...state.players, player] };
    }

    case 'REMOVE_PLAYER': {
      return updatePlayer(state, action.payload.playerId, { status: 'out' });
    }

    case 'START_HAND': {
      let next = updateAllPlayers(state, (p) => (p.status === 'out' ? {} : {
        status: 'active',
        currentBet: 0,
        totalCommittedThisHand: 0,
        handStartStack: p.stack,
      }));

      const handNumber = state.table.handNumber + 1;
      const dealerButtonIndex = handNumber === 1
        ? next.players.findIndex((p) => p.status !== 'out')
        : getNextDealerIndex(next.players, state.table.dealerButtonIndex);

      next = {
        ...next,
        meta: { ...next.meta, phase: 'playing' },
        table: {
          ...next.table,
          handNumber,
          dealerButtonIndex: dealerButtonIndex === -1 ? 0 : dealerButtonIndex,
          bettingClosed: false,
        },
        pot: { main: 0, sidePots: [] },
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

      return logAction(next, 'START_HAND', {});
    }

    case 'CHECK': {
      return logAction(state, 'CHECK', action.payload);
    }

    case 'CALL': {
      const { playerId } = action.payload;
      const player = state.players.find((p) => p.id === playerId);
      if (!player) return state;
      const toCall = state.table.currentRoundHighestBet - player.currentBet;
      if (toCall <= 0) return logAction(state, 'CALL', action.payload);

      const amountMoved = Math.min(toCall, player.stack);
      const next = updatePlayer(state, playerId, (p) => ({
        stack: p.stack - amountMoved,
        currentBet: p.currentBet + amountMoved,
        totalCommittedThisHand: p.totalCommittedThisHand + amountMoved,
        status: p.stack - amountMoved <= 0 ? 'all-in' : p.status,
      }));
      return logAction(next, 'CALL', { ...action.payload, amountMoved });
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
      return logAction(next, action.type, { ...action.payload, amount, delta });
    }

    case 'FOLD': {
      return logAction(updatePlayer(state, action.payload.playerId, { status: 'folded' }), 'FOLD', action.payload);
    }

    case 'PASS_TURN': {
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
      const blinds = getActiveBlinds(state);
      let next = updateAllPlayers(state, () => ({ currentBet: 0 }));
      const firstToAct = getNextActivePlayerIndex(next.players, next.table.dealerButtonIndex);
      next = {
        ...next,
        table: {
          ...next.table,
          currentRoundHighestBet: 0,
          minRaiseIncrement: blinds.big,
          currentPlayerIndex: firstToAct === null ? next.table.currentPlayerIndex : firstToAct,
          bettingClosed: false,
        },
      };
      return logAction(next, 'END_BETTING_ROUND', {});
    }

    case 'REBUY': {
      const { playerId, amount } = action.payload;
      const next = updatePlayer(state, playerId, (p) => ({
        stack: p.stack + amount,
        totalBuyIns: p.totalBuyIns + amount,
        status: p.status === 'out' ? 'active' : p.status,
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
            winners: awards.flatMap((a) => a.winners.map((w) => ({ ...w, potId: a.potId }))),
            stacksAfter,
          },
        ],
      };

      next = updateAllPlayers(next, (p) => ({
        netHistory: [
          ...p.netHistory,
          { handNumber: next.table.handNumber, net: p.stack - p.handStartStack, stackAfter: p.stack },
        ],
        currentBet: 0,
        totalCommittedThisHand: 0,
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

      next = {
        ...next,
        pot: { main: 0, sidePots: [] },
        table: { ...next.table, currentRoundHighestBet: 0, minRaiseIncrement: 0, bettingClosed: false },
      };
      return logAction(next, 'AWARD_POT', action.payload);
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
      const { mode, buyInAmount, cash, tournament, chipDenominations } = action.payload;
      return {
        ...state,
        meta: { ...state.meta, mode: mode ?? state.meta.mode },
        settings: {
          ...state.settings,
          buyInAmount: buyInAmount ?? state.settings.buyInAmount,
          cash: cash ? { ...state.settings.cash, ...cash } : state.settings.cash,
          tournament: tournament ? { ...state.settings.tournament, ...tournament } : state.settings.tournament,
          chipDenominations: chipDenominations ?? state.settings.chipDenominations,
        },
      };
    }

    case 'RESET_GAME': {
      return createInitialState();
    }

    default:
      return state;
  }
}

PN.getActiveBlinds = getActiveBlinds;
PN.getNextActivePlayerIndex = getNextActivePlayerIndex;
PN.getNextDealerIndex = getNextDealerIndex;
PN.getLevelElapsedMs = getLevelElapsedMs;
PN.computePotSizedRaiseTo = computePotSizedRaiseTo;
PN.computeMinRaiseTo = computeMinRaiseTo;
PN.reducer = reducer;

})(window.PN = window.PN || {});
