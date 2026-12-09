let ctx;
function tone(freq, start, duration, type = 'sine', gain = 0.18) {
  ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  const t = ctx.currentTime + start;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + duration + 0.05);
}
export const sounds = {
  success() { tone(784, 0, 0.18); tone(1046.5, 0.12, 0.35); },
  checkout() { tone(1046.5, 0, 0.18); tone(784, 0.12, 0.35); },
  error() { tone(220, 0, 0.22, 'square', 0.08); tone(180, 0.22, 0.32, 'square', 0.08); },
  warn() { tone(523, 0, 0.18, 'triangle'); tone(523, 0.22, 0.18, 'triangle'); },
  tap() { tone(1200, 0, 0.04, 'sine', 0.05); },
};
export function play(name, enabled = true) {
  if (!enabled) return;
  try { sounds[name](); } catch (_) { /* audio unavailable */ }
}
