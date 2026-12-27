// Initial state factory + shared constants.
// Plain script (no ES modules) so the app also works when index.html is
// opened directly via file:// — everything hangs off window.PN.
(function (PN) {

const SCHEMA_VERSION = 1;

const PLAYER_PALETTE = [
  '#e63946', // red
  '#f4a300', // gold/amber
  '#2a9d8f', // teal
  '#457b9d', // steel blue
  '#9b5de5', // violet
  '#f15bb5', // pink
  '#00bbf9', // sky
  '#80b918', // lime green
  '#ff7b00', // orange
  '#4361ee', // indigo
];

const DEFAULT_CHIP_DENOMINATIONS = [
  { value: 1, color: '#f1faee', label: 'White' },
  { value: 5, color: '#e63946', label: 'Red' },
  { value: 10, color: '#457b9d', label: 'Blue' },
  { value: 25, color: '#2a9d8f', label: 'Green' },
  { value: 100, color: '#1d1d1d', label: 'Black' },
  { value: 500, color: '#7b2cbf', label: 'Purple' },
];

let idCounter = 0;
function nextId(prefix) {
  idCounter += 1;
  return `${prefix}${Date.now().toString(36)}${idCounter}`;
}

function createInitialState() {
  return {
    meta: {
      schemaVersion: SCHEMA_VERSION,
      sessionId: nextId('session'),
      createdAt: Date.now(),
      mode: 'cash', // 'cash' | 'tournament'
      phase: 'setup', // 'setup' | 'playing' | 'summary'
    },
    settings: {
      appCards: false, // online only: the app deals the cards, see dealer.js
      buyInAmount: 20, // real-money value of the starting chip stack
      cash: { smallBlind: 1, bigBlind: 2 },
      tournament: {
        levelDurationMinutes: 15,
        blindSchedule: [
          { small: 25, big: 50, ante: 0 },
          { small: 50, big: 100, ante: 0 },
          { small: 75, big: 150, ante: 0 },
          { small: 100, big: 200, ante: 25 },
          { small: 150, big: 300, ante: 25 },
        ],
        currentLevelIndex: 0,
        levelTimer: { running: false, startedAt: null, accumulatedMs: 0 },
      },
      chipDenominations: DEFAULT_CHIP_DENOMINATIONS.map((d) => ({ ...d })),
    },
    players: [],
    table: {
      dealerButtonIndex: 0,
      currentPlayerIndex: 0,
      handNumber: 0,
      currentRoundHighestBet: 0,
      minRaiseIncrement: 0,
      bettingClosed: false,
      street: null, // null between hands, else preflop | flop | turn | river
      sbIndex: -1,
      bbIndex: -1,
    },
    pot: { main: 0, sidePots: [] },
    cards: null, // the hand's locked cards and open board when the app deals
    actionHistory: [],
    handHistoryLog: [],
  };
}

function createPlayer({ id, name, colorTag, startingStack, avatar }) {
  return {
    id: id || nextId('p'), // online, the id of the phone sitting there
    name,
    colorTag,
    avatar, // see avatars.js
    seatIndex: 0, // assigned when added
    stack: startingStack,
    status: 'active', // active | folded | all-in | out | sitting-out
    currentBet: 0,
    totalCommittedThisHand: 0,
    hasActed: false, // since the last bet/raise of this betting round
    lastAction: null, // { type, amount } within this betting round
    initialStack: startingStack, // never changes after creation; used for $ conversion ratio
    totalBuyIns: startingStack,
    totalCashOuts: 0,
    handStartStack: startingStack,
    eliminated: false,
    eliminatedAtHand: null,
    finishPlace: null,
    netHistory: [],
  };
}

PN.SCHEMA_VERSION = SCHEMA_VERSION;
PN.PLAYER_PALETTE = PLAYER_PALETTE;
PN.DEFAULT_CHIP_DENOMINATIONS = DEFAULT_CHIP_DENOMINATIONS;
PN.nextId = nextId;
PN.createInitialState = createInitialState;
PN.createPlayer = createPlayer;

})(window.PN = window.PN || {});
