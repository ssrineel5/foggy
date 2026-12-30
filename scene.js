// The 3D lighthouse. Everything here is built in code: no downloaded models or photos.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js';

const LAMP_Y = 14.35;
const col = hex => new THREE.Color(hex);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);

/* ---------- Shared shader code ---------- */
const NOISE = `
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return v;}`;
const SKY = `
uniform vec3 uHorizon,uMid,uZenith;uniform vec3 uMoon;
vec3 sky(vec3 d){float h=clamp(d.y,0.,1.);
  vec3 c=mix(uHorizon,uMid,smoothstep(0.,.2,h));c=mix(c,uZenith,smoothstep(.1,.75,h));
  float m=max(dot(d,uMoon),0.);return c+uHorizon*(pow(m,6.)*.35+pow(m,60.)*.5);}`;
const OUT = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;

/* ---------- Painted surface for the tower ---------- */
function towerMaps() {
  const S = 1024, make = () => Object.assign(document.createElement('canvas'), { width: S, height: S });
  const color = make(), bump = make(), c = color.getContext('2d'), b = bump.getContext('2d');
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  c.fillStyle = '#e4efee'; c.fillRect(0, 0, S, S);
  b.fillStyle = '#909090'; b.fillRect(0, 0, S, S);
  for (const [y, h] of [[.2, .19], [.6, .19]]) { c.fillStyle = '#1d565b'; c.fillRect(0, y * S, S, h * S); }
  for (let row = 0; row < 46; row++) {                       // courses of stone under the paint
    const y = row * S / 46;
    b.fillStyle = 'rgba(50,50,50,.6)'; b.fillRect(0, y, S, 2);
    for (let i = 0; i < 26; i++) b.fillRect((i + (row % 2) / 2) * S / 26, y, 2, S / 46);
    c.fillStyle = 'rgba(8,40,44,.07)'; c.fillRect(0, y, S, 1.5);
  }
  for (let i = 0; i < 420; i++) {                            // rain streaks
    const x = rnd() * S, y = rnd() * S, h = 40 + rnd() * 240, g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(10,48,52,0)'); g.addColorStop(.25, `rgba(10,48,52,${.03 + rnd() * .08})`); g.addColorStop(.65, 'rgba(10,48,52,.03)'); g.addColorStop(1, 'rgba(10,48,52,0)');
    c.fillStyle = g; c.fillRect(x, y, 1 + rnd() * 7, h);
  }
  for (let i = 0; i < 5000; i++) { const v = 90 + rnd() * 110 | 0; b.fillStyle = `rgba(${v},${v},${v},.35)`; b.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 5, 1 + rnd() * 4); }
  for (let i = 0; i < 260; i++) {                            // worn paint near the sea
    const y = S - rnd() ** 2 * S * .3; c.fillStyle = `rgba(14,52,55,${.05 + rnd() * .16})`; c.beginPath(); c.ellipse(rnd() * S, y, 4 + rnd() * 26, 2 + rnd() * 9, 0, 0, 7); c.fill();
  }
  return [color, bump].map((cv, i) => { const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; if (!i) t.colorSpace = THREE.SRGBColorSpace; return t; });
}
function glowMap() {
  const cv = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), c = cv.getContext('2d');
  const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (let i = 0; i <= 16; i++) { const t = i / 16; g.addColorStop(t, `rgba(255,255,255,${((1 - t) ** 3.2).toFixed(4)})`); }
  c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(cv);
}
// Simple 3D noise for shaping the rocks
const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function n3(x, y, z) {
  const i = [x, y, z].map(Math.floor), f = [x - i[0], y - i[1], z - i[2]].map(ease); let v = 0;
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) v += h3(i[0] + a, i[1] + b, i[2] + c) * (a ? f[0] : 1 - f[0]) * (b ? f[1] : 1 - f[1]) * (c ? f[2] : 1 - f[2]);
  return v;
}

export function createScene(canvas, { calm = false, flash } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const small = Math.min(innerWidth, innerHeight) < 600;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, .1, 900);
  const time = { value: 0 }, lampPower = { value: 1 }, fogAmount = { value: .5 };
  const moon = new THREE.Vector3(-.55, .42, -.62).normalize();
  const skyU = { uHorizon: { value: col('#4d8286') }, uMid: { value: col('#174246') }, uZenith: { value: col('#041a1e') }, uMoon: { value: moon } };
  const warm = col('#ffb63d');
  scene.fog = new THREE.FogExp2(col('#4d8286'), .008);

  /* Sky, stars, and the light it throws on metal and glass */
  const dome = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: skyU,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: SKY + `varying vec3 d;void main(){gl_FragColor=vec4(sky(normalize(d)),1.);${OUT}}` }));
  const pm = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(); envScene.add(dome);
  scene.environment = pm.fromScene(envScene, .02, .1, 900).texture; scene.environmentIntensity = .85; scene.add(dome); pm.dispose();
  const stars = new Float32Array(500 * 3);
  for (let i = 0; i < 500; i++) { const a = h3(i, 1, 2) * 6.283, y = .16 + h3(i, 5, 3) * .8, r = Math.sqrt(Math.max(0, 1 - y * y)); stars.set([Math.cos(a) * r * 600, y * 600, Math.sin(a) * r * 600], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(stars, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: '#cfe9ea', size: 1.5, sizeAttenuation: false, transparent: true, opacity: .5, fog: false, depthWrite: false })));

  /* Lights */
  const key = new THREE.DirectionalLight('#a9dadd', 2.1); key.position.set(-24, 26, 18); key.target.position.set(0, 7, 0);
  key.castShadow = true; key.shadow.mapSize.setScalar(small ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 5, far: 80 }); renderer.shadowMap.autoUpdate = false; key.shadow.bias = -.0006; key.shadow.normalBias = .03;
  scene.add(key, key.target, new THREE.HemisphereLight('#7fb4b8', '#06201f', .5));
  const lampLight = new THREE.PointLight(warm, 26, 60, 1.25); lampLight.position.y = LAMP_Y; scene.add(lampLight);

  /* Sea */
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1300, 1300), new THREE.ShaderMaterial({
    uniforms: { ...skyU, uT: time, uLamp: lampPower, uFog: fogAmount, uWarm: { value: warm } },
    vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: NOISE + SKY + `uniform float uT,uLamp,uFog;uniform vec3 uWarm;varying vec3 w;
      float wave(vec2 p){return fbm(p*.16+vec2(uT*.05,uT*.03))*1.5+noise(p*.85+vec2(-uT*.22,uT*.16))*.34+noise(p*2.3+uT*.4)*.09;}
      void main(){
        vec3 v=cameraPosition-w;float dist=length(v);v/=dist;
        float e=.12+dist*.004,calm=1./(1.+dist*.022);
        float a=wave(w.xz),dx=wave(w.xz+vec2(e,0))-a,dz=wave(w.xz+vec2(0,e))-a;
        vec3 n=normalize(vec3(-dx/e*calm*.8,1.,-dz/e*calm*.8));
        float f=.03+.97*pow(1.-max(dot(n,v),0.),5.);
        vec3 r=reflect(-v,n);r.y=abs(r.y);
        vec3 c=mix(uZenith*.75+uMid*.1,sky(r),clamp(f,0.,1.));
        vec3 toLamp=vec3(0.,${LAMP_Y.toFixed(2)},0.)-w;float ld=length(toLamp);toLamp/=ld;
        c+=uWarm*uLamp*(pow(max(dot(r,toLamp),0.),70.)*2.6+pow(max(dot(r,toLamp),0.),9.)*.11)/(1.+ld*.02);
        c+=vec3(.6,.85,.86)*pow(max(dot(r,uMoon),0.),160.)*.9;
        float ring=length(w.xz*vec2(.82,1.)+vec2(noise(w.xz*.5+uT*.1)*1.8-.9))-6.6;
        float foam=smoothstep(1.5,0.,abs(ring))*smoothstep(.42,.75,noise(w.xz*2.6+uT*.35)+noise(w.xz*6.)*.35);
        c=mix(c,vec3(.36,.52,.53),foam*.55);
        float haze=1.-exp(-pow(dist*(.0062+uFog*.006),1.5));
        c=mix(c,sky(vec3(-v.x,.012,-v.z)),haze);
        gl_FragColor=vec4(c,1.);${OUT}}` }));
  sea.rotation.x = -Math.PI / 2; scene.add(sea);

  /* Rocks */
  const rockMat = new THREE.MeshStandardMaterial({ color: '#16383b', roughness: .82, metalness: .05 });
  function rock(x, z, r, squash, s) {
    const g = new THREE.SphereGeometry(r, small ? 72 : 110, small ? 48 : 72), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) / r, b = p.getY(i) / r, c = p.getZ(i) / r;
      let k = .72 + n3(a * 1.7 + s, b * 1.7, c * 1.7) * .5 + Math.abs(n3(a * 4 + s, b * 4, c * 4) - .5) * .34 + Math.abs(n3(a * 10, b * 10 + s, c * 10) - .5) * .11 + n3(a * 26, b * 26, c * 26 + s) * .025;
      let y = b * r * k * squash; if (!s) y = Math.min(y, 2.25 + (y - 2.25) * .16 + (n3(a * 9, 4, c * 9) - .5) * .16);          // flat top for the tower
      p.setXYZ(i, a * r * k, y, c * r * k);
    }
    g.computeVertexNormals(); const m = new THREE.Mesh(g, rockMat); m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; scene.add(m);
  }
  rock(0, 0, 6.8, .5, 0); rock(-6.6, 2.6, 2.4, .5, 3.1); rock(6.4, -2.2, 2.6, .55, 5.7); rock(9.6, 3.4, 1.3, .45, 8.2); rock(-9.8, -1.4, 1.1, .5, 2.4);

  /* Tower */
  const house = new THREE.Group(); scene.add(house);
  const add = (g, m, y = 0, shadow = true) => { const o = new THREE.Mesh(g, m); o.position.y = y; o.castShadow = o.receiveShadow = shadow; house.add(o); return o; };
  const lathe = (pts, seg = 96) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  const [map, bumpMap] = towerMaps();
  const wall = new THREE.MeshPhysicalMaterial({ map, bumpMap, bumpScale: 1.1, roughness: .58, clearcoat: .22, clearcoatRoughness: .45 });
  const iron = new THREE.MeshStandardMaterial({ color: '#0c2f33', roughness: .34, metalness: .85 });
  const trim = new THREE.MeshStandardMaterial({ color: '#cfe0df', roughness: .5 });
  const brass = new THREE.MeshStandardMaterial({ color: '#c79a4b', roughness: .24, metalness: 1 });
  const radius = t => lerp(2.05, 1.08, 1 - (1 - t) ** 1.55);
  add(lathe(Array.from({ length: 49 }, (_, i) => [radius(i / 48), 2 + i / 48 * 10.6]), 128), wall);
  add(lathe([[2.5, 1.7], [2.5, 2.05], [2.42, 2.12], [2.2, 2.2], [2.12, 2.42], [2, 2.5]]), trim);
  add(lathe([[1.06, 12.35], [1.12, 12.5], [1.16, 12.62], [1.42, 12.84], [1.72, 12.98], [1.8, 13.02], [1.8, 13.16], [1.74, 13.2], [.8, 13.2]]), trim);
  add(lathe([[1.0, 13.18], [1.0, 13.62], [.96, 13.68], [.86, 13.68]]), iron);
  add(lathe([[1.0, 15.06], [1.12, 15.08], [1.16, 15.16], ...Array.from({ length: 17 }, (_, i) => { const a = i / 16 * 1.42; return [1.05 * Math.cos(a), 15.2 + Math.sin(a) * .84]; }), [.13, 16.16], [.2, 16.26], [.2, 16.36], [.1, 16.46], [.03, 16.5], [.025, 17.3], [0, 17.34]]), iron);
  // Railing
  for (const [y, r] of [[13.52, .018], [13.82, .018], [14.1, .03]]) { const t = add(new THREE.TorusGeometry(1.7, r, 10, 96), iron, y); t.rotation.x = Math.PI / 2; }
  const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(.02, .024, .94, 8), iron, 28), m4 = new THREE.Matrix4();
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; post.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * 1.7, 13.65, Math.sin(a) * 1.7)); }
  post.castShadow = true; house.add(post);
  // Lantern room: bars and glass
  const bars = new THREE.InstancedMesh(new THREE.CylinderGeometry(.026, .026, 1.42, 8), iron, 10);
  for (let i = 0; i < 10; i++) { const a = (i + .5) / 10 * Math.PI * 2; bars.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * .92, 14.37, Math.sin(a) * .92)); }
  house.add(bars);
  add(new THREE.CylinderGeometry(.9, .9, 1.4, 64, 1, true), new THREE.MeshPhysicalMaterial({ color: '#bfe3e4', roughness: .03, metalness: 0, transparent: true, opacity: .13, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 2.4, specularIntensity: 1 }), 14.37, false).renderOrder = 6;
  // The lens: stacked glass rings, like a real Fresnel lens
  const rings = [];
  for (let i = -7; i <= 7; i++) { const y = i * .068, r = .43 * Math.cos(i / 7 * .92) + .02; rings.push([r - .05, y - .034], [r, y - .006], [r - .045, y + .033]); }
  const lensMat = new THREE.MeshPhysicalMaterial({ color: '#ffe3ab', emissive: warm, emissiveIntensity: .8, roughness: .06, metalness: .1, transparent: true, opacity: .62, side: THREE.DoubleSide, clearcoat: 1, envMapIntensity: 2, depthWrite: false });
  const lens = add(lathe(rings, 12), lensMat, LAMP_Y, false); lens.renderOrder = 4; lens.material.flatShading = false;
  for (const y of [-.53, .53]) add(new THREE.CylinderGeometry(.3, .34, .06, 48), brass, LAMP_Y + y);
  add(new THREE.CylinderGeometry(.09, .16, .5, 24), brass, 13.84);
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#fff4d6', toneMapped: false }), bulb = add(new THREE.SphereGeometry(.15, 24, 16), bulbMat, LAMP_Y, false);
  // Door and windows
  const lit = new THREE.MeshStandardMaterial({ color: '#2a1c08', emissive: warm, emissiveIntensity: 1.5, roughness: .3 });
  function opening(y, w, h, angle, mat) {
    const r = radius((y - h / 2 - 2) / 10.6) + .02, g = new THREE.Group();
    const s = new THREE.Shape(); s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2 - w / 2); s.absarc(0, h / 2 - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, -h / 2);
    const inner = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: false, curveSegments: 20 }), mat);
    const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .06, bevelEnabled: true, bevelSize: .055, bevelThickness: .03, curveSegments: 20 }), trim);
    frame.castShadow = true; inner.position.z = .015; g.add(frame, inner); g.position.set(Math.sin(angle) * (r - .06), y, Math.cos(angle) * (r - .06)); g.rotation.y = angle; house.add(g);
  }
  opening(3.42, .82, 1.6, .35, iron); opening(6.1, .34, .74, .1, lit); opening(9, .3, .66, -.25, lit); opening(11.3, .26, .54, .3, lit);

  /* Glow and beams */
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap(), color: warm, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, fog: false })); glow.position.y = LAMP_Y; glow.renderOrder = 8; scene.add(glow);
  const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow.material.map, color: '#fff1cc', blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, fog: false })); core.position.y = LAMP_Y; core.renderOrder = 9; scene.add(core);
  const beams = new THREE.Group(); beams.position.y = LAMP_Y; scene.add(beams);
  const beamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: time, uP: lampPower, uWarm: { value: warm }, uGain: { value: 1 } },
    vertexShader: 'varying float k;varying vec3 n,v,w;void main(){k=uv.y;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;n=normalize(mat3(modelMatrix)*normal);v=normalize(cameraPosition-p.xyz);gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: NOISE + `uniform float uT,uP,uGain;uniform vec3 uWarm;varying float k;varying vec3 n,v,w;
      void main(){float edge=pow(abs(dot(normalize(n),normalize(v))),3.2),far=k;
        float a=edge*pow(1.-far,1.7)*smoothstep(0.,.02,far)*(.6+.7*fbm(w.xz*.09+w.y*.2+uT*.05));
        gl_FragColor=vec4(mix(uWarm,vec3(1.,.72,.5),.55)*a*uP*uGain*.2,1.);${OUT}}` });
  for (const side of [0, Math.PI]) {
    const g = new THREE.CylinderGeometry(6.5, .34, 74, 160, 1, true); g.translate(0, 37, 0); g.rotateZ(-Math.PI / 2);
    const b = new THREE.Mesh(g, beamMat); b.rotation.y = side; b.renderOrder = 7; beams.add(b);
  }

  /* Drifting fog */
  const mist = [];
  const mistGeo = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < (small ? 7 : 11); i++) {
    const m = new THREE.Mesh(mistGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: time, uA: fogAmount, uSeed: { value: i * 7.3 }, uC: { value: col('#8fbdc0') }, uWarm: { value: warm }, uLamp: lampPower },
      vertexShader: 'varying vec2 u;varying vec3 w;void main(){u=uv;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: NOISE + `uniform float uT,uA,uSeed,uLamp;uniform vec3 uC,uWarm;varying vec2 u;varying vec3 w;
        void main(){vec2 q=(u-.5)*2.;float edge=smoothstep(1.,.15,abs(q.x))*smoothstep(1.,.05,abs(q.y));
          float n=fbm(vec2(u.x*4.2+uSeed+uT*.028,u.y*1.7-uT*.012));n=smoothstep(.3,.82,n);
          float near=smoothstep(1.5,9.,distance(cameraPosition,w)),l=1./(1.+pow(distance(w,vec3(0.,${LAMP_Y.toFixed(2)},0.))*.24,2.));
          gl_FragColor=vec4(uC*.62+uWarm*l*uLamp*.55,edge*n*near*uA*.62);${OUT}}` }));
    const z = lerp(-26, 13, i / (small ? 6 : 10)); m.position.set((h3(i, 2, 9) - .5) * 26, 1.6 + h3(i, 7, 1) * 8.5, z); m.scale.set(66, 9 + h3(i, 3, 3) * 7, 1); m.renderOrder = z > 0 ? 5 : 1; mist.push(m); scene.add(m);
  }

  /* ---------- Camera moves ---------- */
  // [camera x, y, z,  looks at x, y, z,  zoom, fog]
  const story = [
    [7, 3.1, 31, 0, 8.6, 0, 1, .55],          // out at sea
    [-8.5, 11.6, 13.5, 0, 13, 0, 1, .4],      // rising past the tower
    [2.25, 14.8, 5.5, 0, 14.33, 0, 1, .16],   // face to face with the lens
    [11, 23, 25, 0, 9.4, 0, 1, .7],           // above the fog
  ];
  const views = { setup: [13, 5, 25, 0, 9, 0, 1, .3], play: [0, 10.4, 21, 0, 11.4, 0, 1, .1], result: [-12, 5.5, 26, 0, 9, 0, 1, .4] };
  let view = 'home', scroll = 0, level = 0, lampOn = true, now = [...story[0]], w = 0, h = 0, dpr = 1, px = 0, py = 0, tx = 0, ty = 0, power = 1, frozen = false;
  function goal() {
    if (view !== 'home') { const g = [...views[view]]; if (view === 'result') g[7] = [.12, .75, 1.5][level]; return g; }
    const s = Math.min(story.length - 1.0001, Math.max(0, scroll)), i = Math.floor(s), t = ease(s - i);
    return story[i].map((a, k) => lerp(a, story[i + 1][k], t));
  }
  function resize() {
    w = canvas.clientWidth || innerWidth; h = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    const tall = w < 860; camera.aspect = w / h; camera.fov = tall ? 44 : 35;
    // Keep the lighthouse clear of the words: right of them on wide screens, above them on phones
    camera.setViewOffset(w, h, tall ? 0 : -w * .21, tall ? h * .2 : 0, w, h);
  }
  function place(k) {
    const g = goal(); for (let i = 0; i < g.length; i++) now[i] = lerp(now[i], g[i], k);
    px = lerp(px, tx, Math.min(1, k * .8)); py = lerp(py, ty, Math.min(1, k * .8));
    const far = w >= 860 ? 1 : view === 'play' ? 1.3 : 1.12, reach = Math.hypot(now[0] - now[3], now[2] - now[5]) * .05;
    camera.position.set(now[3] + (now[0] - now[3]) * far + px * reach, now[1] - py * reach * .5, now[5] + (now[2] - now[5]) * far);
    camera.lookAt(now[3], now[4], now[5]);
    fogAmount.value = now[7]; scene.fog.density = .004 + now[7] * .0085;
  }
  function draw() {
    const p = power; lampPower.value = p; lampLight.intensity = 26 * p; lensMat.emissiveIntensity = .05 + .3 * p; bulbMat.color.setRGB(.12 + .88 * p, .14 + .8 * p, .14 + .55 * p);
    const near = Math.min(1, camera.position.distanceTo(glow.position) / 16);
    glow.scale.setScalar((view === 'play' ? 17 : 6 + 9 * near)); glow.material.opacity = p * (view === 'play' ? 1 : (.3 + .5 * near)); core.scale.setScalar(view === 'play' ? 4.6 : .9 + 2.3 * near); core.material.opacity = p * (view === 'play' ? 1 : .35 + .6 * near);
    renderer.render(scene, camera);
  }
  /* If a device can't keep up, lower the detail before the motion suffers */
  let last = 0, slow = 0, count = 0, raf;
  const steps = [Math.min(devicePixelRatio, small ? 1.6 : 1.75), 1.1, .8, .6]; let step = 0; dpr = steps[0];
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (view === 'play') return;                                    // nothing is drawn during a test
    const dt = Math.min(.1, (t - last) / 1000 || .016); last = t;
    if (!document.hidden && dt < .1) { slow += dt; if (++count === 40) { if (slow / 40 > .026 && step < 3) { dpr = steps[++step]; if (step === 2) { mist.forEach((m, i) => { m.visible = i % 2 === 0; }); } resize(); } slow = count = 0; } }
    if (frozen) return;
    time.value += dt; beams.rotation.y = time.value * .3; lens.rotation.y = time.value * .3;
    power = lerp(power, view === 'home' ? .86 + .14 * Math.sin(time.value * 1.3) : .5, 1 - Math.exp(-dt * 3));
    place(1 - Math.exp(-dt * 3.4)); draw();
  }
  resize(); place(1); renderer.shadowMap.needsUpdate = true; draw();
  const still = () => { place(1); draw(); };
  // Before a test, paint "lamp on" once into its own picture. The page then just shows or hides it,
  // so no 3D is drawn during the test and a slow device can't make a tap look late.
  function paintFlash() {
    power = 1; still();
    flash.width = canvas.width; flash.height = canvas.height; flash.getContext('2d').drawImage(canvas, 0, 0);
    power = 0; still();
  }
  addEventListener('resize', () => { resize(); if (view === 'play') paintFlash(); else if (calm) still(); });
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
  canvas.addEventListener('webglcontextlost', () => { cancelAnimationFrame(raf); canvas.dispatchEvent(new Event('scenelost')); });
  if (!calm) raf = requestAnimationFrame(frame);

  return {
    scroll(v) { scroll = v; frozen = view === 'home' && v > story.length + .2; if (calm && !frozen) still(); },
    view(name, fogLevel = 0) {
      view = name; level = fogLevel; frozen = false; last = 0;
      if (name === 'play') { beams.rotation.y = .5; tx = ty = px = py = 0; paintFlash(); }
      else if (calm) { power = name === 'home' ? 1 : .5; still(); }
    },
  };
}
