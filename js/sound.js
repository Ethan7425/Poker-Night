// Web Audio tone synthesis + haptics. No external audio assets.
(function (PN) {

let ctx = null;
function getCtx() {
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, startTime, duration, { type = 'sine', gain = 0.15 } = {}) {
  const c = getCtx();
  if (!c) return;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);
  g.gain.setValueAtTime(0, startTime);
  g.gain.linearRampToValueAtTime(gain, startTime + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
  osc.connect(g).connect(c.destination);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
}

// Unlocks the AudioContext on the first user gesture (required by mobile
// Safari/Chrome autoplay policies).
function unlockAudio() {
  getCtx();
}

function playHandoffChime() {
  const c = getCtx();
  if (!c) return;
  const t = c.currentTime;
  tone(660, t, 0.16, { type: 'triangle', gain: 0.12 });
  tone(880, t + 0.1, 0.22, { type: 'triangle', gain: 0.14 });
}

function playCoinChime() {
  const c = getCtx();
  if (!c) return;
  const t = c.currentTime;
  tone(1046, t, 0.09, { type: 'sine', gain: 0.13 });
  tone(1568, t + 0.05, 0.12, { type: 'sine', gain: 0.1 });
}

function playBlindLevelUp() {
  const c = getCtx();
  if (!c) return;
  const t = c.currentTime;
  tone(500, t, 0.15, { type: 'sawtooth', gain: 0.12 });
  tone(400, t + 0.14, 0.15, { type: 'sawtooth', gain: 0.12 });
  tone(300, t + 0.28, 0.25, { type: 'sawtooth', gain: 0.14 });
}

function vibrate(pattern) {
  if (navigator.vibrate) {
    try { navigator.vibrate(pattern); } catch { /* unsupported, ignore */ }
  }
}

PN.unlockAudio = unlockAudio;
PN.playHandoffChime = playHandoffChime;
PN.playCoinChime = playCoinChime;
PN.playBlindLevelUp = playBlindLevelUp;
PN.vibrate = vibrate;

})(window.PN = window.PN || {});
