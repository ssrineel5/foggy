import { median, normalFrom, readEyes, judge, readChallenge, challengeHash, SLOW_MS, TESTS_FOR_NORMAL } from './logic.js';

const $ = id => document.getElementById(id);
const body = document.body;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const TEST_MS = 60000;
let on = false;                         // true while a test is running

/* ---------- Saving on this device ---------- */
const memory = {};
const load = (key, empty) => { try { return JSON.parse(localStorage.getItem(key)) ?? empty; } catch { return memory[key] ?? empty; } };
const save = (key, value) => { memory[key] = value; try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } };
const getTests = () => load('foggy.tests', []);

/* ---------- The 3D lighthouse, with the drawn one as a stand-in ---------- */
let world = null;
const stops = document.getElementsByClassName('chapter');
function follow() {                      // 0 at the top, then 1, 2, 3 as each chapter reaches the middle of the screen
  if (!world) return;
  let from = 0, i = 0;
  for (const c of stops) { const to = c.offsetTop + c.offsetHeight / 2 - innerHeight / 2; if (scrollY < to) return world.scroll(i + (scrollY - from) / (to - from)); from = to; i++; }
  world.scroll(i + (scrollY - from) / innerHeight);
}
import('./scene.js').then(({ createScene }) => {
  const canvas = $('world');
  canvas.addEventListener('scenelost', () => { world = null; body.classList.remove('three'); });
  const made = createScene(canvas, { calm, flash: $('flash') });
  if (on) return;                       // never change the picture in the middle of a test
  world = made; world.view(body.dataset.view, Number(body.dataset.fog ?? 0)); follow(); body.classList.add('three');
}).catch(() => { /* no 3D on this device: the drawing stays */ });
addEventListener('scroll', follow, { passive: true });
const seen = new IntersectionObserver(list => list.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); } }), { threshold: .35 });
document.querySelectorAll('.chapter>div').forEach(c => seen.observe(c));

/* ---------- Small effects ---------- */
function show(view) {
  body.dataset.view = view;
  delete body.dataset.fog;
  for (const id of ['home', 'setup', 'play', 'result']) $(id).hidden = id !== view;
  scrollTo({ top: 0, behavior: 'instant' });
  world?.view(view); follow();
  if (view === 'home') drawHome();
  if (view === 'home' || view === 'result') stopCamera();
  if (view === 'setup') document.querySelector('#setup h2').focus({ preventScroll: true });
}
function replay(el, name) { el.classList.remove(name); void el.offsetWidth; el.classList.add(name); }
function swapText(el, text) { if (el.textContent === text) return; el.textContent = text; replay(el, 'swapping'); }
let toastTimer;
function toast(text) { const t = $('toast'); t.textContent = text; t.classList.add('open'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('open'), 2600); }
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { toast('Copying is blocked in this browser'); return false; }
}
let audio;
function chime() {
  if (!audio) return;
  [523, 784].forEach((hz, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .13;
    o.frequency.value = hz; g.gain.setValueAtTime(.1, t); g.gain.exponentialRampToValueAtTime(.001, t + .5);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .5);
  });
}
function confetti() {
  if (calm) return;
  const c = $('confetti'), x = c.getContext('2d'), w = c.width = innerWidth, h = c.height = innerHeight;
  const colors = ['#ffc145', '#d9ecec', '#6fb0b3', '#fff6d8'];
  const bits = Array.from({ length: 90 }, (_, i) => ({ x: w * .3, y: h * .45, vx: (Math.random() - .35) * 15, vy: -Math.random() * 15 - 4, r: Math.random() * 6, s: 5 + Math.random() * 6, c: colors[i % 4] }));
  const began = performance.now(); let last = began;
  (function frame(now) {
    const k = Math.min(3, (now - last) / 16.7); last = now;
    x.clearRect(0, 0, w, h);
    if (now - began > 2600) return;
    x.globalAlpha = Math.min(1, (2600 - (now - began)) / 700);
    for (const b of bits) {
      b.vy += .42 * k; b.vx *= .985 ** k; b.x += b.vx * k; b.y += b.vy * k; b.r += .12 * k;
      x.save(); x.translate(b.x, b.y); x.rotate(b.r); x.fillStyle = b.c; x.fillRect(-b.s / 2, -b.s / 3, b.s, b.s * .6 * Math.abs(Math.cos(b.r)) + 1); x.restore();
    }
    requestAnimationFrame(frame);
  })(began);
}

/* ---------- Home ---------- */
const challenge = readChallenge(location.hash);
if (challenge) {
  const friends = load('foggy.friends', []).filter(f => f.name !== challenge.name);
  save('foggy.friends', [challenge, ...friends].slice(0, 6));
  $('dare').textContent = `${challenge.name} got ${challenge.ms} ms. Can you beat it?`;
  $('dare').hidden = false;
}
const make = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };
function drawHome() {
  const tests = getTests().slice(-4).reverse(), friends = load('foggy.friends', []);
  $('none').hidden = !!tests.length; $('stack').hidden = !tests.length;
  $('stack').replaceChildren(...tests.map((t, i) => {
    const card = document.createElement('article'); card.style.setProperty('--i', i);
    const when = new Date(t.at);
    card.append(make('b', `${t.ms} ms`), make('span', ['Clear', 'A little foggy', 'Foggy'][t.level]), make('span', when.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ', ' + when.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })));
    return card;
  }));
  $('friends').hidden = !friends.length;
  document.querySelector('.avatars').replaceChildren(...friends.map(f => {
    const li = make('li', [...f.name][0].toUpperCase()); li.tabIndex = 0; li.append(make('span', `${f.name}, ${f.ms} ms`)); return li;
  }));
}
$('stack').addEventListener('click', () => $('stack').classList.toggle('open'));
$('stack').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('stack').classList.toggle('open'); } });
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => show(b.dataset.go)));

/* ---------- Drop-down menu ---------- */
const plans = ['Nothing special', 'Drive', 'Take a test', 'Play a game', 'Start a shift'];
const menu = document.querySelector('.menu'), list = $('whatList');
let plan = 0, active = 0;
plans.forEach((p, i) => { const li = make('li', p); li.id = 'plan' + i; li.setAttribute('role', 'option'); li.addEventListener('click', () => choose(i)); li.addEventListener('pointermove', () => mark(i)); list.append(li); });
function mark(i) { active = (i + plans.length) % plans.length; [...list.children].forEach((li, n) => { li.classList.toggle('on', n === active); li.setAttribute('aria-selected', n === plan); }); list.setAttribute('aria-activedescendant', 'plan' + active); }
function openMenu(open) { menu.classList.toggle('open', open); $('what').setAttribute('aria-expanded', open); if (open) { mark(plan); list.focus(); } }
function choose(i) { plan = i; swapText($('whatText'), plans[i]); openMenu(false); $('what').focus(); }
mark(0);
$('what').addEventListener('click', () => openMenu(true));
list.addEventListener('keydown', e => {
  const move = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: plans.length - 1 }[e.key];
  if (move !== undefined) { e.preventDefault(); mark(move); }
  else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
  else if (e.key === 'Escape') { openMenu(false); $('what').focus(); }
  else if (e.key === 'Tab') openMenu(false);
});
document.addEventListener('pointerdown', e => { if (!menu.contains(e.target)) openMenu(false); });

/* ---------- Eye check: Google MediaPipe, running on this device ---------- */
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
let finder = null, stream = null, eyesOn = false, eyeRun = 0;
const eye = document.querySelector('.eye');
function eyeSay(text, state = '') {
  eye.classList.toggle('loading', state === 'loading'); eye.classList.toggle('ready', state === 'ready');
  $('eyeText').textContent = text; $('eyeText').classList.toggle('shimmer', state === 'loading');
}
function eyesShut() {
  const cam = $('cam');
  if (cam.readyState < 2) return null;
  const shapes = finder.detectForVideo(cam, performance.now()).faceBlendshapes?.[0]?.categories;
  if (!shapes) return null;
  const score = name => shapes.find(s => s.categoryName === name)?.score ?? 0;
  return (score('eyeBlinkLeft') + score('eyeBlinkRight')) / 2 > .5;
}
function stopCamera() {
  eyeRun++; stream?.getTracks().forEach(t => t.stop()); stream = null; eyesOn = false; $('cam').srcObject = null;
  $('eyeBtn').disabled = false; $('eyeBtn').firstChild.textContent = 'Turn on eye check';
  eyeSay('Eye check is off. Turn it on for a fuller result.');
}
$('eyeBtn').addEventListener('click', async () => {
  if (stream) return stopCamera();
  const run = ++eyeRun, late = () => run !== eyeRun;
  $('eyeBtn').disabled = true; eyeSay('Getting the eye check ready…', 'loading');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera');
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } }, audio: false });
    if (late()) return s.getTracks().forEach(t => t.stop());
    stream = s; $('cam').srcObject = s; await $('cam').play();
    if (!finder) {
      const { FaceLandmarker, FilesetResolver } = await import(MP + '/vision_bundle.mjs');
      const files = await FilesetResolver.forVisionTasks(MP + '/wasm');
      const options = delegate => ({ baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true });
      try { finder = await FaceLandmarker.createFromOptions(files, options('GPU')); }
      catch { finder = await FaceLandmarker.createFromOptions(files, options('CPU')); }
    }
    let found = false;
    for (let i = 0; i < 40 && !found && !late(); i++) { found = eyesShut() !== null; await new Promise(r => setTimeout(r, 120)); }
    if (late()) return;
    if (!found) { stopCamera(); eyeSay("Couldn't find your face. Get into better light and try again."); return; }
    eyesOn = true; eyeSay('Got you. The video stays on this device.', 'ready'); swapText($('eyeBtn').firstChild, 'Turn off');
  } catch (err) {
    if (late()) return;
    stopCamera();
    eyeSay(err.name === 'NotAllowedError' ? 'The camera is blocked. Allow it in your browser, or carry on without it.' : "The eye check couldn't start. You can carry on without it.");
  } finally { if (!late()) $('eyeBtn').disabled = false; }
});

/* ---------- The 60-second test ---------- */
let taps, early, missed, lit, litAt, lightDue, endsAt, timer, raf, frames, lastLook;
const wait = ms => new Promise(r => { timer = setTimeout(r, ms); });
function lamp(state) { lit = state; body.classList.toggle('lit', state); }
function queueLight() {
  const gap = 1500 + Math.random() * 3000;
  lightDue = performance.now() + gap;
  if (lightDue > endsAt - 1600) { lightDue = Infinity; return; }
  timer = setTimeout(() => {
    litAt = 0; lamp(true);
    requestAnimationFrame(now => { litAt = now; });
    timer = setTimeout(() => { missed++; lamp(false); $('hint').textContent = 'You missed one'; queueLight(); }, 1500);
  }, gap);
}
function tick() {
  if (!on) return;
  const now = performance.now(), left = endsAt - now;
  document.querySelector('.bar i').style.transform = `scaleX(${Math.min(1, 1 - left / TEST_MS)})`;
  if (left <= 0) return finish();
  // Look at the eyes only while the lamp is off, so the AI can't slow down a tap.
  if (eyesOn && !lit && now - lastLook > 80 && lightDue - now > 120) {
    lastLook = now;
    try { frames.push({ t: now, shut: eyesShut() }); } catch { eyesOn = false; }
  }
  raf = requestAnimationFrame(tick);
}
async function begin() {
  try { audio ??= new AudioContext(); audio.resume(); } catch { /* no sound */ }
  taps = []; frames = []; early = missed = lastLook = 0; lamp(false); lightDue = Infinity;
  document.querySelector('.bar i').style.transform = 'scaleX(0)';
  const wantEyes = eyesOn; show('play'); eyesOn = wantEyes; $('play').focus();
  for (const n of ['3', '2', '1']) { swapText($('hint'), n); await wait(800); if (body.dataset.view !== 'play') return; }
  swapText($('hint'), 'Wait for the light');
  on = true; endsAt = performance.now() + TEST_MS; queueLight(); tick();
}
function tap(at) {
  if (!on) return;
  if (!lit) { early++; $('hint').textContent = 'Too early'; return; }
  const ms = Math.round(at - litAt);
  if (!litAt || ms < 100) { early++; $('hint').textContent = 'Too early'; } else { taps.push(ms); $('hint').textContent = ms + ' ms'; }
  clearTimeout(timer); lamp(false); queueLight();
}
function halt() { on = false; clearTimeout(timer); cancelAnimationFrame(raf); lamp(false); }
$('play').addEventListener('pointerdown', e => { if (e.isPrimary) { e.preventDefault(); tap(e.timeStamp); } });
$('play').addEventListener('keydown', e => {
  if (e.key === 'Escape') { halt(); show('home'); }
  else if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); tap(e.timeStamp); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && body.dataset.view === 'play') { halt(); show('home'); toast('Test stopped because you left the page'); } });
$('begin').addEventListener('click', begin);
$('again').addEventListener('click', () => show('setup'));

/* ---------- Result ---------- */
let current = null;
function finish() {
  halt();
  if (taps.length < 6) {
    show('setup'); toast('Not enough taps to score. Tap each time the lamp lights up.'); return;
  }
  const tests = getTests(), normal = normalFrom(tests);
  const now = { ms: Math.round(median(taps)), slow: taps.filter(t => t > SLOW_MS).length + missed, early, answered: taps.length, eyes: frames.length ? readEyes(frames) : null, looked: frames.length > 0, rested: $('rested').checked, at: Date.now() };
  const verdict = judge(now, normal);
  tests.push({ ...now, level: verdict.level }); save('foggy.tests', tests.slice(-60));
  const restedCount = tests.filter(t => t.rested).length;
  draw(now, verdict, normal, plan, restedCount);
  chime();
  if (verdict.level === 0 && (now.rested && restedCount === TESTS_FOR_NORMAL) || (challenge && now.ms < challenge.ms)) confetti();
}
function draw(now, { level, change, heavyEyes }, normal, plan, restedCount, sample = false) {
  show('result'); body.dataset.fog = level; world?.view('result', level); current = now;
  $('badge').hidden = !sample; $('after').hidden = $('share').hidden = sample;
  const big = change === null ? String(now.ms) : Math.abs(change) + '%';
  $('num').replaceChildren(...[...big].map((c, i) => { const s = make('i', c); s.style.setProperty('--i', i); return s; }));
  $('num').setAttribute('aria-label', big);
  $('unit').textContent = change === null ? 'ms to react' : change > 0 ? 'slower than your normal' : change < 0 ? 'faster than your normal' : 'the same as your normal';
  $('verdict').textContent = level === 2 ? 'Stop and rest. You look foggy.' : level === 1 ? "You're a little foggy" : change === null ? 'Got it. No clear signs of fog.' : "You're close to your normal";
  const need = TESTS_FOR_NORMAL - restedCount;
  $('meaning').textContent = normal ? `You took ${now.ms} ms to react. Your normal is ${Math.round(normal.ms)} ms.`
    : need > 0 ? `Take ${need} more ${need === 1 ? 'test' : 'tests'} while rested, with the rested box ticked, and Foggy will know your normal.`
    : 'Foggy now knows your normal. From here on, it can tell you when you slow down.';
  $('r1').textContent = now.answered; $('r2').textContent = now.slow; $('r3').textContent = now.early;
  $('r4').textContent = now.eyes ? (heavyEyes ? 'Closing for longer' : 'Looking alert') : now.looked ? "Couldn't see them" : 'Not checked';
  const rest = level === 2;
  $('advice').textContent = [
    rest ? 'Take a real break before anything that needs focus.' : level ? 'Get up, drink some water and take five minutes.' : 'Go ahead, and test again if you start to feel slow.',
    rest ? "Don't drive now. Ask someone else, or wait until you've slept." : level ? "Don't start driving yet. Rest first, or let someone else drive." : "Foggy can't tell you that you're safe to drive. If you feel tired, don't.",
    rest ? "Rest your eyes before the test if you can, and read each question twice." : level ? 'Take five minutes away from the screen, then read each question twice.' : 'Good time to start. Read each question once, calmly.',
    rest ? "Sit this one out if you can. You'll react slower and get hurt more easily." : level ? 'Warm up for longer than usual before you play.' : "You're ready to play.",
    rest ? "Tell someone you're too tired for risky jobs, and ask for a break." : level ? 'Start with the simple jobs and take your break early.' : 'Good time to start. Check again halfway through.',
  ][plan];
  const beat = challenge && !sample ? (now.ms < challenge.ms ? `You beat ${challenge.name} by ${challenge.ms - now.ms} ms. ` : '') : '';
  if (beat) $('advice').textContent = beat + $('advice').textContent;
  $('quote').textContent = `I reacted in ${now.ms} ms. How foggy are you?`;
  $('like').setAttribute('aria-pressed', 'false'); setPlus(false); $('nameErr').textContent = '';
  $('verdict').focus({ preventScroll: true });
}
$('sample').addEventListener('click', () => {
  const now = { ms: 361, slow: 3, early: 1, answered: 17, eyes: { shutShare: .21, longBlinks: 3 }, looked: true }, normal = { ms: 288, shutShare: .06 };
  draw(now, judge(now, normal), normal, 2, 3, true);
});
$('like').addEventListener('click', () => {
  const yes = $('like').getAttribute('aria-pressed') !== 'true'; $('like').setAttribute('aria-pressed', yes);
  const tests = getTests(); if (tests.length) { tests.at(-1).agreed = yes; save('foggy.tests', tests); }
});
function setPlus(open) { $('plus').classList.toggle('open', open); $('plusBtn').setAttribute('aria-expanded', open); }
$('plusBtn').addEventListener('click', () => setPlus(!$('plus').classList.contains('open')));
$('copy').addEventListener('click', async () => {
  if (!await copy($('quote').textContent + ' ' + location.origin + location.pathname)) return;
  $('copy').classList.add('done'); toast('Result copied'); setTimeout(() => $('copy').classList.remove('done'), 1800);
});
let sure = 0;
$('wipe').addEventListener('click', () => {
  if (Date.now() - sure > 4000) { sure = Date.now(); toast('Tap again to delete all your tests for good'); return; }
  sure = 0; save('foggy.tests', []); show('home'); toast('All your tests are deleted');
});

/* ---------- Challenge a friend ---------- */
const nameBox = $('name');
nameBox.value = load('foggy.name', '');
const syncClear = () => { $('clear').hidden = !nameBox.value; };
syncClear();
nameBox.addEventListener('input', () => { syncClear(); $('nameErr').textContent = ''; nameBox.removeAttribute('aria-invalid'); });
$('clear').addEventListener('click', () => {
  const ghost = make('span', nameBox.value); ghost.className = 'ghost'; nameBox.parentElement.append(ghost); setTimeout(() => ghost.remove(), 500);
  nameBox.value = ''; syncClear(); nameBox.focus();
});
$('share').addEventListener('submit', async e => {
  e.preventDefault();
  const name = nameBox.value.trim(), label = $('share').querySelector('.btn span');
  if (!name) { $('nameErr').textContent = 'Add a nickname first, so your friend knows who it is.'; nameBox.setAttribute('aria-invalid', 'true'); replay(nameBox.parentElement, 'shake'); nameBox.focus(); return; }
  save('foggy.name', name);
  if (!await copy(location.origin + location.pathname + challengeHash(name, current.ms))) return;
  swapText(label, 'Copied'); toast('Link copied. Send it to a friend.'); setTimeout(() => swapText(label, 'Copy challenge link'), 1900);
});

/* ---------- Tilt toward the pointer ---------- */
const slab = document.querySelector('.slab');
if (!calm && matchMedia('(hover:hover)').matches) {
  slab.addEventListener('pointermove', e => { const r = slab.getBoundingClientRect(); slab.style.transform = `perspective(900px) rotateX(${(.5 - (e.clientY - r.top) / r.height) * 7}deg) rotateY(${((e.clientX - r.left) / r.width - .5) * 7}deg)`; });
  slab.addEventListener('pointerleave', () => { slab.style.transform = ''; });
}
drawHome();
