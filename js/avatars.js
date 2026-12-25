// Cartoon avatars, drawn as inline SVG so they work offline and at any size.
// An avatar is { character, eyes, mouth, hat }; the disc behind it uses the
// player's colour. Every face shares the same anchors: eyes at y=66
// (x=47/73), mouth around y=88, hats resting on y=42.
(function (PN) {

const INK = '#1d1712';
const LINE = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const THIN = `fill="none" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`;

const CHARACTERS = {
  shark: {
    label: 'Card Shark',
    skin: '#8fb0c4',
    art: (skin) => `
      <path d="M50 44C50 28 60 18 78 16c-5 9-4 18 2 28z" fill="${skin}" ${LINE}/>
      <path d="M28 82L12 96l18 4zM92 82l16 14-18 4z" fill="${skin}" ${LINE}/>
      <path d="M60 38c22 0 34 20 34 40 0 20-14 31-34 31S26 98 26 78c0-20 12-40 34-40z" fill="${skin}" ${LINE}/>
      <path d="M60 78c16 0 25 6 25 14 0 9-11 14-25 14s-25-5-25-14c0-8 9-14 25-14z" fill="#f2f6f7"/>`,
  },
  fish: {
    label: 'The Fish',
    skin: '#ffa552',
    art: (skin) => `
      <path d="M30 66L8 54c2 12 2 22 0 34l22-10zM90 66l22-12c-2 12-2 22 0 34L90 78z" fill="#ff7f3f" ${LINE}/>
      <path d="M46 42c2-12 10-18 22-18-2 6 2 12 6 18z" fill="#ff7f3f" ${LINE}/>
      <ellipse cx="60" cy="74" rx="35" ry="34" fill="${skin}" ${LINE}/>
      <path d="M31 62c5 7 5 17 0 25M89 62c-5 7-5 17 0 25" fill="none" stroke="#fff3df" stroke-width="5" stroke-linecap="round"/>`,
  },
  donkey: {
    label: 'Donk Bet',
    skin: '#b39b88',
    art: (skin) => `
      <path d="M40 48C26 40 20 22 26 8c12 6 20 20 22 36zM80 48c14-8 20-26 14-40-12 6-20 20-22 36z" fill="${skin}" ${LINE}/>
      <path d="M39 38c-6-6-9-13-9-20 6 5 10 11 12 19zM81 38c6-6 9-13 9-20-6 5-10 11-12 19z" fill="#f0b9a8"/>
      <path d="M60 38c18 0 27 10 27 28 0 24-8 44-27 44S33 90 33 66c0-18 9-28 27-28z" fill="${skin}" ${LINE}/>
      <ellipse cx="60" cy="92" rx="25" ry="17" fill="#eadfd2" ${LINE}/>
      <path d="M52 82h.1M68 82h.1" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
      <path d="M50 42c2-9 6-12 10-14 4 2 8 5 10 14-6 6-14 6-20 0z" fill="#5b4638" ${LINE}/>`,
  },
  rock: {
    label: 'The Rock',
    skin: '#a9aca6',
    art: (skin) => `
      <path d="M42 42l24-5 20 12 9 24-7 26-22 10-28-2-14-18 3-28z" fill="${skin}" ${LINE}/>
      <path d="M42 42l24-5 20 12-14 3-18-2-12 8-15 3z" fill="#c9ccc5"/>
      <path d="M84 78l-6 6 5 7M36 92l6 2 2 6" ${THIN}/>
      <path d="M27 60c4 5 8 1 10 5 3 3 7-2 6-6l-1-17z" fill="#7fae5b"/>
      <path d="M42 42l24-5 20 12 9 24-7 26-22 10-28-2-14-18 3-28z" fill="none" ${LINE}/>`,
  },
  robot: {
    label: 'GTO Bot',
    skin: '#d5e4e6',
    art: (skin) => `
      <path d="M60 42V26" ${LINE}/><circle cx="60" cy="22" r="6" fill="#ff5d52" ${LINE}/>
      <rect x="17" y="62" width="14" height="24" rx="5" fill="#8fa3a8" ${LINE}/>
      <rect x="89" y="62" width="14" height="24" rx="5" fill="#8fa3a8" ${LINE}/>
      <rect x="26" y="41" width="68" height="66" rx="15" fill="#8fa3a8" ${LINE}/>
      <rect x="33" y="49" width="54" height="51" rx="10" fill="${skin}"/>`,
  },
  ghost: {
    label: 'Dead Money',
    skin: '#f7f4ec',
    art: (skin) => `
      <path d="M60 38c21 0 32 16 32 38v32l-11-8-10 9-11-9-11 9-10-9-11 8V76c0-22 11-38 32-38z" fill="${skin}" ${LINE}/>
      <ellipse cx="38" cy="80" rx="5" ry="3" fill="#f7b5ac"/><ellipse cx="82" cy="80" rx="5" ry="3" fill="#f7b5ac"/>`,
  },
  potato: {
    label: 'Couch Potato',
    skin: '#d9ab6c',
    art: (skin) => `
      <path d="M60 40c-2-8 0-13 5-17M61 32c-7-1-11-5-12-11 7 0 12 4 12 11zM63 27c3-6 8-9 15-8-2 7-7 11-15 8z" fill="#86bb55" ${LINE}/>
      <path d="M58 38c18-3 31 9 32 27 0 9 5 14 3 26-3 14-17 19-34 18-19 0-32-7-33-23-1-11 4-14 5-23 2-14 11-23 27-25z" fill="${skin}" ${LINE}/>
      <path d="M36 82l3 1M82 82l3-2M80 98l3-1M42 101l3 1M58 47l3 0" stroke="#9a6f38" stroke-width="3.5" stroke-linecap="round"/>`,
  },
  cat: {
    label: 'Cool Cat',
    skin: '#f0dcbd',
    art: (skin) => `
      <path d="M31 62l-3-36 24 15zM89 62l3-36-24 15z" fill="${skin}" ${LINE}/>
      <path d="M34 45l-1-11 9 6zM86 45l1-11-9 6z" fill="#f29f94"/>
      <path d="M60 39c22 0 35 14 35 34 0 22-14 35-35 35S25 95 25 73c0-20 13-34 35-34z" fill="${skin}" ${LINE}/>
      <path d="M55 40l1 10M60 39v13M65 40l-1 10" stroke="#c78d52" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M31 80L14 76M31 86l-17 3M89 80l17-4M89 86l17 3" ${THIN}/>
      <path d="M56 77h8l-4 4z" fill="#f0776b" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
  },
};

const ball = (x, r = 9) => `<circle cx="${x}" cy="65" r="${r}" fill="#fff" ${LINE}/>`;
const pupil = (x, y = 66, r = 4) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}"/>`;

const EYES = {
  open: { label: 'Wide awake', art: () => ball(47) + ball(73) + pupil(49) + pupil(71) },
  bored: {
    label: 'Unimpressed',
    art: (skin) => ball(47) + ball(73) + pupil(47, 68) + pupil(73, 68)
      + [47, 73].map((x) => `<path d="M${x - 9} 65a9 9 0 0 1 18 0z" fill="${skin}" ${LINE}/>`).join(''),
  },
  crazy: { label: 'Six coffees', art: () => ball(45, 12) + ball(74, 7) + pupil(48, 62, 3) + pupil(73, 67, 2.5) },
  wink: { label: 'Bluffing', art: () => `${ball(47) + pupil(49)}<path d="M65 67c4-5 12-5 16 0" ${THIN}/><path d="M37 51l16-3" ${THIN}/>` },
  shades: {
    label: 'Incognito',
    art: () => `<path d="M31 58h58l-2 9c-1 7-6 10-12 10s-11-3-12-10l-1-3h-4l-1 3c-1 7-6 10-12 10s-11-3-12-10z" fill="${INK}" ${LINE}/>
      <path d="M39 63l7 8M70 63l7 8" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/>`,
  },
  money: {
    label: 'In it for $',
    art: () => [47, 73].map((x) => `${ball(x, 10)}<text x="${x}" y="71" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="17" fill="#1f8a4c">$</text>`).join(''),
  },
  teary: {
    label: 'Bad beat',
    art: () => `${ball(47, 10) + ball(73, 10) + pupil(47, 66, 6) + pupil(73, 66, 6)}
      <circle cx="45" cy="63" r="2.2" fill="#fff"/><circle cx="71" cy="63" r="2.2" fill="#fff"/>
      <path d="M83 74c5 7 5 12 0 12s-5-5 0-12z" fill="#6cc7f5" stroke="${INK}" stroke-width="2"/>
      <path d="M36 53l12-4M84 53l-12-4" ${THIN}/>`,
  },
  monocle: {
    label: 'Old money',
    art: () => `${ball(47) + pupil(48)}<circle cx="73" cy="65" r="12" fill="#e8f4f2" stroke="#d9a92f" stroke-width="4"/>${pupil(72)}
      <path d="M83 72c4 8 4 16 1 25" fill="none" stroke="#d9a92f" stroke-width="2.5" stroke-linecap="round"/><path d="M37 52l14 0" ${THIN}/>`,
  },
  // Used by moods only.
  asleep: { hidden: true, art: () => `<path d="M39 65c4 5 12 5 16 0M65 65c4 5 12 5 16 0" ${THIN}/>` },
  joy: { hidden: true, art: () => `<path d="M38 68c3-9 14-9 17 0M65 68c3-9 14-9 17 0" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>` },
};

const MOUTHS = {
  smile: { label: 'Friendly', art: () => `<path d="M49 87c5 8 17 8 22 0" ${THIN}/>` },
  flat: { label: 'Poker face', art: () => `<path d="M49 90h22" ${THIN}/>` },
  grin: {
    label: 'The nuts',
    art: () => `<path d="M45 84h30c0 11-6 17-15 17s-15-6-15-17z" fill="#fff" ${LINE}/><path d="M46 91h28M55 85v14M65 85v14" stroke="${INK}" stroke-width="1.8"/>`,
  },
  tongue: {
    label: 'Cheeky',
    art: () => `<path d="M58 90v7a6 6 0 0 0 12 0v-7z" fill="#f2697b" ${LINE}/><path d="M47 87c6 5 20 5 26 0" ${THIN}/>`,
  },
  cigar: {
    label: 'High roller',
    art: () => `<path d="M50 90h12" ${THIN}/><path d="M61 86l25 5-1 8-25-4z" fill="#8a5530" ${LINE}/><path d="M80 90l6 1-1 8-6-1z" fill="#ff7043"/>
      <path class="av-smoke" d="M90 86c5-4-2-8 3-13" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="3" stroke-linecap="round"/>`,
  },
  fangs: {
    label: 'Bloodthirsty',
    art: () => `<path d="M50 88l4 9 4-8zM62 89l4 8 4-9z" fill="#fff" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M46 86c7 5 21 5 28 0" ${THIN}/>`,
  },
  moustache: {
    label: 'The Colonel',
    art: () => `<path d="M60 86c-4-5-11-4-15 1-3 3-7 3-10 0 1 9 17 12 25 4 8 8 24 5 25-4-3 3-7 3-10 0-4-5-11-6-15-1z" fill="#5b3a22" ${LINE}/>`,
  },
  gasp: { label: 'Shocked', art: () => `<ellipse cx="60" cy="92" rx="7" ry="9" fill="#7c2430" ${LINE}/>` },
};

const HATS = {
  none: { label: 'No hat', art: () => '' },
  visor: {
    label: 'Dealer',
    art: () => `<path d="M31 46c4-13 15-18 29-18s25 5 29 18z" fill="#1d5b41" ${LINE}/><path d="M24 46c20-7 52-7 72 0 3 4 2 8-1 10-22-8-48-8-70 0-3-2-4-6-1-10z" fill="#58c08a" ${LINE}/>`,
  },
  cowboy: {
    label: 'Texas',
    art: () => `<path d="M38 40c0-18 6-29 13-29 4 0 5 3 9 3s5-3 9-3c7 0 13 11 13 29z" fill="#a4683a" ${LINE}/>
      <path d="M38 33h44v8H38z" fill="${INK}"/><path d="M14 30c6 12 24 11 46 11s40 1 46-11c4 12-8 21-46 21S10 42 14 30z" fill="#bd7d48" ${LINE}/>`,
  },
  crown: {
    label: 'Royalty',
    art: () => `<path d="M35 46l-5-29 16 12L60 9l14 20 16-12-5 29c-15 4-35 4-50 0z" fill="#f3c64a" ${LINE}/>
      <circle cx="60" cy="37" r="4" fill="#e5483d"/><circle cx="44" cy="38" r="3" fill="#3f9fd8"/><circle cx="76" cy="38" r="3" fill="#3f9fd8"/>`,
  },
  propeller: {
    label: 'Genius',
    art: () => `<path d="M60 24V12" ${LINE}/><path class="av-prop" d="M60 12c-8-8-20-7-23-2 4 5 15 6 23 2 8 8 20 7 23 2-4-5-15-6-23-2z" fill="#f3c64a" ${LINE}/>
      <path d="M32 47c0-15 11-24 28-24s28 9 28 24z" fill="#e5483d" ${LINE}/><path d="M50 47c0-13 3-20 10-24 7 4 10 11 10 24z" fill="#3f9fd8" ${LINE}/>`,
  },
  party: {
    label: 'Birthday',
    art: () => `<path d="M42 46L62 8l18 38c-12 4-26 4-38 0z" fill="#f56fa8" ${LINE}/><path d="M55 24l14 4M48 36l28 5" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="62" cy="9" r="6" fill="#f3c64a" ${LINE}/>`,
  },
  cone: {
    label: 'Lost a bet',
    art: () => `<path d="M43 42L55 7h10l12 35z" fill="#ff7a2f" ${LINE}/><path d="M51 20h18l3 10H48z" fill="#fff"/><path d="M43 42L55 7h10l12 35z" fill="none" ${LINE}/><rect x="31" y="41" width="58" height="8" rx="3" fill="#ff7a2f" ${LINE}/>`,
  },
  duck: {
    label: 'Lucky duck',
    art: () => `<path d="M36 32c4 4 10 4 15 1-3-4-4-8-3-12 2-9 15-11 20-3 3 5 1 10-2 14 10 0 16 2 18 5-1 7-9 11-23 11-15 0-25-5-25-16z" fill="#ffd84d" ${LINE}/>
      <path d="M70 19l12 2-11 6z" fill="#ff8a3a" ${LINE}/><circle cx="62" cy="19" r="2.5" fill="${INK}"/>`,
  },
};

const PARTS = { character: CHARACTERS, eyes: EYES, mouth: MOUTHS, hat: HATS };

function optionsFor(part) {
  return Object.keys(PARTS[part]).filter((k) => !PARTS[part][k].hidden);
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// Random look, avoiding characters already at the table while some are free.
function randomAvatar(taken = []) {
  const all = optionsFor('character');
  const free = all.filter((c) => !taken.includes(c));
  return {
    character: pick(free.length ? free : all),
    eyes: pick(optionsFor('eyes')),
    mouth: pick(optionsFor('mouth')),
    hat: pick(optionsFor('hat')),
  };
}

function defaultAvatar(i) {
  const at = (part) => optionsFor(part)[i % optionsFor(part).length];
  return { character: at('character'), eyes: at('eyes'), mouth: at('mouth'), hat: at('hat') };
}

const MOODS = {
  asleep: { eyes: 'asleep', mouth: 'flat', extra: '<g fill="#fff" stroke="#1d1712" stroke-width="3" paint-order="stroke" font-family="Arial,sans-serif" font-weight="900"><text x="88" y="40" font-size="20">z</text><text x="101" y="26" font-size="15">z</text></g>' },
  sweat: { extra: `<path d="M96 48c7 10 7 16 0 16s-7-6 0-16zM22 54c5 8 5 13 0 13s-5-5 0-13z" fill="#6cc7f5" stroke="${INK}" stroke-width="2.5"/>` },
  joy: { eyes: 'joy', mouth: 'grin' },
};

// Returns the avatar as an HTML string. `live` adds idle motion.
function avatarHtml(player, { mood = null, live = false, className = '' } = {}) {
  const a = player.avatar || defaultAvatar(player.seatIndex || 0);
  const m = MOODS[mood] || {};
  const character = CHARACTERS[a.character] || CHARACTERS.shark;
  const eyes = EYES[m.eyes || a.eyes] || EYES.open;
  const mouth = MOUTHS[m.mouth || a.mouth] || MOUTHS.smile;
  const hat = HATS[a.hat] || HATS.none;
  return `<span class="av ${live ? 'av--live' : ''} ${mood ? `av--${mood}` : ''} ${className}" aria-hidden="true">
    <svg viewBox="0 0 120 120">
      <circle cx="60" cy="66" r="53" fill="${PN.escapeHtml(player.colorTag)}"/>
      <g class="av-body">
        ${character.art(character.skin)}
        <g class="av-mouth">${mouth.art()}</g>
        <g class="av-eyes">${eyes.art(character.skin)}</g>
        ${hat.art()}
        ${m.extra || ''}
      </g>
    </svg>
  </span>`;
}

// The mood that matches what is happening to a player in the current hand.
function moodFor(player) {
  if (player.status === 'folded' || player.status === 'out') return 'asleep';
  if (player.status === 'all-in') return 'sweat';
  return null;
}

// ---- editor sheet ----

const TABS = [
  { part: 'character', label: 'Who' },
  { part: 'eyes', label: 'Eyes' },
  { part: 'mouth', label: 'Mouth' },
  { part: 'hat', label: 'Hat' },
  { part: 'color', label: 'Color' },
];

// Edits `player.avatar` and `player.colorTag` in place.
function mountAvatarEditor(root, player) {
  let tab = 'character';
  root.innerHTML = `
    <div class="av-editor__preview" data-preview></div>
    <div class="segmented" data-tabs>${TABS.map((t) => `<button type="button" data-tab="${t.part}">${t.label}</button>`).join('')}</div>
    <div class="av-editor__options" data-options></div>
    <button type="button" class="btn btn--block" data-shuffle>${PN.icon('dice')} Shuffle</button>
  `;
  const $ = (sel) => root.querySelector(sel);

  function render() {
    $('[data-preview]').innerHTML = `${avatarHtml(player, { live: true })}<div class="av-editor__title">${CHARACTERS[player.avatar.character].label}</div>`;
    root.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    const host = $('[data-options]');
    if (tab === 'color') {
      host.innerHTML = PN.PLAYER_PALETTE.map((c, i) => `
        <button type="button" class="av-option av-option--color" data-color="${c}" aria-label="Color ${i + 1}" aria-pressed="${c === player.colorTag}">
          <span style="background:${c}"></span></button>`).join('')
        + `<label class="av-option av-option--custom"><input type="color" value="${player.colorTag}" aria-label="Custom color" />Custom</label>`;
      host.querySelectorAll('[data-color]').forEach((b) => b.addEventListener('click', () => { player.colorTag = b.dataset.color; render(); }));
      host.querySelector('input').addEventListener('change', (e) => { player.colorTag = e.target.value; render(); });
      return;
    }
    host.innerHTML = optionsFor(tab).map((key) => `
      <button type="button" class="av-option" data-option="${key}" aria-pressed="${player.avatar[tab] === key}">
        ${avatarHtml({ ...player, avatar: { ...player.avatar, [tab]: key } })}
        <span>${PARTS[tab][key].label}</span>
      </button>`).join('');
    host.querySelectorAll('[data-option]').forEach((b) => b.addEventListener('click', () => {
      player.avatar = { ...player.avatar, [tab]: b.dataset.option };
      render();
    }));
  }

  root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; render(); }));
  $('[data-shuffle]').addEventListener('click', () => { player.avatar = randomAvatar([player.avatar.character]); render(); });
  render();
}

function openAvatarEditor(player, { title, onDone }) {
  const sheet = PN.openSheet({ title, className: 'sheet--avatar', onClose: onDone });
  mountAvatarEditor(sheet.body, player);
  const done = document.createElement('button');
  done.className = 'btn btn--primary btn--block';
  done.dataset.done = '';
  done.textContent = 'Looks good';
  done.addEventListener('click', sheet.close);
  sheet.body.appendChild(done);
}

PN.randomAvatar = randomAvatar;
PN.defaultAvatar = defaultAvatar;
PN.avatarHtml = avatarHtml;
PN.moodFor = moodFor;
PN.mountAvatarEditor = mountAvatarEditor;
PN.openAvatarEditor = openAvatarEditor;

})(window.PN = window.PN || {});
