// Playing cards: the deck, who beats whom, how a card looks, and the page
// that lists every poker hand. A card is two characters, like 'As' or 'Td'.
(function (PN) {
const { t } = PN;

const RANKS = '23456789TJQKA';
const SUITS = 'shdc';
const SUIT_SIGN = { s: '♠', h: '♥', d: '♦', c: '♣' };

// Weakest first, so the index is the strength.
const HAND_NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush', 'Royal flush'];

function shuffledDeck() {
  const deck = [...SUITS].flatMap((s) => [...RANKS].map((r) => r + s));
  for (let i = deck.length - 1; i > 0; i -= 1) {
    // Throwing away the uneven tail keeps every order equally likely.
    const limit = Math.floor(2 ** 32 / (i + 1)) * (i + 1);
    const box = new Uint32Array(1);
    do { crypto.getRandomValues(box); } while (box[0] >= limit);
    const j = box[0] % (i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// [strength, ...tie breakers], compared left to right.
function scoreFive(cards) {
  const ranks = cards.map((c) => RANKS.indexOf(c[0])).sort((a, b) => b - a);
  const counts = new Map();
  ranks.forEach((r) => counts.set(r, (counts.get(r) || 0) + 1));
  const groups = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const shape = groups.map((g) => g[1]).join('');
  const order = groups.map((g) => g[0]);
  const flush = cards.every((c) => c[1] === cards[0][1]);
  const wheel = ranks.join() === '12,3,2,1,0';
  const straight = shape === '11111' && (ranks[0] - ranks[4] === 4 || wheel);
  const top = wheel ? 3 : ranks[0];
  if (straight && flush) return [top === 12 ? 9 : 8, top];
  if (shape === '41') return [7, ...order];
  if (shape === '32') return [6, ...order];
  if (flush) return [5, ...order];
  if (straight) return [4, top];
  if (shape === '311') return [3, ...order];
  if (shape === '221') return [2, ...order];
  if (shape === '2111') return [1, ...order];
  return [0, ...order];
}

function compareScores(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if ((a[i] ?? -1) !== (b[i] ?? -1)) return (a[i] ?? -1) - (b[i] ?? -1);
  }
  return 0;
}

// Best five out of five to seven cards: { score, cards, name }.
function bestHand(cards) {
  let best = null;
  const choose = (from, picked) => {
    if (picked.length === 5) {
      const score = scoreFive(picked);
      if (!best || compareScores(score, best.score) > 0) best = { score, cards: picked, name: HAND_NAMES[score[0]] };
      return;
    }
    for (let i = from; i <= cards.length - (5 - picked.length); i += 1) choose(i + 1, [...picked, cards[i]]);
  };
  choose(0, []);
  return best;
}

// What your cards make so far, also before five cards are out.
function handName(cards) {
  if (cards.length >= 5) return bestHand(cards).name;
  return cards.length === 2 && cards[0][0] === cards[1][0] ? 'Pair' : 'High card';
}

// Who wins each pot. `hole` is { playerId: [card, card] }.
function decidePots(state, hole, board) {
  const unit = 1;
  const scores = Object.fromEntries(Object.entries(hole).map(([id, two]) => [id, bestHand([...two, ...board])]));
  let handOfWinner = null;
  const awards = PN.computeSidePots(state.players).map((pot) => {
    let winners = pot.eligiblePlayerIds;
    if (winners.length > 1) {
      const top = winners.map((id) => scores[id].score).sort(compareScores).pop();
      winners = winners.filter((id) => compareScores(scores[id].score, top) === 0);
      handOfWinner = handOfWinner || scores[winners[0]].name;
    }
    const amounts = PN.splitPotEvenly(pot.amount, winners, state.players, state.table.dealerButtonIndex, unit);
    return { potId: pot.id, winners: winners.map((id) => ({ playerId: id, amount: amounts[id] })) };
  });
  return { awards, handName: handOfWinner };
}

// ---- looks ----

function cardHtml(card, className = '') {
  if (!card) return `<span class="card card--back ${className}"></span>`;
  const rank = card[0] === 'T' ? '10' : card[0];
  return `<span class="card card--${card[1]} ${className}" role="img" aria-label="${rank}${SUIT_SIGN[card[1]]}"><b>${rank}</b><i>${SUIT_SIGN[card[1]]}</i></span>`;
}

const EXAMPLES = [
  ['Royal flush', 'Ah Kh Qh Jh Th', 5, 'Ten to ace, all the same suit'],
  ['Straight flush', '9s 8s 7s 6s 5s', 5, 'Five in a row, all the same suit'],
  ['Four of a kind', 'Qs Qh Qd Qc 4h', 4, 'All four of one rank'],
  ['Full house', 'Ks Kh Kd 7c 7d', 5, 'Three of a kind plus a pair'],
  ['Flush', 'Ad Jd 8d 5d 3d', 5, 'Five of the same suit, any order'],
  ['Straight', 'Tc 9h 8s 7d 6c', 5, 'Five in a row, any suits. The ace can be low.'],
  ['Three of a kind', '8s 8h 8d Kc 4s', 3, 'Three of one rank'],
  ['Two pair', 'Jh Js 5c 5d Ah', 4, 'Two different pairs'],
  ['Pair', 'As Ad 9c 6h 2s', 2, 'Two of one rank'],
  ['High card', 'Ac Qd 9s 6h 3c', 1, 'Nothing else? Your highest card plays.'],
];

// `mine`: the name of the hand you hold right now, to point it out.
function openHandsPage({ mine = null } = {}) {
  const sheet = PN.openSheet({ title: t('Poker hands'), subtitle: t('Best to worst'), className: 'sheet--hands' });
  sheet.body.innerHTML = `
    <ol class="hands">${EXAMPLES.map(([name, cards, used, text], i) => `
      <li class="hands__row ${name === mine ? 'is-mine' : ''}" style="--i:${i}">
        <div class="hands__text"><h3>${i + 1}. ${t(name)}${name === mine ? `<span class="status status--raise">${t('You have')}</span>` : ''}</h3><p>${t(text)}</p></div>
        <div class="hands__cards">${cards.split(' ').map((c, k) => cardHtml(c, k < used ? '' : 'is-idle')).join('')}</div>
      </li>`).join('')}
    </ol>
    <div class="hands__tips"><h3>${t('Good to know')}</h3>
      <p>${t('Best five cards out of seven win.')}</p>
      <p>${t('Same hand? The higher cards win. If all five are equal, the pot is split.')}</p>
      <p>${t('Suits are all worth the same.')}</p></div>`;
  sheet.body.querySelector('.is-mine')?.scrollIntoView({ block: 'center' });
}

// ---- your own two cards ----
// They lie face down. A tap turns them over for a few seconds, so nobody reads
// them over your shoulder. Shared by every screen that shows them.
const PEEK_MS = 5000;
let openHand = null; // the hand they are face up for
let peekTimer = null;
const watchers = new Set();

function setPeek(hand) {
  clearTimeout(peekTimer);
  openHand = hand;
  if (hand) peekTimer = setTimeout(() => setPeek(null), PEEK_MS);
  watchers.forEach((fn) => fn());
}
document.addEventListener('visibilitychange', () => { if (document.hidden && openHand) setPeek(null); });

const handKey = (state) => `${state.meta.sessionId}/${state.table.handNumber}`;
const peek = {
  // At a showdown everybody sees them anyway.
  isOpen: (state) => openHand === handKey(state) || Boolean(state.cards?.shown[PN.net.me]),
  toggle: (state) => { if (!state.cards?.shown[PN.net.me]) setPeek(openHand === handKey(state) ? null : handKey(state)); },
  // Returns how to stop listening.
  watch: (fn) => { watchers.add(fn); return () => watchers.delete(fn); },
};

// `cards`: your two cards, or null while they are being opened.
function holeHtml(state, cards) {
  const up = peek.isOpen(state);
  return `<button class="hole ${up ? 'is-up' : ''}" data-do="peek" aria-label="${t(up ? 'Hide your cards' : 'Show your cards')}">
    ${[0, 1].map((i) => cardHtml(cards && up ? cards[i] : null)).join('')}</button>`;
}

Object.assign(PN, { peek, holeHtml, shuffledDeck, bestHand, compareScores, handName, decidePots, cardHtml, openHandsPage });

})(window.PN = window.PN || {});
