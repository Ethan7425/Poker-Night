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

function vibrate(pattern) {
  if (navigator.vibrate) {
    try { navigator.vibrate(pattern); } catch { /* unsupported, ignore */ }
  }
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
