// Avatars, drawn as inline SVG so they work offline and at any size.
// An avatar is a bust: { character, tone, hair, hairColor, eyes, mouth, beard,
// extra, hat, outfit }. The disc behind it uses the player's colour. Every
// face shares the same anchors: eyes at y=57 (x=50/70), mouth around y=74.
// Characters with a bigger head say so in `hat`, which moves headwear to fit.
(function (PN) {
const { t } = PN;

const INK = '#221c1a';
const stroke = (c, w = 2.4) => `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;

// Mixes a hex colour towards black (amount < 0) or white (amount > 0).
function shade(hex, amount) {
  const target = amount < 0 ? 0 : 255;
  const k = Math.abs(amount);
  return `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + target * k)
    .toString(16).padStart(2, '0')).join('')}`;
}

const blush = (c, y = 68) => `<ellipse cx="43.500" cy="${y}" rx="5" ry="3.200" fill="${c}" opacity=".35"/><ellipse cx="76.500" cy="${y}" rx="5" ry="3.200" fill="${c}" opacity=".35"/>`;
const mirror = (art) => `${art}<g transform="matrix(-1 0 0 1 120 0)">${art}</g>`;

// ---- who ----

const CHARACTERS = {
  person: {
    label: 'Person',
    tones: ['#ffdcc2', '#f3bf97', '#dc9f6e', '#b97849', '#8b5633', '#5c3723'],
    art: (c) => `${mirror(`<ellipse cx="37.500" cy="59" rx="5" ry="7" fill="${c}"/><path d="M36 56c2.500 1 3 4 1.500 6" ${stroke(shade(c, -0.22), 1.6)}/>`)}
      <path d="M38 50c0-14 9-21 22-21s22 7 22 21c0 20-8 37-22 37S38 70 38 50z" fill="${c}"/>
      <path d="M82 50c0 20-8 37-22 37-3 0-6-1-8.500-2.500C66 84 75 70 75 48c0-7-2-12-5-16 7.500 3 12 9 12 18z" fill="${shade(c, -0.12)}" opacity=".6"/>
      <path d="M60 60c-1 3-2.500 5-2 6.500.5 1 2.500 1 4 .5" ${stroke(shade(c, -0.3), 1.8)}/>${blush('#ff7d6b')}`,
  },
  fox: {
    label: 'Fox',
    tones: ['#e8793a', '#c9552b', '#8f98a3', '#f0e6d8', '#6b4a3a', '#d8a24a'],
    hat: 'translate(-6 -3) scale(1.100)',
    art: (c) => `${mirror(`<path d="M34 48L27 14c10 3 20 12 25 21z" fill="${c}"/><path d="M36 40l-4-18c6 3 11 8 14 14z" fill="${shade(c, -0.55)}"/>`)}
      <path d="M60 30c17 0 29 10 30 26 0 6-4 9-9 14-6 6-12 18-21 18s-15-12-21-18c-5-5-9-8-9-14 1-16 13-26 30-26z" fill="${c}"/>
      ${mirror(`<path d="M30 57c8 0 17 3 21 9 3 5 5 9 9 10v12c-9 0-15-12-21-18-5-5-9-8-9-13z" fill="${shade(c, 0.86)}"/>`)}
      <path d="M60 34c3 6 3 12 0 18-3-6-3-12 0-18z" fill="${shade(c, 0.35)}" opacity=".6"/>
      <path d="M55 66c3-2 7-2 10 0-1 4-3 5.500-5 5.500S56 70 55 66z" fill="${INK}"/><path d="M57.500 67c1.500-.6 2.500-.6 4-.3" ${stroke('#fff', 1)} opacity=".6"/>`,
  },
  cat: {
    label: 'Cat',
    tones: ['#3c3f4a', '#e9a35c', '#f3ebdf', '#9aa1ad', '#7a5a46', '#c9b79f'],
    hat: 'translate(-6 -2) scale(1.100)',
    art: (c) => `${mirror(`<path d="M33 50c-3-13-3-24-1-33 9 3 17 9 22 16z" fill="${c}"/><path d="M36 41c-2-7-2-12-1-17 5 2 9 5 12 9z" fill="#f0a3a0"/>`)}
      <path d="M60 31c19 0 31 11 31 28 0 18-13 28-31 28S29 77 29 59c0-17 12-28 31-28z" fill="${c}"/>
      <path d="M53 33l2 9M60 32v11M67 33l-2 9" ${stroke(shade(c, -0.28), 3)}/>
      <path d="M60 66c8 0 14 4 14 10s-6 10-14 10-14-4-14-10 6-10 14-10z" fill="${shade(c, 0.72)}"/>
      ${mirror(`<path d="M42 71l-15-3M42 75l-14 3" ${stroke(shade(c, 0.55), 1.4)}/>`)}
      <path d="M56 65.500h8c0 2.500-2.500 4.500-4 4.500s-4-2-4-4.500z" fill="#e8807f"/>`,
  },
  bear: {
    label: 'Bear',
    tones: ['#8a5a3c', '#5b3d2e', '#c99a63', '#ece6dc', '#6f6a70', '#a8472f'],
    hat: 'translate(-7 -3) scale(1.120)',
    art: (c) => `${mirror(`<circle cx="36" cy="35" r="10" fill="${c}"/><circle cx="36" cy="35.500" r="5.500" fill="${shade(c, 0.4)}"/>`)}
      <path d="M60 29c19 0 31 12 31 30 0 17-13 28-31 28S29 76 29 59c0-18 12-30 31-30z" fill="${c}"/>
      <ellipse cx="60" cy="74" rx="16" ry="12" fill="${shade(c, 0.62)}"/>
      <path d="M53.500 65.500c0-2 3-3 6.500-3s6.500 1 6.500 3c0 2.500-4 4.800-6.500 4.800s-6.500-2.300-6.500-4.800z" fill="${INK}"/><path d="M57 65c1.500-.8 3-.8 4.500-.4" ${stroke('#fff', 1.1)} opacity=".6"/>`,
  },
  panda: {
    label: 'Panda',
    tones: ['#2b2b33', '#5a3b2e', '#33456b', '#7b2f3c', '#2f5a45', '#6d6d78'],
    hat: 'translate(-7 -3) scale(1.120)',
    art: (c) => `${mirror(`<circle cx="35" cy="34" r="10" fill="${c}"/>`)}
      <path d="M60 29c19 0 31 12 31 30 0 17-13 28-31 28S29 76 29 59c0-18 12-30 31-30z" fill="#fbf8f1"/>
      <path d="M84 40c5 5 7 11 7 19 0 17-13 28-31 28-4 0-8-.6-11-1.600C69 84 84 74 84 54z" fill="#dcd8d2" opacity=".6"/>
      ${mirror(`<path d="M47 47c7-1 10 5 9 11s-6 10-11 9-7-6-5-11 3-8 7-9z" fill="${c}"/>`)}
      <path d="M55.500 67c0-1.700 2-2.500 4.500-2.500s4.500.8 4.500 2.500c0 2-3 3.600-4.500 3.600S55.500 69 55.500 67z" fill="${INK}"/>`,
    eyeInk: '#fdfaf4',
  },
  lion: {
    label: 'Lion',
    tones: ['#e2a550', '#c9853a', '#f0d9a8', '#a5673f', '#efe9df', '#7b6a5e'],
    hat: 'translate(-8 -5) scale(1.140)',
    art: (c) => `<path d="M60 16c8 0 12 4 18 5s11 6 13 12 6 9 6 16-3 11-3 17-5 12-11 15-13 11-23 11-17-8-23-11-11-9-11-15-3-10-3-17 4-10 6-16 7-11 13-12 10-5 18-5z" fill="${shade(c, -0.42)}"/>
      <path d="M60 24c6 0 10 3 15 5s9 6 10 12 4 8 3 14-3 9-5 14-7 9-10 12-8 6-13 6-10-3-13-6-8-7-10-12-4-8-5-14 2-8 3-14 5-10 10-12 9-5 15-5z" fill="${shade(c, -0.24)}"/>
      ${mirror(`<circle cx="38" cy="38" r="6.500" fill="${c}"/><circle cx="38" cy="38.500" r="3.500" fill="${shade(c, -0.3)}"/>`)}
      <path d="M60 34c15 0 24 9 24 25 0 17-10 28-24 28S36 76 36 59c0-16 9-25 24-25z" fill="${c}"/>
      <path d="M57 50h6l2 15h-10z" fill="${shade(c, 0.3)}" opacity=".7"/>
      <ellipse cx="60" cy="75.500" rx="13" ry="9.500" fill="${shade(c, 0.7)}"/>
      <path d="M54 65h12c0 3.500-4 6-6 6s-6-2.500-6-6z" fill="#8c4a3c"/>`,
  },
  frog: {
    label: 'Frog',
    tones: ['#6fb553', '#3f8f6b', '#a9c94a', '#4aa3b5', '#d9803f', '#8d6cc0'],
    hat: 'translate(-6 -10) scale(1.100)',
    art: (c) => `${mirror(`<circle cx="46" cy="42" r="12" fill="${c}"/><circle cx="50" cy="52" r="10" fill="${c}"/>`)}
      <path d="M60 42c21 0 34 9 34 24 0 14-14 22-34 22S26 80 26 66c0-15 13-24 34-24z" fill="${c}"/>
      <path d="M94 66c0 14-14 22-34 22-20 0-34-8-34-21 6 8 18 12 34 12s28-4 34-13z" fill="${shade(c, 0.55)}" opacity=".75"/>
      <path d="M57 65h.1M63 65h.1" ${stroke(shade(c, -0.45), 2.2)}/>${blush('#ff8f7a', 71)}`,
  },
  shark: {
    label: 'Shark',
    tones: ['#6f93ab', '#4b6078', '#8a8f9c', '#5aa7a7', '#9c7fae', '#c08a7a'],
    hat: 'translate(-7 -2) scale(1.120)',
    art: (c) => `<path d="M54 33c0-13 6-22 18-26-2 10 0 19 5 27z" fill="${shade(c, -0.18)}"/>
      ${mirror(`<path d="M33 66c-8 3-13 9-15 16 8 1 15-1 20-5z" fill="${shade(c, -0.18)}"/>`)}
      <path d="M60 28c18 0 30 13 30 32 0 17-12 28-30 28S30 77 30 60c0-19 12-32 30-32z" fill="${c}"/>
      <path d="M60 64c13 0 24 2 29 0-2 15-13 24-29 24S33 79 31 64c5 2 16 0 29 0z" fill="#f4f7f8"/>
      ${mirror(`<path d="M37 66c-1 3-1 6 0 9M41.500 67c-1 3-1 6 0 8" ${stroke(shade(c, -0.3), 1.6)}/>`)}
      <path d="M57 47h.1M63 47h.1" ${stroke(shade(c, -0.4), 2)}/>`,
  },
  robot: {
    label: 'Robot',
    tones: ['#cfd8dc', '#e6bd55', '#7fb4c9', '#e07a5f', '#5b6470', '#9fc79a'],
    hat: 'translate(-6 -5) scale(1.100)',
    eyeInk: '#8ff5e1',
    art: (c) => `<path d="M60 32V18" ${stroke(shade(c, -0.35), 3)}/><circle cx="60" cy="16" r="4.500" fill="#ff6b57"/><circle cx="58.500" cy="14.500" r="1.400" fill="#fff" opacity=".8"/>
      ${mirror(`<rect x="24" y="50" width="9" height="18" rx="4" fill="${shade(c, -0.3)}"/>`)}
      <rect x="31" y="30" width="58" height="56" rx="17" fill="${c}"/>
      <path d="M89 47v22c0 10-7 17-17 17H48c-6 0-11-2.500-14-7 3 2 7 3 11 3h20c12 0 18-7 18-18V34c4 3 6 8 6 13z" fill="${shade(c, -0.2)}" opacity=".7"/>
      <rect x="37" y="42" width="46" height="37" rx="12" fill="#1f2a33"/><path d="M42 50c1-3 3-4.500 6-4.500h7" ${stroke('#fff', 1.8)} opacity=".3"/>`,
  },
  alien: {
    label: 'Alien',
    tones: ['#9fd67a', '#7fc4c0', '#c59be0', '#e79ab5', '#b9c3cf', '#e0c56a'],
    hat: 'translate(-6 -6) scale(1.100)',
    art: (c) => `${mirror(`<path d="M46 32c-1-8-5-13-10-16" ${stroke(c, 3)}/><circle cx="35" cy="15" r="4.500" fill="${shade(c, 0.45)}"/>`)}
      <path d="M60 26c20 0 33 12 32 28-1 15-18 34-32 34S29 69 28 54c-1-16 12-28 32-28z" fill="${c}"/>
      <path d="M92 54c-1 15-18 34-32 34-3 0-6-1-9-2.400C66 83 82 68 83 52c0-7-2-13-6-17 9 4 15 11 15 19z" fill="${shade(c, -0.18)}" opacity=".6"/>
      <path d="M42 36c4-4 9-5 14-5" ${stroke('#fff', 2.6)} opacity=".45"/><path d="M58 67h.1M62 67h.1" ${stroke(shade(c, -0.45), 1.8)}/>`,
  },
  ghost: {
    label: 'Ghost',
    tones: ['#f7f4ec', '#d8e6f5', '#e3d6f2', '#d5efe0', '#f8dcd6', '#5b5a70'],
    hat: 'translate(-6 -3) scale(1.100)',
    body: (c) => `<path d="M26 122V92c6-6 20-9 34-9s28 3 34 9v30l-8-6-9 6-8-6-9 6-9-6-8 6-9-6z" fill="${c}"/><path d="M80 87c6 1 11 3 14 5v30l-8-6-7 5z" fill="${shade(c, -0.14)}" opacity=".6"/>`,
    art: (c) => `<path d="M60 28c20 0 32 14 32 34 0 12 1 22 2 32H26c1-10 2-20 2-32 0-20 12-34 32-34z" fill="${c}"/>
      <path d="M92 62c0 12 1 22 2 32H76c4-9 6-20 6-34 0-10-3-19-8-25 11 4 18 14 18 27z" fill="${shade(c, -0.14)}" opacity=".6"/>${blush('#f59a9a')}`,
  },
};

// ---- clothes ----

const BODY = 'M10 124c0-20 14-27 34-31 5 5 10 7 16 7s11-2 16-7c20 4 34 11 34 31z';

const OUTFITS = {
  hoodie: {
    label: 'Hoodie',
    art: () => `<path d="${BODY}" fill="#4a5a78"/><path d="M38 95c4-6 12-9 22-9s18 3 22 9c-3 8-11 14-22 14s-19-6-22-14z" fill="#3a475f"/>
      <path d="M53 107v13M67 107v13" ${stroke('#f3ead6', 2.4)}/>`,
  },
  tee: { label: 'T-shirt', art: () => `<path d="${BODY}" fill="#f2ead8"/><path d="M44 93c4 7 10 10 16 10s12-3 16-10" ${stroke('#d2c5a8', 3)}/><path d="M60 109l5 7-5 6-5-6z" fill="#d0493c"/>` },
  suit: {
    label: 'Suit',
    art: () => `<path d="${BODY}" fill="#2a3346"/><path d="M46 92l14 26 14-26c-4 4-9 6-14 6s-10-2-14-6z" fill="#fbf8f0"/>
      <path d="M57 101h6l2 4-2.500 16h-5L55 105z" fill="#b5342f"/>${mirror('<path d="M45 92l-8 6 9 9-4 4 18 16z" fill="#374159"/>')}`,
  },
  tux: {
    label: 'Tuxedo',
    art: () => `<path d="${BODY}" fill="#17181d"/><path d="M46 92l14 30 14-30c-4 4-9 6-14 6s-10-2-14-6z" fill="#fbf8f0"/>
      ${mirror('<path d="M45 92l-9 7 24 25z" fill="#2c2e37"/>')}<path d="M60 101l-10-5v11zM60 101l10-5v11z" fill="#15161a"/><circle cx="60" cy="101.500" r="2.600" fill="#3a3c46"/><circle cx="60" cy="112" r="1.500" fill="#15161a"/>`,
  },
  vest: {
    label: 'Dealer',
    art: () => `<path d="${BODY}" fill="#fbf8f0"/>${mirror('<path d="M42 94c-3 9-4 19-4 30h22v-8z" fill="#8f2430"/><path d="M42 94l18 22v4L38 101z" fill="#a83440"/>')}
      <path d="M60 102l-9-5v10zM60 102l9-5v10z" fill="#1c1d22"/><circle cx="60" cy="119" r="1.500" fill="#e6bd55"/>`,
  },
  leather: {
    label: 'Leather',
    art: () => `<path d="${BODY}" fill="#2b2523"/><path d="M47 93l13 31 13-31c-4 4-8 6-13 6s-9-2-13-6z" fill="#e9e3d6"/>
      ${mirror('<path d="M45 92l-13 5 5 13 23 14z" fill="#3d3532"/><path d="M28 112l6 2" stroke="#b9b2a8" stroke-width="2" stroke-linecap="round"/>')}`,
  },
  hawaii: {
    label: 'Holiday',
    art: () => `<path d="${BODY}" fill="#1f8f8a"/><path d="M48 93l12 17 12-17c-4 4-8 6-12 6s-8-2-12-6z" fill="rgba(0,0,0,.2)"/>
      ${mirror('<path d="M45 92l-9 5 10 12 14 1z" fill="#27a59f"/><g fill="#ffd66b"><circle cx="26" cy="110" r="3"/><circle cx="31" cy="112" r="3"/><circle cx="27" cy="115" r="3"/></g><path d="M45 116c4-4 8-4 10-2-3 3-6 4-10 2z" fill="#ff8566"/>')}`,
  },
  turtleneck: { label: 'Turtleneck', art: () => `<path d="${BODY}" fill="#6b2f3f"/><path d="M45 86h30c2 5 2 11 0 15-8 5-22 5-30 0-2-4-2-10 0-15z" fill="#7d3a4b"/><path d="M46 93c8 4 20 4 28 0" ${stroke('#5a2533', 2)}/>` },
  chain: {
    label: 'Gold chain',
    art: () => `<path d="${BODY}" fill="#23252d"/><path d="M42 94c3 12 9 20 18 20s15-8 18-20" fill="none" stroke="#e6bd55" stroke-width="3.600" stroke-dasharray="3.500 1.600"/>
      <circle cx="60" cy="116" r="5" fill="#f1cd6b"/><path d="M60 112.500c2 2 3 3 3 4.300 0 1.500-1.700 1.900-3 .7-1.300 1.200-3 .8-3-.7 0-1.300 1-2.300 3-4.300z" fill="#7a5a12"/>`,
  },
};

// ---- hair (people only): `back` sits behind the head, `front` on top ----

const HAIR = {
  none: { label: 'Bald', front: () => '' },
  short: { label: 'Short', front: (c) => `<path d="M36 55c-3-20 8-31 25-31 16 0 26 11 23 31-2-1-3-4-4-8-2-5-6-8-10-9-8 3-20 3-27 2-2 4-3 9-7 15z" fill="${c}"/><path d="M46 31c6-4 15-5 22-3" ${stroke(shade(c, 0.28), 2)} opacity=".6"/>` },
  side: { label: 'Side part', front: (c) => `<path d="M36 56c-4-18 4-32 20-33 18-3 31 9 28 33-2-2-4-6-4-11-7 1-20-3-27-10-3 7-11 9-17 21z" fill="${c}"/><path d="M54 33c6 5 14 8 23 9" ${stroke(shade(c, 0.28), 2)} opacity=".6"/>` },
  quiff: { label: 'Quiff', front: (c) => `<path d="M36 55c-2-9-1-17 3-22-3-7 5-15 15-14 9-5 26-2 28 9 4 6 4 17 2 27-2-2-3-6-4-11-3-5-8-7-14-7-9 0-19-1-24 5-2 4-3 9-6 13z" fill="${c}"/><path d="M46 30c4-6 14-8 24-4" ${stroke(shade(c, 0.3), 2.2)} opacity=".6"/>` },
  curly: {
    label: 'Curly',
    front: (c) => `<g fill="${c}">${[[38, 46, 7], [38, 36, 8], [46, 29, 8], [56, 25, 8], [66, 26, 8], [75, 31, 8], [82, 39, 7], [82, 48, 6], [52, 34, 7], [63, 34, 7], [73, 38, 6], [44, 39, 6]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
      <path d="M44 28c2-2 5-2 7 0M60 24c2-2 6-2 8 1" ${stroke(shade(c, 0.3), 1.8)} opacity=".6"/>`,
  },
  afro: { label: 'Afro', back: (c) => `<circle cx="60" cy="42" r="35" fill="${c}"/>`, front: (c) => `<path d="M37 53c-2-16 8-26 23-26s25 10 23 26c-3-9-9-14-23-14s-20 5-23 14z" fill="${c}"/><path d="M36 22c5-5 11-8 18-9" ${stroke(shade(c, 0.28), 2.4)} opacity=".5"/>` },
  bob: { label: 'Bob', back: (c) => `<path d="M33 78c-5-30-1-55 27-55s32 25 27 55c-8 5-46 5-54 0z" fill="${shade(c, -0.2)}"/>`, front: (c) => `<path d="M34 78c-6-30 0-54 26-54s32 24 26 54c-4 1-7 0-9-1 4-12 4-22 1-32-8 0-22-3-29-9-4 6-9 11-8 24 0 7 1 12 2 17-2 1-5 2-9 1z" fill="${c}"/><path d="M47 31c5-3 12-4 19-3" ${stroke(shade(c, 0.3), 2.2)} opacity=".6"/>` },
  long: { label: 'Long', back: (c) => `<path d="M30 108c2-15-2-30 1-49 2-22 12-36 29-36s27 14 29 36c3 19-1 34 1 49-16 6-44 6-60 0z" fill="${shade(c, -0.15)}"/>`, front: (c) => `<path d="M60 24c15 0 26 9 26 32-4-4-10-10-13-20-2 3-9 6-13-4-6 12-16 16-26 24 0-23 11-32 26-32z" fill="${c}"/><path d="M45 34c3-4 7-6 11-7" ${stroke(shade(c, 0.3), 2.2)} opacity=".6"/>` },
  bun: { label: 'Bun', back: (c) => `<circle cx="60" cy="19" r="11" fill="${c}"/><path d="M53 15c3-4 8-5 12-2" ${stroke(shade(c, 0.3), 2)} opacity=".6"/>`, front: (c) => `<path d="M36 54c-2-19 8-30 24-30s26 11 24 30c-3-6-5-14-14-18-6 3-15 3-20 0-9 4-11 12-14 18z" fill="${c}"/>` },
  mohawk: { label: 'Mohawk', front: (c) => `<path d="M52 36c-3-12-2-22 3-29 2 3 4 3 6 1 3 1 5 1 7-1 4 9 3 20 0 29-5-2-11-2-16 0z" fill="${c}"/><path d="M57 32c-1-8 0-13 1-18M63 32c1-7 1-12 0-17" ${stroke(shade(c, 0.3), 1.800)} opacity=".6"/>` },
};

const HAIR_COLORS = ['#2a201c', '#5b3a26', '#96592f', '#d9a441', '#c4502e', '#b9bcc4', '#d95f9b', '#3f8fc4'];

// ---- face ----

const brows = (y = 47, tilt = 0) => `<path d="M44.500 ${y + 1 - tilt}c3-2 7-2 10 ${tilt}" ${stroke('var(--brow)', 2.6)}/><path d="M65.500 ${y + 1}c3-2 7-2 10 ${-tilt}" ${stroke('var(--brow)', 2.6)}/>`;
const eye = (x, ink, ry = 5.2) => `<ellipse cx="${x}" cy="57" rx="3.900" ry="${ry}" fill="${ink}"/><circle cx="${x + 1.3}" cy="${57 - ry * 0.4}" r="1.400" fill="${ink === INK ? '#fff' : INK}" opacity=".9"/>`;

const EYES = {
  open: { label: 'Bright', art: (k) => brows() + eye(50, k) + eye(70, k) },
  bored: { label: 'Unimpressed', art: (k) => `${brows(48)}${[50, 70].map((x) => `<path d="M${x - 5} 56h10c0 4.500-2 7-5 7s-5-2.500-5-7z" fill="${k}"/><path d="M${x - 6} 55.500h12" ${stroke(k, 2.4)}/>`).join('')}` },
  sharp: { label: 'Ruthless', art: (k) => `<path d="M43 46.500l11 4M77 46.500l-11 4" ${stroke('var(--brow)', 3)}/>${[[50, 1], [70, -1]].map(([x, s]) => `<path d="M${x - 5.5 * s} 54l${11 * s} 3.500c-1 3.500-3 5-5.500 5-3 0-5.300-3-5.500-8.500z" fill="${k}"/>`.replace(/(\d)-(-)/g, '$1$2')).join('')}` },
  wide: { label: 'Shocked', art: () => `${brows(43)}${[50, 70].map((x) => `<circle cx="${x}" cy="57" r="6.800" fill="#fff"/><circle cx="${x}" cy="57" r="3" fill="${INK}"/><circle cx="${x + 1}" cy="56" r="1" fill="#fff"/>`).join('')}` },
  wink: { label: 'Bluffing', art: (k) => `${brows(46)}${eye(50, k)}<path d="M65 58c3-3.500 7-3.500 10 0" ${stroke(k, 2.8)}/>` },
  joy: { label: 'Happy', art: (k) => `${brows(46)}<path d="M45 59c2-6 8-6 10 0M65 59c2-6 8-6 10 0" ${stroke(k, 3)}/>` },
  lashes: { label: 'Glamour', art: (k) => `${brows(45)}${eye(50, k)}${eye(70, k)}<path d="M55 52.500c-3-3-8-2.500-10 2l-3-1.500M45.500 53l-2.500-3M65 52.500c3-3 8-2.500 10 2l3-1.500M74.500 53l2.500-3" ${stroke(k, 2)}/>` },
  teary: {
    label: 'Bad beat',
    art: (k) => `<path d="M44 49.500c3-1 6-3 9-5M76 49.500c-3-1-6-3-9-5" ${stroke('var(--brow)', 2.6)}/>${eye(50, k, 6)}${eye(70, k, 6)}
      <path d="M76 63c3 4.500 3.500 8.500 0 8.500s-3-4 0-8.500z" fill="#6cc7f5"/>`,
  },
  asleep: { hidden: true, art: (k) => `<path d="M45 57c2 3.500 8 3.500 10 0M65 57c2 3.500 8 3.500 10 0" ${stroke(k, 2.6)}/>` },
};

const MOUTHS = {
  smile: { label: 'Friendly', art: (k) => `<path d="M53 74.500c3.500 4 10.500 4 14 0" ${stroke(k)}/>` },
  smirk: { label: 'Smirk', art: (k) => `<path d="M54 76.500c5 1 10-.5 13-4.500" ${stroke(k)}/>` },
  flat: { label: 'Poker face', art: (k) => `<path d="M54 76h12" ${stroke(k)}/>` },
  frown: { label: 'Grumpy', art: (k) => `<path d="M54 78c3-3.500 9-3.500 12 0" ${stroke(k)}/>` },
  grin: { label: 'The nuts', art: () => `<path d="M50 72.500h20c0 7-4 10.500-10 10.500s-10-3.500-10-10.500z" fill="#5c1f26"/><path d="M51 72.500h18c0 2.500-.5 3.500-1.500 4h-15c-1-.5-1.500-1.500-1.500-4z" fill="#fff"/><path d="M54.500 81c3-2.500 8-2.500 11 0-3 2.600-8 2.600-11 0z" fill="#e8707a"/>` },
  tongue: { label: 'Cheeky', art: (k) => `<path d="M58 76.500v3.500a4 4 0 0 0 8 0v-4.500z" fill="#ee6f7f"/><path d="M52 74c4 4 12 4 16 0" ${stroke(k)}/>` },
  gasp: { label: 'Gasp', art: () => '<ellipse cx="60" cy="77.500" rx="4.500" ry="5.500" fill="#5c1f26"/><ellipse cx="60" cy="80.500" rx="2.800" ry="2" fill="#e8707a"/>' },
  fangs: { label: 'Vampire', art: (k) => `<path d="M54 75l2.300 6 2.300-5.300zM61.500 75.700l2.300 5.300 2.300-6z" fill="#fff"/><path d="M51 74c5 2.500 13 2.500 18 0" ${stroke(k)}/>` },
  toothpick: { label: 'Toothpick', art: (k) => `<path d="M63 76.500l15 4" ${stroke('#e8c88c', 2)}/><path d="M54 77c4 1 8 .5 12-2" ${stroke(k)}/>` },
  cigar: {
    label: 'High roller',
    art: (k) => `<path d="M53 76c3 1 6 1 9 .5" ${stroke(k)}/><path d="M61.500 74.500l18 3-.8 5-18-3.200z" fill="#7a4a2a"/><path d="M66 75.200l3 .5-.8 5-3-.5z" fill="#e6bd55"/><path d="M76.500 77l3 .5-.8 5-3-.5z" fill="#ff7a45"/>
      <path class="av-smoke" d="M82 73c4-3-1-6 2.500-10" ${stroke('#fff', 2.4)} opacity=".75"/>`,
  },
};

const BEARDS = {
  none: { label: 'None', art: () => '' },
  moustache: { label: 'Moustache', art: (c) => `<path d="M60 69c-3-2.500-9-1.500-13 3.500 5 1.500 10 1.500 13-.5 3 2 8 2 13 .5-4-5-10-6-13-3.500z" fill="${c}"/>` },
  handlebar: { label: 'Handlebar', art: (c) => `<path d="M60 69c-4-3-8-1-11 1.500-3 2-6 1-6.500-2 -1.500 5 3 8 8 7.500 4-.3 7.500-1.500 9.500-3.500 2 2 5.500 3.200 9.500 3.500 5 .5 9.500-2.500 8-7.500-.5 3-3.500 4-6.500 2C68 68 64 66 60 69z" fill="${c}"/>` },
  goatee: { label: 'Goatee', people: true, under: (c) => `<path d="M52 80c1-2 4-3 8-3s7 1 8 3c0 6-3 11-8 11s-8-5-8-11z" fill="${c}"/>`, art: () => '' },
  stubble: { label: 'Stubble', people: true, under: (c) => `<path d="M38.500 58c2 6 5 9 9 9 4-1 8-2 12.500-2s8.500 1 12.500 2c4 0 7-3 9-9-1 17-9 29-21.500 29S39.500 75 38.500 58z" fill="${c}" opacity=".32"/>`, art: () => '' },
  full: { label: 'Full beard', people: true, under: (c) => `<path d="M37.500 54c2 8 5 12 9.500 12.500 4-1.500 8-2.500 13-2.500s9 1 13 2.500c4.500-.5 7.500-4.500 9.500-12.500 2 23-6 41-22.500 41S35.500 77 37.500 54z" fill="${c}"/><path d="M51 72c3-2 15-2 18 0 0 6-3 9-9 9s-9-3-9-9z" fill="rgba(0,0,0,.18)"/>`, art: () => '' },
};

// ---- glasses ----

const EXTRAS = {
  none: { label: 'None', art: () => '' },
  round: { label: 'Round', art: () => `<g fill="#fff" fill-opacity=".18" stroke="#2b2523" stroke-width="2.200"><circle cx="49.500" cy="57" r="8.500"/><circle cx="70.500" cy="57" r="8.500"/></g><path d="M58 56c1.500-1 2.500-1 4 0M41 56l-4-1M79 56l4-1" ${stroke('#2b2523', 2.2)}/>` },
  shades: { label: 'Incognito', art: () => `<path d="M39 51c7-1.500 13-1.500 19-.3 1.300.3 2.700.3 4 0 6-1.200 12-1.200 19 .3l-.5 4c-1 8-5 11-10 11-6 0-8.500-3-9.500-8-.3-1.300-1.700-1.300-2 0-1 5-3.500 8-9.500 8-5 0-9-3-10-11z" fill="#17181d"/><path d="M44 54l4 6M66 54l4 6" ${stroke('#fff', 2.2)} opacity=".35"/>` },
  aviator: { label: 'Aviator', art: () => `<g fill="#6a4a2a" fill-opacity=".78" stroke="#e6bd55" stroke-width="1.800"><path d="M41 51.500c5-1.500 11-1.500 16 0 1 6-2 14-8 14s-9-7-8-14zM63 51.500c5-1.500 11-1.500 16 0 1 7-2 14-8 14s-9-8-8-14z"/></g><path d="M56 51.500h8M41 53l-4 1M79 53l4 1" ${stroke('#e6bd55', 1.8)}/><path d="M45 55l3 5M67 55l3 5" ${stroke('#fff', 1.8)} opacity=".4"/>` },
  hearts: { label: 'Hearts', art: () => `${[49.5, 70.5].map((x) => `<path d="M${x} 66c-6-4-9-8-9-11.500 0-5 6.500-6 9-1.500 2.500-4.500 9-3.500 9 1.500 0 3.500-3 7.500-9 11.500z" fill="#e2405a"/><path d="M${x - 5} 54c.5-1.500 1.500-2 2.500-2" ${stroke('#fff', 1.6)} opacity=".7"/>`).join('')}<path d="M58 55h4" ${stroke('#a52a42', 2.2)}/>` },
  monocle: { label: 'Monocle', art: () => `<circle cx="70" cy="57" r="8.500" fill="#fff" fill-opacity=".2" stroke="#e6bd55" stroke-width="2.600"/><path d="M77 62c3 8 2 18-2 28" ${stroke('#e6bd55', 1.6)}/>` },
  patch: { label: 'Pirate', art: () => `<path d="M38 44c14 1 30 3 45 9" ${stroke('#17181d', 2.6)}/><path d="M62 51c5-1.500 12-.5 16 2 0 7-3 11-8 11s-8-6-8-13z" fill="#17181d"/>` },
  mask: { label: 'Masquerade', art: () => `<path fill-rule="evenodd" d="M60 52c-5-5-15-7-26-6 2 6 2 9 4 13 3 7 14 9 19 3 1.500-2 4.500-2 6 0 5 6 16 4 19-3 2-4 2-7 4-13-11-1-21 1-26 6zM44 56c4-3.500 9-3 11 1-3 4-9 4-11-1zm32 0c-4-3.500-9-3-11 1 3 4 9 4 11-1z" fill="#7a2f6e"/><circle cx="60" cy="51" r="2.200" fill="#e6bd55"/>` },
};

// ---- headwear, drawn for a head whose top is at y=29 and 44 wide.
// `covers` hides the hair above the brim. ----

const HATS = {
  none: { label: 'None', art: () => '' },
  cap: { label: 'Cap', covers: true, art: () => `<path d="M37 44c0-15 9-22 23-22s23 7 23 22z" fill="#c8453a"/><path d="M60 22c4 5 6 13 6 22M60 22c-4 5-6 13-6 22" ${stroke('#a5352c', 1.6)}/><circle cx="60" cy="22" r="2" fill="#a5352c"/><path d="M36 42c14-4 34-4 48 0 7 2 9 6 7 8-15-6-47-6-62 0-2-2 0-6 7-8z" fill="#a5352c"/>` },
  beanie: { label: 'Beanie', covers: true, art: () => `<path d="M37 42c0-16 9-24 23-24s23 8 23 24z" fill="#3f7f8c"/><path d="M50 21c-3 5-4 12-4 19M60 18v22M70 21c3 5 4 12 4 19" ${stroke('#2f6470', 1.8)}/><rect x="34" y="37" width="52" height="10" rx="5" fill="#58a0ae"/><circle cx="60" cy="16" r="5" fill="#f3ead6"/>` },
  visor: { label: 'Dealer visor', art: () => `<path d="M36 44c4-7 12-10 24-10s20 3 24 10l-1 4c-14-4-32-4-46 0z" fill="#174c37"/><path d="M34 46c16-5 36-5 52 0 6 2 8 6 6 9-18-7-46-7-64 0-2-3 0-7 6-9z" fill="#4dbb86" opacity=".88"/>` },
  fedora: { label: 'Fedora', covers: true, art: () => `<path d="M40 40c-1-12 3-22 11-22 4 0 6 3 9 3s5-3 9-3c8 0 12 10 11 22z" fill="#4b4038"/><path d="M39.500 33h41c.4 2.500.5 5 .5 7H39c0-2 .1-4.500.5-7z" fill="#e6bd55"/><path d="M24 42c10-4 23-5 36-5s26 1 36 5c-4 6-20 7-36 7s-32-1-36-7z" fill="#5a4d43"/>` },
  cowboy: { label: 'Cowboy', covers: true, art: () => `<path d="M41 40c-1-14 3-25 10-25 4 0 5 3 9 3s5-3 9-3c7 0 11 11 10 25z" fill="#a4693c"/><path d="M40.500 33h39l.5 6h-40z" fill="#4a2c1a"/><path d="M17 33c8 8 24 7 43 7s35 1 43-7c4 9-14 17-43 17S13 42 17 33z" fill="#b97b49"/>` },
  tophat: { label: 'Top hat', covers: true, art: () => `<path d="M42 40L39 6c13-4 29-4 42 0l-3 34z" fill="#1d1e25"/><path d="M41.300 31h37.400L78 40H42z" fill="#a83440"/><path d="M28 40c10-3 54-3 64 0 2 6-12 9-32 9s-34-3-32-9z" fill="#2a2c35"/><path d="M46 11l2 17" ${stroke('#fff', 2.4)} opacity=".16"/>` },
  crown: { label: 'Crown', art: () => `<path d="M39 40l-4-22 13 9 12-17 12 17 13-9-4 22c-13-3-29-3-42 0z" fill="#efc454"/><path d="M39 40c13-3 29-3 42 0l-.8 4.500c-13-3-27.400-3-40.400 0z" fill="#cf9f32"/><circle cx="60" cy="31" r="3.200" fill="#d0453c"/><circle cx="48" cy="33" r="2.200" fill="#4c9ed0"/><circle cx="72" cy="33" r="2.200" fill="#4c9ed0"/><g fill="#fbe3a0"><circle cx="35" cy="17" r="2.500"/><circle cx="60" cy="9" r="2.800"/><circle cx="85" cy="17" r="2.500"/></g>` },
  headphones: { label: 'Headphones', art: () => `<path d="M36 58c-4-24 6-36 24-36s28 12 24 36" ${stroke('#23252d', 5)}/><path d="M42 33c4-5 10-8 18-8" ${stroke('#fff', 1.8)} opacity=".3"/>${mirror('<rect x="29" y="50" width="12" height="20" rx="6" fill="#e07a3f"/><rect x="28" y="53" width="5" height="14" rx="2.500" fill="#23252d"/>')}` },
  party: { label: 'Birthday', art: () => `<path d="M45 38L62 4l14 34c-9 3.500-22 3.500-31 0z" fill="#d95f9b"/><path d="M57 14l10 3M51.500 25l20 4M47 35l28 3" ${stroke('#fff', 2.8)} opacity=".85"/><circle cx="62" cy="5" r="5" fill="#f1cd6b"/>` },
  halo: { label: 'Angel', art: () => `<ellipse cx="60" cy="15" rx="19" ry="5.500" fill="none" stroke="#ffe08a" stroke-width="4"/><ellipse cx="60" cy="14" rx="19" ry="5.500" fill="none" stroke="#fff" stroke-width="1.200" opacity=".7"/>` },
  horns: { label: 'Devil', art: () => mirror('<path d="M42 36c-9-4-13-13-10-23 3 7 9 10 17 14z" fill="#c8352f"/><path d="M33.500 18c2 5 7 8 13 11" fill="none" stroke="#fff" stroke-width="1.600" stroke-linecap="round" opacity=".35"/>') },
};

const PARTS = { character: CHARACTERS, hair: HAIR, eyes: EYES, mouth: MOUTHS, beard: BEARDS, extra: EXTRAS, hat: HATS, outfit: OUTFITS };

// Looks saved before the redraw, mapped to the closest new one.
const OLD = {
  character: { fish: 'frog', donkey: 'fox', rock: 'bear', potato: 'person' },
  eyes: { crazy: 'wide', shades: 'open', money: 'wide', monocle: 'open' },
  mouth: { moustache: 'smile' },
  hat: { propeller: 'cap', cone: 'party', duck: 'beanie' },
};

function normalize(a, seed = 0) {
  if (!a) return defaultAvatar(seed);
  if (a.outfit) return a;
  const map = (part, fallback) => {
    const key = OLD[part][a[part]] || a[part];
    return PARTS[part][key] ? key : fallback;
  };
  return {
    character: map('character', 'person'),
    tone: 0,
    hair: 'short',
    hairColor: 1,
    eyes: map('eyes', 'open'),
    mouth: map('mouth', 'smile'),
    beard: a.mouth === 'moustache' ? 'handlebar' : 'none',
    extra: { shades: 'shades', monocle: 'monocle' }[a.eyes] || 'none',
    hat: map('hat', 'none'),
    outfit: 'hoodie',
  };
}

function optionsFor(part, character = 'person') {
  return Object.keys(PARTS[part]).filter((k) => {
    const o = PARTS[part][k];
    return !o.hidden && !(o.people && character !== 'person');
  });
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const maybe = (chance, part, character) => (Math.random() < chance ? pick(optionsFor(part, character).slice(1)) : 'none');

// Random look, avoiding characters already at the table while some are free.
function randomAvatar(taken = []) {
  const all = optionsFor('character');
  const free = all.filter((c) => !taken.includes(c));
  // People vary far more than any animal, so they come up more often.
  const character = Math.random() < 0.35 ? 'person' : pick(free.length ? free : all);
  const person = character === 'person';
  return {
    character,
    tone: Math.floor(Math.random() * 6),
    hair: person ? pick(optionsFor('hair')) : 'none',
    hairColor: Math.floor(Math.random() * HAIR_COLORS.length),
    eyes: pick(optionsFor('eyes')),
    mouth: pick(optionsFor('mouth')),
    beard: maybe(person ? 0.4 : 0.12, 'beard', character),
    extra: maybe(0.35, 'extra', character),
    hat: maybe(0.55, 'hat', character),
    outfit: pick(optionsFor('outfit')),
  };
}

function defaultAvatar(i) {
  const at = (part, k = i) => optionsFor(part)[k % optionsFor(part).length];
  return {
    character: at('character'),
    tone: i % 6,
    hair: at('hair', i + 3),
    hairColor: i % HAIR_COLORS.length,
    eyes: at('eyes'),
    mouth: at('mouth'),
    beard: 'none',
    extra: at('extra', i * 3),
    hat: at('hat', i * 5),
    outfit: at('outfit'),
  };
}

const MOODS = {
  asleep: { eyes: 'asleep', mouth: 'flat', extra: '<g fill="#fff" font-family="Limelight,serif"><text x="86" y="32" font-size="18">z</text><text x="98" y="19" font-size="13">z</text></g>' },
  sweat: { extra: '<path d="M88 40c5 7 5 12 0 12s-5-5 0-12zM30 46c4 6 4 10 0 10s-4-4 0-10z" fill="#7fd0f7"/>' },
  joy: { eyes: 'joy', mouth: 'grin' },
};

let uid = 0; // clip paths need an id of their own per drawing

// Returns the avatar as an HTML string. `live` adds idle motion.
function avatarHtml(player, { mood = null, live = false, className = '' } = {}) {
  const a = normalize(player.avatar, player.seatIndex || 0);
  const m = MOODS[mood] || {};
  const who = CHARACTERS[a.character] || CHARACTERS.person;
  const person = who === CHARACTERS.person;
  const skin = who.tones[a.tone] || who.tones[0];
  const hairColor = HAIR_COLORS[a.hairColor] || HAIR_COLORS[0];
  const part = (name, key) => PARTS[name][key] || Object.values(PARTS[name])[0];
  const eyes = part('eyes', m.eyes || a.eyes);
  const mouth = part('mouth', m.mouth || a.mouth);
  const hat = part('hat', a.hat);
  const hair = person ? part('hair', a.hair) : HAIR.none;
  const beard = part('beard', a.beard);
  const fur = person ? hairColor : shade(skin, -0.45);
  const faceInk = who === CHARACTERS.robot ? who.eyeInk : INK;
  const eyeInk = who.eyeInk || INK;
  const brow = who === CHARACTERS.panda ? 'transparent' : who === CHARACTERS.robot ? who.eyeInk : person ? shade(hairColor, -0.15) : shade(skin, -0.5);
  uid += 1;
  const id = `av${uid}`;
  // Hats are drawn for a person's head and flattened hair must not poke out.
  const hairClip = hat.covers ? `clip-path="url(#${id}h)"` : '';
  const fit = who.hat ? `transform="${who.hat}"` : '';
  return `<span class="av ${live ? 'av--live' : ''} ${mood ? `av--${mood}` : ''} ${className}" aria-hidden="true">
    <svg viewBox="0 0 120 120" style="--brow:${brow}">
      <defs>
        <clipPath id="${id}"><path d="M6 62V-30h108v92a54 54 0 0 1-108 0z"/></clipPath>
        <clipPath id="${id}h"><path d="M0 41h120v80H0z"/></clipPath>
        <radialGradient id="${id}g" cx=".35" cy=".25" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></radialGradient>
      </defs>
      <circle cx="60" cy="62" r="54" fill="${PN.escapeHtml(player.colorTag)}"/><circle cx="60" cy="62" r="54" fill="url(#${id}g)"/>
      <g clip-path="url(#${id})"><g class="av-body">
        <g ${hairClip}>${hair.back ? hair.back(hairColor) : ''}</g>
        ${who.body ? who.body(skin) : ''}
        ${person ? `<path d="M50 78h20v16c-4 9-16 9-20 0z" fill="${shade(skin, -0.2)}"/>` : ''}
        ${who.body && a.outfit === 'none' ? '' : part('outfit', a.outfit).art()}
        <g class="av-head">
          ${who.art(skin)}
          ${beard.under && person ? beard.under(shade(hairColor, -0.1)) : ''}
          <g class="av-mouth">${mouth.art(faceInk)}</g>
          ${beard.art(fur)}
          <g class="av-eyes">${eyes.art(eyeInk)}</g>
          <g ${hairClip}>${hair.front(hairColor)}</g>
          ${part('extra', a.extra).art()}
          <g ${fit}>${hat.art()}</g>
          ${m.extra || ''}
        </g>
      </g></g>
    </svg>
  </span>`;
}

// The mood that matches what is happening to a player in the current hand.
function moodFor(player) {
  if (['folded', 'out', 'sitting-out'].includes(player.status) || player.away) return 'asleep';
  if (player.status === 'all-in') return 'sweat';
  return null;
}

// ---- editor ----

const TABS = [
  { part: 'character', label: 'Who' },
  { part: 'hair', label: 'Hair', people: true },
  { part: 'eyes', label: 'Eyes' },
  { part: 'mouth', label: 'Mouth' },
  { part: 'beard', label: 'Beard' },
  { part: 'extra', label: 'Glasses' },
  { part: 'hat', label: 'Hat' },
  { part: 'outfit', label: 'Outfit' },
  { part: 'color', label: 'Color' },
];

// Edits `player.avatar` and `player.colorTag` in place.
function mountAvatarEditor(root, player) {
  let tab = 'character';
  player.avatar = normalize(player.avatar);
  root.innerHTML = `
    <div class="av-editor__preview" data-preview></div>
    <div class="av-editor__tabs" data-tabs></div>
    <div class="av-editor__swatches" data-swatches></div>
    <div class="av-editor__options" data-options></div>
    <button type="button" class="btn btn--block" data-shuffle>${PN.icon('dice')} ${t('Surprise me')}</button>
  `;
  const $ = (sel) => root.querySelector(sel);

  function set(patch) {
    player.avatar = { ...player.avatar, ...patch };
    if (patch.character && patch.character !== 'person' && BEARDS[player.avatar.beard]?.people) player.avatar.beard = 'none';
    render();
  }

  function swatches(colors, active, apply) {
    $('[data-swatches]').innerHTML = colors.map((c, i) => `<button type="button" class="swatch" style="background:${c}" aria-label="${t('Color {n}', { n: i + 1 })}" aria-pressed="${i === active}"></button>`).join('');
    root.querySelectorAll('.swatch').forEach((b, i) => b.addEventListener('click', () => apply(i)));
  }

  function render() {
    const { avatar } = player;
    const person = avatar.character === 'person';
    if (!person && tab === 'hair') tab = 'character';
    $('[data-preview]').innerHTML = avatarHtml(player, { live: true });
    const strip = $('[data-tabs]');
    const scroll = strip.scrollLeft;
    strip.innerHTML = TABS.filter((x) => person || !x.people).map((x) => `<button type="button" data-tab="${x.part}" aria-pressed="${x.part === tab}">${t(x.label)}</button>`).join('');
    strip.scrollLeft = scroll;
    strip.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; render(); }));

    $('[data-swatches]').innerHTML = '';
    if (tab === 'character') swatches(CHARACTERS[avatar.character].tones, avatar.tone, (i) => set({ tone: i }));
    if (tab === 'hair' || (tab === 'beard' && person)) swatches(HAIR_COLORS, avatar.hairColor, (i) => set({ hairColor: i }));

    const host = $('[data-options]');
    if (tab === 'color') {
      host.innerHTML = PN.PLAYER_PALETTE.map((c, i) => `
        <button type="button" class="av-option av-option--color" data-color="${c}" aria-label="${t('Color {n}', { n: i + 1 })}" aria-pressed="${c === player.colorTag}">
          <span style="background:${c}"></span></button>`).join('')
        + `<label class="av-option av-option--custom"><input type="color" value="${PN.escapeHtml(player.colorTag)}" aria-label="${t('Custom color')}" />${t('Custom')}</label>`;
      host.querySelectorAll('[data-color]').forEach((b) => b.addEventListener('click', () => { player.colorTag = b.dataset.color; render(); }));
      host.querySelector('input[type="color"]').addEventListener('change', (e) => { player.colorTag = e.target.value; render(); });
      return;
    }
    // Show what is being chosen, not the hat on top of it.
    const bare = { character: { hat: 'none', extra: 'none' }, hair: { hat: 'none', extra: 'none' }, eyes: { extra: 'none' } }[tab];
    host.innerHTML = optionsFor(tab, avatar.character).map((key) => `
      <button type="button" class="av-option" data-option="${key}" aria-pressed="${avatar[tab] === key}">
        ${avatarHtml({ ...player, avatar: { ...avatar, ...bare, [tab]: key } })}
        <span>${t(PARTS[tab][key].label)}</span>
      </button>`).join('');
    host.querySelectorAll('[data-option]').forEach((b) => b.addEventListener('click', () => set({ [tab]: b.dataset.option })));
  }

  $('[data-shuffle]').addEventListener('click', () => { player.avatar = randomAvatar([player.avatar.character]); render(); });
  render();
}

function openAvatarEditor(player, { title, onDone }) {
  const sheet = PN.openSheet({ title, className: 'sheet--avatar', onClose: onDone });
  mountAvatarEditor(sheet.body, player);
  const done = document.createElement('button');
  done.className = 'btn btn--primary btn--block';
  done.dataset.done = '';
  done.textContent = t('Looks good');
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
