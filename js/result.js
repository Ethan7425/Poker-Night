// The end of a hand: who won, how much, with what, and everybody's cards next
// to each other. At an online table it takes the place of the felt from the
// moment the cards are shown until the next deal.
(function (PN) {
const { t, escapeHtml, formatMoney, avatarHtml, icon, setHtml } = PN;

const lastAward = (state) => [...state.actionHistory].reverse().find((a) => a.type === 'AWARD_POT');

// [{ id, amount, name }]. Somebody who only got back chips nobody called
// didn't win anything.
function lastWinners(state) {
  const sums = new Map();
  lastAward(state)?.payload.awards.forEach((a) => a.winners.forEach((w) => sums.set(w.playerId, (sums.get(w.playerId) || 0) + w.amount)));
  const all = [...sums].map(([id, amount]) => {
    const p = state.players.find((x) => x.id === id);
    return { id, amount, name: p?.name || '?', net: p?.lastNet };
  });
  const gained = all.filter((w) => w.net > 0);
  return gained.length ? gained : all;
}

const shownCards = (state) => state.cards?.shown || {};
const hasResult = (state) => (state.table.street ? Object.keys(shownCards(state)).length > 0 : Boolean(lastAward(state)));

// Seconds the dealer still has to wait, so everyone can see who won. Counted
// from when this phone first saw the result: clocks of phones differ.
const LOOK_MS = 5000;
let seen = { hand: null, at: 0 };
function dealWait(state) {
  if (state.table.street || !lastAward(state)) return 0;
  const hand = `${state.meta.sessionId}/${state.table.handNumber}`;
  if (seen.hand !== hand) seen = { hand, at: Date.now() };
  return Math.max(0, Math.ceil((seen.at + LOOK_MS - Date.now()) / 1000));
}

function heroHtml(state, me, drum) {
  if (state.table.street) {
    const pot = state.players.reduce((s, p) => s + p.totalCommittedThisHand, 0);
    return `<div class="result__seal"><i></i><i></i>${icon('cards')}</div>
      <div class="result__text"><h2>${drum ? t('And the winner is…') : t('Showdown')}</h2><div class="result__sum">${formatMoney(pot)}</div></div>`;
  }
  const winners = lastWinners(state);
  const faces = winners.slice(0, 3).map((w) => state.players.find((p) => p.id === w.id)).filter(Boolean);
  const title = winners.length > 1 ? t('Split pot') : winners[0].id === me ? t('You win') : t('{name} wins', { name: escapeHtml(winners[0].name) });
  const { handName } = lastAward(state).payload;
  return `<div class="result__seal is-won ${faces.length > 1 ? 'is-shared' : ''}"><i></i><i></i>${faces.map((p) => avatarHtml(p, { mood: 'joy', live: true })).join('')}</div>
    <div class="result__text"><h2>${title}</h2>
      <div class="result__sum">${formatMoney(winners.reduce((s, w) => s + w.amount, 0))}</div>
      ${handName ? `<span class="result__ribbon">${t(handName)}</span>` : ''}</div>`;
}

function boardHtml(state, before) {
  const { board } = state.cards;
  const best = bestOfWinner(state);
  return Array.from({ length: 5 }, (_, i) => (board[i]
    ? PN.cardHtml(board[i], `${i >= before ? 'is-dealt' : ''} ${best ? (best.includes(board[i]) ? 'is-best' : 'is-idle') : ''}`).replace('class="', `style="--i:${Math.max(0, i - before)}" class="`)
    : '<span class="card card--slot"></span>')).join('');
}

function bestOfWinner(state) {
  if (state.table.street || state.cards.board.length < 5) return null;
  const two = shownCards(state)[lastWinners(state)[0]?.id];
  return two ? PN.bestHand([...two, ...state.cards.board]).cards : null;
}

// One line per player: with their cards at a showdown, else what they won or lost.
function handsHtml(state, me) {
  const shown = shownCards(state);
  const over = !state.table.street;
  const winners = over ? lastWinners(state).map((w) => w.id) : [];
  const showdown = Object.keys(shown).length > 0;
  const best = showdown ? bestOfWinner(state) : null;
  // With the whole board out, naming the hands would give the winner away.
  const secret = !over && state.cards?.board.length === 5;
  const list = state.players.filter((p) => (showdown ? shown[p.id] : p.lastNet))
    .sort((a, b) => winners.includes(b.id) - winners.includes(a.id));
  return list.map((p, i) => {
    const won = winners.includes(p.id);
    const net = over ? `<span class="hand__net ${p.lastNet > 0 ? 'is-up' : p.lastNet < 0 ? 'is-down' : ''}">${p.lastNet > 0 ? '+' : ''}${formatMoney(p.lastNet || 0)}</span>` : '';
    return `<li class="hand ${won ? 'is-won' : over ? 'is-lost' : ''}" style="--i:${i};--c:${p.colorTag}">
      ${avatarHtml(p, { mood: won ? 'joy' : null })}
      <div class="hand__who"><b>${p.id === me ? t('You') : escapeHtml(p.name)}</b><small>${showdown ? `<span>${secret ? '· · ·' : t(PN.handName([...shown[p.id], ...state.cards.board]))}</span>` : ''}${net}</small></div>
      ${showdown ? `<div class="hand__cards">${shown[p.id].map((c) => PN.cardHtml(c, won && best ? (best.includes(c) ? 'is-best' : 'is-idle') : '')).join('')}</div>` : ''}
    </li>`;
  }).join('');
}

// Fills `host`; draw(state, me) again whenever the state changes.
function createResult(host, { onHide = null } = {}) {
  host.classList.add('result');
  host.innerHTML = `<div class="result__rays"></div><div class="result__flash"></div>
    ${onHide ? `<button class="icon-btn result__hide" aria-label="${t('See the table')}">${icon('close')}</button>` : ''}
    <div class="result__hero"></div><div class="board result__board"></div><ul class="result__hands scroll-y"></ul>`;
  const [hero, board, hands] = ['.result__hero', '.result__board', '.result__hands'].map((s) => host.querySelector(s));
  host.querySelector('.result__hide')?.addEventListener('click', onHide);
  let drawn = null; // { hand, board }: cards that already lie there
  let stage = null; // { hand, name: 'reveal' | 'drum' | 'done' } of the showdown
  let timers = [];
  let last = null; // what draw() got last

  const later = (fn, ms) => timers.push(setTimeout(() => { if (host.isConnected) fn(); }, ms));
  function setStage(hand, name) {
    stage = { hand, name };
    timers.forEach(clearTimeout);
    timers = [];
    host.classList.toggle('is-revealing', name === 'reveal' && !PN.calm());
    host.classList.toggle('is-drum', name === 'drum');
    hands.querySelectorAll('.is-lit').forEach((x) => x.classList.remove('is-lit'));
  }

  // A light that jumps from hand to hand, slower and slower.
  function drumRoll(at = 0, ms = 90) {
    const rows = [...hands.children];
    if (!rows.length || PN.calm()) return;
    rows.forEach((row, i) => row.classList.toggle('is-lit', i === at % rows.length));
    PN.playChipTick();
    PN.vibrate(15);
    if (ms < 420) later(() => drumRoll(at + 1, ms * 1.17), ms);
  }

  // Follows the hand: cards turn, drum roll, winner. The dealer's phone sets
  // the pace (dealer.js), this only fills the time.
  function play(state) {
    const hand = `${state.meta.sessionId}/${state.table.handNumber}`;
    const count = Object.keys(shownCards(state)).length;
    if (!state.table.street) {
      if (stage?.hand === hand && stage.name !== 'done') {
        boom(state);
        PN.playAwardChime();
      }
      setStage(hand, 'done');
      return;
    }
    if (stage?.hand !== hand || stage.name === 'done') {
      setStage(hand, 'reveal');
      later(() => { stage.name = 'open'; host.classList.remove('is-revealing'); play(last.state); }, PN.dealer.revealMs(count));
    }
    if (stage.name === 'open' && state.cards.board.length === 5) {
      setStage(hand, 'drum');
      setHtml(hero, heroHtml(state, last.me, true));
      later(() => drumRoll(), 200);
    }
  }

  function boom(state) {
    if (!PN.calm()) {
      host.classList.remove('is-boom');
      void host.offsetWidth; // restarts the animation
      host.classList.add('is-boom');
      setTimeout(() => host.classList.remove('is-boom'), 1100);
    }
    const colors = lastWinners(state).map((w) => state.players.find((p) => p.id === w.id)?.colorTag).filter(Boolean);
    PN.burstConfetti(host, [...colors, '#e6bd55', '#f6f0e1']);
    PN.vibrate([90, 40, 40]);
  }

  // The biggest cards with which every hand still fits. Widths of a card on the
  // board, in the winner's hand and in the others'.
  const SIZES = [[52, 60, 50], [48, 56, 46], [46, 52, 42], [42, 48, 38], [38, 44, 34], [34, 40, 31], [30, 36, 28], [27, 32, 25], [24, 28, 23]];
  function fit() {
    if (!hands.children.length || !host.clientHeight) return;
    // Two hands side by side also need room for a name.
    const widest = hands.classList.contains('is-many') ? Math.max(23, (hands.clientWidth / 2 - 104) / 2) : 99;
    host.classList.add('is-sizing'); // sizes that glide can't be measured
    SIZES.some(([onBoard, won, other]) => {
      host.style.setProperty('--board', `${onBoard}px`);
      host.style.setProperty('--won', `${won}px`);
      host.style.setProperty('--other', `${Math.min(other, widest)}px`);
      const above = board.hidden ? hero : board;
      const room = host.clientHeight - above.offsetTop - above.offsetHeight - 26;
      const last = hands.lastElementChild;
      return last.offsetTop + last.offsetHeight - hands.firstElementChild.offsetTop <= room;
    });
    host.classList.remove('is-sizing');
  }
  new ResizeObserver(fit).observe(host);

  function draw(state, me) {
    const winner = state.table.street ? null : state.players.find((p) => p.id === lastWinners(state)[0]?.id);
    host.style.setProperty('--c', winner?.colorTag || 'var(--sky)');
    const { handNumber, street } = state.table;
    last = { state, me };
    play(state);
    setHtml(hero, heroHtml(state, me, stage.name === 'drum'));
    board.hidden = !state.cards?.board.length;
    if (!board.hidden) {
      const count = state.cards.board.length;
      const key = `${handNumber}/${count}/${street}`;
      if (drawn?.key !== key) {
        board.innerHTML = boardHtml(state, drawn?.hand === handNumber ? drawn.count : count);
        drawn = { key, hand: handNumber, count };
      }
    }
    if (setHtml(hands, handsHtml(state, me))) hands.scrollTop = 0;
    const n = hands.children.length;
    hands.hidden = !n;
    hands.classList.toggle('is-many', n > 3);
    fit();
  }
  draw.boom = boom;
  return draw;
}

// For the one-phone game: the same, as a sheet to tap away.
function openResult(state) {
  const sheet = PN.openSheet({ title: t('Hand {n}', { n: state.table.handNumber }), className: 'sheet--result' });
  const host = document.createElement('div');
  sheet.body.appendChild(host);
  const draw = createResult(host);
  draw(state, null);
  draw.boom(state);
  const next = document.createElement('button');
  next.className = 'btn btn--primary btn--lg btn--block';
  next.textContent = t('Continue');
  next.addEventListener('click', sheet.close);
  sheet.body.appendChild(next);
}

Object.assign(PN, { lastWinners, hasResult, dealWait, createResult, openResult });

})(window.PN = window.PN || {});
