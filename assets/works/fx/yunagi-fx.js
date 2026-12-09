/*! YUNAGI モイストセラム（Drop. のLPサンプル）の動き：FVの写真の水面を、瓶の足もとを中心にゆらす（WebGL・外部の読み込みなし。LP と同じ処理） */
(() => {
  const box = document.querySelector('.wtx');
  const cv = box && box.querySelector('.fv-water');
  const img = box && box.querySelector('img');
  if (!cv || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const gl = cv.getContext('webgl', { premultipliedAlpha: false });
  if (!gl) { cv.remove(); return; }
  const TOP = 0.50, BOT = 0.725; // 水面の帯（FV画像の高さに対する割合。CSS の .ripple と同じ）
  const vs = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  const fs = `precision mediump float;varying vec2 v;uniform sampler2D tex;uniform float t;uniform float asp;
  const vec2 C=vec2(.5,.617);const float TOP=${TOP},BOT=${BOT};
  void main(){
    vec2 uv=vec2(v.x, TOP+(1.-v.y)*(BOT-TOP));           // 画像全体での位置（上が0）
    vec2 d=uv-C; d.y*=asp/.2;                             // 横長の楕円（水面を斜めから見た形）を円に直す
    float r=length(d);
    // 瓶の前と、帯の上下の端はゆらさない（つなぎ目を出さない）
    float bx=smoothstep(.0,.03,abs(uv.x-.5)-.165);
    float by=smoothstep(.0,.012,uv.y-(C.y+.004));
    float bottle=max(bx,by);
    float edge=smoothstep(TOP,TOP+.03,uv.y)*(1.-smoothstep(BOT-.035,BOT,uv.y));
    float amp=.0032*bottle*edge*smoothstep(.05,.14,r)*(1.-smoothstep(.55,.75,r));
    float w=sin(r*46.-t*2.4)+.5*sin(r*23.-t*1.5+1.3);     // 外へ広がる波
    vec2 dir=r>0.?normalize(uv-C):vec2(0.);
    vec2 off=dir*w*amp + vec2(sin(uv.y*140.+t*1.7),cos(uv.x*90.-t*1.3))*.0009*bottle*edge; // 光の模様のゆらぎ
    vec4 c=texture2D(tex,uv+off);
    c.rgb+=vec3(.06)*max(w,0.)*amp/.0032*.5;             // 波の山を少しだけ明るく
    gl_FragColor=c;
  }`;
  const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { cv.remove(); return; }
  gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uT = gl.getUniformLocation(pr, 't'), uA = gl.getUniformLocation(pr, 'asp');
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  let run = true, ready = false;
  const size = () => { const dpr = Math.min(devicePixelRatio || 1, 2); cv.width = cv.clientWidth * dpr; cv.height = cv.clientHeight * dpr; gl.viewport(0, 0, cv.width, cv.height); };
  const start = () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.uniform1f(uA, img.naturalHeight / img.naturalWidth); ready = true; size(); cv.classList.add('is-on'); requestAnimationFrame(tick); };
  addEventListener('resize', size);
  new IntersectionObserver(([e]) => { run = e.isIntersecting; if (run && ready) requestAnimationFrame(tick); }).observe(cv);
  function tick(ms) { if (!run) return; gl.uniform1f(uT, ms / 1000); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); requestAnimationFrame(tick); }
  img.complete && img.naturalWidth ? start() : img.addEventListener('load', start, { once: true });
})();
