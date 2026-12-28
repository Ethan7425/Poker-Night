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
// is the tick of a system switch. iOS 17.4 to 26.4 also gives it when a script
// flips one during a tap; since 26.5 only a finger can, see fingerSwitch.
const SHORTEST = 15; // anything less can't be felt on many phones
let lastBuzz = 0;
let flipSwitch = null;
let fingerTick = 0; // when a finger last flipped a switch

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
    if (i % 2 === 0) { if (at) setTimeout(tickSwitch, at); else if (Date.now() - fingerTick > 150) tickSwitch(); }
    at += Math.max(ms, 40);
  });
}

// Every button answers with a light tick, unless it already did more.
document.addEventListener('click', (e) => {
  if (e.target.closest?.('button, summary') && Date.now() - lastBuzz > 60) vibrate(SHORTEST);
});

// iPhones: an invisible label over every button, tied to a hidden switch. The
// finger lands on the label, iOS flips the switch and ticks, and the button
// gets its click right after: by then it may remove itself from the page.
function fingerSwitch(button) {
  if (button.querySelector(':scope > .tick')) return;
  const label = document.createElement('label');
  label.className = 'tick';
  label.setAttribute('aria-hidden', 'true');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.tabIndex = -1;
  input.addEventListener('click', (e) => e.stopPropagation());
  label.appendChild(input);
  label.addEventListener('click', (e) => {
    e.stopPropagation();
    if (button.disabled) { e.preventDefault(); return; }
    fingerTick = Date.now();
    setTimeout(() => button.click(), 0);
  });
  if (getComputedStyle(button).position === 'static') button.style.position = 'relative';
  button.appendChild(label);
}

if (!navigator.vibrate && navigator.maxTouchPoints > 0 && 'switch' in document.createElement('input')) {
  new MutationObserver((changes) => changes.forEach(({ target, addedNodes }) => {
    if (!addedNodes.length) return;
    const around = target.closest('button'); // its contents were replaced
    if (around) { if (around.isConnected) fingerSwitch(around); return; }
    addedNodes.forEach((node) => {
      if (node.nodeType !== 1 || !node.isConnected) return;
      if (node.matches('button')) fingerSwitch(node);
      node.querySelectorAll('button').forEach(fingerSwitch);
    });
  })).observe(document.documentElement, { childList: true, subtree: true });
}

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
