/* トップの世界：素通りしていく人の流れに、しずくが落ちる。波紋にふれた人が色づき、足を止めて、扉へ立ち寄る。
   人物と背景は、ブランドの3Dキャラクターと同じ絵柄で描いた絵。歩きは1人16コマ（assets/cast/）。
   床の波紋・色づき・スクロールで扉へ近づくカメラは WebGL2 で描いている。 */
const root = document.documentElement, canvas = document.getElementById('world'), journey = document.querySelector('.journey');
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
const DIR = 'assets/cast/';
const tallNow = () => canvas.clientWidth / canvas.clientHeight < 0.85 || canvas.clientWidth < 760;

/* 場面の寸法（背景の絵の画素）。fl＝壁と歩道の境目、hz＝目の高さ、door＝扉の開口 */
const SCENES = {
  wide: { src: 'bg-wide.webp', w: 2560, h: 1440, fl: 1065, hz: 470, body: 398, door: [1715, 544, 1951, 1060], leaf: [1583, 1716, 1101, 0.27], pot: [2092, 2198, 1086], lanes: [1118, 1212], front: 1340, host: [2150, 1246], pet: [2362, 1264], n: 5, drop: [1330, 2020] },
  tall: { src: 'bg-tall.webp', w: 1536, h: 2764, fl: 1783, hz: 1235, body: 372, door: [692, 1301, 900, 1776], leaf: [574, 692, 1808, 0.2], pot: [1088, 1184, 1800], lanes: [1836, 1940], front: 2070, lamp: [732, 1098, 816, 1192], sign: 1205, host: [1080, 1996], pet: [1262, 2022], n: 4, drop: [480, 1000] },
};

const BG = `#version 300 es
precision highp float;
uniform sampler2D uT; uniform vec2 uRes, uOff, uSize, uV; uniform float uZ, uM, uFl, uGlow; uniform vec4 uDoor, uLeaf, uPot, uLamp; uniform vec4 uR[6];
out vec4 o;
void main(){
  vec2 s = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uZ + uOff;     // 画面 → 寄ったあとの座標
  float K = uFl - uV.y, line = uV.y + K / (1. - uM); vec2 p; float tint = 0., lit = 0.;
  vec2 pw = uV + (s - uV) * (1. - uM); // 壁の面。開いた扉と鉢は、床にかかる所も壁と同じように寄せる
  bool solid = (pw.x > uLeaf.x && pw.x < uLeaf.y && pw.y < uLeaf.z - (pw.x - uLeaf.x) * uLeaf.w) || (pw.x > uPot.x && pw.x < uPot.y && pw.y < uPot.z);
  if (s.y <= line || solid) p = pw;
  else {
    float d = K / (s.y - uV.y) + uM; p = vec2(uV.x + (s.x - uV.x) * (d - uM) / d, uV.y + K / d);
    vec2 g = vec2((p.x - uV.x) * d, d * 3000.);
    for (int i = 0; i < 6; i++) { float t = uR[i].z; if (t <= 0.) continue;
      vec2 e = g - uR[i].xy; float r = length(e), R = t * 760., f = exp(-t * .95) * smoothstep(980., 380., r);
      float x = r - R, env = exp(-x * x / 26000.) * step(x, 260.) * f, w = sin(x * .052) * env;
      float x2 = r - R * .55, w2 = sin(x2 * .07) * exp(-x2 * x2 / 9000.) * f * .6; w += w2;
      p += e / max(r, 1.) * vec2(1., .25) * w * 26. * d; lit += w * (e.x * -.5 + e.y * -.8) / max(r, 1.);
      tint += env * .55 + smoothstep(R, R * .3, r) * f * .3; }
  }
  vec3 c = texture(uT, clamp(p, vec2(1.), uSize - 1.) / uSize).rgb;
  if (uLamp.z > 0.) { // 照明を描かないとき：となりの何もない壁で置きかえる
    float on = smoothstep(uLamp.x - 46., uLamp.x - 16., p.x) * smoothstep(uLamp.z + 46., uLamp.z + 16., p.x) * smoothstep(uLamp.y - 30., uLamp.y - 8., p.y) * smoothstep(uLamp.w + 14., uLamp.w + 8., p.y);
    if (on > 0.) c = mix(c, texture(uT, (p - vec2(190., 0.)) / uSize).rgb, on); }
  c = mix(c, c * vec3(.42, .86, .80), clamp(tint, 0., .8)); c += lit * .34 * vec3(.92, 1., .98);
  vec2 q = abs(p - (uDoor.xy + uDoor.zw) * .5) - (uDoor.zw - uDoor.xy) * .5; float inn = smoothstep(0., -30., max(q.x, q.y));
  c = mix(c, vec3(1.), clamp(uGlow * (inn * .95 + exp(-max(max(q.x, q.y), 0.) / 120.) * .35), 0., 1.));
  o = vec4(c, 1.); }`;

const SV = `#version 300 es
layout(location=0) in vec2 a; uniform vec4 uBox; uniform vec4 uUv; uniform vec2 uRes; uniform float uSkew; out vec2 v, q; out vec2 px;
void main(){ q = a; v = mix(uUv.xy, uUv.zw, a); px = uBox.xy + a * uBox.zw; px.x += uSkew * (1. - a.y); gl_Position = vec4(px.x / uRes.x * 2. - 1., 1. - px.y / uRes.y * 2., 0., 1.); }`;
const SF = `#version 300 es
precision highp float;
in vec2 v, q, px; uniform sampler2D uT; uniform float uGet, uA, uMode, uVeil, uLight, uEdge; uniform vec4 uClip; uniform vec2 uRes; uniform vec4 uCell; out vec4 o;
void main(){
  float a = uA * mix(1., smoothstep(uEdge, uEdge + .07, px.x / uRes.x), uVeil);
  if (px.x < uClip.x || px.y < uClip.y || px.x > uClip.z || px.y > uClip.w) discard;
  if (uMode > 2.5) { vec2 p = q * 2. - 1.; float r = dot(p, p); o = vec4(vec3(.20, .21, .27), 1.) * smoothstep(1., 0., r) * a; return; } // 足もとの影だまり
  if (uMode > 1.5) { // しずく
    vec2 p = q * 2. - 1.; float t = acos(clamp(-p.y, -1., 1.)), w = .80 * sin(t) * pow(sin(t * .5), 1.5) + 1e-3, d = p.x / w, k = smoothstep(1.02, .93, abs(d)) * step(abs(p.y), .995);
    float z = sqrt(max(0., 1. - d * d)); vec3 c = mix(vec3(.05, .40, .36), vec3(.17, .70, .62), z); c = mix(c, vec3(.62, .95, .88), smoothstep(.1, .9, p.y) * smoothstep(-.2, .8, d) * .75);
    c += smoothstep(.17, .10, length((vec2(d, p.y) - vec2(-.42, .22)) * vec2(.8, .62))) * .85; o = vec4(min(c, 1.), 1.) * k * a; return; }
  if (uMode > .5) { // 影：足もとの濃い影と、床にのびる人の形
    float s = 0.; for (int i = -2; i <= 2; i++) for (int j = -1; j <= 1; j++) s += textureLod(uT, clamp(v + vec2(i, j) * .011, uCell.xy, uCell.zw), 3.).a; s /= 15.; s *= smoothstep(0., .1, q.x) * smoothstep(1., .9, q.x);
    o = vec4(vec3(.24, .25, .31), 1.) * s * a * mix(.12, 1., q.y * q.y); return; }
  vec4 t = texture(uT, v); vec3 c = t.rgb / max(t.a, .004);
  float l = dot(c, vec3(.3, .55, .15)); vec3 clay = mix(vec3(.60, .615, .64), vec3(.975, .97, .965), smoothstep(-.05, .92, l)); clay = mix(clay, c, .10);
  float up = 1. - q.y, m = smoothstep(up - .12, up + .12, uGet * 1.24 - .12);
  c = mix(clay, c, m); c = mix(c, vec3(.55, .93, .87), (1. - abs(m * 2. - 1.)) * .55); c = mix(c, vec3(1., .985, .95), uLight);
  o = vec4(c, 1.) * t.a * a; }`;

if (!gl) root.classList.add('no-gl'); else start().catch((e) => { console.error(e); root.classList.add('no-gl'); });

async function start() {
  const prog = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[a] = gl.getUniformLocation(p, a); } return { p, u }; };
  const pBg = prog('#version 300 es\nlayout(location=0) in vec2 a; void main(){ gl_Position = vec4(a * 2. - 1., 0., 1.); }', BG), pS = prog(SV, SF);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const texture = async (name, sprite) => { const im = new Image(); im.src = DIR + name; await im.decode(); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (sprite) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3); gl.generateMipmap(gl.TEXTURE_2D); return t; };

  const cast = await (await fetch(DIR + 'cast.json')).json();
  let tall = tallNow(), S = SCENES[tall ? 'tall' : 'wide']; const size2 = tall ? '-s' : '';
  const back = {}; back[tall] = await texture(S.src);
  const tex = {}; const load = async (n) => { tex[n] = await texture(n + size2 + '.webp', true); };
  const ORDER = ['A', 'H', 'C', 'B', 'E', 'D', 'G', 'F'];
  await Promise.all([load('drop'), load('komugi'), ...(still ? ORDER : ORDER.slice(0, 3)).map(load)]);

  // ---------- 人の流れ ----------
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const k = (y) => (S.body / 441) * (y - S.hz) / (S.fl - S.hz);              // その奥行きでの、絵の倍率
  const vx = () => (S.door[0] + S.door[2]) / 2;
  const ground = (x, y) => { const d = (S.fl - S.hz) / (y - S.hz); return [(x - vx()) * d, d * 3000]; };
  let clock = 0, nextAuto = 1.1, visitors = 0, crowd = [], drops = [], beads = [], prog01 = 0;
  const host = { pose: 0, t: 0, turn: 0 }, pet = { t: 9, big: 1 };
  const hostPose = (p, t) => { if (host.pose !== p) host.turn = 0.18; host.pose = p; host.t = t; };
  const hopPet = (big = 1) => { if (pet.t > 0.75) { pet.t = 0; pet.big = big; } };
  // 画面の外へ出たら、まだ歩いていない人と入れ替わる
  const spawn = (q, x) => { const rest = ORDER.filter((i) => tex[i] && !crowd.some((p) => p.id === i)); if (x === undefined && rest.length) { q.id = rest[Math.floor(Math.random() * rest.length)]; q.cps = pace(q.id); } q.st = 0; q.get = 0; q.hit = null; q.pose = -1; q.turn = 0; q.a = 1; q.y = q.lane; q.x = x ?? (q.dir > 0 ? viewL() - rnd(200, 900) : S.w + rnd(200, 900)); q.f = Math.random() * 16; q.hop = 0; };
  const pace = (id) => rnd(0.78, 0.9) * (id === 'E' ? 1.25 : id === 'C' ? 0.86 : 1);
  const viewL = () => Math.max(0, cam.x0) + (tall ? 0 : (S.w - cam.x0) * (edge - 0.02));
  const populate = () => { const n = S.n, L = S.lanes; crowd = ORDER.slice(0, n).map((id, i) => { const j = (i * 5 + 2) % n, q = { id, dir: i % 2 ? -1 : 1, lane: L[0] + (L[1] - L[0]) * (j + 0.5) / n, cps: pace(id) };
    const a = viewL(); spawn(q, a + (S.w - a) * ((i * 0.381 + 0.12) % 1)); return q; }); };
  const FALL = 0.62, counter = document.getElementById('visitors');
  const release = (x, y) => { const g = ground(x, y); drops.push({ x, y, g, t: -FALL }); if (drops.length > 6) drops.shift(); };
  const pose = (q, p) => { if (q.pose !== p) { q.pose = p; q.turn = 0.2; } };

  const step = (dt) => {
    clock += dt;
    if (clock > nextAuto) { release(rnd(...S.drop), rnd(S.lanes[0] + 10, S.lanes[1] - 40)); nextAuto = clock + 5.2; }
    for (const d of drops) { const was = d.t; d.t += dt; if (was < 0 && d.t >= 0) for (let i = 0; i < 11; i++) { const a = i / 11 * 6.28 + rnd(0, 0.5), s = rnd(50, 150); beads.push({ x: d.x, y: d.y, h: 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.3, vh: rnd(170, 430), s: rnd(7, 17) }); } }
    while (drops.length && drops[0].t > 4) drops.shift();
    beads = beads.filter((b) => { b.vh -= 980 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.h += b.vh * dt; return b.h > 0; });
    const busy = crowd.filter((q) => q.st > 0).length; let coming = false;
    for (const q of crowd) {
      if (!tex[q.id]) continue;
      const c = cast[q.id], walk = (dir, cps) => { const v = c.step * 2 * k(q.y) * cps; q.x += dir * v * dt; q.f = (q.f + 16 * cps * dt) % 16; };
      q.turn = Math.max(0, q.turn - dt); if (q.hit) q.get = Math.min(1, q.get + dt * 2.1); if (q.hop > 0) q.hop = Math.max(0, q.hop - dt * 2.6);
      if (q.st === 0) {
        if (q.wait > 0) { q.wait -= dt; continue; }
        let near = 0; for (const p of crowd) if (p !== q && p.st === 0 && p.dir === q.dir) { const g = (p.x - q.x) * q.dir; if (g > 0 && g < 270) near = Math.max(near, 1 - g / 270); }
        walk(q.dir, q.cps * (1 - near * 0.32));
        if (!q.hit) { const g = ground(q.x, q.y); for (const d of drops) if (d.t > 0) { const r = Math.hypot(g[0] - d.g[0], g[1] - d.g[1]); if (r < 640 && r < d.t * 760 && r > d.t * 760 - 420) { q.hit = d;
          const seen = q.x > viewL() + 120 && q.x < S.w - 120; if (seen && (busy < 2 || r < 260) && busy < 4) { q.st = 1; q.t = rnd(0.7, 0.95); q.hop = 1; pose(q, 0); } } } }
        if (q.dir > 0 ? q.x > S.w + 220 : q.x < viewL() - 260) spawn(q);
      } else if (q.st === 1) { q.t -= dt; if (q.t < 0) { q.st = 2; q.t = rnd(0.7, 0.95); q.hop = 0.8; pose(q, 1); }        // あれ？
      } else if (q.st === 2) { coming = true; q.t -= dt; if (q.t < 0) { q.to = vx() + rnd(-34, 34); q.dir = q.to > q.x ? 1 : -1; q.st = Math.abs(q.to - q.x) > 90 ? 3 : 4; pose(q, q.st === 3 ? -1 : 2); }
      } else if (q.st === 3) { coming = true; walk(q.dir, 1.0); q.y += (S.lanes[0] - 8 - q.y) * dt * 0.7; if ((q.to - q.x) * q.dir < 10) { q.st = 4; pose(q, 2); }
      } else { // 後ろ姿で、扉の中へ
        coming = true; q.s = (q.s || 0) + dt * 3.3; const p = 2 + (Math.floor(q.s) % 2); if (q.pose !== p) q.pose = p;
        q.y -= dt * 118 * k(q.y); q.x += (vx() - q.x) * dt * 1.6; const deep = S.fl - q.y;
        if (deep > -16 && !q.in) { q.in = 1; visitors++; if (counter) counter.textContent = visitors; hopPet(); hostPose(3, 0.75); }
        q.a = 1 - ss(34, 88, deep); if (deep > 90) { q.in = 0; spawn(q); q.wait = rnd(0.2, 1.5); }
      }
    }
    host.turn = Math.max(0, host.turn - dt); host.t -= dt; if (host.t <= 0) { const p = coming ? 1 : 0; if (p !== host.pose) hostPose(p, coming ? 0.8 : 0.3); }
    pet.t += dt; if (pet.t > 7) hopPet(0.45);
  };

  // ---------- カメラ：画面の広さに合わせて置き、スクロールで扉へ寄る ----------
  let w = 0, h = 0, dpr = Math.min(devicePixelRatio || 1, 2); const cam = { z: 1, x: 0, y: 0, x0: 0, m: 0 };
  // 見出しの右端（画面の幅に対する割合）。人はここから左へは薄れて消える
  let edge = 0.47; const words = journey.querySelectorAll('h1 .nb');
  // 高さの短い画面で、扉の上の照明が見出しや説明文に当たるなら、照明だけ描かない
  let lampOff = false, fresh = true; const copyLines = journey.querySelectorAll('h1 .nb, .hero__lead .nb');
  const fitLamp = () => { fresh = false; lampOff = false; if (!S.lamp) return; const o = canvas.getBoundingClientRect(), L = S.lamp, X = (v) => o.left + (v - cam.x0) * cam.z, Y = (v) => o.top + (v - cam.y0) * cam.z;
    lampOff = [...copyLines].some((e) => { const q = e.getBoundingClientRect(); return q.right > X(L[0]) - 4 && q.left < X(L[2]) + 4 && q.bottom > Y(L[1]) - 4 && q.top < Y(L[3]) + 4; }); };
  document.fonts?.ready.then(() => { fresh = true; if (still || paused) draw(); });
  const measure = () => { if (canvas.clientWidth !== w || canvas.clientHeight !== h) fresh = true, edge = clamp(Math.max(...[...words].map((e) => e.getBoundingClientRect().right)) / canvas.clientWidth, 0.3, 0.6); w = canvas.clientWidth; h = canvas.clientHeight; const a = Math.round(w * dpr), b = Math.round(h * dpr); if (canvas.width !== a || canvas.height !== b) { canvas.width = a; canvas.height = b; } };
  let copyB = 0; const lead = journey.querySelector('.hero__lead'), mainBtn = journey.querySelector('.hero .btn');
  const place = () => {
    if (fresh) { const o = canvas.getBoundingClientRect().top; copyB = lead.getBoundingClientRect().bottom - o; journey.style.setProperty('--btn-top', mainBtn.getBoundingClientRect().top - o + 'px'); }
    if (!tall) { cam.z = Math.max(w / S.w, h / S.h); cam.x0 = S.w - w / cam.z; cam.y0 = S.fl - h * 0.735 / cam.z; cam.y0 = clamp(cam.y0, 0, S.h - h / cam.z); }
    else { cam.z = Math.max(w / S.w, Math.min(w / 1130, h * (h < 720 ? 0.24 : 0.335) / 700)); let base = h * 0.695;
      // スマホで「DESIGN LAB」の看板が説明文に重なる高さのときだけ、場面を小さくする（絵の幅が足りなくなるところまで。残りは数pxだけ下げる）
      if (w <= 480) { const up = S.fl - S.sign, top = copyB + 2; if (base - up * cam.z < top) { cam.z = Math.max(w / S.w, (base - top) / up); base = Math.max(base, top - 5 + up * cam.z); } }
      cam.x0 = clamp(815 - w / cam.z / 2, 0, S.w - w / cam.z); cam.y0 = S.fl - base / cam.z; }
    const t = ss(0, 0.95, prog01); cam.m = 0.86 * (1 - Math.pow(1 - t, 1.35)); const g = 1 / (1 - cam.m), e = ss(0, 0.6, prog01), ty = S.hz + ((S.door[1] + S.door[3]) / 2 - S.hz) * g;
    cam.x = cam.x0 + (vx() - w / cam.z / 2 - cam.x0) * e; cam.y = cam.y0 + (ty - h / cam.z / 2 - cam.y0) * e;
    // 扉の中心が、いつも画面の中に残るように
  };
  // 場面の位置 → 画面（奥行きつき）。[x, y, 倍率]
  const toScreen = (x, y) => { const d = (S.fl - S.hz) / (Math.max(y, S.fl - 200) - S.hz), g = d / (d - cam.m); if (d - cam.m < 0.05) return null; return [(vx() + (x - vx()) * g - cam.x) * cam.z, (S.hz + (y - S.hz) * g - cam.y) * cam.z, g * cam.z]; };

  const one = (tx, c, i, x, y, o = {}) => { // 1コマ描く
    const s = toScreen(x, y); if (!s) return; const u = pS.u, kk = k(y) * s[2] * (o.k || 1), sx = (o.flip ? -1 : 1) * (o.sx || 1), sy = o.sy || 1;
    if (s[0] < -400 * s[2] || s[0] > w + 400 * s[2]) return;
    const near = 1 - ss(2.2, 3.6, s[2] / cam.z * (S.fl - S.hz) / (y - S.hz)) , al = (o.a ?? 1) * near; if (al <= 0) return;
    const cx = i % c.cols, cy = Math.floor(i / c.cols), U0 = cx * c.w / c.W, V0 = cy * c.h / c.H, U1 = U0 + c.w / c.W, V1 = V0 + c.h / c.H, ex = 1.5 / c.W, ey = 1.5 / c.H;
    const W = c.w * kk * sx, H = c.h * kk * sy, X = s[0] - c.ax * kk * sx, Y = s[1] - c.ay * kk * sy - (o.lift || 0) * k(y) * s[2];
    gl.bindTexture(gl.TEXTURE_2D, tx); gl.uniform4f(u.uUv, U0 + ex, V0 + ey, U1 - ex, V1 - ey); gl.uniform4f(u.uCell, U0 + ex, V0 + ey, U1 - ex, V1 - ey);
    const clip = o.clip; if (clip) { const g = 1 / (1 - cam.m), f = (X, Y) => [(vx() + (X - vx()) * g - cam.x) * cam.z, (S.hz + (Y - S.hz) * g - cam.y) * cam.z], a = f(S.door[0], S.door[1]), b = f(S.door[2], S.door[3] + 60); gl.uniform4f(u.uClip, a[0] * dpr, a[1] * dpr, b[0] * dpr, b[1] * dpr); } else gl.uniform4f(u.uClip, -1e5, -1e5, 1e5, 1e5);
    if (o.shadow) { const hh = H * 0.30, lift = 1 - clamp((o.lift || 0) / 260, 0, 0.7);
      gl.uniform1f(u.uMode, 1); gl.uniform1f(u.uA, al * 0.42 * lift); gl.uniform1f(u.uSkew, hh * 1.5 * dpr); gl.uniform4f(u.uBox, X * dpr, (s[1] - hh * c.ay / c.h) * dpr, W * dpr, hh * dpr); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const bw = 150 * kk * (o.sw || 1) * (0.7 + 0.3 * lift), bh = 26 * kk; gl.uniform1f(u.uMode, 3); gl.uniform1f(u.uA, al * 0.42 * lift); gl.uniform1f(u.uSkew, 0); gl.uniform4f(u.uBox, (s[0] - bw / 2 + 8 * kk) * dpr, (s[1] - bh * 0.62) * dpr, bw * dpr, bh * dpr); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); return; }
    gl.uniform1f(u.uMode, 0); gl.uniform1f(u.uSkew, 0); gl.uniform1f(u.uA, al); gl.uniform1f(u.uGet, o.get ?? 1); gl.uniform1f(u.uLight, o.light || 0);
    gl.uniform4f(u.uBox, X * dpr, Y * dpr, W * dpr, H * dpr); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  const bead = (x, y, lift, size, st = 1) => { const s = toScreen(x, y); if (!s) return; const u = pS.u, q = size * k(y) * s[2]; gl.uniform1f(u.uMode, 2); gl.uniform1f(u.uA, 1); gl.uniform1f(u.uSkew, 0); gl.uniform4f(u.uClip, -1e5, -1e5, 1e5, 1e5); gl.uniform4f(u.uBox, (s[0] - q / 2) * dpr, (s[1] - lift * k(y) * s[2] - q * st) * dpr, q * dpr, q * st * dpr); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };

  const squash = (t, T) => { const f = Math.sin(clamp(t / T, 0, 1) * Math.PI); return { sx: 1 - f * 0.3, sy: 1 - f * 0.035 }; };
  const draw = () => {
    measure(); const now = tallNow(); if (now !== tall && back[now]) { tall = now; S = SCENES[tall ? 'tall' : 'wide']; drops = []; beads = []; measure(); place(); populate(); } else if (now !== tall && !back['p' + now]) { back['p' + now] = 1; texture(SCENES[now ? 'tall' : 'wide'].src).then((t) => { back[now] = t; if (still || paused) draw(); }); }
    place(); if (fresh) fitLamp(); gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.BLEND); gl.useProgram(pBg.p); let u = pBg.u;
    gl.bindTexture(gl.TEXTURE_2D, back[tall]); gl.uniform2f(u.uRes, canvas.width, canvas.height); gl.uniform1f(u.uZ, cam.z * dpr); gl.uniform2f(u.uOff, cam.x, cam.y); gl.uniform2f(u.uSize, S.w, S.h); gl.uniform2f(u.uV, vx(), S.hz); gl.uniform1f(u.uM, cam.m); gl.uniform1f(u.uFl, S.fl); gl.uniform4f(u.uDoor, ...S.door); gl.uniform4f(u.uLeaf, ...S.leaf); gl.uniform4f(u.uPot, ...S.pot, 0); gl.uniform4f(u.uLamp, ...(lampOff ? S.lamp : [0, 0, 0, 0])); gl.uniform1f(u.uGlow, 0.12 + ss(0.35, 0.9, prog01) * 1.1);
    const R = new Float32Array(24); drops.forEach((d, i) => R.set([d.g[0], d.g[1], Math.max(0, d.t), 1], i * 4)); gl.uniform4fv(u.uR, R); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(pS.p); u = pS.u; gl.uniform2f(u.uRes, canvas.width, canvas.height); gl.uniform1f(u.uEdge, edge); gl.uniform1f(u.uVeil, tall ? 0 : 1 - ss(0.04, 0.3, prog01));
    const list = [];
    for (const q of crowd) { if (!tex[q.id] || q.wait > 0) continue; const c = cast[q.id], i = q.pose < 0 ? Math.floor(q.f) % 16 : 16 + q.pose, walking = q.pose < 0;
      const bob = walking ? Math.sin((q.f % 8) / 8 * Math.PI) * 7 : q.st === 4 ? Math.abs(Math.sin(q.s * Math.PI)) * 7 : 0, j = Math.sin(q.hop * Math.PI) * 24, sq = squash(q.turn, 0.2);
      list.push([q.y, (sh) => one(tex[q.id], c, i, q.x, q.y, { shadow: sh, flip: q.dir < 0 && q.pose < 1, lift: bob + j, sx: sq.sx, sy: sq.sy * (walking ? 1 : 1 + Math.sin(clock * 3 + q.lane) * 0.004), a: q.a, get: q.get, clip: q.st === 4 && q.y < S.fl + 4, light: q.st === 4 ? ss(-10, 60, S.fl - q.y) * 0.6 : 0, sw: q.id === 'E' ? 0.7 : 1 })]); }
    { const sq = squash(host.turn, 0.18); list.push([S.host[1], (sh) => one(tex.drop, cast.drop, host.pose, S.host[0], S.host[1], { shadow: sh, k: 1.04, sx: sq.sx, sy: sq.sy * (1 + Math.sin(clock * 2) * 0.004) })]); }
    { const t = pet.t, b = pet.big; let f = 0, l = 0, sy = 1 + Math.sin(clock * 2.6) * 0.008; if (t < 0.12) f = 1; else if (t < 0.56) { f = 2; l = Math.sin((t - 0.12) / 0.44 * Math.PI) * 120 * b; } else if (t < 0.7) f = 3;
      const c = cast.komugi; list.push([S.pet[1], (sh) => one(tex.komugi, c, f, S.pet[0], S.pet[1], { shadow: sh, k: 441 / c.u, lift: l, sy, sw: 1.5 })]); }
    for (const d of drops) if (d.t < 0.05) { const f = (d.t + FALL) / FALL; list.push([d.y, (sh) => { if (!sh) bead(d.x, d.y, Math.max(0, 1150 * (1 - f * f)), 62, 1.5 + f * 0.25); }]); }
    for (const b of beads) list.push([b.y, (sh) => { if (!sh) bead(b.x, b.y, b.h, b.s, 1.1); }]);
    list.sort((a, b) => a[0] - b[0]); for (const l of list) l[1](true); for (const l of list) l[1](false);
  };

  let paused = false, seen = true, last = 0, raf = 0, slow = 0;
  measure(); place(); populate();
  window.__world = { get S() { return S; }, get lampOff() { return lampOff; }, cam, get crowd() { return crowd; }, step, draw, release };
  if (still) { for (let i = 0; i < 230; i++) step(1 / 60); draw(); root.classList.add('is-still', 'is-world'); addEventListener('resize', draw); return; }

  // ---------- 押したところに、しずくを落とす ----------
  journey.querySelector('.stage').addEventListener('click', (e) => {
    if (e.target.closest('a,button') || paused || prog01 > 0.3 || String(getSelection())) return;
    const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) / cam.z + cam.x, y = (e.clientY - r.top) / cam.z + cam.y;
    release(clamp(x, viewL() + 60, S.w - 60), clamp(y, S.lanes[0] - 30, S.front)); nextAuto = clock + 7; hostPose(2, 1.3); hopPet(0.7); root.classList.add('is-touched'); });

  const copy = journey.querySelector('.hero');
  const onScroll = () => { const total = journey.offsetHeight - innerHeight; prog01 = total > 0 ? clamp(-journey.getBoundingClientRect().top / total, 0, 1) : 0;
    const f = 1 - ss(0.04, 0.3, prog01); copy.style.opacity = f; copy.style.visibility = f < 0.02 ? 'hidden' : ''; journey.style.setProperty('--white', ss(0.78, 0.98, prog01)); journey.style.setProperty('--out', 1 - f); if (paused) draw(); };
  const tick = (now) => { raf = 0; if (paused) return; const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    // 重い端末では、細かさを落として動きのなめらかさを守る
    if (last && now - last < 200) { slow = slow * 0.95 + (now - last) * 0.05; if (slow > 27 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); slow = 16; } }
    last = now; step(dt); draw(); root.classList.add('is-world'); run(); };
  const run = () => { if (!raf && !paused && seen && !document.hidden) raf = requestAnimationFrame(tick); };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; last = 0; run(); }).observe(journey);
  document.addEventListener('visibilitychange', () => { last = 0; run(); });
  addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', () => { onScroll(); if (paused) draw(); });
  const btn = document.getElementById('world-pause');
  if (btn) btn.addEventListener('click', () => { paused = !paused; btn.setAttribute('aria-pressed', paused); btn.querySelector('span').textContent = paused ? '動かす' : '動きを止める'; last = 0; run(); });
  onScroll(); run();
  for (const id of ORDER.slice(3)) await load(id);
}
