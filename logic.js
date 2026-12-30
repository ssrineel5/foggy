// Foggy's rules, kept separate from the page so they are easy to read and test.

export const SLOW_MS = 500;          // a tap slower than this counts as a slow tap
export const TESTS_FOR_NORMAL = 3;   // rested tests needed before Foggy can compare
const LONG_BLINK_MS = 400;           // eyes shut this long is more than a normal blink

export function median(list) {
  if (!list.length) return 0;
  const s = [...list].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// "Normal" is the middle result of the last 5 tests taken while feeling rested.
export function normalFrom(tests) {
  const rested = tests.filter(t => t.rested).slice(-5);
  if (rested.length < TESTS_FOR_NORMAL) return null;
  const eyes = rested.filter(t => t.eyes).map(t => t.eyes.shutShare);
  return { ms: median(rested.map(t => t.ms)), shutShare: eyes.length ? median(eyes) : null };
}

// frames: [{ t: time in ms, shut: true, false, or null when no face was seen }]
export function readEyes(frames) {
  const seen = frames.filter(f => f.shut !== null);
  if (frames.length < 30 || seen.length / frames.length < 0.6) return null;
  let longBlinks = 0, start = null, last = null;
  const close = () => {
    if (start !== null && last - start >= LONG_BLINK_MS) longBlinks++;
    start = null;
  };
  for (const f of frames) {
    if (last !== null && f.t - last > 300) close();   // gap in the video: don't join blinks
    if (f.shut) { if (start === null) start = f.t; } else close();
    last = f.t;
  }
  close();
  return { shutShare: seen.filter(f => f.shut).length / seen.length, longBlinks };
}

// Returns level 0 (clear), 1 (a little foggy) or 2 (foggy), plus the facts behind it.
export function judge({ ms, slow, eyes }, normal) {
  const change = normal ? Math.round((ms / normal.ms - 1) * 100) : null;
  let level = 0;
  if (slow >= 2 || (change !== null && change >= 8)) level = 1;
  if (slow >= 4 || (change !== null && change >= 20)) level = 2;
  const usual = normal?.shutShare ?? null;
  const heavyEyes = !!eyes && (eyes.longBlinks >= 2 || (usual !== null && eyes.shutShare > usual + 0.08));
  if (heavyEyes) level = Math.min(2, level + 1);
  return { level, change, heavyEyes };
}

// Challenge links look like #c=Maya.291 and never reach a server.
export function readChallenge(hash) {
  const m = /^#c=([^.]{1,60})\.(\d{2,4})$/.exec(hash);
  if (!m) return null;
  let name;
  try { name = decodeURIComponent(m[1]).trim().slice(0, 16); } catch { return null; }
  const ms = Number(m[2]);
  return name && ms >= 100 && ms <= 1500 ? { name, ms } : null;
}

export const challengeHash = (name, ms) =>
  '#c=' + encodeURIComponent(name.trim().slice(0, 16)).replace(/\./g, '%2E') + '.' + ms;
