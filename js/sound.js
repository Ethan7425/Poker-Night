// Plays real audio files (sounds/*.wav) shipped with the app, plus haptics.
// Uses HTMLAudioElement rather than fetch()+decodeAudioData because fetch()
// of local files is blocked under file:// (same CORS issue as ES modules),
// while <audio> resource loading isn't — this keeps sound working whether
// the app is opened by double-click or served over http(s).
(function (PN) {

const SOUND_FILES = {
  handoff: 'sounds/handoff.wav',
  check: 'sounds/check.wav',
  raise: 'sounds/raise.wav',
  fold: 'sounds/fold.wav',
  award: 'sounds/award.wav',
  blindup: 'sounds/blindup.wav',
  chip: 'sounds/chip.wav',
};

const cache = {};
function getAudio(name) {
  if (!cache[name]) {
    const a = new Audio(SOUND_FILES[name]);
    a.preload = 'auto';
    cache[name] = a;
  }
  return cache[name];
}

function play(name) {
  const base = getAudio(name);
  try {
    const node = base.cloneNode(true);
    const p = node.play();
    if (p && p.catch) p.catch(() => {});
  } catch { /* unsupported, ignore */ }
}

// Primes every sound on the first user gesture — required by mobile
// Safari/Chrome autoplay policy, and warms the disk/cache so the first
// real play() has no audible delay.
function unlockAudio() {
  Object.keys(SOUND_FILES).forEach((name) => {
    const a = getAudio(name);
    const originalVolume = a.volume;
    a.volume = 0;
    const p = a.play();
    if (p && p.then) p.then(() => { a.pause(); a.currentTime = 0; a.volume = originalVolume; }).catch(() => {});
  });
}

function playHandoffChime() { play('handoff'); }
function playCheckChime() { play('check'); }
function playRaiseChime() { play('raise'); }
function playFoldChime() { play('fold'); }
function playAwardChime() { play('award'); }
function playBlindLevelUp() { play('blindup'); }
function playChipTick() { play('chip'); }

// ---- haptics ----
// Android phones vibrate. iPhones don't let websites do that; the nearest thing
// is the tick of a system switch, which iOS 17.4 to 26.4 also gives when a
// script flips one during a tap. Elsewhere nothing happens.
const SHORTEST = 15; // anything less can't be felt on many phones
let lastBuzz = 0;
let flipSwitch = null;

function tickSwitch() {
  if (flipSwitch === null) {
    const probe = document.createElement('input');
    probe.type = 'checkbox';
    flipSwitch = false;
    if ('switch' in probe) {
      const label = document.createElement('label');
      label.setAttribute('aria-hidden', 'true');
      label.style.display = 'none';
      probe.setAttribute('switch', '');
      label.appendChild(probe);
      document.body.appendChild(label);
      flipSwitch = label;
    }
  }
  if (flipSwitch) flipSwitch.click();
}

// `pattern`: milliseconds on, or [on, off, on, ...].
function vibrate(pattern) {
  lastBuzz = Date.now();
  const list = [].concat(pattern);
  if (navigator.vibrate) {
    try { navigator.vibrate(list.map((ms, i) => (i % 2 ? ms : Math.max(SHORTEST, ms)))); } catch { /* unsupported, ignore */ }
    return;
  }
  let at = 0;
  list.forEach((ms, i) => {
    if (i % 2 === 0) { if (at) setTimeout(tickSwitch, at); else tickSwitch(); }
    at += Math.max(ms, 40);
  });
}

// Every button answers with a light tick, unless it already did more.
document.addEventListener('click', (e) => {
  if (e.target.closest?.('button, summary') && Date.now() - lastBuzz > 60) vibrate(SHORTEST);
});

PN.unlockAudio = unlockAudio;
PN.playHandoffChime = playHandoffChime;
PN.playCheckChime = playCheckChime;
PN.playRaiseChime = playRaiseChime;
PN.playFoldChime = playFoldChime;
PN.playAwardChime = playAwardChime;
PN.playBlindLevelUp = playBlindLevelUp;
PN.playChipTick = playChipTick;
PN.vibrate = vibrate;

})(window.PN = window.PN || {});
