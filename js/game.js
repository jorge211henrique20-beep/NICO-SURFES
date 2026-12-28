
(async () => {
'use strict';
// local/Arena previews open directly in demo mode; add ?online=1 to test online features.
const OFFLINE = location.protocol === 'file:' || ((location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.hostname.endsWith('.e2b.app')) && !new URLSearchParams(location.search).has('online'));
await Abertura.etapa(.06);
const T = THREE;
const $ = id => document.getElementById(id);
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const lerp = (a,b,t) => a + (b-a)*t;
const rnd = (a,b) => a + Math.random()*(b-a);
let sorte = Math.random;   // no multiplayer a pista sai do mesmo sorteio em todos os celulares
const pick = a => a[Math.floor(sorte()*a.length)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ============ Sessão e valores transitórios ============ */
// Somente a sessão de autenticação é persistida. Perfil, skins, resultados e
// preferencias vêm da conta no Supabase; não há cache de dados do jogo no storage.
const memoria = {};
const db = {
  get(k, padrao){
    if (k !== 'sessao'){
      if (!Object.hasOwn(memoria, k)) return padrao;
      try { return JSON.parse(memoria[k]); } catch { return padrao; }
    }
    let v; try { v = localStorage.getItem('erc.'+k); } catch {}
    try { return v == null ? padrao : JSON.parse(v); } catch { return padrao; }
  },
  set(k, v){
    const valor = JSON.stringify(v); memoria[k] = valor;
    if (k === 'sessao') try { localStorage.setItem('erc.'+k, valor); } catch {}
  }
};
try {
  for (let i = localStorage.length-1; i >= 0; i--){
    const k = localStorage.key(i);
    if (k && k.startsWith('erc.') && k !== 'erc.sessao') localStorage.removeItem(k);
  }
} catch {}
let sessao = db.get('sessao', null), conta = null, contaAplicada = null;
let naoPerturbe = false;   // preferência da conta: bloqueia convites, sem bloquear a sala ou o jogo
// Uma versão muda ao trocar de conta; renovações de token mantêm a versão.
let contaVersao = 0, consultaConta = 0;
if (!sessao || typeof sessao.a !== 'string' || typeof sessao.r !== 'string' || !Number.isFinite(sessao.exp)) sessao = null;

const PADRAO = { velInicial:17, velMax:38, aceleracao:5, moedas:5, trensMoveis:true, chatFechado:false, chatModo:'todos' };
let cfg = { ...PADRAO, ...db.get('cfg', {}) };
if (!db.get('ritmo2', false)){ db.set('ritmo2', true); if (cfg.velInicial === 14 && cfg.velMax === 33 && cfg.aceleracao === 4){ Object.assign(cfg, { velInicial:PADRAO.velInicial, velMax:PADRAO.velMax, aceleracao:PADRAO.aceleracao }); db.set('cfg', cfg); } }   // quem usava o ritmo antigo de fábrica passa para o novo
const modoChatDe = c => ['todos','adm','influenciador','fechado'].includes(c && c.chatModo) ? c.chatModo : (c && c.chatFechado ? 'fechado' : 'todos');
// Dois modos: "no" (encostar em moeda acaba a corrida, vale o tempo) e "yes" (moeda é ponto). Cada um tem ranking e recorde próprios.
// Códigos do botão "Códigos". Para criar outro, copie uma linha: a chave é o que o jogador digita (maiúsculas, sem acento nem espaço).
// roupa: [jaqueta, boné e tênis, calça]. As skins são apenas cosméticas.
// Evento de Natal: liga sozinho em 1º de dezembro e desliga depois de 6 de janeiro (data do aparelho). As skins ganhas ficam com a pessoa para sempre.
const NATAL = (() => { const d = new Date(), m = d.getMonth(); return m === 11 || (m === 0 && d.getDate() <= 6); })();
const CODIGOS = {
  PAPAINOEL: { nome:'Papai Noel', diz:'Gorro, barba branca e o saco de presentes', roupa:['#d5202f','#fff4ea','#cf1d2c'], traje:'noel', natal:true },
  ELFO:      { nome:'Elfo', diz:'Ajudante do Papai Noel', roupa:['#23994a','#e02a36','#e02a36'], traje:'elfo', natal:true },
  NICOREI:   { nome:'Nico Dourado', diz:'Roupa toda de ouro', roupa:['#ffd84a','#ffb000','#b87400'] },
  BRASIL:    { nome:'Nico Brasil', diz:'Verde, amarelo e azul', roupa:['#16a34a','#ffd21f','#1f4fd1'] },
  NINJA:     { nome:'Nico Ninja', diz:'Ninja azul com faixa, máscara e detalhes ciano', roupa:['#03123c','#00d5f5','#002d8c'], traje:'ninja' },
  NEON:      { nome:'Nico Neon', diz:'Rosa, ciano e roxo', roupa:['#ff3fb4','#19e3ff','#7a2cff'] },
  ARCOIRIS:  { nome:'Nico Arco-íris', diz:'A roupa muda de cor sem parar', roupa:['#ff0000','#00ff00','#0000ff'], gira:true },
  AKIRA:     { nome:'Akira', diz:'Capa de cetim com o nome AKIRA bordado', roupa:['#f1f0f4','#e3142c','#262a3f'], capa:true },
  PIXEL:     { nome:'Sasuke', diz:'Skin em blocos com jaqueta azul, cinta cinza e detalhes vermelhos', roupa:['#123c78','#0b2455','#66717f'], traje:'pixel' },
  NEYMAR:    { nome:'Neymar', diz:'Uniforme branco do Santos, BMG, NETSHOES e NEYMAR 11', roupa:['#e8e8e4','#111114','#e8e8e4'], traje:'neymar' },
  GABIMARU:  { nome:'Gabimaru', diz:'Cabelo prata, roupa cinza-escura e detalhes claros', roupa:['#37464e','#1c282e','#232d33'], traje:'gabimaru' },
  ESQUELET:  { nome:'ESQUELET', diz:'Esqueleto vermelho em blocos, com olhos amarelos e rachaduras', roupa:['#be0c12','#e1161c','#8d080e'], traje:'esquelet' },
  CABECAO:   { nome:'Cabeção', diz:'Nico com a cabeça gigante' }
};
let codigos = {};   // { CODIGO: ligado? }; vem exclusivamente da conta
let codVe = null;   // assistindo alguém: valem as roupas dessa pessoa
const tem = c => (codVe || codigos)[c] === true, limpaCodigo = t => t.normalize('NFD').replace(/[^a-z0-9]/gi, '').toUpperCase();
const NICO_OWNER = '1323e0f9-6370-468a-a28b-b8373436b26d';   // identificação do dono no multiplayer
const NATHAN_MP = '678b29e9-042a-4450-b450-6f8da4003f92';   // ao morrer no 1v1, o sobrevivente ganha o verificado roxo
// modo: 'normal' (de boa: moeda dá para pegar, nada vai para o ranking), 'no' e 'yes' (valem ranking). vista: qual lista do ranking aparece, só 'no' ou 'yes'
const listaDe = m => m === 'yes' ? 'yes' : 'no';
let modo = 'no'; let vista = 'no', periodoRanking = 'geral';
const yes = () => modo === 'yes', normal = () => modo === 'normal', pegaveis = () => modo !== 'no';   // pegaveis: a moeda é prêmio, não perigo
const rankings = { geral:{ no:[], yes:[] }, semanal:{ no:[], yes:[] } };   // caches transitórios, separados por período
const num = n => n.toLocaleString('pt-BR'), nMoedas = n => `${num(n)} ${n === 1 ? 'moeda' : 'moedas'}`;
const MAX_RANK = { no:100, yes:20 };
const fmt = ms => { const c = Math.floor(ms/10); return `${Math.floor(c/6000)}:${String(Math.floor(c/100)%60).padStart(2,'0')},${String(c%100).padStart(2,'0')}`; };

/* ============ Som ============ */
let comMusica = true, vibrar = true;
const som = (() => {
  let ctx, master, mus, ruido, ligado = true, timer, passo = 0, prox = 0, tocando = false;
  function init(){
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = ligado ? .8 : 0; master.connect(ctx.destination);
    mus = ctx.createGain(); mus.gain.value = .32; mus.connect(master);
    ruido = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = ruido.getChannelData(0); for (let i=0;i<d.length;i++) d[i] = Math.random()*2-1;
  }
  function tom(f, f2, dur, tipo, vol, t = ctx.currentTime, alvo = master){
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = tipo;
    o.frequency.setValueAtTime(f, t); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t+dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t+.006); g.gain.exponentialRampToValueAtTime(.0008, t+dur);
    o.connect(g).connect(alvo); o.start(t); o.stop(t+dur+.02);
  }
  function chiado(freq, dur, vol, tipo = 'bandpass', t = ctx.currentTime, alvo = master){
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = ruido; f.type = tipo; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t+dur);
    s.connect(f).connect(g).connect(alvo); s.start(t, Math.random()*.4, dur+.05);
  }
  const N = n => 440*2**((n-69)/12);
  const mel = [72,0,76,79, 0,76,79,82, 81,0,79,76, 0,72,74,76,  70,0,74,77, 0,74,77,81, 79,0,77,74, 0,70,72,74,
               77,0,81,84, 0,81,77,81, 79,0,77,76, 0,74,72,0,   72,0,76,79, 0,82,81,79, 76,0,74,72, 0,0,0,0];
  const baixo = [36,34,41,36];
  function agenda(){
    while (prox < ctx.currentTime + .15){
      const p = passo % 64, r = baixo[p >> 4], b = p % 8;
      if (b === 0 || b === 3 || b === 6) tom(N(r + (b === 6 ? 7 : 0)), N(r + (b === 6 ? 7 : 0)), .26, 'triangle', .55, prox, mus);
      if (b === 0 || b === 3) tom(130, 48, .16, 'sine', .8, prox, mus);
      if (b === 4) chiado(1900, .07, .3, 'bandpass', prox, mus);
      chiado(8200, b % 4 === 2 ? .12 : .03, b % 4 === 2 ? .16 : .08, 'highpass', prox, mus);
      if (mel[p] && passo >= 64) { tom(N(mel[p]), N(mel[p]), .2, 'square', .1, prox, mus); tom(N(mel[p])*1.005, N(mel[p])*1.005, .24, 'sawtooth', .08, prox, mus); }
      passo++; prox += .118;
    }
  }
  const fx = {
    pulo(){ tom(300, 720, .2, 'triangle', .3); }, rola(){ chiado(700, .28, .4); }, troca(){ chiado(2300, .1, .22); },
    batida(){ tom(95, 60, .16, 'square', .2); chiado(500, .12, .4); },
    moeda(){ const t = ctx.currentTime; tom(988, 988, .1, 'square', .22, t); tom(1319, 1319, .4, 'square', .22, t+.09); tom(392, 92, .9, 'sawtooth', .16, t+.45); },
    pega(n){ const f = 784*2**([0,2,4,7,9,12,14,16,19,21,24][Math.min(n,10)]/12); tom(f, f, .07, 'square', .07); tom(f*1.5, f*1.5, .16, 'triangle', .2, ctx.currentTime+.035); },
    trem(){ chiado(220, .7, 1, 'lowpass'); chiado(1800, .3, .5); tom(150, 38, .55, 'square', .35); },
    buzina(){ for (const f of [311, 370, 466]) tom(f, f, .55, 'sawtooth', .05); },
    sobe(){ tom(260, 780, .38, 'triangle', .28); chiado(1200, .3, .2); }, pousa(){ tom(120, 55, .16, 'sine', .7); chiado(500, .12, .3); },
    triz(n){ const f = 660*2**(Math.min(n,8)/12); tom(f, f*1.5, .16, 'triangle', .3); chiado(2600, .22, .25); },
    marca(){ const t = ctx.currentTime; [784, 988, 1175].forEach((f,i) => tom(f, f, .16, 'triangle', .3, t+i*.08)); },
    conta(n){ const f = { 3:392, 2:440, 1:523 }[n]; tom(f, f, .28, 'triangle', .42); tom(f*2, f*2, .12, 'square', .07); tom(140, 46, .2, 'sine', .8); },
    prancha(){ const t = ctx.currentTime; tom(180, 900, .32, 'sawtooth', .1); tom(240, 960, .34, 'triangle', .3); chiado(1500, .4, .35); tom(1319, 1319, .2, 'triangle', .2, t+.2); },
    desce(){ tom(700, 210, .3, 'triangle', .25); chiado(900, .25, .2); }, pronta(){ const t = ctx.currentTime; [880, 1319].forEach((f,i) => tom(f, f, .2, 'triangle', .22, t+i*.09)); },
    quebra(){ chiado(900, .35, .8); chiado(3200, .18, .4); tom(210, 60, .3, 'square', .22); tom(420, 1100, .3, 'triangle', .22, ctx.currentTime+.08); },
    vai(){ const t = ctx.currentTime; [784, 988, 1175, 1568].forEach((f,i) => tom(f, f, .5-i*.05, 'triangle', .24, t+i*.045)); tom(170, 42, .35, 'sine', .9); chiado(1400, .5, .4); }, clique(){ tom(620, 820, .06, 'triangle', .25); }
  };
  return {
    init, get ligado(){ return ligado; },
    fx(n, v){ if (ctx && ligado) fx[n](v); },
    alternar(){ init(); this.definir(!ligado); },
    definir(v){ ligado = !!v; if (master) master.gain.setTargetAtTime(ligado ? .8 : 0, ctx.currentTime, .02); },
    musica(on){ on = on && comMusica; if (!ctx || on === tocando) return; tocando = on; clearInterval(timer); if (on){ passo = 0; prox = ctx.currentTime + .05; timer = setInterval(agenda, 40); } }
  };
})();

/* ============ Cena ============ */
const palco = $('stage');
let renderer;
try { renderer = new T.WebGLRenderer({ antialias:true, powerPreference:'high-performance', stencil:false }); }
catch { palco.innerHTML = '<p style="position:absolute;inset:auto 1rem 1rem;text-align:center">Este navegador não conseguiu abrir gráficos 3D (WebGL). Ative a aceleração de hardware ou tente outro navegador.</p>'; $('bJogar').disabled = true; return; }
// Níveis de gráfico: 0 bonito, 1 equilibrado, 2 leve. No automático o jogo mede o aparelho no menu e escolhe.
const TOQUE = matchMedia('(pointer: coarse)').matches, NITIDEZ = [1.75, 1.4, 1], SOMBRA = [2048, 1280, 0];
let grafico = 'auto', nivel = 0, qualidade = 1;
if (!['auto','leve','bonito'].includes(grafico)) grafico = 'auto';
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
palco.appendChild(renderer.domElement);
const scene = new T.Scene();
const FOV_BASE = 60;
const camera = new T.PerspectiveCamera(FOV_BASE, 1, .1, 420);
scene.fog = new T.Fog('#ffe9c4', 55, 165);
const hemi = new T.HemisphereLight('#dff0ff', '#a08a6c', 2); scene.add(hemi);
const luz = new T.DirectionalLight('#fff1d6', 2.4); luz.position.set(-5, 17, 9); luz.target.position.set(0, 0, -9);
luz.shadow.mapSize.set(SOMBRA[0], SOMBRA[0]); luz.shadow.bias = -.0004; luz.shadow.normalBias = .06;
Object.assign(luz.shadow.camera, { left:-19, right:19, top:30, bottom:-24, near:1, far:70 }); luz.shadow.camera.updateProjectionMatrix();
scene.add(luz, luz.target);
const luz2 = new T.DirectionalLight('#ffffff', .8); luz2.position.set(12, 7, 5); scene.add(luz2);
const luz3 = new T.DirectionalLight('#ffffff', .8); luz3.position.set(-12, 7, 5); scene.add(luz3);

// O mundo se curva: cada material desloca os vértices conforme a distância da câmera.
const curva = { value:new T.Vector2(0, -.0005) }, farolU = { value:0 };   // farolU: força da lanterna que clareia os trilhos à noite
function curvar(m){
  m.onBeforeCompile = s => { s.uniforms.uCurva = curva;
    s.vertexShader = 'uniform vec2 uCurva;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nmvPosition.xy += uCurva*mvPosition.z*mvPosition.z; gl_Position = projectionMatrix*mvPosition;');
    if (m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhysicalMaterial){ s.uniforms.uFarol = farolU; s.fragmentShader = 'uniform float uFarol;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `if (uFarol > 0.){ float fz = vViewPosition.z, fr = length(vViewPosition.xy)/max(fz,.1);
      outgoingLight += diffuseColor.rgb*vec3(1.,.88,.68)*(uFarol*(1.-smoothstep(.06,.6,fr))*(1.-smoothstep(14.,75.,fz))*(.3+.7*clamp(dot(normalize(normal), normalize(vViewPosition)),0.,1.))); }
      #include <opaque_fragment>`); } };
  return m;
}
const MAT = curvar(new T.MeshLambertMaterial({ vertexColors:true }));
const VIDRO = comBrilho(new T.MeshLambertMaterial({ color:'#6fa9cc' }), '.8,.93,1.', '.7', '1.8', true);
const METAL = comBrilho(new T.MeshLambertMaterial({ vertexColors:true }), '.85,.92,1.', '.62', '1.8');
// textura de ruido assada (256x256 gerada uma vez, tileavel): o pbrMundo trocou 2 value-noise (16x sin() por fragmento) por 2 amostras desta textura — mesma variacao de rugosidade, fracao do custo
const ruidoU = (() => {
  let seed = 987654321; const ale = () => (seed = (seed*1664525 + 1013904223) >>> 0) / 4294967296;
  const grade = n => { const g = new Float32Array(n*n); for (let i=0;i<n*n;i++) g[i] = ale(); return g; };
  const G = [grade(4), grade(8), grade(16), grade(32)], G2 = [grade(4), grade(8), grade(16), grade(32)];
  const amostra = (gs, x, y) => { let v = 0, amp = .5, tot = 0;
    for (let o=0;o<gs.length;o++){ const n = 4<<o, g = gs[o], fx = x*n, fy = y*n, ix = Math.floor(fx), iy = Math.floor(fy); let tx = fx-ix, ty = fy-iy; tx = tx*tx*(3-2*tx); ty = ty*ty*(3-2*ty);
      const p = (a,b) => g[(((b%n)+n)%n)*n + ((a%n)+n)%n];
      v += amp*((p(ix,iy)*(1-tx)+p(ix+1,iy)*tx)*(1-ty) + (p(ix,iy+1)*(1-tx)+p(ix+1,iy+1)*tx)*ty); tot += amp; amp *= .55; }
    return v/tot; };
  const d = new Uint8ClampedArray(256*256*4);
  for (let y=0;y<256;y++) for (let x=0;x<256;x++){ const i = (y*256+x)*4, u = x/256, v = y/256;
    d[i] = 255*amostra(G,u,v); d[i+1] = 255*amostra(G2,u,v); d[i+2] = 128; d[i+3] = 255; }
  const cvs = document.createElement('canvas'); cvs.width = cvs.height = 256; cvs.getContext('2d').putImageData(new ImageData(d, 256, 256), 0, 0); const t = new T.CanvasTexture(cvs); t.wrapS = t.wrapT = T.RepeatWrapping || 33071;   // build enxuta nao exporta a constante; 33071 = GL_REPEAT   // filtros: padrao da textura (linear + mipmap), sem custo extra
  return { value:t };
})();
{ const antes = MAT.onBeforeCompile;
  MAT.onBeforeCompile = s => { antes(s); s.uniforms.uRuido = ruidoU;
    s.vertexShader = 'varying vec3 vLPos;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvLPos = position;');
    s.fragmentShader = 'varying vec3 vLPos;\nuniform sampler2D uRuido;\n'
      + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nvec2 uvp = vec2(vLPos.x + vLPos.y*1.7, vLPos.z + vLPos.y*2.3); float pn1 = texture2D(uRuido, uvp*.09).r, pn2 = texture2D(uRuido, uvp*.45 + vec2(.37,.73)).g; diffuseColor.rgb *= .85 + .2*pn1 + .1*pn2; float rugM = clamp(.85 - .5*pn1 - .3*pn2, .3, .95);')
        .replace('#include <opaque_fragment>', `{ vec3 Np = normalize(normal), Vp = normalize(vViewPosition);
  vec3 Hp = normalize(Vp + normalize((viewMatrix*vec4(vec3(-.2,.68,.71),0.)).xyz));
  float espM = pow(max(dot(Np,Hp),0.), mix(190.,26.,rugM)) * mix(.8,.16,rugM);
  float fresM = pow(1.-clamp(dot(Np,Vp),0.,1.), 3.);
  vec3 Rp = reflect(-Vp, Np);
  vec3 corAmb = mix(vec3(.5,.4,.28), vec3(.35,.58,.95), clamp(Rp.y*.5+.5,0.,1.));
  outgoingLight += vec3(1.,.93,.8)*espM + corAmb*fresM*mix(.62,.16,rugM);
  }
#include <opaque_fragment>`);
  };
  MAT.customProgramCacheKey = () => 'pbrMundoLeve'; }
const FAROL = curvar(new T.MeshBasicMaterial({ color:'#fff6c8' }));
// pisca-pisca: cada cor acende e apaga no seu tempo
const piscaU = { value:0 }, PISCA = curvar(new T.MeshBasicMaterial({ vertexColors:true, fog:false }));
{ const antes = PISCA.onBeforeCompile; PISCA.onBeforeCompile = s => { antes(s); s.uniforms.uPisca = piscaU; s.vertexShader = 'uniform float uPisca;\n' + s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nif (!(vColor.r > .99 && vColor.b > .06 && vColor.b < .09)) vColor.rgb *= .45+.7*smoothstep(-.35,.35,sin(uPisca*3.2+dot(vColor.rgb,vec3(1.3,2.9,4.7))));'); }; PISCA.customProgramCacheKey = () => 'pisca'; }

const _c = new T.Color();
function peca(g, cor, x=0, y=0, z=0, rx=0, ry=0, rz=0){
  if (!g.index) g.setIndex(Array.from({ length:g.attributes.position.count }, (_,i) => i));
  g.deleteAttribute('uv');
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); g.translate(x, y, z);
  const n = g.attributes.position.count, a = new Float32Array(n*3); _c.set(cor);
  for (let i=0;i<n;i++) _c.toArray(a, i*3);
  g.setAttribute('color', new T.BufferAttribute(a, 3)); return g;
}
const caixa = (w,h,d,cor,x,y,z,rx,ry,rz) => peca(new T.BoxGeometry(w,h,d), cor, x,y,z,rx,ry,rz);
// a caixa arredondada vem com os vértices repetidos: aqui eles voltam a ser compartilhados
const _ind = {};
function arredonda(w,h,d,s,r){
  const g = new T.RoundedBoxGeometry(w,h,d,s,r), q = _ind[s] || (_ind[s] = (() => { const ix = new T.BoxGeometry(1,1,1,s*2+1,s*2+1,s*2+1).index.array, de = []; ix.forEach((v,i) => { if (de[v] === undefined) de[v] = i; }); return { ix:Array.from(ix), de }; })());
  for (const n of ['position','normal']){ const a = g.attributes[n].array, b = new Float32Array(q.de.length*3); q.de.forEach((o,i) => { b[i*3] = a[o*3]; b[i*3+1] = a[o*3+1]; b[i*3+2] = a[o*3+2]; }); g.setAttribute(n, new T.BufferAttribute(b,3)); }
  g.setIndex(q.ix); return g;
}
const redonda = (w,h,d,r,cor,x,y,z,rx,ry,rz) => peca(arredonda(w,h,d,2,r), cor, x,y,z,rx,ry,rz);
const cilindro = (a,b,h,n,cor,x,y,z,rx,ry,rz) => peca(new T.CylinderGeometry(a,b,h,n), cor, x,y,z,rx,ry,rz);
const capsula = (r,h,cor,x,y,z,rx,ry,rz) => peca(new T.CapsuleGeometry(r,h,4,10), cor, x,y,z,rx,ry,rz);
// Junta as peças em uma malha só. A ordem importa: primeiro as que fazem sombra, depois as grandes, as médias e,
// por último, os detalhes. Assim cada passada desenha só o começo da lista, sem malhas extras.
const _v = new T.Vector3();
// tira as faces que ficam de costas para qualquer lugar onde a câmera possa estar ([x máximo, y mínimo, y máximo])
function escondidas(p, [X, Y0, Y1]){
  const o = p.index.array, q = p.attributes.position.array, r = [];
  for (let i=0;i<o.length;i+=3){ const a = o[i]*3, b = o[i+1]*3, c = o[i+2]*3, ux = q[b]-q[a], uy = q[b+1]-q[a+1], uz = q[b+2]-q[a+2], vx = q[c]-q[a], vy = q[c+1]-q[a+1], vz = q[c+2]-q[a+2];
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx, l = Math.hypot(nx,ny,nz);
    if (Math.abs(nz) > l*.02 || nx*((nx > 0 ? X : -X)-q[a]) + ny*((ny > 0 ? Y1 : Y0)-q[a+1]) > 0) r.push(o[i],o[i+1],o[i+2]); }
  if (r.length < o.length) p.setIndex(r);
}
// joga fora os vértices que sobraram sem uso
function enxuga(g){
  const o = g.index.array, n = g.attributes.position.count, novo = new Int32Array(n).fill(-1), de = []; for (let i=0;i<o.length;i++){ if (novo[o[i]] < 0){ novo[o[i]] = de.length; de.push(o[i]); } o[i] = novo[o[i]]; }
  if (de.length === n) return; for (const k of Object.keys(g.attributes)){ const a = g.attributes[k], s = a.itemSize, b = new Float32Array(de.length*s); for (let i=0;i<de.length;i++) for (let j=0;j<s;j++) b[i*s+j] = a.array[de[i]*s+j]; g.setAttribute(k, new T.BufferAttribute(b, s)); }
}
function junta(lista, regra){
  let g, nS, nF, nL;
  if (regra){ const f = [[],[],[],[]]; let a = [0,0,0,0];
    for (const p of lista){ p.computeBoundingBox(); const b = p.boundingBox, t = b.getSize(_v), d = t.length(), meio = t.x+t.y+t.z-Math.max(t.x,t.y,t.z)-Math.min(t.x,t.y,t.z), i = regra.sombra(d, t, b, meio) ? 0 : d > regra.longe && (meio > regra.meio || d > 6) ? (d > 3.4 ? 1 : 2) : 3; if (i && regra.vista) escondidas(p, regra.vista); if (!p.index.count) continue; f[i].push(p); a[i] += p.index.count; }
    g = T.mergeGeometries(f.flat()); nS = a[0]; nF = nS+a[1]; nL = nF+a[2]; }
  else g = T.mergeGeometries(lista);
  if (regra && regra.vista) enxuga(g);
  const n = g.attributes.normal, m = n.count, nn = new Int8Array(m*4); for (let i=0;i<m;i++) for (let k=0;k<3;k++) nn[i*4+k] = Math.round(n.array[i*3+k]*127);
  g.setAttribute('normal', new T.BufferAttribute(nn, 4, true));
  if (g.attributes.color){ const c = g.attributes.color.array, cc = new Uint16Array(m*4).fill(65535); for (let i=0;i<m;i++) for (let k=0;k<3;k++) cc[i*4+k] = Math.round(c[i*3+k]*65535); g.setAttribute('color', new T.BufferAttribute(cc, 4, true)); }
  if (regra) Object.assign(g, { nS, nF, nL, lim:regra.lim }); return g;
}
let detalhe = 1;   // no modo leve os detalhes somem mais cedo
T.Mesh.prototype.onBeforeShadow = function(){ const g = this.geometry; if (g.nS !== undefined) g.setDrawRange(0, g.nS); };
T.Mesh.prototype.onBeforeRender = function(r, s, cam){ const g = this.geometry; if (g.nL === undefined) return; const d = Math.abs(this.matrixWorld.elements[14]-cam.position.z)/detalhe; g.setDrawRange(0, d > g.lim*1.75 ? g.nF : d > g.lim ? g.nL : Infinity); };
const RUA = { sombra:(d,t,b,meio) => (d > 2 && meio > .45 || d > 9.5 && meio > .3) && t.y > .3 && t.x < 12 && b.max.y > .8 && Math.min(Math.abs(b.min.x),Math.abs(b.max.x)) < 11, longe:.75, meio:.25, lim:70, vista:[5.5,.4,14] };
const TREM = { sombra:(d,t) => d > 2.9 && t.y > .5, longe:.6, meio:.25, lim:42, vista:[9,.6,14] };
const BONECO = { sombra:d => d > .24, longe:.09, meio:.03, lim:5.5 };
function malha(lista, mat = MAT, sombra = true, regra){
  const m = new T.Mesh(junta(lista, regra), mat); m.castShadow = sombra; m.receiveShadow = true; return m;
}

await Abertura.etapa(0.1);
/* ---- céu, morros e nuvens ---- */
const FASES = [
  { topo:'#2487dd', hor:'#ffe7bd', sol:'#fff0d2', si:2.5, hi:2.0, vidro:'#5f9fc6', brilho:0, solI:.9, solA:.34 },
  { topo:'#4a55b8', hor:'#ffa873', sol:'#ffb877', si:2.4, hi:1.55, vidro:'#ffbf6b', brilho:.35, solI:.95, solA:.07 },
  { topo:'#0b1238', hor:'#46479a', sol:'#a3b5ff', si:1.35, hi:1.25, vidro:'#ffd873', brilho:1, solI:0, solA:-.08 },
  { topo:'#5d6fd0', hor:'#ffc3b0', sol:'#ffd2bd', si:2.1, hi:1.7, vidro:'#ffcf85', brilho:.3, solI:.6, solA:.17 }
].map(f => ({ ...f, topo:new T.Color(f.topo), hor:new T.Color(f.hor), sol:new T.Color(f.sol), vidro:new T.Color(f.vidro) }));
const NOITE = { topo:new T.Color('#060a29'), hor:new T.Color('#343a8c'), sol:new T.Color('#9fb6ff'), vidro:new T.Color('#ffcf73'), si:1.15, hi:.95, solI:0, solA:-.08 };   // modo noite
const HEMI = [new T.Color('#dff0ff'), new T.Color('#9fb0ff')];
// céu: 'auto' (noite pelo relógio do aparelho, das 18h às 5h; de dia, anoitece no meio da corrida), 'noite' (sempre) ou 'dia' (sempre)
const HORA_NOITE = 18, HORA_DIA = 5, ORDEM = [0,1,2,2,2,3], DURA = 18;   // ordem das fases na corrida e segundos de cada uma: noite aos 36 s
const ehNoite = () => { const h = new Date().getHours(); return ceuModo === 'noite' || (ceuModo === 'auto' && (h >= HORA_NOITE || h < HORA_DIA)); };
let ceuModo = 'auto';
let noite = ehNoite(), noiteK = noite ? 1 : 0; setInterval(() => noite = ehNoite(), 20000);
const ceuU = { topo:{ value:new T.Color() }, hor:{ value:new T.Color() }, sol:{ value:new T.Color() }, solInt:{ value:0 }, solAlt:{ value:.3 } };
const ceu = new T.Mesh(new T.SphereGeometry(380, 18, 12), new T.ShaderMaterial({ side:T.BackSide, depthWrite:false, uniforms:ceuU,
  vertexShader:'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader:'uniform vec3 topo,hor,sol; uniform float solInt,solAlt; varying vec3 vDir;\nvoid main(){\nfloat h = vDir.y;\nvec3 cor = mix(hor, topo, smoothstep(-.03,.48,h));\ncor = mix(cor, sol, pow(clamp(1.-abs(h-.015)*5.,0.,1.),2.)*.16*solInt);\nfloat d = max(dot(normalize(vDir), normalize(vec3(-.42, solAlt, -1.))), 0.);\ncor += sol*(pow(d,220.)*1.15 + pow(d,10.)*.30)*solInt;\ncor += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453)-.5)/255.;\ngl_FragColor = vec4(cor,1.);\n#include <colorspace_fragment>\n}' }));
ceu.renderOrder = 2; scene.add(ceu);
const morroMat = [new T.MeshBasicMaterial({ fog:false, vertexColors:true }), new T.MeshBasicMaterial({ fog:false, vertexColors:true })];
const fundo = new T.Group();
const nuvemMat = new T.MeshBasicMaterial({ fog:false, transparent:true, opacity:.85, depthWrite:false });
{
  const longe = [], perto = [];
  for (let i=0;i<9;i++) longe.push(peca(new T.SphereGeometry(1,12,4,0,Math.PI*2,0,Math.PI/2).scale(rnd(38,60), rnd(26,46), 14), '#fff', -190+i*48, -26, -262));
  for (let i=0;i<8;i++) perto.push(peca(new T.SphereGeometry(1,12,4,0,Math.PI*2,0,Math.PI/2).scale(rnd(30,46), rnd(18,28), 12), '#fff', -175+i*50, -26, -225));
  // degrade vertical assado nos morros (base escura, topo claro): profundidade sem custo por quadro
  for (const g of [...longe, ...perto]){ const pp = g.attributes.position, cc = g.attributes.color; let mn = 1e9, mx = -1e9; for (let i=0;i<pp.count;i++){ mn = Math.min(mn, pp.getY(i)); mx = Math.max(mx, pp.getY(i)); } for (let i=0;i<pp.count;i++){ const sf = .6 + .4*((pp.getY(i)-mn)/Math.max(1e-6, mx-mn)); cc.setXYZ(i, cc.getX(i)*sf, cc.getY(i)*sf, cc.getZ(i)*sf); } }
  // nuvens: sprites macios (textura gerada uma vez; 10 planos = 20 triangulos) em vez de 36 esferas
  const texNuvem = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
    for (let i=0;i<30;i++){ const cx = 28+rnd(0,200), cy = 54+rnd(-15,21) - Math.abs(cx-128)*.07, r = rnd(15,42), gr = x.createRadialGradient(cx,cy,0,cx,cy,r); gr.addColorStop(0,'rgba(255,255,255,.55)'); gr.addColorStop(.55,'rgba(255,255,255,.27)'); gr.addColorStop(1,'rgba(255,255,255,0)'); x.fillStyle = gr; x.beginPath(); x.arc(cx,cy,r,0,7); x.fill(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; })();
  nuvemMat.map = texNuvem; nuvemMat.needsUpdate = true;
  const nuvens = [];
  for (let i=0;i<10;i++){ const w = rnd(44,74), xx = -235+i*52+rnd(-10,10), yy = rnd(56,124); const g = new T.PlaneGeometry(w, w*rnd(.34,.44)); g.rotateZ(rnd(-.07,.07)); g.translate(xx, yy, -292); nuvens.push(g); }
  fundo.add(malha(longe, morroMat[0], false), malha(perto, morroMat[1], false), malha(nuvens, nuvemMat, false)); fundo.children.forEach((o,i) => { if (i < 2) o.renderOrder = 1; }); scene.add(fundo);
}
// estrelas em dois grupos que piscam alternados, lua e vaga-lumes
const ESTRELA = [0,1].map(() => new T.MeshBasicMaterial({ transparent:true, opacity:0, depthWrite:false, fog:false, vertexColors:true }));
const estrelas = ESTRELA.map(m => { const l = []; for (let i=0;i<300;i++){ const t = rnd(3.4,5)+(Math.random() < .14 ? 4 : 0), q = new T.PlaneGeometry(t,t).translate(0,0,-362).rotateX(.05+Math.random()**1.4*1.1).rotateY(Math.random()*Math.PI*2), c = new Float32Array(12); _c.set(pick(['#ffffff','#cfdcff','#fff0cf'])).multiplyScalar(rnd(.6,1)); for (let k=0;k<4;k++) _c.toArray(c, k*3); q.setAttribute('color', new T.BufferAttribute(c,3)); l.push(q); }
  const o = new T.Mesh(junta(l), m); o.renderOrder = -1; o.frustumCulled = false; o.visible = false; scene.add(o); return o; });
const lua = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), h = x.createRadialGradient(128,128,40,128,128,128); h.addColorStop(0,'rgba(190,205,255,.55)'); h.addColorStop(.4,'rgba(150,170,255,.2)'); h.addColorStop(1,'rgba(140,160,255,0)'); x.fillStyle = h; x.fillRect(0,0,256,256);
  const d = x.createLinearGradient(80,80,180,180); d.addColorStop(0,'#fffdf0'); d.addColorStop(1,'#e6dfc4'); x.beginPath(); x.arc(128,128,52,0,7); x.fillStyle = d; x.fill(); x.fillStyle = 'rgba(176,166,140,.42)'; for (const [a,b,r] of [[110,112,12],[146,104,7],[150,142,14],[118,150,8],[134,126,5],[96,136,5],[128,88,5]]){ x.beginPath(); x.arc(a,b,r,0,7); x.fill(); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const m = new T.Mesh(new T.PlaneGeometry(82,82), new T.MeshBasicMaterial({ map:t, transparent:true, opacity:0, depthWrite:false, fog:false })); m.position.set(46,92,-300); m.visible = false; fundo.add(m); return m; })();
const VAGA = curvar(new T.MeshBasicMaterial({ color:'#d8ff7a', transparent:true, opacity:0, depthWrite:false, blending:T.AdditiveBlending })), VG = Array.from({ length:44 }, (_,i) => ({ x:(i%2 ? 1 : -1)*rnd(4.9,12), y:rnd(.5,3.4), z:rnd(0,75), f:rnd(0,6.3) }));
const vagas = new T.InstancedMesh(new T.PlaneGeometry(.55,.55), VAGA, VG.length); vagas.frustumCulled = false; vagas.visible = false; scene.add(vagas);
function desenhaNoite(n, seg){
  farolU.value = n*(J.modo === 'menu' || J.largada ? .55 : 1.05); POCA.visible = n > .02; POCA.opacity = n*.62; lua.visible = n > .02; lua.material.opacity = n; if (J.modo === 'menu') lua.position.set(camera.aspect < 1 ? -5 : -46, camera.aspect < 1 ? 4 : 46, -300); else lua.position.set(46,92,-300);
  estrelas.forEach((o,i) => { o.visible = n > .02; ESTRELA[i].opacity = n*(calm ? .9 : .72+.28*Math.sin(seg*1.7+i*Math.PI)); });
  const v = n*(1-J.tun)*(J.modo !== 'menu' && J.zona !== 'cidade' ? 1 : 0); vagas.visible = v > .05; if (!vagas.visible) return;
  _o.rotation.set(0,0,0); _o.scale.setScalar(1); VG.forEach((q,i) => { _o.position.set(q.x+Math.sin(seg*.9+q.f)*.7, q.y+Math.sin(seg*1.6+q.f*2)*.4, ((q.z+J.s)%75)-68); _o.updateMatrix(); vagas.setMatrixAt(i, _o.matrix); }); vagas.instanceMatrix.needsUpdate = true; VAGA.opacity = v*(.75+.25*Math.sin(seg*4));
}
const BARRO = new T.Color('#c07a45'), _f = { topo:new T.Color(), hor:new T.Color(), sol:new T.Color(), vidro:new T.Color() }, VERDE = new T.Color('#2f7d6b'), PRETO = new T.Color('#000'), BRANCO_NUVEM = new T.Color('#ffffff');
// festa: enquanto a música do dono toca, o céu pisca em cores
const festa = { on:false, t0:0 }, festaTopo = new T.Color(), festaHor = new T.Color();
function festaCeu(){
  const s = (performance.now() - festa.t0) / 1000, passo = Math.floor(s * 4);
  const tom = (s * 40 + passo * 97) % 360;
  festaTopo.set(`hsl(${tom} 100% 50%)`); festaHor.set(`hsl(${(tom + 150) % 360} 100% 62%)`);
  ceuU.topo.value.copy(festaTopo); ceuU.hor.value.copy(festaHor); scene.fog.color.copy(festaHor);
}
function atualizaCeu(t, dt = 0, seg = 0){
  noiteK = clamp(noiteK + (noite ? 1 : -1)*dt*1.5, 0, 1); const nk = T.MathUtils.smoothstep(noiteK, 0, 1);
  const D = DURA, i = Math.floor(t/D), k = T.MathUtils.smoothstep((t/D-i), .6, 1), a = FASES[ORDEM[i%ORDEM.length]], b = FASES[ORDEM[(i+1)%ORDEM.length]];
  _f.topo.copy(a.topo).lerp(b.topo, k).lerp(NOITE.topo, nk); _f.hor.copy(a.hor).lerp(b.hor, k).lerp(NOITE.hor, nk); _f.sol.copy(a.sol).lerp(b.sol, k).lerp(NOITE.sol, nk); _f.vidro.copy(a.vidro).lerp(b.vidro, k).lerp(NOITE.vidro, nk); ceuU.sol.value.copy(_f.sol); ceuU.solInt.value = lerp(lerp(a.solI, b.solI, k), NOITE.solI, nk); ceuU.solAlt.value = lerp(lerp(a.solA, b.solA, k), NOITE.solA, nk);
  ceuU.topo.value.copy(_f.topo); ceuU.hor.value.copy(_f.hor); scene.fog.color.copy(_f.hor); if (festa.on) festaCeu();
  luz.color.copy(_f.sol); luz.intensity = lerp(lerp(a.si, b.si, k), NOITE.si, nk); hemi.intensity = lerp(lerp(a.hi, b.hi, k), NOITE.hi, nk); hemi.color.copy(HEMI[0]).lerp(HEMI[1], nk); luz2.intensity = luz3.intensity = luz.intensity*.34; if (J.tun > .01){ luz.intensity *= 1-J.tun*.85; hemi.intensity *= 1-J.tun*.45; luz2.intensity *= 1-J.tun*.5; luz3.intensity *= 1-J.tun*.5; } luz2.color.copy(_f.sol); luz3.color.copy(_f.sol);
  const br = lerp(lerp(a.brilho, b.brilho, k), 1, nk); VIDRO.color.copy(_f.vidro); VIDRO.emissive.copy(_f.vidro).lerp(PRETO, 1-br);
  morroMat[0].color.copy(_f.hor).lerp(_f.topo, .42); morroMat[1].color.copy(VERDE).lerp(BARRO, J.barro).lerp(_f.topo, .3).lerp(_f.hor, .22).multiplyScalar(lerp(1, .55, br));
  nuvemMat.color.copy(BRANCO_NUVEM).lerp(_f.hor, .35 + br*.5); nuvemMat.opacity = .85-.4*nk;
  desenhaNoite(Math.max(nk, T.MathUtils.smoothstep(br, .5, 1)), seg);   // a noite que chega durante a corrida normal também ganha lua e estrelas
}

await Abertura.etapa(0.13);
/* ---- cenário em blocos reaproveitados ---- */
const PISTA = 2.7, BLOCO = 48;
// parede, base, persianas
const CASAS = [['#f0654a','#b83d2b','#2b6f8f'],['#ffb443','#d07f1c','#2f7f6b'],['#ffdf70','#dca638','#c94f38'],['#7ccfa4','#3f9673','#b5472f'],['#5bb8dc','#2f82a8','#f5efe0'],['#f79db2','#cc6681','#4b5fae'],['#a18bdc','#6d58ab','#ffd766'],['#fff0d4','#d8b98a','#2f86a8'],['#45b3a6','#27786f','#ffcf66']];
const FLORES = ['#ff5a7a','#ffd34d','#ff8a3d','#ffffff','#d66bff'];
/* enfeites de Natal */
let luzes = [], metais = []; const LUZ = ['#ff3b3b','#ffd23f','#3ddc6a','#4fb4ff','#ff6fd0'], NEVE = '#f4f8ff', VERM = '#d5202f', OUROF = '#ffcf3f', ASTRO = '#ffda4d', MATA = ['#1f7a45','#27894f','#1a6b3c'];
const lampada = (x, y, z, i, r = .11) => luzes.push(peca((r > .12 ? new T.SphereGeometry(r,6,4) : new T.SphereGeometry(r*1.12,4,2)).scale(1,1.25,1), LUZ[(i%5+5)%5], x, y, z));
// de longe só aparecem as lâmpadas grandes e as estrelas
const luzesDe = l => { const q = l.map(g => { g.computeBoundingSphere(); return [g, g.boundingSphere.radius]; }).sort((a,b) => b[1]-a[1]), m = malha(q.map(p => p[0]), PISCA, false), n = q.reduce((t,[g,R]) => t+(R > .15 ? g.index.count : 0), 0); m.receiveShadow = false; if (n) Object.assign(m.geometry, { nS:0, nF:n, nL:n, lim:62 }); return m; };
const esfera = (r,cor,x,y,z,sx=1,sy=1,sz=1,n=6) => peca(new T.SphereGeometry(r,n,Math.ceil(n*.7)).scale(sx,sy,sz),cor,x,y,z);
// fio com lâmpadas pendurado entre dois pontos
function varal(g, A, B, n, cai, r, fio = '#1f5a38', gr = .035){
  const P = t => [lerp(A[0],B[0],t), lerp(A[1],B[1],t)-cai*4*t*(1-t), lerp(A[2],B[2],t)], m = Math.max(4, Math.round(n/3));
  for (let i=0;i<m;i++){ const a = P(i/m), b = P((i+1)/m), d = [b[0]-a[0],b[1]-a[1],b[2]-a[2]], c = Math.hypot(...d), q = new T.CylinderGeometry(gr,gr,c*1.03,5).rotateX(Math.PI/2).rotateX(-Math.asin(d[1]/c)).rotateY(Math.atan2(d[0],d[2])); g.push(peca(q, fio, (a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2)); }
  for (let i=0;i<=n;i++){ const p = P(i/n); lampada(p[0], p[1]-.1, p[2], i, r); } }
const estrelaG = (R, cor, x, y, z, l = luzes) => { const f = new T.Shape(); for (let i=0;i<10;i++){ const a = i*Math.PI/5, q = i%2 ? R*.45 : R; f[i ? 'lineTo' : 'moveTo'](Math.sin(a)*q, Math.cos(a)*q); } f.closePath(); l.push(peca(new T.ExtrudeGeometry(f, { depth:R*.3, bevelEnabled:false }).translate(0,0,-R*.15), cor, x, y, z)); };
function pinheiro(g, x, z, e = 1){
  g.push(cilindro(.16*e,.22*e,.8*e,7,'#6b4327',x,.4*e,z), cilindro(1.25*e,1.35*e,.12,12,NEVE,x,.1,z));
  for (let k=0;k<4;k++){ const R = (1.2-.27*k)*e, y = (1.15+k*.72)*e; g.push(peca(new T.ConeGeometry(R,1.15*e,10),MATA[k%3],x,y,z,0,k*.4), peca(new T.ConeGeometry(R*.62,.72*e,10),NEVE,x,y+.245*e,z,0,k*.4));
    const n = 7-k; for (let i=0;i<n;i++){ const a = i/n*Math.PI*2+k*.7, c = Math.cos(a)*R*.93, q = Math.sin(a)*R*.93; if (i%2) g.push(esfera(.12*e,[VERM,OUROF,'#3f8fe0'][(i+k)%3],x+c,y-.5*e,z+q)); else lampada(x+c, y-.47*e, z+q, i+k, .1*e); } }
  estrelaG(.36*e, ASTRO, x, 4.15*e, z); }
const laco = (g, x, y, z, e, cor = VERM) => g.push(...[-1,1].flatMap(s => [esfera(.2*e,cor,x+s*.19*e,y+.04*e,z,1.05,.72,.5), caixa(.12*e,.36*e,.06*e,cor,x+s*.1*e,y-.22*e,z,0,0,s*.35)]), esfera(.1*e,cor,x,y,z+.03*e));
// guirlanda redonda; de lado (rua) ou de frente (trem, túnel)
function guirlanda(g, x, y, z, R, lateral = 0){ const l = [], n = Math.max(12, Math.round(R*13)); for (let i=0;i<n;i++){ const a = i/n*Math.PI*2; l.push(esfera(R*(R < .6 ? .31 : .27),MATA[i%3],Math.cos(a)*R,Math.sin(a)*R,0,1,1,.8,6)); if (i%2) l.push(esfera(R*.1,i%4 === 1 ? VERM : OUROF,Math.cos(a)*R,Math.sin(a)*R,R*.23,1,1,1,6)); } laco(l, 0, -R, R*.26, R*1.5); for (const q of l){ if (lateral) q.rotateY(-lateral*Math.PI/2); q.translate(x,y,z); g.push(q); } }
function presente(g, x, z, t, cor, fita, y = 0, ry = 0){ const l = [caixa(t,t*.82,t,cor,0,t*.41,0), caixa(t*1.03,t*.84,t*.2,fita,0,t*.42,0), caixa(t*.2,t*.84,t*1.03,fita,0,t*.42,0), ...[-1,1].map(s => esfera(t*.17,fita,s*t*.17,t*.9,0,1.1,.6,.6))]; for (const q of l){ if (ry) q.rotateY(ry); g.push(q.translate(x,y,z)); } }
const presentes = (g, x, z) => { presente(g,x,z,.95,VERM,OUROF,.08,.3); presente(g,x+.25,z+1,.7,'#2f9b57','#fff4ea',.08,-.4); presente(g,x-.2,z-.95,.65,'#3f8fe0',OUROF,.08,.7); presente(g,x,z+.05,.55,'#fff4ea',VERM,.9,-.2); };
function bengala(g, x, z, lado, h = 2.3, e = 1){ const n = 7, r = .11*e; for (let i=0;i<n;i++) g.push(cilindro(r,r,h/n+.01,8,i%2 ? '#ffffff' : VERM,x,h/n*(i+.5),z)); const R = .36*e; for (let i=0;i<6;i++){ const a = Math.PI*(i+.5)/6; g.push(cilindro(r,r,R*.6,8,i%2 ? VERM : '#ffffff',x-lado*(R-Math.cos(a)*R),h+Math.sin(a)*R,z,0,0,-lado*-1*a)); } laco(g, x, h*.72, z+.12, .9*e, '#2f9b57'); }
const gorrinho = (g, x, y, z, e = 1) => g.push(cilindro(.34*e,.36*e,.17*e,10,'#ffffff',x,y,z), peca(new T.ConeGeometry(.31*e,.72*e,10),VERM,x,y+.42*e,z), esfera(.12*e,'#ffffff',x,y+.82*e,z));
function bonecoNeve(g, x, z, lado, cor = NEVE, e = 1, oculos = false){ const f = -lado, X = (d,c) => x+(f*d*.75-c*.66)*e, Z = (d,c) => z+(d*.66+f*c*.75)*e; // d: para a frente (virado para os trilhos e para quem corre)
  g.push(esfera(.68*e,cor,x,.55*e,z,1,.92,1,10), esfera(.48*e,cor,x,1.42*e,z,1,.95,1,10), esfera(.36*e,cor,x,2.08*e,z,1,1,1,10), peca(new T.TorusGeometry(.33*e,.1*e,6,12),'#2f9b57',x,1.77*e,z,Math.PI/2), caixa(.16*e,.5*e,.1*e,'#2f9b57',X(.42,.16),1.5*e,Z(.42,.16)));
  for (const c of [-1,1]){ if (!oculos) g.push(esfera(.05*e,'#20222f',X(.32,c*.13),2.17*e,Z(.32,c*.13))); else g.push(esfera(.13*e,'#20222f',X(.3,c*.14),2.15*e,Z(.3,c*.14),1,.8,1)); g.push(cilindro(.035*e,.03*e,.85*e,5,'#6b4327',X(0,c*.72),1.6*e,Z(0,c*.72),0,0,c*lado*.95)); }
  g.push(esfera(.09*e,'#ff8a2b',X(.4,0),2.05*e,Z(.4,0),1.3,.8,1.3)); for (const y of [1.25,1.5]) g.push(esfera(.055*e,'#20222f',X(.47,0),y*e,Z(.47,0))); gorrinho(g, x, 2.38*e, z, e); }
// palmeira com luzes enroladas no tronco
const enrola = (x, z, alt, r = .24) => { for (let i=0;i<14;i++){ const a = i*1.15; lampada(x+Math.cos(a)*r, .5+i*(alt-1)/14, z+Math.sin(a)*r, i, .09); } };
const monteNeve = (g, x, z, e) => g.push(esfera(1,NEVE,x,.02,z,e,.22*e,e*1.5,8));

function casa(g, v, lado, z, w, h, est, [cor, base, pers]){
  const xf = lado*9.7, d = 6, x = xf+lado*d/2, zc = z+w/2, cl = '#fffaf0', esc = '#6a3a24';
  const f = (lz,ly,dep,c,y,zz) => g.push(caixa(dep*2,ly,lz,c,xf,y,zz));               // peça saliente na fachada
  const arco = (r,dep,c,y,zz,l=g) => l.push(cilindro(r,r,dep*2,14,c,xf,y,zz,0,0,Math.PI/2));
  g.push(caixa(d,h,w-.06,cor,x,h/2,zc));
  f(w-.04,.75,.09,base,.37,zc); f(w-.04,.1,.13,cl,.78,zc);
  for (const s of [-1,1]) { f(.32,h,.11,cl,h/2,zc+s*(w/2-.2)); f(.46,.3,.17,cl,h-.35,zc+s*(w/2-.22)); }
  f(w,.18,.22,cl,h-.06,zc); f(w,.14,.34,cl,h+.1,zc);
  const and = Math.max(1, Math.floor((h-3.2)/2.75)+1); for (let a=1;a<and;a++) f(w-.5,.13,.1,cl,.42+a*2.75,zc);

  const col = Math.max(2, Math.floor((w-.6)/2.3)), passo = (w-.7)/col, porta = Math.floor(rnd(0,col)), loja = est !== 'igreja' && Math.random() < .38, arcada = Math.random() < .55, sacada = Math.random() < .6;
  const janela = (y, zz, flor) => {
    f(1.22,1.55,.08,cl,y,zz); v.push(caixa(.24,1.3,.94,'#fff',xf,y,zz));
    if (arcada){ arco(.61,.08,cl,y+.76,zz); arco(.47,.12,'#fff',y+.64,zz,v); }
    f(.07,1.35,.15,cl,y,zz); f(.96,.07,.15,cl,y+.15,zz); f(1.5,.13,.24,cl,y-.82,zz);
    for (const s of [-1,1]){ f(.42,1.42,.12,pers,y,zz+s*.84); for (let k=0;k<4;k++) f(.32,.06,.15,cl,y-.48+k*.32,zz+s*.84); }
    if (Math.random() < .22){ const s = Math.random() < .5 ? -1 : 1; f(.5,.42,.18,'#d3dae2',y-.48,zz+s*.84); g.push(cilindro(.13,.13,.06,10,'#46536a',xf-lado*.3,y-.48,zz+s*.84,0,0,Math.PI/2)); }
    if (flor){ f(1.2,.24,.4,'#b5542f',y-.68,zz); for (let k=0;k<6;k++) g.push(peca(new T.SphereGeometry(.14,5,4), k%2 ? pick(FLORES) : '#3fa45f', xf-lado*.3, y-.48, zz-.48+k*.19)); }
  };
  const portao = (zz, larg) => {
    f(larg+.36,2.5,.1,cl,1.3,zz); f(larg,2.3,.14,pick(['#8a4a2c','#2b6f8f','#2f7f5f','#a83a2c']),1.2,zz); if (arcada){ arco(larg/2+.18,.1,cl,2.5,zz); arco(larg/2,.13,'#fff',2.42,zz,v); }
    f(.05,2.2,.17,esc,1.2,zz); for (const s of [-1,1]) for (const y of [.75,1.75]) f(larg*.34,.75,.17,'#c98350',y,zz+s*larg*.24);
    for (const s of [-1,1]) g.push(peca(new T.SphereGeometry(.05,6,5),'#ffd34d',xf-lado*.2,1.2,zz+s*.1)); f(larg+.6,.18,.5,'#d9c6a4',.12,zz);
 if (NATAL) guirlanda(g, xf-lado*.26, 1.85, zz, .36, lado);
  };
  if (NATAL){ const n = Math.round(w/.62); for (let k=0;k<=n;k++) lampada(xf-lado*.3, h-.32-Math.abs(Math.sin(k*Math.PI/4))*.2, z+.15+k*(w-.3)/n, k, .09); f(w-.1,.12,.36,NEVE,h+.2,zc); }
  if (est === 'igreja'){
    portao(zc, 1.5); for (const s of [-1,1]) janela(2.1, zc+s*(w/2-1.7), false);
    arco(.95,.1,cl,h-1.7,zc); arco(.72,.14,'#fff',h-1.7,zc,v); f(.09,1.45,.17,cl,h-1.7,zc); f(1.45,.09,.17,cl,h-1.7,zc);
    const xt = xf+lado*1.3; for (let k=0;k<5;k++) g.push(caixa(.5,.5,(w-1)*(1-k*.17),cor,xf+lado*.2,h+.3+k*.42,zc), caixa(.62,.09,(w-.9)*(1-k*.17),cl,xf+lado*.2,h+.56+k*.42,zc));
    g.push(caixa(2.3,3.6,2.3,cor,xt+lado*.6,h+1.9,zc), caixa(2.6,.25,2.6,cl,xt+lado*.6,h+3.7,zc), peca(new T.ConeGeometry(1.75,2.6,4).rotateY(Math.PI/4),base,xt+lado*.6,h+5.1,zc));
    v.push(caixa(2.4,1.3,.8,'#fff',xt+lado*.6,h+2.7,zc)); g.push(caixa(.12,1.1,.12,'#ffd34d',xt+lado*.6,h+6.8,zc), caixa(.12,.12,.65,'#ffd34d',xt+lado*.6,h+6.95,zc)); return;
  }
  for (let c=0;c<col;c++){ const zz = z+.35+passo*(c+.5);
    for (let a=0;a<and;a++){
      if (!a){ if (c === porta) portao(zz, 1.05); else if (loja){ f(passo*.82,1.75,.1,esc,1.75,zz); v.push(caixa(.26,1.5,passo*.72,'#fff',xf,1.75,zz)); f(.06,1.5,.16,esc,1.75,zz); } else janela(1.95, zz, Math.random() < .3); continue; }
      const y = 1.95+a*2.75;
      if (sacada && a === 1){ janela(y, zz, false); g.push(caixa(.85,.14,passo*.9,cl,xf-lado*.42,y-.95,zz), caixa(.07,.08,passo*.9,'#2b3557',xf-lado*.82,y-.12,zz));
        const nb = Math.floor(passo*.9/.24); for (let b=0;b<=nb;b++) g.push(caixa(.045,.76,.045,'#2b3557',xf-lado*.82,y-.5,zz-passo*.45+b*passo*.9/nb));
        for (const s of [-1,1]) g.push(caixa(.8,.06,.06,'#2b3557',xf-lado*.42,y-.12,zz+s*passo*.45));
        for (let k=0;k<3;k++) g.push(caixa(.045,.54,.4,['#ff5a3c','#3fb6e8','#ffd23f'][(c+k)%3],xf-lado*.85,y-.45,zz-.32+k*.34), caixa(.05,.1,.4,'#ffffff',xf-lado*.85,y-.22,zz-.32+k*.34)); }
      else janela(y, zz, Math.random() < .45);
    }}
  if (loja){ const n = Math.round((w-.8)/.55), l = (w-.8)/n; for (let k=0;k<n;k++) g.push(caixa(1.5,.09,l,k%2 ? cl : pers === '#f5efe0' ? '#f0654a' : pers,xf-lado*.68,2.98,z+.4+l*(k+.5),0,0,lado*.3), caixa(.06,.24,l,k%2 ? cl : pers === '#f5efe0' ? '#f0654a' : pers,xf-lado*1.4,2.66,z+.4+l*(k+.5))); }
  if (est === 'telha'){
    const larg = d+1, alt = 1.9, inc = Math.atan2(alt, larg/2), comp = Math.hypot(alt, larg/2);
    for (const s of [-1,1]){ g.push(caixa(comp,.16,w+.1,'#c9512f',x+s*larg/4,h+.2+alt/2,zc,0,0,-s*inc)); if (s === -lado) for (let k=0;k<Math.round(w/.5);k++) g.push(cilindro(.12,.12,comp,6,k%2 ? '#e2703f' : '#d65f36',x+s*larg/4,h+.3+alt/2,z+.25+k*.5,0,0,Math.PI/2-s*inc)); }
    g.push(cilindro(.17,.17,w+.1,8,'#e88752',x,h+alt+.28,zc,Math.PI/2));
    if (NATAL){ g.push(caixa(comp*.6,.14,w+.16,NEVE,x-lado*larg*.155,h+.47+alt*.69,zc,0,0,lado*inc), cilindro(.22,.22,w+.2,8,NEVE,x,h+alt+.36,zc,Math.PI/2)); for (let k=0;k<Math.round(w/.9);k++) g.push(esfera(.34,NEVE,x-lado*larg*.33,h+.42+alt*.33,z+.5+k*.9,1.2,.42,1.25,6)); }
    for (const s of [-1,1]) for (let k=0;k<4;k++) g.push(caixa(d*(1-k*.25),.48,.1,cor,x,h+.35+k*.45,zc+s*(w/2-.1)));
    if (Math.random() < .5) g.push(caixa(.7,1.5,.7,cor,x+lado,h+2.2,zc+w*.25), caixa(.9,.16,.9,cl,x+lado,h+3,zc+w*.25));
    { const ax = x+lado*.35, az = zc-w*.28; g.push(cilindro(.035,.05,2.3,6,'#5b6a7d',ax,h+3,az)); for (let k=0;k<3;k++) g.push(caixa(.05,.05,1.15-k*.25,'#5b6a7d',ax,h+3.68-k*.38,az)); }
  } else if (est === 'coroa'){
    f(w-.2,.7,.12,cor,h+.5,zc); f(w-.1,.12,.2,cl,h+.88,zc);
    const r = Math.min(1.5, w*.2); arco(r+.14,.14,cl,h+.86,zc); arco(r,.18,cor,h+.86,zc); arco(r*.45,.22,cl,h+1.3,zc); arco(r*.28,.25,pers,h+1.3,zc);
    for (const s of [-1,1]) g.push(caixa(.4,1.3,.4,cl,xf,h+.7,zc+s*(w/2-.25)), peca(new T.SphereGeometry(.26,9,7),cl,xf,h+1.55,zc+s*(w/2-.25)));
  } else {
    const nb = Math.round((w-.5)/.42); for (let k=0;k<=nb;k++) g.push(cilindro(.07,.1,.62,6,cl,xf+lado*.12,h+.45,z+.25+k*(w-.5)/nb)); g.push(caixa(.28,.14,w-.1,cl,xf+lado*.12,h+.82,zc));
    if (Math.random() < .6) g.push(cilindro(.85,.8,1.2,14,'#4f9fd0',x,h+.9,zc), cilindro(.9,.9,.14,14,'#3d83b0',x,h+1.55,zc)); else for (let k=0;k<4;k++) g.push(peca(new T.SphereGeometry(rnd(.35,.5),7,6),k%2 ? '#3fa45f' : '#58b76a',xf+lado*1,h+.5,zc-1.2+k*.8));
    if (Math.random() < .7){ const ax = x-lado*1.6, az = zc+w*.28; g.push(cilindro(.035,.05,2.4,6,'#5b6a7d',ax,h+2,az)); for (let k=0;k<3;k++) g.push(caixa(.05,.05,1.1-k*.25,'#5b6a7d',ax,h+2.72-k*.38,az)); }
  }
}
const MEIO = BLOCO/2;
function trilhos(g, brita, pedras){
  g.push(caixa(9.4,.3,BLOCO,brita,0,-.17,0));
  for (let i=0;i<70;i++){ const s = rnd(.1,.22); g.push(caixa(s,s*.6,s,pick(pedras),rnd(-4.5,4.5),0,rnd(-MEIO,MEIO),0,rnd(0,3))); }
  for (const l of [-1,0,1]){
    for (let z=-MEIO+.75; z<MEIO; z+=1.5) g.push(caixa(2,.12,.42,'#5b3d31',l*PISTA,.03,z));
    for (const s of [-.72,.72]) metais.push(caixa(.13,.14,BLOCO,'#d3dbe6',l*PISTA+s,.15,0), caixa(.26,.05,BLOCO,'#69728a',l*PISTA+s,.1,0));
  }
}
function porticos(g, bandeiras){
  if (NATAL){ bandeiras = false; for (const z of [-MEIO/2, MEIO/2]){ for (const s of [-1,1]){ for (let i=0;i<9;i++) g.push(cilindro(.185,.195,.56,8,i%2 ? '#ffffff' : VERM,s*4.95,.8+i*.56,z)); laco(g, s*4.95, 5.75, z+.22, 1.7); laco(g, s*4.95, 5.75, z-.22, 1.7); }
      varal(g, [-4.9,9.5,z+.2], [0,9.5,z+.2], 11, 1.05, .14, '#1f7a45', .09); varal(g, [0,9.5,z+.2], [4.9,9.5,z+.2], 11, 1.05, .14, '#1f7a45', .09); estrelaG(.85, ASTRO, 0, 10.75, z); } }
  for (const z of [-MEIO/2, MEIO/2]){
    for (const s of [-1,1]) g.push(cilindro(.11,.17,10.4,8,'#34456f',s*4.95,5.2,z), cilindro(.24,.28,.4,8,'#26305c',s*4.95,.3,z));
    g.push(caixa(10.1,.2,.2,'#34456f',0,10.2,z), caixa(10.1,.1,.1,'#34456f',0,9.6,z));
    for (const l of [-1,0,1]) g.push(caixa(.08,.7,.08,'#34456f',l*PISTA,9.9,z), cilindro(.12,.12,.25,8,'#f5d565',l*PISTA,9.45,z));
    if (bandeiras) for (let k=0;k<17;k++) g.push(peca(new T.ConeGeometry(.24,.46,4).scale(1,1,.12), ['#ff5a3c','#ffd23f','#3fb6e8','#5fd05a','#ff7fb0'][k%5], -4.6+k*.575, 9.32, z+.12, Math.PI));
  }
  for (const l of [-1,0,1]) g.push(caixa(.035,.035,BLOCO,'#2b3557',l*PISTA,9.3,0));
}
function mureta(g, lado, cor, topo){ g.push(caixa(.4,.75,BLOCO,cor,lado*4.95,.2,0), caixa(.56,.14,BLOCO,topo,lado*4.95,.62,0)); if (NATAL){ g.push(caixa(.6,.1,BLOCO,NEVE,lado*4.95,.73,0)); for (let z=-MEIO+1.5;z<MEIO;z+=3) g.push(esfera(.34,NEVE,lado*4.95,.74,z+Math.sin(z*7)*.8,.9,.4,2.2,6)); } }
function coqueiro(g, px, pz, alt = rnd(4.4,6.2)){
  const inc = rnd(-.07,.07); g.push(cilindro(.11,.2,alt,7,'#8d6343',px-inc*alt/2,alt/2,pz,0,0,inc));
  for (let k=0;k<8;k++) g.push(peca(new T.ConeGeometry(.34,2.3,4).scale(1,1,.28).rotateX(Math.PI/2).translate(0,0,1.05).rotateX(.42), k%2?'#2f8a52':'#3fa45f', px-inc*alt,alt+.05,pz,0,k*Math.PI/4));
  g.push(bolha(.17,'#6b4a2c',px-inc*alt+.2,alt-.2,pz+.15), bolha(.17,'#6b4a2c',px-inc*alt-.15,alt-.22,pz+.2));
}
const bolha = (r,cor,x,y,z,sx=1,sy=1,sz=1) => peca(new T.SphereGeometry(r,8,6).scale(sx,sy,sz),cor,x,y,z);

/* cidade mais viva: calçada detalhada, árvores de sombra, mobiliário urbano, prédios, pracinha, fiação, grafite e skyline */
function calcadaCidade(g, lado){
  const junta = NATAL ? '#aebfd6' : '#b3a07c', mosaico = ['#c9553e', '#e9e2cf', '#2f6f8f', '#e9e2cf'];
  for (let z=-MEIO+1; z<MEIO; z+=2) g.push(caixa(4.6,.025,.09,junta,lado*7.4,.115,z));
  let k = 0; for (let z=-MEIO+.65; z<MEIO; z+=1.3) g.push(caixa(.34,.03,1.08,mosaico[k++%4],lado*8.72,.125,z));
  for (let z=-MEIO+1.6; z<MEIO; z+=3.2) g.push(caixa(.3,.05,1.9,'#f2c53d',lado*5.38,.13,z));
  for (const z of [-18,-6,6,18]){ g.push(caixa(.52,.045,1.15,'#453b33',lado*5.62,.135,z)); for (const o of [-1,0,1]) g.push(caixa(.36,.05,.09,'#9aa3ad',lado*5.62,.14,z+o*.32)); }
  for (let z=-MEIO+3; z<MEIO; z+=5.3) g.push(bolha(.09, pick(FLORES), lado*5.55, .18, z+Math.sin(z*3.1)*.5));
}
function arvoreCidade(g, lado, x, z, e = 1){
  g.push(caixa(1.35,.3,1.35,'#a3805c',x,.2,z), caixa(1.08,.12,1.08,'#6b4a2c',x,.38,z));
  g.push(cilindro(.13*e,.24*e,2.7*e,7,'#7d5a3a',x,1.7*e,z));
  for (const [ox,oz,rz] of [[-.45,.25,.55],[.45,-.2,-.5],[0,-.45,.15]]) g.push(cilindro(.05*e,.09*e,1.4*e,5,'#7d5a3a',x+ox*e,2.85*e,z+oz*e,0,0,rz));
  const copas = [[0,3.85,0,1.45],[-.95,3.3,.35,1.05],[.95,3.35,-.3,1.1],[.15,3.35,.85,.95],[-.2,3.3,-.85,.9]];
  for (let i=0;i<copas.length;i++){ const [ox,oy,oz,r] = copas[i]; g.push(bolha(r*e,pick(['#3fa45f','#58b76a','#2f8a52','#6fbf5a']),x+ox*e,oy*e,z+oz*e,1,.86,1,8)); if (NATAL) g.push(bolha(r*.72*e,'#f4f8ff',x+ox*e,(oy+r*.55)*e,z+oz*e,1,.32,1,7)); }
  for (let i=0;i<8;i++){ const a = i*2.399, rr = (1.1+(i%3)*.22)*e; g.push(bolha(.1*e, i%3 ? '#ff8a2b' : '#ff5a7a', x+Math.cos(a)*rr-lado*.3*e, (3.1+(i%4)*.3)*e, z+Math.sin(a)*rr)); }
  for (let i=0;i<5;i++){ const a = i*1.7+.4; g.push(bolha(.13,'#d9a441',x+Math.cos(a)*1.05,.14,z+Math.sin(a)*1.05,1,.25,1,6)); }
}
function bancoCidade(g, lado, x, z, cor = '#a86436'){
  for (const s of [-1,1]) g.push(caixa(.5,.42,.09,'#374151',x,.32,z+s*.78));
  for (const o of [-.19,0,.19]) g.push(caixa(.15,.07,1.9,cor,x+o,.56,z));
  for (const y of [.86,1.1]) g.push(caixa(.07,.17,1.9,cor,x+lado*.31,y,z,0,0,-lado*.16));
  for (const s of [-1,1]) g.push(caixa(.08,.62,.08,'#374151',x+lado*.24,.82,z+s*.8,0,0,-lado*.16));
}
function lixeira(g, lado, x, z, cor){
  g.push(cilindro(.27,.23,.68,10,cor,x,.45,z), cilindro(.31,.31,.1,10,'#2f3745',x,.82,z), cilindro(.22,.22,.05,10,'#171c26',x,.88,z));
  for (const s of [-1,1]) g.push(caixa(.05,.5,.05,'#e8ecf2',x+s*.24,.46,z), caixa(.05,.5,.05,'#e8ecf2',x,.46,z+s*.24));
}
function bicicleta(g, lado, x, z, cor){
  for (const s of [-1,1]){ g.push(peca(new T.TorusGeometry(.34,.045,6,16),'#232936',x,.37,z+s*.5,0,Math.PI/2,0), esfera(.07,'#cfd6df',x,.37,z+s*.5)); }
  g.push(caixa(.055,.055,.95,cor,x,.72,z), caixa(.055,.62,.055,cor,x,.52,z-.18,-.5,0,0), caixa(.055,.62,.055,cor,x,.52,z+.3,.85,0,0));
  g.push(caixa(.5,.05,.06,'#374151',x,.94,z+.52), caixa(.22,.07,.3,'#3b2a20',x,.84,z-.32), caixa(.05,.42,.05,'#6b7280',x,.22,z+.08,.5,0,0));
}
// fio pendurado entre dois pontos (fiação dos postes de energia, sem lâmpadas)
function fio(g, A, B, cai = .4, cor = '#252b38', r = .028){
  const P = t => [lerp(A[0],B[0],t), lerp(A[1],B[1],t)-cai*4*t*(1-t), lerp(A[2],B[2],t)], m = 5;
  for (let i=0;i<m;i++){ const a = P(i/m), b = P((i+1)/m), d = [b[0]-a[0],b[1]-a[1],b[2]-a[2]], c = Math.hypot(...d), q = new T.CylinderGeometry(r,r,c*1.03,5).rotateX(Math.PI/2).rotateX(-Math.asin(d[1]/c)).rotateY(Math.atan2(d[0],d[2])); g.push(peca(q, cor, (a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2)); }
}
function posteEnergia(g, lado, z){
  const x = lado*5.5;
  g.push(cilindro(.09,.15,7.7,7,'#6f5138',x,3.85,z), caixa(.55,.35,.55,'#8a6a4c',x,.22,z));
  for (const y of [7.05,7.45]){ g.push(caixa(1.75,.11,.13,'#5b4632',x,y,z)); for (const s of [-1,1]) g.push(cilindro(.06,.06,.18,6,'#e8e2d2',x+s*.72,y+.13,z)); }
  g.push(cilindro(.3,.3,.75,10,'#7d8aa0',x+lado*.36,5.95,z), cilindro(.06,.06,.3,6,'#374151',x+lado*.36,6.45,z));
}
function predio(g, v, lado, z, w){
  const [cor, det] = pick([['#e8dcc3','#b98a5f'],['#bcd6e8','#6f97b5'],['#f2c4a7','#c47b52'],['#cfd8dc','#8fa3ad'],['#f7e3b0','#d3a24a']]);
  const h = pick([11.5,13.5,15.5,18]), xf = lado*9.7, d = 7, x = xf+lado*d/2, zc = z+w/2, cl = '#fffaf0';
  const f = (lz,ly,dep,c,y,zz) => g.push(caixa(dep*2,ly,lz,c,xf,y,zz));
  g.push(caixa(d,h,w-.06,cor,x,h/2,zc));
  f(w-.02,1.05,.1,det,.53,zc); f(w+.05,.35,.22,cl,h-.15,zc);
  for (let y=3.4; y<h-1; y+=2.75) f(w-.4,.12,.06,cl,y,zc);
  const zp = z+w*(.3+Math.random()*.4);
  v.push(caixa(.26,2.25,1.9,'#fff',xf,1.18,zp), caixa(.12,.42,2.3,'#fff',xf-lado*.12,2.95,zp));
  f(2.24,.28,.16,det,2.42,zp);
  g.push(caixa(1.25,.13,2.5,det,xf-lado*.68,2.62,zp));
  for (const s of [-1,1]){ g.push(bolha(.4,'#3fa45f',xf-lado*.55,.45,zp+s*1.5,1.1,.8,1.6,7), bolha(.38,'#58b76a',xf-lado*.5,.62,zp+s*1.95,1.1,.75,1.3,7)); for (let k=0;k<4;k++) g.push(bolha(.09, pick(FLORES), xf-lado*.75, .72, zp+s*1.5-.45+k*.3)); }
  const col = Math.max(2, Math.floor((w-.7)/1.75)), passo = (w-.7)/col;
  for (let c=0;c<col;c++){ const zz = z+.35+passo*(c+.5);
    for (let y=3.15; y<h-.9; y+=2.75){
      f(1.05,1.35,.07,cl,y,zz); v.push(caixa(.2,1.12,.86,'#fff',xf,y,zz));
      if (Math.random() < .3){ const s = Math.random() < .5 ? -1 : 1; f(.44,.38,.16,'#d3dae2',y-.45,zz+s*.8); }
      if (y > 5 && Math.random() < .28){ g.push(caixa(.85,.1,passo*.86,cl,xf-lado*.45,y-.78,zz), caixa(.06,.5,passo*.86,'#2b3557',xf-lado*.85,y-.45,zz)); for (let b=0;b<=4;b++) g.push(caixa(.04,.5,.04,'#2b3557',xf-lado*.85,y-.45,zz-passo*.43+b*passo*.86/4)); }
    } }
  g.push(caixa(d+.25,.28,w+.15,cl,x,h+.12,zc));
  { const tx = x+lado*1.6, tz = zc-w*.22; g.push(cilindro(1.05,1.1,1.5,12,'#d8dee8',tx,h+.95,tz), peca(new T.ConeGeometry(1.25,.7,12),det,tx,h+2.05,tz), caixa(1.7,.18,1.7,'#aeb9c6',tx,h+.32,tz)); }
  { const ax = x+lado*2.2, az = zc+w*.25; g.push(cilindro(.04,.06,3.4,6,'#5b6a7d',ax,h+1.9,az)); for (let k=0;k<3;k++) g.push(caixa(.05,.05,1.3-k*.3,'#5b6a7d',ax,h+3-k*.45,az)); lampada(ax,h+3.72,az,0,.12); }
  g.push(caixa(2.2,1.5,2.6,det,x+lado*1.8,h+.95,zc+w*.18));
  if (NATAL){ const nn = Math.round((w-.6)/.55); for (let k=0;k<=nn;k++) lampada(xf-lado*.3,h+.32,z+.3+k*(w-.6)/nn,k,.09); }
}
function praca(g, v, lado, z, w){
  const zc = z+w/2, xf = lado*9.7;
  g.push(caixa(6.6,.3,w-.08,'#6fbf5a',lado*13,0,zc), caixa(6.6,.06,1.5,'#eadcae',lado*13,.18,zc), caixa(1.5,.06,w-.08,'#eadcae',lado*13,.18,zc));
  const seg = (w-1.8)/2, verdes = ['#2f8a52','#3fa45f','#27894f'];
  for (const s of [-1,1]){ g.push(caixa(.55,.78,seg,verdes[s > 0 ? 0 : 1],xf+lado*.3,.5,zc+s*(.9+seg/2))); for (let k=0;k<4;k++) g.push(bolha(.1, pick(FLORES), xf, .95, zc+s*(1.2+k*(seg-.6)/3))); }
  g.push(caixa(6.6,.65,.5,verdes[2],lado*13,.42,z+.25), caixa(6.6,.65,.5,verdes[2],lado*13,.42,z+w-.25));
  arvoreCidade(g, lado, lado*11.3, z+1.6, 1); arvoreCidade(g, lado, lado*14.8, z+w-1.6, .9);
  bancoCidade(g, lado, lado*10.9, zc-2.1, '#2f9bc4'); if (w > 6.4) bancoCidade(g, lado, lado*10.9, zc+2.1, '#a86436');
  for (const lz of [z+1, z+w-1]){ const lx = lado*10.4; g.push(cilindro(.05,.07,2.2,7,'#28405a',lx,1.2,lz), peca(new T.ConeGeometry(.3,.25,8),'#28405a',lx,2.55,lz)); v.push(esfera(.16,'#fff',lx,2.32,lz)); }
  const fx = lado*13, fz = zc;
  g.push(cilindro(1.45,1.6,.55,14,'#cfd6df',fx,.42,fz), cilindro(1.52,1.52,.14,14,'#aeb9c6',fx,.72,fz));
  v.push(cilindro(1.18,1.18,.08,14,'#fff',fx,.72,fz));
  g.push(cilindro(.18,.26,1.15,8,'#b8c2cf',fx,1.25,fz), bolha(.34,'#9be8ff',fx,2.02,fz,1,.75,1));
  for (let i=0;i<8;i++){ const a = i*Math.PI/4; g.push(bolha(.09,'#bfefff',fx+Math.cos(a)*.95,1.18,fz+Math.sin(a)*.95)); }
  if (NATAL) g.push(cilindro(1.56,1.56,.09,14,'#f4f8ff',fx,.82,fz));
}
function pontoOnibus(g, v, lado, z, cor){
  const x = lado*8.65;
  for (const s of [-1,1]) for (const b of [-1,1]) g.push(cilindro(.06,.06,2.55,7,'#28405a',x+b*lado*.58,1.38,z+s*1.75));
  g.push(caixa(1.95,.13,4.15,cor,x,2.72,z,0,0,lado*.07), caixa(1.95,.09,.18,'#fffaf0',x-lado*.92,2.63,z));
  v.push(caixa(.08,1.65,3.55,'#fff',x+lado*.6,1.42,z));
  for (const zz of [z-1.75,z,z+1.75]) g.push(caixa(.1,1.72,.09,'#28405a',x+lado*.6,1.42,zz));
  bancoCidade(g, lado, x, z, cor);
  const px = x-lado*1.05, pz = z+2.25;
  g.push(cilindro(.055,.055,3.1,7,'#28405a',px,1.65,pz), caixa(.1,.72,.72,cor,px,2.95,pz), caixa(.06,.16,.56,'#ffffff',px-lado*.07,3.08,pz));
  g.push(caixa(.05,.95,.7,'#ffffff',x+lado*.53,1.5,z-1.1));
  for (let k=0;k<4;k++) g.push(caixa(.055,.07,.52,'#5b6a7d',x+lado*.53,1.78-k*.2,z-1.1));
  const az = z-1.98;
  g.push(caixa(1.35,1.75,.09,cor,x,1.32,az));
  g.push(cilindro(.3,.3,.06,12,'#ffffff',x-lado*.25,1.62,az-.07,Math.PI/2), cilindro(.18,.18,.06,12,'#ffd23f',x+lado*.3,1.05,az-.07,Math.PI/2));
  if (NATAL) varal(g, [x-lado*.7,2.55,z-1.75], [x-lado*.7,2.55,z+1.75], 8, .28, .08);
}
function bancaJornal(g, v, lado, z){
  const x = lado*8.85, cor = pick(['#2f9bc4','#d0563b','#2f9b57','#7a4dff']), cores = ['#ff5a3c','#ffd23f','#3fb6e8','#ff7fb0','#5fd05a','#a862f5'];
  g.push(caixa(1.3,2.15,2.5,cor,x,1.18,z), caixa(1.9,.12,3.1,'#fffaf0',x,2.72,z,0,0,lado*.1), caixa(.7,.08,2.5,'#8a5a38',x-lado*.95,1.02,z));
  g.push(caixa(.06,.6,2.2,'#26305c',x-lado*.68,1.95,z));
  for (const y of [.78,1.32]) for (let k=0;k<5;k++) g.push(caixa(.05,.42,.36,cores[(k+(y > 1 ? 2 : 0))%6],x-lado*.7,y,z-.88+k*.44));
  for (const s of [-1,1]) g.push(caixa(.9,.55,1.1,'#a8763e',x,.4,z+s*1.85));
}
function torreFundo(g, v, lado, i){
  const [cor, det] = pick([['#a8bfd2','#7f9ab2'],['#d9c9a8','#bfa77f'],['#b7c8d8','#8aa2b8'],['#e3c3a5','#c79a72'],['#9fb0a0','#7d907f']]);
  const x = lado*rnd(24,33), z = -20+i*8+rnd(-1.6,1.6), w = rnd(5.6,7.4), dep = rnd(5,7), h = pick([14,18,22,27,31]);
  g.push(caixa(dep,h,w,cor,x,h/2-.2,z));
  const xf = x-lado*(dep/2);
  for (let y=2.2; y<h-1; y+=2.3) for (let zz=z-w/2+.85; zz<z+w/2-.5; zz+=1.55){ if (Math.random() < .58) v.push(caixa(.12,1.15,.92,'#fff',xf-lado*.03,y,zz)); else g.push(caixa(.12,1.15,.92,'#33506b',xf-lado*.03,y,zz)); }
  g.push(caixa(dep+.3,.3,w+.3,det,x,h+.05,z));
  if (Math.random() < .55){ const az = z+rnd(-w/3,w/3), ah = rnd(2,4.5); g.push(cilindro(.045,.07,ah,6,'#5b6a7d',x,h+ah/2,az)); lampada(x,h+ah+.12,az,0,.13); }
  if (Math.random() < .4) g.push(cilindro(.85,.9,1.25,10,'#d8dee8',x+lado*1.4,h+.8,z-w*.24), peca(new T.ConeGeometry(1.05,.6,10),det,x+lado*1.4,h+1.72,z-w*.24));
}
function torresFundo(g, v, lado){
  for (let i=0;i<6;i++) torreFundo(g, v, lado, i);
  for (let i=0;i<3;i++){ const x = lado*rnd(42,54), z = -16+i*16+rnd(-3,3), w = rnd(8,12), dep = rnd(6,9), h = rnd(27,42);
    g.push(caixa(dep,h,w,pick(['#b9c9d9','#cbbfa9','#aebfd0']),x,h/2-.2,z));
    const xf = x-lado*(dep/2);
    for (let y=3; y<h-2; y+=3.2) if (Math.random() < .75) v.push(caixa(.12,1.2,1.4,'#fff',xf-lado*.03,y,z+rnd(-w/3,w/3)));
    g.push(cilindro(.04,.06,rnd(3,6),6,'#5b6a7d',x,h+2,z)); lampada(x,h+rnd(3.6,4.6),z,0,.14); }
}
function grafite(g, lado, z){
  const base = pick(['#26305c','#f2ead8','#173f5f','#5b2a86']), vivo = ['#ff3b8a','#19c8ef','#ffd23f','#3ddc6a','#ff6a2b'];
  const x = lado*4.7;
  g.push(caixa(.08,.5,4.4,base,x,.34,z));
  for (let i=0;i<3;i++) g.push(cilindro(.15+(i%2)*.05,.15+(i%2)*.05,.05,12,vivo[i%5],x-lado*.07,.34,z-1.5+i*1.5,0,0,Math.PI/2));
  for (let i=0;i<2;i++) g.push(caixa(.05,.09,1.1,vivo[(i+2)%5],x-lado*.07,.34,z-.75+i*1.5));
  for (let i=0;i<4;i++) g.push(esfera(.06,vivo[(i+1)%5],x-lado*.07,.24+(i%2)*.2,z-1.9+i*1.25));
}
function travessia(g, num){
  const zc = [-15,-7,1,9,17,-2][num%6];
  for (const l of [-1,0,1]){
    g.push(caixa(2.15,.07,1.75,'#9a6a42',l*PISTA,.18,zc));
    for (const o of [-.65,0,.65]) g.push(caixa(.08,.04,1.75,'#6f4a2c',l*PISTA+o,.225,zc));
    for (const s of [-1,1]) g.push(caixa(2.15,.045,.24,'#fff8ea',l*PISTA,.23,zc+s*.78));
  }
  for (const lado of [-1,1]){
    g.push(caixa(4.6,.05,1.8,'#e6d3a3',lado*7.4,.13,zc), caixa(.5,.06,1.8,'#f2c53d',lado*5.35,.16,zc));
    for (const s of [-1,1]){
      const px = lado*5.7, pz = zc+s*1.55;
      g.push(cilindro(.05,.07,2.5,7,'#374151',px,1.35,pz), caixa(.62,.62,.07,'#ffd23f',px,2.45,pz,0,0,Math.PI/4));
      g.push(caixa(.42,.09,.09,'#26305c',px,2.45,pz), caixa(.09,.42,.09,'#26305c',px,2.45,pz));
    }
    const sx = lado*5.7, sz = zc-1.55;
    g.push(caixa(.3,.66,.2,'#20242e',sx,1.78,sz));
    lampada(sx,1.95,sz+.13,0,.09); lampada(sx,1.64,sz+.13,1,.09);
  }
}
function poste(g, v, lado, z){ const x = lado*5.9; clar.push([x,z]); g.push(cilindro(.07,.12,3.6,8,'#26305c',x,1.9,z), cilindro(.2,.24,.3,8,'#26305c',x,.2,z), caixa(.5,.07,.5,'#26305c',x,3.72,z), peca(new T.ConeGeometry(.36,.35,4).rotateY(Math.PI/4),'#26305c',x,4.42,z)); v.push(caixa(.36,.5,.36,'#fff',x,4,z)); if (NATAL){ laco(g, x, 3.25, z+.14, 1.2); laco(g, x, 3.25, z-.14, 1.2); g.push(peca(new T.ConeGeometry(.3,.26,4).rotateY(Math.PI/4),NEVE,x,4.55,z)); } }
// à noite: poça de luz no chão e halo em volta da lâmpada de cada poste
let clar = []; const POCA = curvar(new T.MeshBasicMaterial({ transparent:true, depthWrite:false, blending:T.AdditiveBlending, color:'#ffc873', opacity:0 })); POCA.visible = false;
function monta(g, v, f){ const b = new T.Group(), m = [malha(g, MAT, true, RUA)];
  if (clar.length){ const l = clar.flatMap(([x,z]) => [new T.PlaneGeometry(7.5,8.5).rotateX(-Math.PI/2).translate(x-Math.sign(x)*.6,.22,z), new T.PlaneGeometry(2.6,2.6).translate(x,4,z+.25), new T.PlaneGeometry(2.6,2.6).rotateY(Math.PI).translate(x,4,z-.25)]); m.push(new T.Mesh(junta(l), POCA)); clar = []; } if (metais.length){ m.push(malha(metais, METAL, true, RUA)); metais = []; } if (v.length) m.push(malha(v, VIDRO, false)); if (f && f.length) m.push(malha(f, FAROL, false)); if (luzes.length){ m.push(luzesDe(luzes)); luzes = []; } m.forEach(o => { o.frustumCulled = false; b.add(o); }); return b; }

let texBoasVindas = null;
function placaBoasVindas(){
  if (!texBoasVindas){
    const c = document.createElement('canvas'); c.width = 1024; c.height = 176;
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; texBoasVindas = t;
    const desenha = () => { const x = c.getContext('2d');
      const gr = x.createLinearGradient(0, 0, 0, 176); gr.addColorStop(0, '#2743a6'); gr.addColorStop(.55, '#7a4dff'); gr.addColorStop(1, '#ff6a8a');
      x.fillStyle = gr; x.fillRect(0, 0, 1024, 176);
      x.strokeStyle = '#ffd23f'; x.lineWidth = 10; x.strokeRect(7, 7, 1010, 162);
      const txt = 'BEM-VINDO AO NICO SURFERS';
      x.font = '96px Anton, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
      const k = Math.min(1, 940/x.measureText(txt).width);
      x.save(); x.translate(512, 92); x.scale(k, 1);
      x.strokeStyle = '#151a33'; x.lineWidth = 20; x.fillStyle = '#ff9a2e'; x.fillText(txt, 5, 9);
      x.strokeText(txt, 0, 0); x.fillStyle = '#fff9ec'; x.fillText(txt, 0, 0); x.restore();
      for (let i=0;i<21;i++) for (const y of [22,154]){ x.fillStyle = ['#ffd23f','#fff6e2','#ff8a3d'][(i+(y > 100 ? 1 : 0))%3]; x.beginPath(); x.arc(28+i*48.4, y, 7, 0, 7); x.fill(); }
      t.needsUpdate = true;
    };
    desenha(); if (document.fonts) document.fonts.load('96px Anton').then(desenha).catch(() => {});
  }
  const gr = new T.Group(), z = -16;
  const matTxt = curvar(new T.MeshLambertMaterial({ map:texBoasVindas, emissive:'#ffffff', emissiveMap:texBoasVindas, emissiveIntensity:.3 }));
  const matEsc = curvar(new T.MeshLambertMaterial({ color:'#232c56' })), matOuro = curvar(new T.MeshLambertMaterial({ color:'#ffc62b' }));
  const add = (geo, mat, x, y, zz, ry = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, zz); if (ry) m.rotation.y = ry; m.castShadow = true; m.frustumCulled = false; gr.add(m); return m; };
  add(new T.BoxGeometry(9.6, 1.9, .3), matEsc, 0, 5.6, z);
  add(new T.BoxGeometry(9.7, .16, .36), matOuro, 0, 6.58, z); add(new T.BoxGeometry(9.7, .16, .36), matOuro, 0, 4.62, z);
  add(new T.PlaneGeometry(9.1, 1.56), matTxt, 0, 5.6, z+.17);
  add(new T.PlaneGeometry(9.1, 1.56), matTxt, 0, 5.6, z-.17, Math.PI);
  for (const s of [-1,1]){ add(new T.CylinderGeometry(.15,.2,5.4,8), matEsc, s*4.45, 2.7, z); add(new T.CylinderGeometry(.42,.5,.5,8), matEsc, s*4.45, .25, z); add(new T.CylinderGeometry(.1,.1,1.6,6), matOuro, s*4.45, 4.6, z); }
  return gr;
}
function fazCidade(num){
  const g = [], v = []; trilhos(g, '#8b7d74', ['#a2938a','#74675f','#978479']); porticos(g, num%2 === 0);
  for (const lado of [-1,1]){
    mureta(g, lado, '#f3dfb8', '#d0563b'); g.push(caixa(4.6,.4,BLOCO,NATAL ? '#dbe4f2' : '#cdb693',lado*7.4,-.1,0), caixa(60,.3,BLOCO,NATAL ? '#dbe4f2' : '#6fa35c',lado*38,-.3,0));
    calcadaCidade(g, lado); torresFundo(g, v, lado);
    let z = -MEIO, ant, n = 0;
    while (z < MEIO - .5){
      let w = rnd(5.6,8.8); if (MEIO - (z+w) < 5.6) w = MEIO - z;
      const ig = n === 2 && num % 3 === (lado > 0 ? 0 : 1); let cor; do cor = pick(CASAS); while (cor === ant); ant = cor;
      if (!ig && Math.random() < .16) predio(g, v, lado, z, w);
      else if (!ig && Math.random() < .12) praca(g, v, lado, z, w);
      else casa(g, v, lado, z, w, ig ? 7 : pick([3.9,6.4,6.4,6.8,9.2]), ig ? 'igreja' : pick(['telha','telha','coroa','coroa','laje']), ig ? ['#fffaf0','#3f8fc4','#3f8fc4'] : cor);
      z += w; n++;
    }
    for (const z of [-16, 0, 16]) poste(g, v, lado, z);
    { const x = lado*5.5, peZ = [-21,-9,3,15];
      for (const z of peZ) posteEnergia(g, lado, z);
      for (let i=0;i+1<peZ.length;i++) for (const o of [-.72,0,.72]) fio(g, [x+o, o ? 7.58 : 7.72, peZ[i]], [x+o, o ? 7.58 : 7.72, peZ[i+1]], .48, '#1d2330', .026); }
    for (const gz of [-17,-7,3,13]) grafite(g, lado, gz+rnd(-.7,.7));
    { const tz0 = lado > 0 ? [-20,-10,0,10,20] : [-15,-5,5,15,21];
      tz0.forEach((tz, i) => { if (NATAL && tz === 10) return;
        if (!NATAL) arvoreCidade(g, lado, lado*6.7, tz, rnd(.85,1.08));
        if (i % 2 === 0) bancoCidade(g, lado, lado*8.15, tz+2.6, i % 4 ? '#a86436' : '#c9553e');
        if (i % 2 === 1) lixeira(g, lado, lado*5.68, tz-1.9, ['#2f9b57','#2f7fc4','#d0563b'][i%3]);
      });
      if (!NATAL && (num+(lado > 0 ? 1 : 0)) % 2 === 0) bicicleta(g, lado, lado*8.5, 8, pick(['#e2483a','#2f9bc4','#3949ab','#f2b705'])); }
    if (!NATAL && lado === (num%2 ? 1 : -1)) pontoOnibus(g, v, lado, -10+(num%3)*7, pick(['#d0563b','#2f9bc4','#2f9b57']));
    if (!NATAL && lado === (num%2 ? -1 : 1)) bancaJornal(g, v, lado, 12-(num%3)*6);
    if (NATAL){ const y = 3.75; for (const [a,b] of [[-MEIO,-MEIO+4],[-MEIO+4,-8],[-8,4],[4,14],[14,MEIO]]) varal(g, [lado*5.9,y,a], [lado*5.9,y,b], Math.round((b-a)/.85), (b-a)*.07, .1);
      pinheiro(g, lado*6.95, -13.5+rnd(-1,1), rnd(.85,1.05)); pinheiro(g, lado*6.95, 13+rnd(-1,1), rnd(.8,1)); for (const z of [-17.5,-1.5,18.5]) bengala(g, lado*5.75, z, -lado);
      if ((num+(lado > 0)) % 2) bonecoNeve(g, lado*6.9, -5.5, lado); else presentes(g, lado*6.8, -5.5); if ((num+(lado > 0)) % 3) presentes(g, lado*6.8, 8); else coqueiro(g, lado*6.8, 8, 5), enrola(lado*6.8, 8, 5); for (let i=0;i<7;i++) monteNeve(g, lado*(i%2 ? 8.9 : 5.7), -21+i*6.6+rnd(-1,1), rnd(.6,1)); }
  }
  travessia(g, num);
  const b = monta(g, v); if (num === 0) b.add(placaBoasVindas()); return b;
}

const VIVAS = ['#ff5a3c','#ffd23f','#3fb6e8','#ff7fb0','#5fd05a','#a862f5'];
function fazPraia(num){
  const g = [], v = []; trilhos(g, '#b39f82', ['#c9b595','#94836b','#e0cda6']); porticos(g, false); mureta(g, -1, '#fff6e2', '#2f9bc4'); mureta(g, 1, '#fff6e2', '#2f9bc4');
  // lado do mar
  g.push(caixa(13,.4,BLOCO,'#f6dc9e',-11.6,-.12,0), caixa(2.6,.3,BLOCO,'#dcb97a',-19.2,-.13,0), caixa(9,.3,BLOCO,'#62dcd6',-25,-.17,0), caixa(130,.3,BLOCO,'#2399cf',-94,-.2,0));
  for (let z=-MEIO+2; z<MEIO; z+=4) g.push(bolha(1,'#ffffff',-20.6+Math.sin(z*.52)*.6,-.05,z,.75,.09,2.3), bolha(1,'#d9fbf7',-24.5+Math.cos(z*.4)*.9,-.02,z,.35,.07,2), bolha(1,'#8fdcf0',-34-rnd(0,18),-.05,z+rnd(-2,2),.3,.06,rnd(1.4,3)));
  for (let i=0;i<3;i++){ const z = -MEIO+7+i*16+rnd(-3,3), x = rnd(-14.5,-9.5), c = pick(VIVAS);
    g.push(cilindro(.05,.05,2.5,6,'#ffffff',x,1.2,z,.06), peca(new T.ConeGeometry(1.6,.75,10),c,x,2.55,z,.06), peca(new T.ConeGeometry(.9,.44,10),'#ffffff',x,2.76,z,.06), peca(new T.ConeGeometry(.42,.24,10),c,x,2.92,z,.06));
    g.push(caixa(.95,.07,2,pick(VIVAS),x+1.7,.13,z,0,.2), caixa(.95,.08,.3,'#ffffff',x+1.7,.135,z,0,.2), redonda(.6,.42,.42,.08,'#3fb6e8',x-1.2,.3,z+.6), redonda(.62,.12,.44,.04,'#ffffff',x-1.2,.52,z+.6));
    { const cx = rnd(-8.6,-6.8); coqueiro(g, cx, z+7, NATAL ? 5.4 : undefined); if (NATAL) enrola(cx, z+7, 5.2, .28); } }
  for (let k=0;k<4;k++){ const c = VIVAS[(num+k)%6], z = -4+k*.95; g.push(bolha(1,c,-6.4,1.35,z,.07,1.4,.32), bolha(1,'#ffffff',-6.36,1.35,z,.07,1.25,.07)); }           // pranchas do Nico
  g.push(caixa(.1,.1,4.2,'#8d6343',-6.55,1.1,-2.6), caixa(.1,1.2,.1,'#8d6343',-6.55,.5,-4.6), caixa(.1,1.2,.1,'#8d6343',-6.55,.5,-.6));
  for (let i=0;i<2;i++){ const x = -rnd(33,56), z = -12+i*24+rnd(-5,5), c = pick(VIVAS); // jangadas
    g.push(redonda(1.5,.4,5,.18,'#c98b52',x,.2,z), cilindro(.07,.1,6,6,'#8d6343',x,3.2,z+.8), peca(new T.ConeGeometry(2.3,5.2,3).scale(.07,1,1),'#fffaf0',x+.1,3.5,z-.4), peca(new T.ConeGeometry(1.1,1.1,3).scale(.12,.55,1),c,x+.1,5.1,z-.4)); }
  // lado do calçadão
  g.push(caixa(5,.4,BLOCO,'#fff1d2',7.6,-.1,0), caixa(60,.3,BLOCO,'#8fbf6a',39.8,-.25,0));
  for (let z=-MEIO+1; z<MEIO; z+=2) g.push(caixa(3.4,.03,.55,'#3f5f8f',7.3+Math.sin(z*.8)*.5,.115,z,0,.35));
  let z = -MEIO+1; for (let i=0;i<4;i++){ const w = rnd(6,7.6);
    if (i === num%4){ const x = 9.2, zc = z+4; // quiosque de palha
      for (const a of [-1,1]) for (const b of [-1,1]) g.push(cilindro(.1,.1,2.7,6,'#8d6343',x+a*1.5,1.4,zc+b*1.7)); g.push(peca(new T.ConeGeometry(3.2,1.7,9),'#d9a94f',x,3.4,zc), peca(new T.ConeGeometry(3.45,.5,9),'#b98735',x,2.75,zc), redonda(2.4,1.05,2.8,.1,VIVAS[num%6],x,.6,zc), redonda(2.8,.14,3.2,.05,'#fff6e2',x,1.18,zc));
      for (let k=0;k<4;k++) g.push(bolha(.17,k%2 ? '#5fd05a' : '#ff8a3d',x-.8,1.4,zc-.9+k*.55)); }
    else casa(g, v, 1, z, w, pick([3.9,3.9,6.4]), pick(['telha','coroa','laje']), pick(CASAS));
    if (i < 3) coqueiro(g, 8.6, z+w+2); z += 11.6; }
  for (const z of [-MEIO+4, 4]) { poste(g, v, 1, z); poste(g, v, -1, z+10); }
  if (NATAL){ for (const l of [-1,1]) for (const [a,b] of l > 0 ? [[-MEIO,-MEIO+4],[-MEIO+4,-8],[-8,4],[4,14],[14,MEIO]] : [[-MEIO,-10],[-10,2],[2,14],[14,MEIO]]) varal(g, [l*5.9,3.75,a], [l*5.9,3.75,b], Math.round((b-a)/.85), (b-a)*.07, .1);
    bonecoNeve(g, -7.4, -16.5, -1, '#f2cf86', 1, true); presentes(g, -7.2, num%2 ? 9 : 19); pinheiro(g, -7.6, num%2 ? 19 : 9, .95); pinheiro(g, 7, -1.5, .85); for (const z of [-14.5,10,20]) bengala(g, 5.75, z, -1); for (const z of [-21,5]) bengala(g, -5.75, z, 1); if (num%2) bonecoNeve(g, 6.9, 16.5, 1); else presentes(g, 6.9, 16.5); }
  return monta(g, v);
}

const geoPas = () => junta([bolha(.55,'#ffffff',0,0,0), ...[0,1,2].map(k => peca(new T.CylinderGeometry(.09,.34,7.4,5).scale(1,1,.35).translate(0,3.9,0),'#ffffff',0,0,0,0,0,k*Math.PI*2/3))]);
function mandacaru(g, x, z, e){
  const c = pick(['#3f9a5a','#4aa964','#378a55']), h = 3.3*e, f = (r,hh,xx,y,zz,rz=0,rx=0) => g.push(capsula(r*e,hh,c,xx,y,zz,rx,0,rz));
  f(.27,h,x,h/2,z); const d = Math.random() < .5; for (const s of [-1,1]){ const y = h*(s < 0 ? .42 : .58), o = s*.72*e; if (d){ f(.18,.5*e,x+o*.55,y,z,Math.PI/2); f(.19,h*.34,x+o,y+h*.2,z); g.push(bolha(.13,'#ff7fb0',x+o,y+h*.42+.12,z)); } else { f(.18,.5*e,x,y,z+o*.55,0,Math.PI/2); f(.19,h*.34,x,y+h*.2,z+o); g.push(bolha(.13,'#ff7fb0',x,y+h*.42+.12,z+o)); } }
  g.push(bolha(.17,'#ff7fb0',x,h+.3*e,z)); if (NATAL){ gorrinho(g, x, h+.2*e, z, e*.95); for (let i=0;i<12;i++){ const a = i*1.25; lampada(x+Math.cos(a)*.31*e, .4+i*(h-.5)/12, z+Math.sin(a)*.31*e, i, .085); } }
}
function fazDeserto(num){
  const g = [], v = []; trilhos(g, '#dcbd8a', ['#e8cf9e','#c9a86a','#f2dfae']); porticos(g, false);
  for (const lado of [-1,1]){
    g.push(caixa(70,.3,BLOCO,'#eac98d',lado*39.6,-.22,0));
    for (let z=-MEIO+1.5; z<MEIO; z+=3) g.push(cilindro(.08,.1,1.35,6,'#8a5f38',lado*5.1,.55,z,rnd(-.05,.05),0,rnd(-.07,.07)));
    for (const y of [.55,.98]) g.push(caixa(.06,.09,BLOCO,'#a9744a',lado*5.1,y,0));
    // dunas perto e longe
    for (let i=0;i<7;i++) g.push(bolha(1, pick(['#e5bd7c','#f0d29a','#dfae6e']), lado*rnd(9,26), -.18, -MEIO+4+i*7+rnd(-2,2), rnd(5,9), rnd(.14,.3), rnd(3,5)));
    for (let i=0;i<4;i++) g.push(bolha(1, pick(['#e8c184','#dcab68']), lado*rnd(34,52), -.2, -MEIO+8+i*13+rnd(-3,3), rnd(10,16), rnd(.3,.55), rnd(6,9)));
    // arbustos secos e pedras
    for (let i=0;i<6;i++){ const x = lado*rnd(6.3,15), z = rnd(-MEIO+3,MEIO-3); for (let k=0;k<5;k++) g.push(peca(new T.ConeGeometry(.06,.7,4), k%2 ? '#a98a56' : '#8f9a4a', x, .3, z, rnd(-.6,.6), 0, rnd(-.6,.6))); }
    for (let i=0;i<5;i++){ const x = lado*rnd(6.5,20), z = rnd(-MEIO+2,MEIO-2), r = rnd(.35,1.05); g.push(bolha(r,pick(['#b56b40','#c98253','#a56a48']),x,.14,z,1.2,.7,1), bolha(r*.6,'#9c5836',x+r,.08,z+.3,1,.75,1.1)); }
    // cactos
    for (let i=0;i<4;i++) mandacaru(g, lado*rnd(7,18), -MEIO+5+i*11+rnd(-2.5,2.5), rnd(.9,1.5));
    // árvore morta
    { const x = lado*rnd(8,12), z = rnd(-14,14); g.push(cilindro(.09,.2,2.6,6,'#7a5c40',x,1.3,z,0,0,rnd(-.12,.12))); for (const [rz,rx] of [[.8,.2],[-.7,-.3],[.3,-.7]]) g.push(cilindro(.03,.07,1.3,5,'#7a5c40',x+rz*.4,2.7,z+rx*.4,rx,0,rz)); }
    // costelas e caveira de bicho
    if ((num+(lado > 0 ? 1 : 0)) % 3 === 0){ const x = lado*8.6, z = rnd(-12,12);
      for (let i=0;i<5;i++) g.push(peca(new T.TorusGeometry(.5,.055,6,12,Math.PI),'#f2ead6',x,.18,z-.7+i*.35,0,Math.PI/2,0));
      g.push(cilindro(.05,.05,2,6,'#eadfc6',x,.62,z,Math.PI/2));
      const sz = z+1.7; g.push(bolha(.34,'#f6efdd',x,.3,sz,1,.85,1.2), caixa(.26,.2,.5,'#efe4cc',x,.24,sz+.55));
      for (const o of [-.13,.13]) g.push(bolha(.06,'#3a2e22',x-lado*.26,.38,sz+o));
    }
    // oásis numa variante, mesa de pedra nas outras
    if (num%4 === (lado > 0 ? 2 : 0)){ const x = lado*11.5, z = rnd(-10,10);
      g.push(caixa(6,.18,5,'#7fae56',x,.02,z), cilindro(1.5,1.7,.14,14,'#54bcd8',x,.14,z), bolha(.5,'#bfefff',x-.3,.26,z+.2,1.4,.25,1));
      coqueiro(g, x-lado*1.4, z-1.3); coqueiro(g, x+lado*1.5, z+1.1);
      for (let k=0;k<6;k++) g.push(peca(new T.ConeGeometry(.07,.7,4), '#4f9a4a', x+rnd(-2.4,2.4), .3, z+rnd(-2,2), rnd(-.4,.4), 0, rnd(-.4,.4)));
      for (let k=0;k<3;k++) g.push(bolha(rnd(.3,.5),'#b56b40', x+rnd(-2.6,2.6), .18, z+rnd(-2.2,2.2), 1.2,.7,1));
      if (NATAL) enrola(x-lado*1.4, z-1.3, 5, .26);
    } else { const mh = rnd(5,8), x = lado*rnd(36,48), z = rnd(-16,16);
      g.push(cilindro(rnd(5,7), rnd(8,11), mh, 7, '#c97f52', x, mh/2-.2, z), cilindro(6.5,7.5,1,7,'#b56b40',x,mh+.25,z));
    }
    // pirâmides ao fundo numa das variantes
    if (num === 1 && lado > 0){ g.push(peca(new T.ConeGeometry(11,10,4).rotateY(Math.PI/4),'#dcb87e',44,4.8,-8), peca(new T.ConeGeometry(7,6.5,4).rotateY(Math.PI/4),'#e5c68f',30,3,-9+19)); }
  }
  return monta(g, v);
}
function fazSertao(num){
  const g = [], v = []; trilhos(g, '#a5744f', ['#bb8a62','#855a3b','#cf9f73']); porticos(g, num === 1);
  const extras = [];
  for (const lado of [-1,1]){
    g.push(caixa(70,.3,BLOCO,'#e2a05a',lado*39.6,-.22,0));
    for (let i=0;i<9;i++) g.push(bolha(1,pick(['#d18a48','#eab271','#c97f42']),lado*rnd(7,24),-.09,rnd(-MEIO+3,MEIO-3),rnd(1,2.6),.07,rnd(1.2,3)));
    for (let z=-MEIO+1.5; z<MEIO; z+=3) g.push(cilindro(.08,.1,1.35,6,'#8a5a38',lado*5.1,.55,z,rnd(-.05,.05),0,rnd(-.07,.07))); for (const y of [.55,.98]) g.push(caixa(.06,.09,BLOCO,'#a9744a',lado*5.1,y,0));
    if (NATAL){ for (let z=-MEIO;z<MEIO;z+=6) varal(g, [lado*5.1,1.35,z], [lado*5.1,1.35,z+6], 7, .3, .1); pinheiro(g, lado*7.1, lado*3+1, .95); presentes(g, lado*7, lado*3-2.6); bengala(g, lado*5.9, -19, -lado); bengala(g, lado*5.9, 17, -lado); if (num%2 === (lado > 0 ? 0 : 1)) bonecoNeve(g, lado*7, 13.5, lado, '#e9b06c', 1, true); }
    for (let i=0;i<5;i++) mandacaru(g, lado*(i%2 ? rnd(6.4,8) : rnd(10,17)), -MEIO+5+i*9.4+rnd(-2,2), rnd(.8,1.35));
    for (let i=0;i<5;i++){ const x = lado*rnd(6.5,18), z = rnd(-MEIO+2,MEIO-2), r = rnd(.35,1); g.push(bolha(r,pick(['#b56b40','#c98253','#9c5836']),x,.15,z,1.2,.75,1), bolha(r*.6,'#d6945f',x+r,.08,z+.3,1,.8,1.1)); }
    for (let i=0;i<4;i++){ const x = lado*rnd(6.4,14), z = rnd(-MEIO+2,MEIO-2); for (let k=0;k<6;k++) g.push(peca(new T.ConeGeometry(.07,.9,4),k%2 ? '#c9a83f' : '#9fae4a',x,.35,z,rnd(-.6,.6),0,rnd(-.6,.6))); }
    { const x = lado*13, z = lado*6+rnd(-3,3); g.push(cilindro(.16,.24,6.6,7,'#7d6a55',x,3.3,z)); for (let k=0;k<16;k++){ const a = k*.7, b = -.5+k*.12; g.push(peca(new T.ConeGeometry(.3,1.5,4).scale(1,1,.2).translate(0,.85,0),k%2 ? '#5fa050' : '#7bb75f',x,6.7,z,b,a)); } } // carnaúba
    if ((num+(lado > 0 ? 1 : 0))%2 === 0){ // casa de taipa e bode
      const x = lado*11.2, z = lado*-10, c = pick(['#f2c08a','#ffdf9a','#f7a98a']), w = 6; g.push(caixa(4.4,2.9,w,c,x,1.4,z), caixa(4.5,.5,w+.06,'#b5653c',x,.2,z)); for (const s of [-1,1]) g.push(caixa(3.1,.16,w+.8,'#c9512f',x+s*1.32,3.35,z,0,0,-s*.42)); g.push(cilindro(.14,.14,w+.8,6,'#e88752',x,3.98,z,Math.PI/2)); for (const s of [-1,1]) g.push(caixa(3.4,.7,.1,c,x,3.05,z+s*(w/2-.06)));
      const xf = x-lado*2.22; g.push(caixa(.12,2,1,'#2f7fa8',xf,1.05,z), caixa(.1,2.2,1.2,'#fff6e2',xf,1.1,z)); for (const s of [-1,1]){ g.push(caixa(.1,1.1,1.1,'#fff6e2',xf,1.75,z+s*1.9)); v.push(caixa(.16,.9,.9,'#fff',xf,1.75,z+s*1.9)); }
      const bx = lado*7.4, bz = z+6, bc = '#fff6e2'; g.push(redonda(.42,.5,.95,.16,bc,bx,.75,bz), redonda(.28,.32,.42,.1,bc,bx,1.12,bz+.6), caixa(.05,.3,.05,'#5b3d31',bx-.08,1.4,bz+.5,-.4), caixa(.05,.3,.05,'#5b3d31',bx+.08,1.4,bz+.5,-.4), caixa(.06,.18,.05,'#b5653c',bx,.9,bz+.74)); if (NATAL){ gorrinho(g, bx, 1.32, bz+.55, .5); lampada(bx, 1.1, bz+.84, 0, .07); } for (const a of [-.14,.14]) for (const b of [-.32,.32]) g.push(caixa(.1,.55,.1,'#d8c3a0',bx+a,.3,bz+b));
    } else { const x = lado*rnd(24,30), z = rnd(-8,8); g.push(cilindro(.28,.62,17,10,'#f7f9ff',x,8.4,z), redonda(.9,.9,2,.2,'#f7f9ff',x,17,z)); extras.push([x,17,z+1.25]); }
    if (num%3 === (lado > 0 ? 0 : 2)) g.push(cilindro(8,13,11,10,'#d08650',lado*54,5,0), cilindro(8.2,8.6,1.6,10,'#b5653c',lado*54,10.4,0));
  }
  const b = monta(g, v); for (const p of extras){ const m = new T.Mesh(PAS, MAT); m.position.set(...p); m.rotation.z = rnd(0,3); m.frustumCulled = false; m.userData.giro = true; b.add(m); } return b;
}
const PAS = geoPas();

function fazTunel(){
  const g = [], v = [], f = []; trilhos(g, '#565a70', ['#6b7088','#454960']);
  const arco = (rx, ry, esp, prof, cor, z) => { const N = 10; for (let i=0;i<N;i++){ const a = Math.PI*i/N, b = Math.PI*(i+1)/N, x0 = Math.cos(a)*rx, y0 = Math.sin(a)*ry, x1 = Math.cos(b)*rx, y1 = Math.sin(b)*ry; g.push(caixa(Math.hypot(x1-x0,y1-y0)+esp*.45,esp,prof,cor,(x0+x1)/2,7+(y0+y1)/2,z,0,0,Math.atan2(y1-y0,x1-x0))); } };
  for (const l of [-1,1]) g.push(caixa(.8,7.6,BLOCO,'#6d7292',l*5.35,3.4,0), caixa(.86,.35,BLOCO,'#ffc62b',l*5.33,1.3,0), caixa(.9,.9,BLOCO,'#4b5070',l*5.3,.3,0));
  arco(5.3, 3.3, .5, BLOCO, '#7a80a3', 0);
  for (let z=-MEIO+4; z<MEIO; z+=8){ arco(5, 3.05, .3, .7, '#9aa0c0', z); for (const l of [-1,1]) g.push(caixa(.3,7.1,.7,'#9aa0c0',l*4.9,3.5,z)); }
  for (let z=-MEIO+2; z<MEIO; z+=4) for (const l of [-1,1]){ f.push(caixa(.16,.22,1.5,'#fff',l*4.75,4.1,z)); g.push(caixa(.2,.4,1.7,'#2b3052',l*4.88,4.1,z)); }
  for (const l of [-1,1]){ const z = l*(MEIO-.45);
    for (const s of [-1,1]) g.push(caixa(11,14,.9,'#d9b78c',s*10.6,6.5,z), caixa(1.1,7.8,1.2,'#fff3da',s*5.6,3.5,z), caixa(11.2,.5,1.3,'#fff3da',s*10.6,13.6,z));
    g.push(caixa(11,2.8,.9,'#d9b78c',0,12.1,z), caixa(11.4,.5,1.3,'#fff3da',0,13.6,z)); arco(6.1, 4, 1.7, .9, '#d9b78c', z); arco(5.45, 3.4, .5, 1.25, '#fff3da', z); g.push(redonda(1,1.3,1.5,.12,'#ff6a45',0,10.7,z)); if (NATAL){ const zg = z+l*.75; guirlanda(g, 0, 11.6, zg, 1.35); for (const s of [-1,1]) varal(g, [s*1.6,12.9,zg], [s*11,12.9,zg], 15, 1.1, .17, '#1f7a45', .1); g.push(caixa(11.6,.2,1.5,NEVE,0,13.95,z), ...[-1,1].map(s => caixa(11.4,.2,1.5,NEVE,s*10.6,13.95,z))); for (let i=0;i<=22;i++){ const a = Math.PI*i/22; lampada(Math.cos(a)*5.1, 7+Math.sin(a)*3.05, zg, i, .14); } } }
  if (NATAL) for (let z=-MEIO+4; z<MEIO-3; z+=8){ for (let i=1;i<16;i++){ const a = Math.PI*i/16; lampada(Math.cos(a)*4.6, 7+Math.sin(a)*2.7, z, i, .11); } for (const l of [-1,1]) varal(g, [l*4.7,6.6,z-4], [l*4.7,6.6,z+4], 9, .6, .1); }
  for (const s of [-1,1]) g.push(peca(new T.SphereGeometry(1,16,10).scale(17,20,25),'#5fa35a',s*23.2,-2,0), peca(new T.SphereGeometry(1,12,8).scale(9,13,17),'#74b866',s*15.6,3,0), caixa(60,.3,BLOCO,'#6fa35c',s*38,-.3,0));
  g.push(caixa(14,2.2,BLOCO-1.6,'#6bb060',0,12.7,0)); for (let i=0;i<14;i++) g.push(bolha(rnd(.7,1.5),pick(['#3fa45f','#58b76a','#2f8a52']),rnd(-7,7),14,rnd(-20,20)));
  return monta(g, v, f);
}

/* ---- viagem: cidade > túnel > praia > túnel > sertão > túnel > ... ---- */
const ROTA = ['cidade','praia','sertao','deserto'], TRECHO = 13;
const NOME = { cidade:'Cidade', praia:'Praia', sertao:'Sertão', deserto:'Deserto' };
function zona(k){ if (k < 1 || J.modo === 'menu') return 'cidade'; const c = (k-1) % ((TRECHO+1)*ROTA.length), i = Math.floor(c/(TRECHO+1)); return c % (TRECHO+1) === TRECHO ? 'tunel' : ROTA[i]; }
const MODELOS = { cidade:[], praia:[], sertao:[], deserto:[], tunel:[] };
{ let feitos = 0; for (const [tipo, n, faz] of [['cidade',6,fazCidade],['praia',4,fazPraia],['sertao',4,fazSertao],['deserto',4,fazDeserto],['tunel',1,fazTunel]]) for (let i=0;i<n;i++){ MODELOS[tipo].push(faz(i)); await Abertura.etapa(.13+.37*++feitos/19); } }
const livres = {}, ativos = new Map();
function pegaBloco(tipo, n){ const id = tipo+n, l = livres[id] || (livres[id] = [MODELOS[tipo][n]]), b = l.pop() || MODELOS[tipo][n].clone(); b.chave = id; b.visible = true; if (!b.parent) scene.add(b); return b; }
function rolaCenario(s, dt){
  const menu = J.modo === 'menu' || J.largada, a = Math.ceil((s-(menu ? 130 : 38)-MEIO)/BLOCO), z1 = Math.floor((s+(menu ? 100 : 190)+MEIO)/BLOCO);
  for (const [k,b] of ativos) if (k < a || k > z1 || b.zona !== zona(k)){ b.visible = false; livres[b.chave].push(b); ativos.delete(k); }
  for (let k=a;k<=z1;k++){ let b = ativos.get(k); if (!b){ const t = zona(k), n = MODELOS[t].length; b = pegaBloco(t, ((k%n)+n)%n); b.zona = t; ativos.set(k, b); }
    const z = s-k*BLOCO; b.position.z = z; b.children[0].castShadow = z > -62 && z < 50; for (const m of b.children) if (m.userData.giro) m.rotation.z += dt*1.5; }
}

/* ---- poeira, vento e pássaros ---- */
const PO = Array.from({ length:18 }, () => ({ v:0, x:0, y:0, z:0, r:1 })); let poI = 0;
const poeira = new T.InstancedMesh(new T.SphereGeometry(1,7,5), curvar(new T.MeshLambertMaterial({ color:'#e8d3ae', transparent:true, opacity:.55, depthWrite:false })), PO.length); poeira.frustumCulled = false; scene.add(poeira);
function sopra(x, n, r, y = 0){ for (let i=0;i<n;i++) Object.assign(PO[poI++%PO.length], { v:.42, x:x+rnd(-.22,.22)*n*.6, y:y+.12, z:rnd(.1,.45), r:r*rnd(.7,1.2) }); }
const VE = Array.from({ length:18 }, () => ({ x:0, y:0, z:99 }));
const vento = new T.InstancedMesh(new T.BoxGeometry(.03,.03,4.5), new T.MeshBasicMaterial({ color:'#ffffff', transparent:true, opacity:.32, depthWrite:false, fog:false }), VE.length); vento.frustumCulled = false; scene.add(vento);
const aves = new T.InstancedMesh(junta([caixa(1,.06,.34,'#ffffff',.5,0,0), caixa(.35,.05,.22,'#26305c',1.1,0,.04)]), MAT, 12); aves.frustumCulled = false; scene.add(aves);
// Natal: neve caindo e o trenó do Papai Noel cruzando o céu
const FL = NATAL ? Array.from({ length:150 }, () => ({ x:rnd(-9,9), y:rnd(0,11), z:rnd(0,34), v:rnd(.9,1.9), f:rnd(0,6.3), t:rnd(.7,1.5) })) : [];
const FLOCO = new T.MeshBasicMaterial({ color:'#ffffff', transparent:true, opacity:.95, depthWrite:false, side:2, fog:false }), neve = new T.InstancedMesh(new T.PlaneGeometry(.17,.17), FLOCO, 150); neve.frustumCulled = false; neve.visible = false; neve.renderOrder = 5; scene.add(neve);
const treno = NATAL ? (() => { const g = [], mar = '#8a5630', mar2 = '#6b4022';
  for (let i=0;i<3;i++) for (const s of [-1,1]){ const x = 4.4+i*2.7, z = s*.62, p = (i+s)%2 ? .5 : -.5; g.push(redonda(1.35,.62,.5,.2,mar,x,.1,z), capsula(.17,.55,mar,x+.72,.55,z,0,0,-.55), redonda(.58,.32,.32,.12,mar,x+1.05,.98,z), esfera(.1,i === 2 ? '#ff2d2d' : '#20222f',x+1.36,.98,z), esfera(.13,'#ffffff',x-.72,.28,z), caixa(.12,.5,.56,VERM,x+.3,.15,z));
    for (const q of [-1,1]){ g.push(caixa(.07,.75,.07,mar2,x+.9,1.5,z+q*.16,q*.3,0,.2), caixa(.4,.06,.06,mar2,x+1.05,1.6,z+q*.24,0,0,.5)); for (const w of [-.45,.45]) g.push(cilindro(.07,.05,.75,5,mar2,x+w+p*.25,-.45,z+q*.14,0,0,w*p > 0 ? .7 : -.55)); } if (i) g.push(caixa(2.7,.05,.05,OUROF,x-1.35,.35,z)); }
  for (const s of [-1,1]) g.push(caixa(3.4,.05,.05,OUROF,2.7,.25,s*.6), caixa(3.8,.12,.12,OUROF,-.4,-.75,s*.62), peca(new T.TorusGeometry(.4,.07,5,8,Math.PI/2*1.5),OUROF,1.5,-.35,s*.62,0,0,-Math.PI/2), caixa(.1,.55,.1,OUROF,-1.3,-.45,s*.62), caixa(.1,.55,.1,OUROF,.6,-.45,s*.62));
  g.push(redonda(3,.9,1.5,.3,VERM,-.4,.2,0), redonda(.6,1.7,1.5,.25,VERM,-1.75,.7,0), redonda(.5,.9,1.4,.2,VERM,1,.5,0), caixa(3.02,.14,1.54,OUROF,-.4,.42,0), esfera(.62,VERM,-.2,1.05,0,1,1.1,1,10), esfera(.36,'#b87345',-.1,1.85,0,1,1,1,10), esfera(.36,'#ffffff',.08,1.62,0,.9,.95,.95,10), caixa(.9,.2,.2,VERM,.35,1.15,.4), caixa(.9,.2,.2,VERM,.35,1.15,-.4), esfera(.75,'#a8743c',-1.2,1.35,0,1,1.05,.95,10)); gorrinho(g, -.15, 2.16, 0, 1); presente(g, -1.2, .1, .6, '#2f9b57', OUROF, 1.95, .4);
  const m = malha(g, MAT, false); m.frustumCulled = false; m.receiveShadow = false; m.scale.setScalar(1.55); m.visible = false; scene.add(m); return m; })() : null;
function desenhaNatal(seg){
  if (!NATAL) return; piscaU.value = calm ? 0 : seg; const menu = J.modo === 'menu', n = calm || J.tun > .6 ? 0 : nivel > 1 ? 70 : 150; neve.visible = n > 0; neve.count = n; FLOCO.map = texNeve; FLOCO.opacity = .95*(1-J.tun);
  for (let i=0;i<n;i++){ const q = FL[i]; let y = (q.y-seg*q.v)%11; if (y < 0) y += 11; const z = (q.z+J.s*.6)%34; _o.position.set(q.x+Math.sin(seg*.8+q.f)*.5+(menu ? 0 : J.x*.5), y+(menu ? -.5 : J.alt*.7), menu ? z-5 : z-31); _o.rotation.set(0,0,0); _o.scale.setScalar(q.t); _o.updateMatrix(); neve.setMatrixAt(i, _o.matrix); } if (n) neve.instanceMatrix.needsUpdate = true;
  const c = (seg % 30)/16, d = menu ? -1 : 1; treno.visible = !calm && c < 1 && J.tun < .3; if (treno.visible){ treno.position.set((c*2-1)*62*(menu ? -1 : 1), (menu ? 30 : 25)+Math.sin(c*Math.PI)*5+Math.sin(seg*2.2)*.5, menu ? 78 : -80); treno.rotation.set(0, menu ? Math.PI : 0, (.5-c)*.35*d*d+Math.sin(seg*2.2+1)*.03); }
}
const texNeve = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16,16,0,16,16,16); g.addColorStop(0,'#fff'); g.addColorStop(.55,'rgba(255,255,255,.95)'); g.addColorStop(1,'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0,0,32,32); return new T.CanvasTexture(c); })(); FLOCO.map = texNeve;
let passoAnt = 1;
function desenhaVida(dt, seg){
  const corre = J.modo === 'jogo', p = Math.sign(Math.sin(J.fase)); if (corre && p !== passoAnt && J.noChao && J.rola <= 0 && !J.prancha) sopra(J.x, 2, .085, J.y); passoAnt = p;
  PO.forEach((q,i) => { if (corre) q.z += J.vel*dt; q.v -= dt; q.y += dt*.7; const k = clamp(q.v/.42,0,1); _o.position.set(q.x,q.y,q.z); _o.rotation.set(0,0,0); _o.scale.setScalar(q.v > 0 ? q.r*Math.sin(k*Math.PI)*1.6+.001 : .0001); _o.updateMatrix(); poeira.setMatrixAt(i,_o.matrix); }); poeira.instanceMatrix.needsUpdate = true;
  vento.count = corre && !calm ? clamp(Math.floor((J.vel-17)*1.3),0,VE.length) : 0;
  for (let i=0;i<vento.count;i++){ const q = VE[i]; q.z += J.vel*1.9*dt; if (q.z > 9){ q.z = -rnd(30,75); q.x = (Math.random() < .5 ? -1 : 1)*rnd(2.2,4.6); q.y = rnd(.8,5.8); } _o.position.set(q.x,q.y,q.z); _o.rotation.set(0,0,0); _o.scale.setScalar(1); _o.updateMatrix(); vento.setMatrixAt(i,_o.matrix); } if (vento.count) vento.instanceMatrix.needsUpdate = true;
  const lado = J.modo === 'menu' ? 1 : -1; for (let i=0;i<6;i++){ const x = ((seg*3.2+i*2.6+(i%2)*1.4) % 90)-45; for (const s of [0,1]){ _o.position.set(x*-lado, 17+Math.sin(i*1.7)*1.8, lado*(62+i%3*3)); _o.rotation.set(0, s ? Math.PI : 0, .15+Math.sin(seg*7+i)*.5); _o.scale.setScalar(1); _o.updateMatrix(); aves.setMatrixAt(i*2+s,_o.matrix); } } aves.instanceMatrix.needsUpdate = true;
}

await Abertura.etapa(0.5);
/* ---- trens e barreiras ---- */
const VAGAO = 13, FOLGA = .5;
const suave = (w,h,d,r,cor,x,y,z,rx,ry,rz) => peca(arredonda(w,h,d,1,r), cor, x,y,z,rx,ry,rz);   // canto leve, com menos triângulos
// Superfície lisa a partir de uma grade de pontos [linha][coluna]; `ref` diz onde fica o lado de dentro.
function casca(P, cor, { ref = [0,0,0], uv, volta = false } = {}){
  const K = P.length, M = P[0].length, N = [], v = (a,b) => [b[0]-a[0], b[1]-a[1], b[2]-a[2]]; let sinal = 0;
  for (let k=0;k<K;k++){ N.push([]); for (let j=0;j<M;j++){
    const a = v(P[k][j ? j-1 : volta ? M-2 : 0], P[k][j < M-1 ? j+1 : volta ? 1 : M-1]), b = v(P[Math.max(0,k-1)][j], P[Math.min(K-1,k+1)][j]);
    const n = [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], c = Math.hypot(...n); N[k].push(c > 1e-7 ? n.map(q => q/c) : null);
    if (c > 1e-7){ const d = v(ref, P[k][j]); sinal += n[0]*d[0]+n[1]*d[1]+n[2]*d[2]; } } }
  const s = sinal < 0 ? -1 : 1, pos = [], nor = [], co = [], u = [], idx = [];
  const nn = (k,j) => { const q = N[k][j] || (N[k+1] && N[k+1][j]) || (N[k-1] && N[k-1][j]) || [0,1,0]; return q.map(x => x*s); };
  for (let k=0;k<K-1;k++) for (let j=0;j<M-1;j++){ const q = [[k,j],[k,j+1],[k+1,j],[k+1,j+1]], o = pos.length/3; idx.push(...(s > 0 ? [o,o+1,o+2,o+1,o+3,o+2] : [o,o+2,o+1,o+1,o+2,o+3]));
    if (!uv) _c.set(typeof cor === 'string' ? cor : cor(k,j));
    for (const [a,b] of q){ pos.push(...P[a][b]); nor.push(...nn(a,b)); if (uv) u.push(...uv(a/(K-1), b/(M-1))); else co.push(_c.r,_c.g,_c.b); } }
  const g = new T.BufferGeometry(), at = (n,a,t) => g.setAttribute(n, new T.BufferAttribute(new Float32Array(a), t));
  at('position', pos, 3); at('normal', nor, 3); uv ? at('uv', u, 2) : at('color', co, 3); g.setIndex(idx); return g;
}
// brilho nas bordas (dá volume) e, nos vidros, reflexos que deslizam
function comBrilho(m, cor, forca, exp, listras = false){
  curvar(m); const antes = m.onBeforeCompile;
  m.onBeforeCompile = s => { antes(s);
    if (listras) s.vertexShader = 'varying float vRef;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvRef = position.y*.9 + position.x*.7 + position.z*.8 + mvPosition.z*.22;');
    s.fragmentShader = (listras ? 'varying float vRef;\n' : '') + s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight += vec3(${cor})*(${forca}*pow(1.-clamp(dot(normalize(normal), normalize(vViewPosition)),0.,1.), ${exp}));
      ${listras ? 'float rf = fract(vRef*'+(listras === true ? '.42' : '.2')+'); outgoingLight += '+(listras === true ? '' : 'diffuseColor.rgb*.16 + '+listras+'*')+'vec3(.85,.95,1.)*(.22*smoothstep(.1,.13,rf)*(1.-smoothstep(.3,.33,rf)) + .14*smoothstep(.37,.4,rf)*(1.-smoothstep(.44,.47,rf)));' : ''}\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'brilho'+cor+forca+exp+listras; return m;
}
const LATA = comBrilho(new T.MeshLambertMaterial({ vertexColors:true }), '.75,.88,1.', '.7', '2.', '.6');   // lataria: reflexo suave que desliza, como pintura polida
const VIDROT = comBrilho(new T.MeshLambertMaterial(), '.8,.93,1.', '.65', '2.2', true); VIDROT.color = VIDRO.color; VIDROT.emissive = VIDRO.emissive;

// pinturas dos trens: letreiros, números, grafites e passageiros, tudo em uma textura só
const texTrem = (() => { const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; })();
const LADRILHO = {};
function pintaTrem(){
  const x = texTrem.image.getContext('2d'); x.clearRect(0,0,1024,1024); x.textAlign = 'center'; x.textBaseline = 'middle';
  const em = (n,a,b,w,h,f) => { LADRILHO[n] = [a/1024, 1-(b+h)/1024, w/1024, h/1024]; x.save(); x.beginPath(); x.rect(a,b,w,h); x.clip(); x.translate(a,b); f(w,h); x.restore(); };
  ['CENTRO','PRAIA','SERTÃO','LITORAL'].forEach((s,i) => em('d'+i, i*256, 0, 256, 60, (w,h) => { x.fillStyle = '#10142c'; x.fillRect(0,0,w,h); x.fillStyle = '#ffb52e'; x.font = '44px Anton, sans-serif'; x.letterSpacing = '5px'; x.fillText(s, w/2, h/2+3); x.letterSpacing = '0px'; }));
  ['07','12','23','88','45'].forEach((s,i) => em('n'+i, i*128, 64, 120, 92, (w,h) => { x.fillStyle = '#fff9ec'; x.font = '72px Anton, sans-serif'; x.lineJoin = 'round'; x.strokeStyle = '#151a33'; x.lineWidth = 16; x.strokeText(s, w/2, h/2+4); x.fillText(s, w/2, h/2+4); }));
  const grafite = (s, cores) => (w,h) => { x.font = '128px Anton, sans-serif'; x.lineJoin = 'round'; let p = 26; x.textAlign = 'left';
    const letras = [...s].map((q,i) => { const o = { q, x:p, y:h/2+(i%2 ? 10 : -6), a:(i%2 ? .07 : -.08) }; p += x.measureText(q).width+7; return o; }), k = Math.min(1, (w-30)/p); x.translate((w-p*k)/2, 0); x.scale(k, 1);
    for (const [cor, l] of [['#fff9ec',34],['#151a33',20],[0,0]]) letras.forEach((o,i) => { x.save(); x.translate(o.x,o.y); x.rotate(o.a); if (l){ x.strokeStyle = cor; x.lineWidth = l; x.strokeText(o.q,0,4); } else { const g = x.createLinearGradient(0,-60,0,60); g.addColorStop(0,cores[i%cores.length][0]); g.addColorStop(1,cores[i%cores.length][1]); x.fillStyle = g; x.fillText(o.q,0,4); } x.restore(); }); x.textAlign = 'center'; };
  em('g0', 0, 160, 400, 176, grafite('NICO', [['#ffe14d','#ff7a2e'],['#ff8ad0','#d6309a'],['#7df0d0','#1f9fd0'],['#d2ff6a','#35a326']]));
  em('g1', 404, 160, 616, 176, grafite('SURFES', [['#8fe8ff','#2f6fe0'],['#ffe14d','#ff7a2e'],['#ff9a8a','#d43c28']]));
  // passageiros atrás do vidro
  const gente = lista => (w,h) => { for (const [px, r, pele, roupa, cab, bone] of lista){ x.fillStyle = roupa; x.beginPath(); x.ellipse(px, h+8, r*1.75, r*1.75, 0, 0, 7); x.fill(); x.fillStyle = pele; x.beginPath(); x.ellipse(px, h-r*2.05, r*.86, r, 0, 0, 7); x.fill();
      x.fillStyle = cab; x.beginPath(); x.ellipse(px, h-r*2.35, r*.95, r*.85, 0, Math.PI, 0); x.fill(); if (bone) x.fillRect(px-r*1.5, h-r*2.45, r*1.5, r*.22); }
    x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(38,58,104,.42)'; x.fillRect(0,0,w,h); };
  em('p0', 0, 340, 240, 130, gente([[62,25,'#b87345','#ff7a5c','#2c1a14'],[172,24,'#f0c39a','#5bc4e8','#7a4526']]));
  em('p1', 244, 340, 240, 130, gente([[120,27,'#8a5230','#ffc62b','#151a33',1]]));
  em('p2', 488, 340, 240, 130, gente([[56,23,'#e2a878','#a96be0','#d8d8e6'],[128,26,'#6f4128','#4fc08d','#151a33'],[196,22,'#f0c39a','#fff3da','#a5532a']]));
  em('m', 732, 340, 240, 130, gente([[120,31,'#c98a5a','#2f479f','#22357a',0]]));
  em('c0', 644, 64, 186, 92, (w,h) => { x.fillStyle = '#fff9ec'; x.font = '74px Anton, sans-serif'; x.fillText('MARÉ', w/2, h/2+4); });
  em('c1', 834, 64, 186, 92, (w,h) => { x.fillStyle = '#fff9ec'; x.font = '74px Anton, sans-serif'; x.fillText('SOL', w/2+26, h/2+4); x.beginPath(); x.arc(42, h/2, 20, 0, 7); x.fill(); for (let i=0;i<8;i++){ x.save(); x.translate(42,h/2); x.rotate(i*Math.PI/4); x.fillRect(25,-3.5,11,7); x.restore(); } });
  // arte pintada ao longo do vagão; a direita da faixa é a frente do trem
  const poli = (cor, ...p) => { x.fillStyle = cor; x.beginPath(); p.forEach(([a,b],i) => i ? x.lineTo(a,b) : x.moveTo(a,b)); x.closePath(); x.fill(); };
  const disco = (cor, a, b, q) => { x.fillStyle = cor; x.beginPath(); x.arc(a,b,q,0,7); x.fill(); };
  const onda = (cor, y, alt, passo, f, h) => { x.fillStyle = cor; x.beginPath(); x.moveTo(0,h); for (let a=0;a<=1024;a+=8) x.lineTo(a, y+Math.sin(a/passo+f)*alt); x.lineTo(1024,h); x.closePath(); x.fill(); };
  const ARTE = [
    (w,h) => { for (let i=0;i<24;i++){ const a = i*46-20; poli(['#ffd23f','#fff6e2','#ff9a2e'][i%3], [a,0],[a+22,0],[a+46,h/2],[a+22,h],[a,h],[a+24,h/2]); } },   // setas
    (w,h) => { onda('#8fe4ff', 34, 13, 26, 0, h); onda('#fff9ec', 50, 11, 22, 1.4, h); onda('#1550b8', 64, 9, 19, 3, h); for (let i=0;i<16;i++) disco('#fff9ec', 30+i*66, 14+(i%3)*7, 4+(i%2)*3); },   // mar
    (w,h) => { for (let i=0;i<17;i++){ const a = i*62+10, sobe = i%2 ? -1 : 1; x.save(); x.translate(a, h/2+sobe*6); x.rotate(sobe*.5); for (let n=-3;n<=3;n++){ x.save(); x.rotate(n*.42); x.fillStyle = n%2 ? '#d8ff7a' : '#8df0b4'; x.beginPath(); x.ellipse(22,0,24,6,0,0,7); x.fill(); x.restore(); } x.restore(); } },   // folhas
    (w,h) => { for (let i=0;i<9;i++){ const a = 60+i*118; disco('#ff8a3c', a, h, 52); disco('#ffd23f', a, h, 37); disco('#fff6e2', a, h, 20); for (let n=0;n<7;n++){ const q = Math.PI*(n+.5)/7; poli('#ffd23f', [a-Math.cos(q-.07)*58,h-Math.sin(q-.07)*58],[a-Math.cos(q)*82,h-Math.sin(q)*82],[a-Math.cos(q+.07)*58,h-Math.sin(q+.07)*58]); } } },   // sóis
    (w,h) => { [['#ff4f8b',6,16],['#7a4dff',26,12],['#19c8ef',42,18],['#ff4f8b',66,10],['#ffd23f',80,8]].forEach(([c,y,e],i) => { for (let a=-60+i*37;a<w;a+=210) poli(c, [a,y+e],[a+26,y],[a+176,y],[a+150,y+e]); }); },   // riscos de velocidade
    (w,h) => { x.fillStyle = '#fff9ec'; x.fillRect(0,4,w,5); x.fillRect(0,46,w,5); [6,48].forEach((y,q) => { for (let i=0;i<23;i++){ const a = i*46+q*23; poli(['#ff5a3c','#ffd23f','#ffffff','#ff7fb0','#2f55d8'][(i+q*2)%5], [a,y],[a+36,y],[a+36,y+36],[a+18,y+22],[a,y+36]); } }); }   // bandeirinhas de São João
  ];
  ARTE.forEach((f,i) => em('a'+i, 0, 472+i*92, 1024, 90, f));
  texTrem.needsUpdate = true;
}
pintaTrem(); if (document.fonts) document.fonts.load('40px Anton').then(pintaTrem).catch(() => {});
const PINTURA = curvar(new T.MeshLambertMaterial({ map:texTrem, transparent:true, depthWrite:false, emissive:'#fff', emissiveMap:texTrem, emissiveIntensity:.28, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2 }));

const F = VAGAO/2, ladoX = y => 1.125 - .06*((y-1.9)/1.3)**2, MEIO_Y = 1.95;
const TETO_COR = '#dfe5ee', ESC = '#232c56', CREME = '#fff6e2', ACO = '#8c98ae', RODA = '#171d3d', AMARELO = '#ffc62b';
// Contorno do vagão (de um lado, por cima do teto, até o outro) já cortado na altura das faixas
function contorno(faixas){
  const ys = [.6, ...faixas.map(f => f[0]).filter(y => y < 2.94), 2.95], d = ys.map(y => [ladoX(y), y]);
  for (let i=1;i<=6;i++){ const a = i*Math.PI/12; d.push([.8+(ladoX(2.95)-.8)*Math.cos(a), 2.95+.62*Math.sin(a)]); }
  d.push([0, 3.585]); const p = [...d.map(([x,y]) => [-x,y]), ...d.slice(0,-1).reverse()];
  return { p, cor:j => { const y = (p[j][1]+p[j+1][1])/2; for (const [ate, c] of faixas) if (y < ate) return c; return TETO_COR; } };
}
// Contorno arredondado para janelas, máscaras e faixas; `topo` estreita a parte de cima
const forma = (cx, cy, w, h, e = 5, topo = 1, n = 28) => Array.from({ length:n+1 }, (_,i) => { const a = i/n*Math.PI*2, c = Math.cos(a), s = Math.sin(a), y = Math.sign(s)*Math.abs(s)**(2/e)*h/2; return [cx+Math.sign(c)*Math.abs(c)**(2/e)*w/2*lerp(1, topo, y/h+.5), cy+y]; });
const chapa = (pts, onde, cor, ref, linhas = 1) => { const cx = (Math.max(...pts.map(p => p[0]))+Math.min(...pts.map(p => p[0])))/2, cy = (Math.max(...pts.map(p => p[1]))+Math.min(...pts.map(p => p[1])))/2;
  return casca(Array.from({ length:linhas+1 }, (_,k) => pts.map(p => onde(lerp(cx, p[0], k/linhas), lerp(cy, p[1], k/linhas)))), cor, { ref }); };
const noLado = (s, off) => (z, y) => [s*(ladoX(y)+off), y, z];
const janela = (g, v, s, z, y, w, h) => { g.push(chapa(forma(z,y,w+.16,h+.16,6,1,20), noLado(s,.012), ESC, [0,y,z])); v.push(chapa(forma(z,y,w,h,5,1,20), noLado(s,.03), '#fff', [0,y,z])); };
function decalque(nome, onde, ref, nx = 2, ny = 2, [r0, r1] = [0,1]){ const [u,v,w,h] = LADRILHO[nome]; return casca(Array.from({ length:ny+1 }, (_,k) => Array.from({ length:nx+1 }, (_,j) => onde(j/nx-.5, k/ny-.5))), '', { ref, uv:(k,j) => [u+(r0+(r1-r0)*j)*w, v+k*h] }); }
const arteLado = (d, s, nome, z, w, y0, y1) => d.push(decalque(nome, (a,b) => { const y = lerp(y0, y1, b+.5); return [s*(ladoX(y)+.022), y, z-s*a*w]; }, [0,y0,z], 2, 2, [.5+(z+s*w/2)/VAGAO, .5+(z-s*w/2)/VAGAO]));
const pintaLado = (d, s, nome, z, y, w, h, off = .04) => d.push(decalque(nome, (a,b) => [s*(ladoX(y+b*h)+off), y+b*h, z-s*a*w], [0,y,z], 1, 2));
const vira = g => g.rotateY(Math.PI);

function rodas(g){
  for (const z of [-4.35, 4.35]){ g.push(caixa(1.5,.34,2.3,'#2c3560',0,.56,z));
    for (const s of [-1,1]){ g.push(suave(.12,.24,2.7,.05,'#3b4675',s*1.0,.5,z)); for (const d of [-.82,.82]) g.push(cilindro(.37,.37,.16,16,ACO,s*.8,.45,z+d,0,0,Math.PI/2), cilindro(.29,.29,.18,16,RODA,s*.81,.45,z+d,0,0,Math.PI/2), cilindro(.1,.1,.42,8,AMARELO,s*.88,.45,z+d,0,0,Math.PI/2)); for (const d of [-.16,.16]) g.push(cilindro(.08,.08,.3,8,AMARELO,s*1.02,.72,z+d)); } }
  g.push(caixa(1.7,.42,3.4,'#2c3560',0,.5,0)); for (const s of [-1,1]) for (const z of [-1,0,1]) g.push(suave(.1,.3,.8,.04,'#3b4675',s*.88,.48,z));
}
// O teto é o chão de quem sobe pela rampa: tudo baixinho e com borda amarela
function teto(g, z0, z1){
  for (const s of [-1,1]) g.push(caixa(.09,.05,z1-z0,AMARELO,s*.84,3.575,(z0+z1)/2));
  for (let z=z0+.5; z<z1-.3; z+=1.18) g.push(caixa(1.52,.03,.07,'#b9c3d4',0,3.583,z));
  for (const z of [-3.3,.05,3.3]){ if (z-1 < z0 || z+1 > z1) continue; g.push(suave(1.15,.2,1.75,.07,'#a9b5c9',0,3.53,z), caixa(.95,.02,1.5,'#6f7d98',0,3.632,z)); for (let i=0;i<5;i++) g.push(caixa(.95,.03,.13,'#c6d0df',0,3.638,z-.6+i*.3)); }
}
function ponta(g, faixas){ // emenda entre vagões, com sanfona
  const { p:aberto, cor } = contorno(faixas), p = fechado(aberto), c = [0, MEIO_Y];
  g.push(casca([0,.35,.93,1].map((t,i) => p.map(q => [q[0]*t, c[1]+(q[1]-c[1])*t, F-(i === 3 ? .1 : 0)])), (k,j) => k === 2 && j < aberto.length-1 ? cor(j) : ESC, { ref:[0,MEIO_Y,0] }));
  for (let i=0;i<3;i++) g.push(suave(1.5,2.5,.09,.04,i%2 ? '#2c3560' : '#3b4675',0,2.05,F+.05+i*.09)); g.push(caixa(.3,.2,.5,'#171d3d',0,.62,F+.1));
}
// fecha o contorno por baixo
const fechado = p => [...p, ...[.5,0,-.5,-1].map(k => [k*p[0][0]*-1, .6])];
// Frente do trem: superfície curva onde vidro, faixas e faróis assentam
function cabine(t){
  const paint = [], glass = [], dec = [], luz = [], { p, cor } = contorno(t.faixas), R = .34;
  const zf = (x,y) => F - .12 - t.curva*(x/1.12)**2 - t.queda*Math.max(0, (y-1.35)/2.2)**1.35 - .1*Math.max(0, (1.1-y)/.5)**2, onde = off => (x,y) => [x, y, zf(x,y)+off], ref = [0,MEIO_Y,F-2];
  const linhas = [0,.25,.5,.72,.86,.91,.95,.98,1], z = (q,t1) => { const u = Math.max(0,(t1-.86)/.14); return zf(...q) - R*(1-Math.sqrt(Math.max(0,1-u*u))); };
  const pf = fechado(p), corF = j => j < p.length-1 ? cor(j) : ESC;
  const G1 = linhas.map(k => pf.map(q => { const w = [q[0]*k, MEIO_Y+(q[1]-MEIO_Y)*k]; return [...w, z(w,k)]; })); G1.push(pf.map(q => [...q, F-t.L]));
  paint.push(casca(G1, (k,j) => k < 5 ? t.cara : corF(j), { ref }));
  const m = t.mascara; paint.push(chapa(forma(0,m[1],m[0]+.13,m[2]+.13,m[3],m[4]), onde(.014), t.moldura || AMARELO, ref, 5)); if (t.arte !== undefined) dec.push(decalque('a'+t.arte, (a,b) => onde(.036)(a*1.86, t.nariz[0]+(b+.5)*t.nariz[1]), ref, 8, 2, [.52,.52+1.86/VAGAO*(t.nariz[1] < .4 ? 2 : 1.3)]));
  paint.push(chapa(forma(0,m[1],m[0],m[2],m[3],m[4]), onde(.025), ESC, ref, 5));
  const v = t.vidro; glass.push(chapa(forma(0,v[1],v[0],v[2],5,v[3]), onde(.05), '#fff', ref, 5));
  if (t.saia) paint.push(chapa(forma(0,t.saia[1],t.saia[0],t.saia[2],6), onde(.028), t.saia[3], ref, 4));
  dec.push(decalque('m', (a,b) => onde(.065)(.3+a*.95, v[1]-v[2]/2+.3+b*.56), ref, 3, 3), decalque(t.dest, (a,b) => onde(.075)(a*.98, t.letreiro+b*.21), ref, 4, 1), decalque(t.num, (a,b) => onde(.06)(a*.42, t.numY+b*.32), ref, 2, 2));
  for (const s of [-1,1]){ const [fx,fy,fr] = t.farol, zz = zf(fx,fy), inc = Math.atan(2*t.curva*fx/1.25);
    if (t.led){ paint.push(chapa(forma(s*fx,fy,fr*2.5,fr*1.3,3), onde(.035), ESC, ref, 3)); const l = forma(s*fx,fy,fr*2,fr*.62,3); paint.push(chapa(l, onde(.055), CREME, ref, 2)); luz.push(chapa(l, onde(.075), '#fff', ref, 2)); }
    else { paint.push(peca(new T.TorusGeometry(fr,.05,8,20), '#c9d3e2', s*fx,fy,zz+.05,0,s*inc), cilindro(fr,fr,.1,20,ESC,0,0,0,Math.PI/2).rotateY(s*inc).translate(s*fx,fy,zz+.02), cilindro(fr*.8,fr*.86,.08,20,CREME,0,0,0,Math.PI/2).rotateY(s*inc).translate(s*fx,fy,zz+.06)); luz.push(cilindro(fr*.8,fr*.86,.08,20,'#fff',0,0,0,Math.PI/2).rotateY(s*inc).translate(s*fx,fy,zz+.075)); }
    // limpador e retrovisor
    paint.push(caixa(.035,v[2]*.62,.035,RODA,0,v[2]*.31,0,0,0,s*.0-.55).rotateX(-Math.atan(t.queda*.5)).translate(-.28+(s > 0 ? .62 : 0), v[1]-v[2]/2+.02, zf(.3,v[1]-v[2]/2)+.075));
    paint.push(caixa(.26,.05,.05,ESC,s*1.2,2.72,F-t.L+.1), suave(.1,.4,.2,.04,ESC,s*1.31,2.6,F-t.L+.12)); }
  if (t.led){ const [fx,fy,fr] = t.farol; paint.push(chapa(forma(0,fy,fx*2+.18,fr*.72+.15,3), onde(.06), ESC, ref, 2), chapa(forma(0,fy-.3,fx*1.66+.16,fr*.32+.13,3), onde(.065), ESC, ref, 2), chapa(forma(0,fy,fx*2,fr*.72,3), onde(.07), CREME, ref, 2), chapa(forma(0,fy-.3,fx*1.66,fr*.32,3), onde(.075), CREME, ref, 2), chapa(forma(0,fy-.52,.18,.18,6), onde(.07), ESC, ref, 2)); luz.push(chapa(forma(0,fy,fx*2,fr*.5,3), onde(.09), '#fff', ref, 2), chapa(forma(0,fy-.3,fx*1.66,fr*.22,3), onde(.095), '#fff', ref, 2)); }
  // para-choque, engate e limpa-trilhos
  paint.push(suave(2.0,.2,.42,.08,ESC,0,.78,F-.26), suave(.34,.22,.36,.06,ACO,0,.78,F-.1), cilindro(.09,.09,.2,10,RODA,0,.78,F+.02,Math.PI/2), caixa(1.9,.22,.1,AMARELO,0,.45,F-.34,.3)); for (let i=0;i<6;i++) paint.push(caixa(.13,.225,.11,ESC,-.78+i*.312,.45,F-.335,.3));
  return { paint, glass, dec, luz };
}
const TIPOS = [
  { nome:'metro', cor:'#ff4a32', cara:'#ff4a32', faixas:[[.86,ESC],[1.12,CREME],[1.24,AMARELO],[2.94,'#ff4a32'],[3.1,CREME]], curva:.2, queda:.24, L:1.15, mascara:[1.94,2.5,1.62,6,.94], vidro:[1.72,2.36,1.1,.95], letreiro:3.09, saia:[1.0,1.12,.1,CREME], numY:1.43, farol:[.71,1.32,.235], led:true, arte:0, nariz:[1.02,.62], moldura:CREME, num:'n0', dest:'d0', graf:'g0' },
  { nome:'metro', cor:'#2a86ff', cara:'#fff6e2', faixas:[[.86,ESC],[1.7,'#2a86ff'],[1.8,CREME],[1.9,AMARELO],[2.94,'#2a86ff'],[3.1,CREME]], curva:.26, queda:.34, L:1.25, mascara:[1.96,2.42,1.8,4,.9], vidro:[1.74,2.36,1.12,.92], letreiro:3.08, saia:[1.94,1.2,.62,'#2a86ff'], numY:1.24, farol:[.74,1.26,.225], led:true, arte:1, nariz:[.98,.56], num:'n1', dest:'d1', graf:'g1' },
  { nome:'vlt', cor:'#10b991', cara:'#fff6e2', faixas:[[.8,ESC],[1.18,'#10b991'],[1.32,'#7fe3c4'],[1.62,CREME],[2.94,ESC],[3.12,'#10b991']], curva:.42, queda:1.0, L:2.1, mascara:[1.96,2.34,2.06,3.4,.84], vidro:[1.72,2.2,1.32,.84], letreiro:3.03, saia:[1.9,.98,.34,'#10b991'], numY:1.04, farol:[.72,1.2,.2], led:true, arte:2, nariz:[.84,.34], moldura:'#10b991', num:'n2', dest:'d3', faixaVidro:true },
  { nome:'vlt', cor:'#9a52f2', cara:'#9a52f2', faixas:[[.8,ESC],[1.02,'#ff8a3c'],[1.14,AMARELO],[1.62,'#9a52f2'],[2.94,ESC],[3.12,'#9a52f2']], curva:.42, queda:1.0, L:2.1, mascara:[1.96,2.34,2.06,3.4,.84], vidro:[1.72,2.2,1.32,.84], letreiro:3.03, saia:[1.9,.96,.3,'#ff8a3c'], numY:1.03, farol:[.72,1.24,.2], led:true, arte:3, nariz:[.86,.34], num:'n3', dest:'d1', faixaVidro:true },
  { nome:'carga', cor:'#ffae1c', cara:'#ffae1c', faixas:[[.86,ESC],[1.02,CREME],[2.3,'#ffae1c'],[2.42,CREME],[2.94,ESC],[3.12,ESC]], curva:.12, queda:.3, L:1.1, mascara:[1.9,2.62,1.18,7,.95], vidro:[1.66,2.54,.7,.95], letreiro:3.05, saia:[1.8,1.2,.5,ESC], numY:1.76, farol:[.72,1.24,.21], num:'n4', dest:'d2' },
  { nome:'bala', cor:'#ff4f8b', cara:'#ffffff', faixas:[[.8,ESC],[.98,'#ff4f8b'],[1.72,'#ffffff'],[1.82,'#19c8ef'],[2.94,'#ffffff'],[3.12,'#ff4f8b']], curva:.55, queda:1.75, L:2.9, mascara:[1.86,2.42,1.7,3,.74], vidro:[1.5,2.3,1.06,.78], letreiro:2.98, saia:[1.94,.95,.34,'#ff4f8b'], numY:1.36, farol:[.74,1.3,.2], led:true, arte:4, nariz:[.8,.3], moldura:'#19c8ef', num:'n4', dest:'d1' },
  { nome:'metro', cor:'#12c2d8', cara:'#ffd23f', faixas:[[.86,ESC],[1.9,'#12c2d8'],[2.0,'#ffd23f'],[2.94,'#12c2d8'],[3.1,'#ff5a3c']], curva:.24, queda:.3, L:1.2, mascara:[1.95,2.46,1.72,5,.92], vidro:[1.72,2.36,1.12,.93], letreiro:3.08, saia:[1.94,1.2,.6,'#12c2d8'], numY:1.24, farol:[.74,1.26,.225], led:true, arte:5, nariz:[.96,.56], moldura:'#ff5a3c', num:'n2', dest:'d0', graf:'g0' },
  { nome:'expresso', cor:'#22b8e6', cara:'#f2f6fb', faixas:[[.8,ESC],[1.02,'#22b8e6'],[1.18,'#7fe3ff'],[1.62,'#f2f6fb'],[2.94,'#dfe9f4'],[3.12,'#22b8e6']], curva:.5, queda:1.25, L:2.6, mascara:[1.96,2.36,2,3.2,.82], vidro:[1.74,2.24,1.28,.8], letreiro:3.02, saia:[1.9,.98,.36,'#22b8e6'], numY:1.08, farol:[.72,1.22,.2], led:true, arte:1, nariz:[.88,.36], moldura:'#22b8e6', num:'n1', dest:'d2', faixaVidro:true },
  { nome:'bala', cor:'#2563eb', cara:'#f4f8ff', faixas:[[.8,ESC],[1,'#2563eb'],[1.12,'#7dd3fc'],[1.7,'#ffffff'],[2.94,'#eef4fc'],[3.12,'#2563eb']], curva:.62, queda:2.1, L:3.4, mascara:[1.9,2.38,2.1,3,.78], vidro:[1.66,2.26,1.34,.76], letreiro:2.96, saia:[1.9,.92,.3,'#2563eb'], numY:1, farol:[.72,1.24,.2], led:true, arte:1, nariz:[.82,.3], moldura:'#2563eb', num:'n1', dest:'d3' },
  { nome:'metro', cor:'#1c2333', cara:'#151a26', faixas:[[.86,ESC],[1.05,'#2b3448'],[1.18,'#e8b73a'],[1.34,'#1c2333'],[2.94,'#232c42'],[3.1,'#e8b73a']], curva:.22, queda:.3, L:1.2, mascara:[1.94,2.46,1.66,5,.92], vidro:[1.72,2.36,1.12,.93], letreiro:3.06, saia:[1.7,1.18,.5,'#e8b73a'], numY:1.3, farol:[.72,1.28,.23], led:true, arte:4, nariz:[.95,.5], moldura:'#e8b73a', num:'n3', dest:'d0' },
  { nome:'vlt', cor:'#ff7a2e', cara:'#fff3e0', faixas:[[.8,ESC],[1.02,'#ff7a2e'],[1.14,'#ffd23f'],[1.7,'#ff9a4a'],[2.94,'#3a2a4a'],[3.12,'#ff5a3c']], curva:.38, queda:.85, L:2, mascara:[1.96,2.34,2.04,3.6,.86], vidro:[1.72,2.22,1.3,.82], letreiro:3.04, saia:[1.9,.98,.32,'#ff5a3c'], numY:1.06, farol:[.72,1.22,.2], led:true, arte:3, nariz:[.86,.34], moldura:'#ff5a3c', num:'n2', dest:'d3', faixaVidro:true }
];
const CONTAINER = [['#ff5238','#2a86ff'],['#10b991','#ffae1c'],['#9a52f2','#ff5238']];
function carroCarga(i){
  const g = [], d = []; rodas(g); g.push(caixa(2.16,.2,VAGAO-.1,'#3b4675',0,.86,0), caixa(.3,.2,VAGAO+.5,RODA,0,.66,0)); for (const s of [-1,1]) g.push(caixa(.05,.1,VAGAO-.2,AMARELO,s*1.09,.86,0));
  [-1,1].forEach((l,q) => { const cor = CONTAINER[i][q], z = l*3.22, c = 6.2, h = 2.52, y0 = .98, esc2 = '#'+new T.Color(cor).multiplyScalar(.72).getHexString();
    g.push(caixa(2.06,h-.1,c-.1,esc2,0,y0+h/2,z));
    for (const s of [-1,1]){ const P = [0,1].map(k => { const r = []; for (let n=0;n<14;n++){ const a = -c/2+.2+n*(c-.4)/14, w = (c-.4)/14; for (const [f,x] of [[0,1.04],[.2,1.1],[.55,1.1],[.75,1.04]]) r.push([s*x, y0+.12+k*(h-.24), z+a+f*w]); } return r; }); g.push(casca(P, (k,j) => j%4 === 1 ? cor : j%4 === 3 ? esc2 : cor, { ref:[0,2,z] }));
      for (const e of [-1,1]) g.push(caixa(.12,h,.16,cor,s*1.05,y0+h/2,z+e*(c/2-.08))); g.push(caixa(.1,.14,c,cor,s*1.06,y0+h-.07,z), caixa(.1,.14,c,cor,s*1.06,y0+.07,z)); d.push(decalque('c'+(i+q)%2, (a,b) => [s*1.13, 2.4+b*1.05, z-s*a*2.1], [0,2.4,z], 1, 1)); }
    for (const e of [-1,1]){ g.push(caixa(2.1,.14,.1,cor,0,y0+h-.07,z+e*(c/2-.05)), caixa(2.1,.14,.1,cor,0,y0+.07,z+e*(c/2-.05))); for (const x of [-.75,-.3,.3,.75]) g.push(cilindro(.03,.03,h-.3,6,'#dfe5ee',x,y0+h/2,z+e*(c/2+.0))); g.push(caixa(.03,h-.2,.04,RODA,0,y0+h/2,z+e*(c/2-.04))); }
    for (let n=0;n<9;n++) g.push(caixa(1.86,.05,.34,cor,0,y0+h+.03,z-c/2+.45+n*(c-.9)/8)); g.push(caixa(2.0,.04,c-.1,esc2,0,y0+h+.01,z)); for (const s of [-1,1]) g.push(caixa(.09,.06,c,AMARELO,s*1.0,y0+h+.055,z)); });
  return { lata:junta(g, TREM), vidro:null, pintura:junta(d) };
}
function carro(t, frenteCab, trasCab){
  const g = [], v = [], d = [], { p, cor } = contorno(t.faixas), z1 = frenteCab ? F-t.L : F-.1, z0 = trasCab ? -F+t.L : -F+.1;
  g.push(casca([z0,(z0+z1)/2,z1].map(z => p.map(q => [...q, z])), (k,j) => cor(j), { ref:[0,MEIO_Y,0] })); rodas(g); teto(g, z0, z1);
  const cab = f => { if (f === 1 ? frenteCab : trasCab){ const c = cabine(t); if (f < 0) for (const l of [c.paint,c.glass,c.dec]) l.forEach(vira); g.push(...c.paint); v.push(...c.glass); d.push(...c.dec); } else { const a = []; ponta(a, t.faixas); if (f < 0) a.forEach(vira); g.push(...a); } }; cab(1); cab(-1);
  for (const s of [-1,1]){
    v.push(caixa(.03,.09,z1-z0-.1,'#fff',s*1.13,.9,(z0+z1)/2), caixa(.03,.08,z1-z0-.1,'#fff',s*1.1,3.05,(z0+z1)/2));   // fios de luz: acendem à noite junto com as janelas
    if (t.nome === 'carga'){ // locomotiva: grades, corrimão e janela do maquinista
      for (let i=0;i<4;i++){ const z = 2.2-i*1.9; g.push(chapa(forma(z,1.66,1.6,.96,8,1,16), noLado(s,.015), ESC, [0,1.66,z])); for (let n=0;n<5;n++) g.push(caixa(.05,.06,1.42,'#f7bd55',s*1.15,1.32+n*.17,z,0,0,s*.4)); }
      g.push(caixa(.04,.05,9,CREME,s*1.2,1.1,-1)); janela(g, v, s, 4.35, 2.42, 1.1, .72); pintaLado(d, s, t.num, -4.1, 2.7, .5, .4, .03); continue; }
    { const sz0 = Math.max(z0+1.2,-3.15), sz1 = Math.min(z1-1.2,3.15);
      if (sz1 > sz0) g.push(caixa(.14,.68,sz1-sz0,ESC,s*1.12,.58,(sz0+sz1)/2), caixa(.16,.12,sz1-sz0,t.cor,s*1.12,.94,(sz0+sz1)/2));
      if (frenteCab || trasCab){ const cz = frenteCab ? z1-.55 : z0+.55; g.push(caixa(.16,.2,.3,ESC,s*1.18,2.72,cz), cilindro(.06,.06,.07,8,'#9fdcff',s*1.27,2.72,cz,0,0,Math.PI/2)); } }
    if (t.faixaVidro){ // VLT: faixa de vidro contínua
      const a = z0+.25, b = z1-.12; v.push(chapa(forma((a+b)/2,2.28,b-a,1.02,16,1,36), noLado(s,.018), '#fff', [0,2.28,(a+b)/2])); }
    const portas = [-3.6,0,3.6];
    for (const z of portas){ if (z+.7 > z1 || z-.7 < z0) continue;
      g.push(chapa(forma(z,1.86,1.42,2.16,14,1,20), noLado(s,.022), ESC, [0,1.86,z]));
      for (const q of [-.33,.33]){ g.push(chapa(forma(z+q,1.86,.61,2.02,12,1,20), noLado(s,.036), t.faixaVidro ? t.cor : '#d5deea', [0,1.86,z+q])); v.push(chapa(forma(z+q,2.24,.42,1.02,5,1,16), noLado(s,.052), '#fff', [0,2.24,z+q])); g.push(caixa(.04,.3,.04,AMARELO,s*1.17,1.5,z+q*.35)); }
      g.push(caixa(.16,.06,1.3,AMARELO,s*1.12,.76,z), suave(.06,.07,.5,.02,'#ff6a4a',s*1.14,3.0,z)); }
    const js = [[-1.8,1.72],[1.8,1.72]]; if (!frenteCab) js.push([5.3,1.25]); if (!trasCab) js.push([-5.3,1.25]);
    js.forEach(([z,w],i) => { if (!(t.graf && !frenteCab && z === (s > 0 ? -1.8 : 1.8))) arteLado(d, s, 'a'+t.arte, z, w+.36, t.faixaVidro ? 1.08 : .98, t.faixaVidro ? 1.68 : 1.82); if (!t.faixaVidro){ janela(g, v, s, z, 2.36, w, .86); g.push(caixa(.05,.03,w,'#c9d3e2',s*1.155,2.56,z)); } pintaLado(d, s, 'p'+(i+(s > 0 ? 1 : 0))%3, z, t.faixaVidro ? 2.13 : 2.26, w-.06, .66, .05); });
    if (!t.faixaVidro && frenteCab) janela(g, v, s, 4.88, 2.36, .7, .8); if (!t.faixaVidro && trasCab) janela(g, v, s, -4.88, 2.36, .7, .8);
    if (t.graf && !frenteCab) pintaLado(d, s, t.graf, s > 0 ? -1.8 : 1.8, 1.42, t.graf === 'g0' ? 1.62 : 1.72, t.graf === 'g0' ? .72 : .62, .06); else pintaLado(d, s, t.num, s > 0 ? -1.8 : 1.8, t.faixaVidro ? 1.42 : 1.46, .4, .32, .03);
  }
  return { lata:junta(g, TREM), vidro:junta(v), pintura:junta(d) };
}
// cada modelo: [frente, meio, fim, sozinho]
const CARGA = CONTAINER.map((_,i) => carroCarga(i));
const MODELOT = [];
for (const t of TIPOS){ MODELOT.push({ carga:t.nome === 'carga', luz:junta(cabine(t).luz), v:t.nome === 'carga' ? [carro(t,true,false)] : [carro(t,true,false), carro(t,false,false), carro(t,false,true), carro(t,true,true)] }); await Abertura.etapa(.5+.3*MODELOT.length/TIPOS.length); }
// facho e clarão dos trens que vêm de frente
const texLuz = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64,64,0,64,64,64); g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(.25,'rgba(255,240,190,.55)'); g.addColorStop(1,'rgba(255,225,150,0)'); x.fillStyle = g; x.fillRect(0,0,128,128); return new T.CanvasTexture(c); })(); POCA.map = VAGA.map = ESTRELA[0].map = ESTRELA[1].map = texLuz;
const CLARAO = curvar(new T.MeshBasicMaterial({ map:texLuz, transparent:true, depthWrite:false, blending:T.AdditiveBlending, color:'#ffe9b0', fog:false }));
const geoClarao = (() => { const q = (w,h,x,y,z,rx) => { let g = new T.PlaneGeometry(w,h).toNonIndexed(); if (rx) g.rotateX(rx); return g.translate(x,y,z); }; return junta([q(1.5,1.5,-.72,1.24,.2), q(1.5,1.5,.72,1.24,.2), q(2.6,13,0,.3,5.2,-Math.PI/2)]); })();
const GT = { y:1.28, z:.42 };
const TL = { x:1.22, y:3.25 };
const geoBaixa = (() => { const g = [redonda(2.15,.46,.2,.06,'#fff3da',0,.82,0), caixa(.14,1,.14,'#26305c',-.8,.5,0), caixa(.14,1,.14,'#26305c',.8,.5,0), caixa(.2,.1,.8,'#26305c',-.8,.09,0), caixa(.2,.1,.8,'#26305c',.8,.09,0)];
  for (let i=0;i<4;i++) g.push(caixa(.26,.47,.23,'#e8503a',-.81+i*.54,.82,0)); if (NATAL) g.push(redonda(2.18,.12,.26,.05,NEVE,0,1.08,0), ...[-.7,-.1,.55].map(x => esfera(.17,NEVE,x,1.12,0,1.7,.55,.8))); return junta(g); })();
const geoAlta = (() => { const g = [redonda(2.48,1.68,.16,.07,'#ffc62b',0,2.05,0), redonda(2.3,1.5,.24,.08,'#26305c',0,2.05,0), caixa(.15,3,.15,'#fff3da',-1.12,1.5,0), caixa(.15,3,.15,'#fff3da',1.12,1.5,0), redonda(2.1,.26,.3,.05,'#ffc62b',0,1.46,0)];
  for (let i=0;i<3;i++){ const y = 2.42-i*.28; g.push(caixa(.46,.11,.28,'#ffc62b',-.14,y,0,0,0,-.7), caixa(.46,.11,.28,'#ffc62b',.14,y,0,0,0,.7)); } if (NATAL) g.push(redonda(2.52,.14,.3,.06,NEVE,0,2.94,0), ...[-.85,-.2,.6].map(x => esfera(.2,NEVE,x,2.99,0,1.7,.55,.85))); return junta(g); })();
// Natal nos trens: um fio de luzes de cada lado do teto (para 1, 2 ou 3 vagões) e a guirlanda na frente
const geoLuzTrem = NATAL ? [1,2,3].map(n => { const l = luzes, f = []; luzes = []; const c = n*VAGAO+(n-1)*FOLGA; for (const s of [-1,1]) for (let z=.7;z<c-.4;z+=.72) lampada(s*TL.x, TL.y-Math.abs(Math.sin(z*1.45))*.2, -z, Math.round(z/.72), .1); const g = junta(luzes); luzes = l; return g; }) : [], geoGuirTrem = NATAL ? (() => { const g = []; guirlanda(g, 0, 0, 0, .42); return junta(g); })() : null;
const TETO = 3.6, RAMPA = 8;
const geoRampa = (() => { const g = [], a = Math.atan2(TETO, RAMPA), c = Math.hypot(TETO, RAMPA), tri = new T.Shape(); tri.moveTo(0,0); tri.lineTo(RAMPA,0); tri.lineTo(RAMPA,TETO-.12); tri.closePath();
  const lado = (x,esp,cor) => g.push(peca(new T.ExtrudeGeometry(tri, { depth:esp, bevelEnabled:false }).rotateY(Math.PI/2), cor, x, 0, 0));
  lado(-1.06,2.12,'#26305c'); const sobre = (w,h,l,cor,x,p,y=0,ry=0) => { const q = caixa(w,h,l,cor,0,0,0,0,ry); q.rotateX(a); q.translate(x, TETO*p + y*Math.cos(a), -RAMPA*p + y*Math.sin(a)); g.push(q); };
  sobre(2.2,.16,c,'#35a326',0,.5,-.06); for (const s of [-1,1]) sobre(.16,.26,c,'#fff9ec',s*1.06,.5,0);
  for (let i=0;i<4;i++) for (const s of [-1,1]) sobre(.26,.05,1,'#ffffff',s*.31,.17+i*.22,.04,s*.8);
  for (const s of [-1,1]) for (let i=1;i<4;i++) g.push(caixa(.06,TETO*i/4-.25,.22,'#ffc62b',s*1.08,TETO*i/8-.12,-RAMPA*i/4));
  return junta(g); })();
const reserva = { trem:[], baixa:[], alta:[], rampa:[] };
function pegaMalha(tipo){
  const livre = reserva[tipo].pop(); if (livre){ livre.visible = true; return livre; }
  let o;
  if (tipo === 'trem'){ o = new T.Group(); o.vagoes = [];
    for (let i=0;i<3;i++){ const c = new T.Group(); c.lata = new T.Mesh(MODELOT[0].v[0].lata, LATA); c.lata.castShadow = c.lata.receiveShadow = true; c.vidro = new T.Mesh(MODELOT[0].v[0].vidro, VIDROT); c.pintura = new T.Mesh(MODELOT[0].v[0].pintura, PINTURA); c.add(c.lata, c.vidro, c.pintura); c.position.z = -(VAGAO/2 + i*(VAGAO+FOLGA)); o.add(c); o.vagoes.push(c); }
    o.farol = new T.Mesh(MODELOT[0].luz, FAROL); o.farol.position.z = -VAGAO/2; o.clarao = new T.Mesh(geoClarao, CLARAO); o.add(o.farol, o.clarao);
    if (NATAL){ o.luzes = new T.Mesh(geoLuzTrem[0], PISCA); o.guir = new T.Mesh(geoGuirTrem, MAT); o.guir.position.set(0, GT.y, GT.z); o.add(o.luzes, o.guir); }
  } else { o = new T.Mesh({ baixa:geoBaixa, alta:geoAlta, rampa:geoRampa }[tipo], MAT); o.castShadow = o.receiveShadow = true; }
  scene.add(o); return o;
}
function devolve(e){ if (e.m){ e.m.visible = false; reserva[e.t].push(e.m); } }

/* ---- moedas e partículas ---- */
const MAXM = 420, _o = new T.Object3D();
const estrela = (() => { const f = new T.Shape(); for (let i=0;i<10;i++){ const a = i*Math.PI/5, r = i%2 ? .125 : .275; f[i ? 'lineTo' : 'moveTo'](Math.sin(a)*r, Math.cos(a)*r); } f.closePath(); return new T.ExtrudeGeometry(f, { depth:.1, bevelEnabled:true, bevelThickness:.025, bevelSize:.025, bevelSegments:1 }).translate(0,0,-.05); })();
const torno = (pts, n = 20) => { const q = new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n).rotateX(Math.PI/2).toNonIndexed(); q.computeVertexNormals(); return q; };
const geoMoeda = junta([peca(torno([[0,-.045],[.37,-.045]]),'#ffd040'), peca(torno([[.37,.045],[0,.045]]),'#ffd040'), peca(torno([[.36,-.045],[.4,-.095],[.47,-.09],[.5,0],[.47,.09],[.4,.095],[.36,.045]]),'#ffeb9c'), peca(estrela,'#fffbe0')], { sombra:d => d > 1.2, longe:9, lim:1e9 });
const geoMoeda2 = junta([peca(new T.CylinderGeometry(.5,.5,.17,10,1,true).rotateX(Math.PI/2),'#ffeb9c'), ...[-1,1].map(s => peca(new T.CylinderGeometry(.5,.5,.001,10).rotateX(Math.PI/2),'#ffd040',0,0,s*.085)), peca(new T.CylinderGeometry(.24,.24,.2,5).rotateX(Math.PI/2),'#fffbe0')]);
// Cores em Float32: alguns drivers perdem attributes normalizados em 16 bits
// no Matcap instanciado e o shader recebe preto. Mantém o dourado em qualquer GPU.
for (const g of [geoMoeda,geoMoeda2]){
  const a = g.attributes.color, c = new Float32Array(a.count*3);
  for (let i=0;i<a.count;i++){ c[i*3]=a.getX(i); c[i*3+1]=a.getY(i); c[i*3+2]=a.getZ(i); }
  g.setAttribute('color',new T.BufferAttribute(c,3));
}
// brilho metálico: a textura faz o papel do reflexo e "pisca" conforme a moeda gira
const texOuro = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  let q = x.createLinearGradient(0,0,0,128); q.addColorStop(0,'#fff6cf'); q.addColorStop(.45,'#ffdf55'); q.addColorStop(.68,'#ffc02a'); q.addColorStop(1,'#d07a00'); x.fillStyle = q; x.fillRect(0,0,128,128);
  q = x.createLinearGradient(0,20,128,50); q.addColorStop(.12,'rgba(160,80,0,.55)'); q.addColorStop(.24,'rgba(255,255,255,.95)'); q.addColorStop(.36,'rgba(255,255,255,0)'); q.addColorStop(.66,'rgba(255,255,255,0)'); q.addColorStop(.74,'rgba(255,255,255,.8)'); q.addColorStop(.84,'rgba(160,80,0,.4)'); x.fillStyle = q; x.fillRect(0,0,128,128);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; })();
const OURO = curvar(new T.MeshMatcapMaterial({ matcap:texOuro, vertexColors:true }));
const moedas = new T.InstancedMesh(geoMoeda, OURO, MAXM); moedas.frustumCulled = false; moedas.castShadow = true; moedas.count = 0; scene.add(moedas);
const moedas2 = new T.InstancedMesh(geoMoeda2, OURO, MAXM); moedas2.frustumCulled = false; moedas2.count = 0; scene.add(moedas2);
// moedas do alto têm asas, para dar para reconhecer de longe
const geoAsas = junta([-1,1].flatMap(s => [0,1,2].map(i => peca(new T.SphereGeometry(1,6,4).scale(.34-i*.05,.1,.07), i ? '#dfeaff' : '#ffffff', s*(.84-i*.07), .2-i*.15, 0, 0, 0, 0).rotateZ(0))));
const asas = new T.InstancedMesh(geoAsas, curvar(new T.MeshLambertMaterial({ vertexColors:true, emissive:'#8fa0c8', emissiveIntensity:.5 })), 80); asas.frustumCulled = false; asas.count = 0; scene.add(asas);
const NP = 36, part = new T.InstancedMesh(new T.BoxGeometry(.2,.2,.2), curvar(new T.MeshLambertMaterial({ color:'#fff', emissive:'#fff', emissiveIntensity:.15 })), NP);
part.frustumCulled = false; part.visible = false; scene.add(part);
const ps = Array.from({ length:NP }, () => ({ p:new T.Vector3(), v:new T.Vector3() })); let pVida = 0;
function estoura(x, y, z, cor){ part.material.color.set(cor); part.material.emissive.set(cor); part.visible = true; pVida = 1.2;
  for (const q of ps){ q.p.set(x,y,z); q.v.set(rnd(-6,6), rnd(2,10), rnd(-3,7)); } }

// estrelinhas que saltam quando ele pega uma moeda no Yes Coin
const NB = 40, brilhos = new T.InstancedMesh(estrela.clone().scale(.5,.5,.5), curvar(new T.MeshBasicMaterial({ color:'#ffe680' })), NB); brilhos.frustumCulled = false; brilhos.visible = false; scene.add(brilhos);
const bs = Array.from({ length:NB }, () => ({ x:0, y:0, z:0, vx:0, vy:0, v:0 })); let bProx = 0;
function brilha(x, y){ brilhos.visible = true; for (let i=0;i<4;i++){ const q = bs[bProx++%NB]; q.x = x+rnd(-.2,.2); q.y = y+rnd(-.1,.3); q.z = rnd(-.9,-.3); q.vx = rnd(-3.4,3.4); q.vy = rnd(1.5,5); q.v = 1; } }
function desenhaBrilhos(dt){
  if (!brilhos.visible) return; let vivo = false;
  bs.forEach((q,i) => { if (q.v > 0){ vivo = true; q.v -= dt*2.6; q.vy -= 9*dt; q.x += q.vx*dt; q.y += q.vy*dt; } _o.position.set(q.x,q.y,q.z); _o.rotation.set(0,0,q.v*5+i); _o.scale.setScalar(Math.max(.0001,q.v)); _o.updateMatrix(); brilhos.setMatrixAt(i,_o.matrix); });
  brilhos.instanceMatrix.needsUpdate = true; if (!vivo) brilhos.visible = false;
}

// sombra simples do Nico, usada no modo leve
const mancha = new T.Mesh(new T.PlaneGeometry(1.5,1.2).rotateX(-Math.PI/2), curvar(new T.MeshBasicMaterial({ map:texLuz, color:'#000000', transparent:true, opacity:.6, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-4 }))); mancha.visible = false; scene.add(mancha);
await Abertura.etapa(0.82);
/* ---- corredor ---- */
const novaRoupa = () => ({ uTroca:{ value:0 }, uBlusa:{ value:new T.Color() }, uTenis:{ value:new T.Color() }, uCalca:{ value:new T.Color() } }), roupa = novaRoupa();
function fazHeroi(roupa){ const HEROI = comBrilho(new T.MeshLambertMaterial({ vertexColors:true }), '1.,.93,.8', '.34', '2.6');   // contorno claro: destaca o Nico do cenário
// roupas dos códigos: troca só as cores da jaqueta, do boné/tênis e da calça, mantendo as sombras pintadas
  const antes = HEROI.onBeforeCompile, chave = HEROI.customProgramCacheKey();
  HEROI.onBeforeCompile = s => { antes(s); Object.assign(s.uniforms, roupa);
    s.vertexShader = 'uniform float uTroca; uniform vec3 uBlusa; uniform vec3 uTenis; uniform vec3 uCalca;\n' + s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      if (uTroca > .5){ vec3 vc = vColor.rgb; float vm = max(max(vc.r, vc.g), max(vc.b, .0001)); vec3 vn = vc/vm;
        if (vn.r > .99 && vn.b < .09){ if (vn.g > .37) vColor.rgb = uBlusa*vm; else if (vn.g < .2) vColor.rgb = uTenis*vm; }
        else if (vn.b > .99 && vn.r < .2 && vn.g < .26) vColor.rgb = uCalca*min(1.2, vm*2.9); }`); };
  HEROI.customProgramCacheKey = () => chave+'roupa'; return HEROI; }
const HEROI = fazHeroi(roupa);
const heroi = new T.Group(), corpo = new T.Group(); heroi.add(corpo); scene.add(heroi);
const membro = (pai, x, y, z, lista) => { const g = new T.Group(); g.position.set(x,y,z); if (lista) g.add(malha(lista, HEROI, true, BONECO)); pai.add(g); return g; };
const PELE = '#b87345', PELE2 = '#9c5c35', BLUSA = '#ffc62b', BLUSA2 = '#f0a313', CALCA = '#2f479f', CALCA2 = '#22357a', TENIS = '#ff5a3c', VINHO = '#d43c28', BRANCO = '#fff9ec', CABELO = '#2c1a14', TINTA = '#151a33', CIANO = '#5bc4e8';
const bola = (r,cor,x,y,z,sx=1,sy=1,sz=1,n=14) => peca(new T.SphereGeometry(r,n = r < .05 ? 6 : r < .1 ? Math.min(n,10) : Math.min(n,12),Math.ceil(n*.7)).scale(sx,sy,sz), cor, x,y,z);
// peça torneada: pts = [raio, altura], de baixo para cima ou ao contrário; a cor pode mudar por anel
const giro = (pts, cor, sx = 1, sz = 1, n = 14) => casca(pts.map(([r,y]) => Array.from({ length:n+1 }, (_,j) => { const a = j/n*Math.PI*2; return [Math.cos(a)*r*sx, y, Math.sin(a)*r*sz]; })), cor, { ref:[0,(pts[0][1]+pts[pts.length-1][1])/2,0], volta:true });
// peça esticada ao longo de z: cada seção = [z, meia largura, base, topo]
const estica = (secs, cor, e = .75, n = 12) => casca(secs.map(([z,w,b,t]) => Array.from({ length:n+1 }, (_,j) => { const a = j/n*Math.PI, c = Math.cos(a); return [Math.sign(c)*Math.abs(c)**e*w, b+(t-b)*Math.sin(a)**e, z]; })), cor, { ref:[0,-.05,-.05] });

const _c2 = new T.Color();
const pilula = (r,h,cor,x,y,z,rx,ry,rz) => peca(new T.CapsuleGeometry(r,h,2,6,1), cor, x,y,z,rx,ry,rz);
// alça: fita que acompanha o corpo; pts = [y, z] com x fixo
const fita = (x, pts, w, e, cor) => casca(pts.map(([y,z],i) => { const a = pts[Math.max(0,i-1)], b = pts[Math.min(pts.length-1,i+1)], c = Math.hypot(b[0]-a[0], b[1]-a[1]), ny = -(b[1]-a[1])/c*e/2, nz = (b[0]-a[0])/c*e/2; return [[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([p,q]) => [x+p*w/2, y+q*ny, z+q*nz]); }), cor, { volta:true });
// escurece os cantos onde a luz não chega (axilas, embaixo do capuz, do boné e da mochila)
const sombreia = (lista, f) => { for (const g of lista){ const p = g.attributes.position, c = g.attributes.color; for (let i=0;i<p.count;i++){ const k = clamp(f(p.getX(i), p.getY(i), p.getZ(i)), .3, 1.12); c.setXYZ(i, Math.min(1,c.getX(i)*k), Math.min(1,c.getY(i)*k*(.94+.06*k)), Math.min(1,c.getZ(i)*k*(.88+.12*k))); } } return lista; };
const sobe = T.MathUtils.smoothstep, sino = (d, r) => Math.exp(-((d/r)**2));

const TORSO = [[.02,-.045],[.222,-.055],[.238,-.025],[.234,.04],[.252,.066],[.264,.15],[.27,.255],[.271,.3],[.271,.318],[.267,.385],[.265,.402],[.252,.455],[.22,.515],[.17,.565],[.11,.6],[.06,.61]];
const tronco = membro(corpo, 0, .78, 0, sombreia([
  // jaqueta aberta por cima da camiseta branca, com barra canelada e faixa no peito
  giro(TORSO, (k,j) => k > 2 && j > 15 && j < 20 ? BRANCO : k < 3 ? (k === 1 ? TENIS : VINHO) : k === 7 ? TENIS : k === 8 ? BRANCO : k === 9 ? TENIS : BLUSA, 1.08, .84, 24),
  ...[-1,1].map(s => fita(s*.14, TORSO.slice(2,14).map(([r,y]) => [y, -r*.84*.862-.004]), .034, .03, BLUSA2)), ...[-1,1].map(s => fita(s*.121, TORSO.slice(3,13).map(([r,y]) => [y, -r*.84*.89-.004]), .008, .016, TINTA)),
  // estampa da camiseta: sol nascendo no mar
  (() => { const q = new T.Shape(); q.absarc(0,0,.058,0,Math.PI,false); q.closePath(); return peca(new T.ExtrudeGeometry(q,{ depth:.012, bevelEnabled:false, curveSegments:10 }), TENIS, 0,.262,-.236); })(),
  ...[0,1,2].map(i => caixa(.13-i*.03,.014,.012,i%2 ? BLUSA : '#2f9fd0',0,.247-i*.024,-.23)),
  ...[-1,1].map(s => bola(.1,BLUSA,s*.24,.462,0,1.02,.86,1,12)),
  // bolsos
  ...[-1,1].map(s => suave(.016,.1,.03,.006,BLUSA2,s*.205,.135,-.168,0,s*.75,s*-.3)),
  // gola, capuz dobrado nas costas com forro vermelho e cordões
  peca(new T.TorusGeometry(.142,.05,7,16),BLUSA2,0,.598,.012,Math.PI/2-.22), bola(.19,BLUSA,0,.575,.14,1.1,.7,.66,14), bola(.14,VINHO,0,.632,.118,1.05,.45,.6,12),
  ...[-1,1].flatMap(s => [pilula(.0095,.12+.03*(s>0),'#ffffff',s*.078,.47-.015*(s>0),-.222,-.16), cilindro(.0145,.0145,.036,6,TENIS,s*.078,.385-.035*(s>0),-.238,-.05)]),
  // alças que contornam o peito e o ombro
  ...[-1,1].flatMap(s => [fita(s*.168, [[.09,-.165],[.2,-.183],[.32,-.19],[.42,-.186],[.5,-.158],[.572,-.09],[.6,0],[.58,.09],[.5,.17]], .062, .03, VINHO), suave(.076,.045,.026,.01,TINTA,s*.168,.3,-.2), suave(.05,.02,.02,.006,BLUSA,s*.168,.3,-.211)]),
  // quadril e cinto
  giro([[.02,-.165],[.12,-.155],[.198,-.095],[.222,-.02],[.222,.03]], CALCA, 1.06, .86)],
  (x,y,z) => 1.04 - .3*sino(y-.6,.07)*(z < .05) - .24*sino(Math.abs(x)-.29,.05)*sino(y-.3,.13) - .16*sino(y-.035,.035) - .22*sobe(-y,.02,.17) - .25*sobe(z,.17,.24)*sobe(y,.05,.2)*(y < .5)));

// prancha de surfe presa na mochila
const meiaPrancha = y => .128*Math.max(0,Math.sin(Math.PI*(.17+.83*(y+.37)/.74)))**.72;
const fatia = (y0, y1, borda, z, e, cor) => { const n = 12, q = new T.Shape(), P = []; for (let i=0;i<=n;i++){ const y = y0+(y1-y0)*i/n; P.push([Math.max(.004,meiaPrancha(y)-borda), y]); } [...P, ...P.slice().reverse().map(([x,y]) => [-x,y])].forEach(([x,y],i) => q[i ? 'lineTo' : 'moveTo'](x,y)); q.closePath(); return peca(new T.ExtrudeGeometry(q,{ depth:e, bevelEnabled:borda === 0, bevelThickness:.01, bevelSize:.006, bevelSegments:1 }), cor, 0,0,z); };
const prancha = [fatia(-.37,.37,0,0,.016,BRANCO), fatia(-.35,.345,.012,.024,.005,CIANO), fatia(.13,.345,.012,.026,.005,TENIS), fatia(.085,.125,.012,.026,.005,BLUSA), fatia(-.35,-.23,.012,.026,.005,'#2f6fc4'), caixa(.014,.68,.004,BRANCO,0,-.005,.033),
  ...[-1,0,1].map(i => peca(new T.ConeGeometry(.034,.075,4,1).scale(.18,1,1),TINTA,i*.052,-.265+Math.abs(i)*.035,.06,Math.PI/2))].map(g => g.rotateX(-.05).rotateZ(-.3).translate(.005,-.17,.282));
const mochila = membro(tronco, 0, .54, .17, [...sombreia([
  redonda(.42,.46,.22,.095,TENIS,0,-.2,.13), redonda(.436,.17,.24,.08,VINHO,0,-.045,.13), redonda(.34,.2,.1,.045,'#ff7a5c',0,-.315,.24),
  ...[-1,1].flatMap(s => [suave(.042,.42,.02,.008,BLUSA,s*.15,-.19,.248), suave(.056,.045,.03,.01,TINTA,s*.15,-.14,.258), suave(.065,.22,.15,.035,VINHO,s*.218,-.28,.12)]),
  peca(new T.TorusGeometry(.05,.015,6,12,Math.PI),TINTA,0,.035,.1), suave(.37,.024,.02,.008,BRANCO,0,-.415,.236),
  // garrafinha
  cilindro(.044,.044,.19,10,'#7ad8f0',.224,-.12,.13), cilindro(.046,.046,.04,10,BRANCO,.224,-.12,.13), cilindro(.026,.026,.05,8,TINTA,.224,-.005,.13)], (x,y,z) => 1.03 - .3*sobe(-y,.25,.45) - .35*sobe(-z,-.05,.05)),
  // tiras que seguram a prancha
  ...[-.06,-.3].map(y => caixa(.31,.03,.014,TINTA,0,y,.322)), suave(.06,.045,.02,.008,BLUSA,0,-.06,.33), suave(.06,.045,.02,.008,BLUSA,0,-.3,.33)]);
const costas = membro(mochila, 0, 0, 0, prancha);   // sai das costas quando ele usa a prancha
const chaveiro = membro(mochila, -.225, -.2, .235, [cilindro(.007,.007,.09,6,BRANCO,0,-.04,0), peca(estrela.clone().scale(.22,.22,.26),BLUSA,0,-.125,.01)]);

await Abertura.etapa(.85);
/* ---- capa da skin Akira: cetim com dobras de verdade, forro, cordão dourado e o nome bordado; entra no lugar da mochila ---- */
const fazCapa = (() => {
  const NX = 36, NY = 25, NM = 5, L = NX+1, NV = L*(NY+1), W = 1024, Q = 256;
  const tela2 = n => { const c = document.createElement('canvas'); c.width = c.height = n; const t = new T.CanvasTexture(c); t.anisotropy = 8; return [c.getContext('2d', { willReadFrequently:n === Q }), t]; };
  const [x, tex] = tela2(W), [r, rel] = tela2(Q), [b] = tela2(W); tex.colorSpace = T.SRGBColorSpace;
  // escreve o nome ocupando uma caixa fixa, seja qual for a fonte que carregou
  const nome = (x, W, f) => { x.save(); x.font = '400 400px Anton, Impact, sans-serif'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.lineJoin = 'round'; const m = x.measureText('AKIRA'), l = m.width, h = m.actualBoundingBoxAscent; x.translate(W/2, W*.815); x.scale(W*.76/l, W*.4/h); f(x, -l/2); x.restore(); };
  const ouro = (x, a, b, c, d) => { const f = x.createLinearGradient(a,b,c,d); [['0','#fff0b0'],['.28','#ffcf4a'],['.55','#e79a1c'],['.78','#ffd763'],['1','#c97c12']].forEach(([p,q]) => f.addColorStop(+p,q)); return f; };
  const quadro2 = (x, m, e) => { x.beginPath(); x.moveTo(m,0); x.lineTo(m,W-m-e); x.quadraticCurveTo(m,W-m,m+e,W-m); x.lineTo(W-m-e,W-m); x.quadraticCurveTo(W-m,W-m,W-m,W-m-e); x.lineTo(W-m,0); };
  const desenha = () => {
    let f = x.createLinearGradient(0,0,0,W); [[0,'#b30d26'],[.2,'#d3132d'],[.6,'#ea1c37'],[1,'#d0122d']].forEach(([p,q]) => f.addColorStop(p,q)); x.fillStyle = f; x.fillRect(0,0,W,W);
    f = x.createRadialGradient(W/2,W*.6,60,W/2,W*.6,W*.62); f.addColorStop(0,'rgba(255,70,70,.28)'); f.addColorStop(1,'rgba(60,0,16,.3)'); x.fillStyle = f; x.fillRect(0,0,W,W);
    x.globalAlpha = .05; for (let i=0;i<W;i+=4){ x.fillStyle = i%8 ? '#fff' : '#300'; x.fillRect(0,i,W,1.5); x.fillRect(i,0,1.5,W); } x.globalAlpha = 1;   // trama do tecido
    // barra bordada: faixa dourada com losangos e um filete por dentro
    x.lineCap = 'butt'; x.strokeStyle = '#5e0616'; x.lineWidth = 74; quadro2(x,34,70); x.stroke(); x.strokeStyle = ouro(x,0,0,W,W); x.lineWidth = 56; quadro2(x,28,70); x.stroke();
    const losango = (a,b,s,cor) => { x.fillStyle = cor; x.beginPath(); x.moveTo(a,b-s); x.lineTo(a+s*.8,b); x.lineTo(a,b+s); x.lineTo(a-s*.8,b); x.fill(); };
    for (let i=0;i<18;i++){ const p = 34+i*52; for (const a of [30,W-30]){ losango(a,p,17,'#a3122a'); losango(a,p,7,'#fff0b8'); } if (i > 0 && i < 18){ losango(p+36,W-30,17,'#a3122a'); losango(p+36,W-30,7,'#fff0b8'); } }
    x.strokeStyle = ouro(x,0,W,W,0); x.lineWidth = 7; quadro2(x,88,60); x.stroke();
    // estrela bordada acima do nome
    const est = (R, cor) => { x.beginPath(); for (let i=0;i<10;i++){ const a = -Math.PI/2+i*Math.PI/5, q = i%2 ? R*.45 : R; x[i ? 'lineTo' : 'moveTo'](W/2+Math.cos(a)*q, W*.31+Math.sin(a)*q*.86); } x.closePath(); x.fillStyle = cor; x.fill(); }; x.lineJoin = 'round';
    est(82,'#4d0412'); est(64,ouro(x,W*.44,W*.25,W*.56,W*.37)); est(30,'#fff3c4');
    for (const s of [-1,1]){ x.strokeStyle = ouro(x,W*.2,0,W*.8,0); x.lineWidth = 8; x.beginPath(); x.moveTo(W/2+s*105,W*.31); x.lineTo(W/2+s*285,W*.31); x.stroke(); losango(W/2+s*305,W*.31,15,'#ffcf4a'); }
    // nome: sombra, contorno escuro, filete dourado e letras claras com pontos de bordado
    nome(x, W, (x,a) => { x.fillStyle = x.strokeStyle = 'rgba(50,0,12,.5)'; x.lineWidth = 50; x.strokeText('AKIRA',a+8,16); x.strokeStyle = '#2c0510'; x.lineWidth = 58; x.strokeText('AKIRA',a,0); x.strokeStyle = '#ffb81f'; x.lineWidth = 13; x.strokeText('AKIRA',a,0); });
    b.clearRect(0,0,W,W); nome(b, W, (x,a) => { x.fillStyle = '#fff'; x.fillText('AKIRA',a,0); }); b.globalCompositeOperation = 'source-atop'; f = b.createLinearGradient(0,W*.41,0,W*.82); f.addColorStop(0,'#ffffff'); f.addColorStop(.7,'#ffffff'); f.addColorStop(1,'#fff0c4'); b.fillStyle = f; b.fillRect(0,0,W,W);
    b.strokeStyle = 'rgba(170,120,60,.13)'; b.lineWidth = 2; for (let i=-W;i<W;i+=7){ b.beginPath(); b.moveTo(i,W*.85); b.lineTo(i+W*.3,W*.38); b.stroke(); } b.globalCompositeOperation = 'source-over'; x.drawImage(b.canvas,0,0); tex.needsUpdate = true;
    // relevo: bordado alto e ruguinhas do pano
    r.fillStyle = '#000'; r.fillRect(0,0,Q,Q); r.save(); r.scale(Q/W,Q/W); r.strokeStyle = '#777'; r.lineWidth = 60; quadro2(r,28,70); r.stroke(); r.restore();
    nome(r, Q, (x,a) => { [[24,'#555'],[10,'#999']].forEach(([w,c]) => { x.strokeStyle = c; x.lineWidth = w; x.strokeText('AKIRA',a,0); }); x.fillStyle = '#ddd'; x.fillText('AKIRA',a,0); });
    const im = r.getImageData(0,0,Q,Q), d = im.data, H = new Float32Array(Q*Q);
    for (let j=0;j<Q;j++) for (let i=0;i<Q;i++){ const u = i/Q, v = j/Q, w = Math.sin(v*7+Math.sin(u*9)*1.3); H[j*Q+i] = d[(j*Q+i)*4]/255*.9 + Math.sin(u*31+w*2.2+v*3)*.55 + Math.sin(u*17-v*13+w*1.7)*.6*(1-v*.5) + Math.sin(u*58+v*21+w*3)*.16; }
    for (let j=0;j<Q;j++) for (let i=0;i<Q;i++){ const o = j*Q+i, a = (H[j*Q+Math.min(Q-1,i+1)]-H[j*Q+Math.max(0,i-1)])*-1.5, c = (H[Math.min(Q-1,j+1)*Q+i]-H[Math.max(0,j-1)*Q+i])*1.5, n = 127/Math.hypot(a,c,1); d[o*4] = 128+a*n; d[o*4+1] = 128+c*n; d[o*4+2] = 128+n; d[o*4+3] = 255; }
    r.putImageData(im,0,0); rel.needsUpdate = true; };
  desenha(); if (document.fonts && document.fonts.load) document.fonts.load('400 200px Anton', 'AKIRA').then(desenha, () => {});

  // cetim: brilho largo que corre pelas dobras conforme a luz, e some na sombra
  const cetim = (m, cor, chave) => { curvar(m); const antes = m.onBeforeCompile; m.onBeforeCompile = s => { antes(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 vN = normalize(normal), vV = normalize(vViewPosition); float cl = clamp(reflectedLight.directDiffuse.r/max(diffuseColor.r,.05),0.,1.);
      float br = pow(max(dot(vN, normalize(directionalLights[0].direction+vV)),0.),22.)*.42 + pow(max(dot(vN, normalize(directionalLights[1].direction+vV)),0.),30.)*.2 + pow(1.-clamp(dot(vN,vV),0.,1.),3.)*.3;
      outgoingLight += (vec3(${cor})*.75+diffuseColor.rgb*.6)*br*cl; }\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'cetim'+chave; return m; };
  const nova = (n, idx, uv) => { const q = new T.BufferGeometry(); for (const a of ['position','normal','color']) q.setAttribute(a, new T.BufferAttribute(new Float32Array(n*3).fill(1), 3)); if (uv) q.setAttribute('uv', new T.BufferAttribute(uv, 2)); q.setIndex(idx); return q; };
  const uv = new Float32Array(NV*2), ia = [], ib = []; for (let n=0;n<=NY;n++) for (let j=0;j<=NX;j++){ const o = n*L+j; uv[o*2] = j/NX; uv[o*2+1] = 1-n/NY; if (n < NY && j < NX){ ia.push(o,o+L,o+1,o+L,o+L+1,o+1); ib.push(o,o+1,o+L,o+L,o+1,o+L+1); } }
  const volta = []; for (let n=0;n<=NY;n++) volta.push(n*L); for (let j=1;j<=NX;j++) volta.push(NY*L+j); for (let n=NY-1;n>=0;n--) volta.push(n*L+NX);
  const LC = 6, NC = volta.length, ic = []; for (let i=0;i<NC-1;i++) for (let k=0;k<LC;k++){ const a = i*LC+k, c = i*LC+(k+1)%LC; ic.push(a,c,a+LC,c,c+LC,a+LC); }
  const mf = cetim(new T.MeshLambertMaterial({ map:tex, normalMap:rel, vertexColors:true }), '1.,.62,.5', 'fora'), mForro = cetim(new T.MeshLambertMaterial({ color:'#7d0d26', vertexColors:true }), '1.,.5,.55', 'forro'), mCord = cetim(new T.MeshLambertMaterial({ color:'#ffc23a', vertexColors:true }), '1.,.95,.7', 'cordao'); if (mf.normalScale) mf.normalScale.set(.8,.8);
  return A => { const { tronco, heroi, corpo } = A, g = new T.Group(), fora = nova(NV, ia, uv), forro = nova(NV, ib, uv);
  const cordao = nova(NC*LC, ic), poe = (q, m, s) => { const o = new T.Mesh(q, m); o.frustumCulled = false; o.castShadow = s; o.receiveShadow = true; g.add(o); return o; };
  poe(fora, mf, true); poe(forro, mForro, false); poe(cordao, mCord, false);
  // gola de pano enrolado, dois broches de estrela e a corrente no peito
  const VERM = '#c21029', OURO = '#ffc566', gola = [];
  for (const [R,e,y,z,i] of [[.178,.05,.6,.03,-.24],[.2,.04,.565,.035,-.3],[.158,.036,.64,.028,-.2]]) gola.push(peca(new T.TorusGeometry(R,e,8,28).scale(1.1,1.08,1), VERM, 0,y,z, Math.PI/2+i));
  for (const s of [-1,1]) gola.push(peca(new T.CylinderGeometry(.05,.054,.022,16), OURO, s*.165,.52,-.196, Math.PI/2-.35), peca(estrela.clone().scale(.12,.12,.16), VERM, s*.165,.523,-.212, -.35));
  for (let i=1;i<10;i++){ const u = i/10*2-1; gola.push(peca(new T.TorusGeometry(.0135,.0048,5,8), OURO, u*.15,.5-.05*(1-u*u),-.222-.014*(1-u*u), i%2 ? 0 : 1.1, i%2 ? .3 : 0, 0)); }
  g.add(malha(sombreia(gola, (x,y,z) => 1.02-.3*sino(y-.585+z*.25,.02)*(Math.abs(x) < .24 && z > -.16)), HEROI, true, BONECO));

  tronco.add(g); g.visible = false;
  const N = NY-NM, ang = new Float32Array(N+1).fill(.4), lad = new Float32Array(N+1), P = fora.attributes.position.array, NO = fora.attributes.normal.array, CO = fora.attributes.color.array, P2 = forro.attributes.position.array, N2 = forro.attributes.normal.array, C2 = forro.attributes.color.array, PC = cordao.attributes.position.array, NOC = cordao.attributes.normal.array;
  let fecha = 0, vIr = 0;
  g.move = (dt, t) => {
    const J = A.J, fim = J.modo === 'queda' || J.modo === 'fim', menu = J.modo === 'menu', rola = J.rola > 0 && J.modo === 'jogo', vento = fim ? 0 : menu ? .16 : clamp(J.vel/40, .3, 1), inc = tronco.rotation.x + (fim ? 0 : heroi.rotation.x);
    fecha = lerp(fecha, rola ? 1 : 0, 1-Math.exp(-dt*26)); vIr = lerp(vIr, J.noChao ? 0 : clamp(J.vy, -14, 14), 1-Math.exp(-dt*14));
    // cada fileira do pano segue a de cima com um pouco de atraso: é isso que faz a onda descer pela capa
    const base = fim ? .1 : menu ? .3 : .58+vento*.42, alvo = clamp(base - vIr*(vIr > 0 ? .035 : .05), .16, 1.5), freq = 3.4+vento*7.5, onda = fim ? .02 : .05+vento*.1, passo = J.noChao && !fim && !menu ? Math.sin(J.fase*2-.6)*.05 : 0;
    for (let n=0;n<=N;n++){ const h = n/N, k = 1-Math.exp(-dt*(20-h*12)), raj = Math.sin(t*1.7)*.5+Math.sin(t*2.9+1)*.5;
      ang[n] = lerp(ang[n], (n ? lerp(alvo, ang[n-1], .55) : alvo) + passo*(1-h) + raj*.05*vento, k); lad[n] = lerp(lad[n], n ? lad[n-1] : fim ? 0 : -J.inclina*.62, k); }
    const giroY = fim ? 0 : corpo.rotation.y+tronco.rotation.y, sx = -Math.sin(giroY), cz = Math.max(.35, Math.cos(giroY)), ds = 1/N, solta = 1-fecha*.75, amp = (.04+vento*.024)*solta;
    let y = 0, z = 0, dx = 0;
    for (let n=0;n<=NY;n++){
      const m = Math.min(1, n/NM), h = Math.max(0, (n-NM)/N), ms = m*m*(3-2*m), hs = Math.min(1, h*2.2), hz = hs*hs*(3-2*hs), v = n/NY, meia = lerp(lerp(.37,.56,h**.85), .3, fecha*h);
      if (n > NM){ const q = n-NM, a = lerp(ang[q]+inc*.92 + Math.sin(t*freq-h*4.6)*onda*(.25+h), .25-h*2.3, fecha), s = Math.sin(a)*ds; y -= Math.cos(a)*ds; z += s*cz; dx += (s > 0 ? s*sx : 0) + lad[q]*h*ds; }
      for (let j=0;j<=NX;j++){
        const u = j/NX*2-1, th = u*lerp(2.3,1.42,ms), o = (n*L+j)*3;
        // dobras: nascem presas no ombro, abrem na barra e escorregam devagar com o vento
        const f1 = Math.sin(u*9.2+Math.sin(t*.9+u*2)*.5-h*.7), f2 = Math.sin(u*16.5+1.3+t*freq*.16+h*1.1), f = f1*.68+f2*.32, A = amp*(.12*ms+h**.75), ruga = Math.sin(u*5.5-t*freq*.7+h*5)*.02*h*vento*solta, beira = (Math.abs(u)**5)*Math.sin(t*freq*1.25-h*7+(u > 0 ? 0 : 1.6))*.045*h*(.25+vento)*solta;
        const ax = Math.sin(th)*lerp(.215,.375,ms), az = .025+Math.cos(th)*lerp(.225,.305,ms), ay = lerp(.6-.03*u*u-(Math.abs(u)**6)*.06, .485, ms) + Math.sin(ms*Math.PI)*.028;
        const zz = lerp(az, .325-.05*u*u, hz);
        P[o] = lerp(ax, u*meia, hz) + dx + Math.cos(u*9.2)*A*.35; P[o+1] = ay+y-(1-u*u)*.05*h*h; P[o+2] = zz+z+f*A+ruga+beira;
        const oc = 1-(.5-f*.5)*(.16+.44*Math.min(1,h*2.5))*solta, topo = .66+.34*Math.min(1,v*5), c = Math.min(1.12, oc*topo*1.1); CO[o] = c; CO[o+1] = CO[o+2] = c*(.25+.75*c);
        const c2 = (.5+.5*(.5-f*.5))*(.55+.45*h); C2[o] = c2; C2[o+1] = C2[o+2] = c2*.95; } }
    for (let n=0;n<=NY;n++) for (let j=0;j<=NX;j++){ const o = (n*L+j)*3, e = (n*L+Math.max(0,j-1))*3, d = (n*L+Math.min(NX,j+1))*3, c = (Math.max(0,n-1)*L+j)*3, b = (Math.min(NY,n+1)*L+j)*3;
      const ex = P[d]-P[e], ey = P[d+1]-P[e+1], ez = P[d+2]-P[e+2], bx = P[c]-P[b], by = P[c+1]-P[b+1], bz = P[c+2]-P[b+2]; let nx = ey*bz-ez*by, ny = ez*bx-ex*bz, nz = ex*by-ey*bx; const l = 1/(Math.hypot(nx,ny,nz) || 1); nx *= l; ny *= l; nz *= l;
      NO[o] = nx; NO[o+1] = ny; NO[o+2] = nz; N2[o] = -nx; N2[o+1] = -ny; N2[o+2] = -nz; P2[o] = P[o]-nx*.012; P2[o+1] = P[o+1]-ny*.012; P2[o+2] = P[o+2]-nz*.012; }
    // cordão que contorna a barra, trançado
    for (let i=0;i<NC;i++){ const o = volta[i]*3, a = volta[Math.max(0,i-1)]*3, b = volta[Math.min(NC-1,i+1)]*3; let tx = P[b]-P[a], ty = P[b+1]-P[a+1], tz = P[b+2]-P[a+2]; const l = 1/(Math.hypot(tx,ty,tz) || 1), nx = NO[o], ny = NO[o+1], nz = NO[o+2]; tx *= l; ty *= l; tz *= l; const bx = ty*nz-tz*ny, by = tz*nx-tx*nz, bz = tx*ny-ty*nx;
      for (let k=0;k<LC;k++){ const w = k/LC*Math.PI*2, c = Math.cos(w), s = Math.sin(w), q = (i*LC+k)*3; const v0 = nx*c+bx*s, v1 = ny*c+by*s, v2 = nz*c+bz*s; NOC[q] = v0; NOC[q+1] = v1; NOC[q+2] = v2; PC[q] = P[o]-nx*.006+v0*.015; PC[q+1] = P[o+1]-ny*.006+v1*.015; PC[q+2] = P[o+2]-nz*.006+v2*.015; } }
    for (const q of [fora,forro,cordao]) for (const a of ['position','normal','color']) if (q !== cordao || a !== 'color') q.attributes[a].needsUpdate = true;
  };
  return g; }; })();
const capa = fazCapa({ get J(){ return J; }, tronco, heroi, corpo });

/* rosto: as expressões são desenhadas numa folha só e trocadas na hora */
const CARAS = { normal:0, esquerda:1, direita:2, pisca:3, piscadela:4, feliz:5, foco:6, susto:7, triste:8, tonto:9, chora:10, meia:11 };
const texRosto = (() => { const c = document.createElement('canvas'), Q = 320; c.width = Q*4; c.height = Q*3; const x = c.getContext('2d'); x.fillStyle = PELE; x.fillRect(0,0,c.width,c.height); x.lineCap = x.lineJoin = 'round';
  const oval = (a,b,rx,ry,cor,g = 0) => { x.beginPath(); x.ellipse(a,b,rx,ry,g,0,7); x.fillStyle = cor; x.fill(); }, risco = (w,cor,...p) => { x.beginPath(); x.moveTo(p[0],p[1]); x.quadraticCurveTo(p[2],p[3],p[4],p[5]); x.lineWidth = w; x.strokeStyle = cor; x.stroke(); };
  const LINHA = '#24120d', EX = 57, EY = 152, MY = 226;
  const olho = (s, dx = 0, dy = 0, tampa = 0, abre = 1) => { x.save(); x.translate(s*EX, EY); const rx = 33, ry = 45*abre;
    oval(0,3,rx+4,ry+4,'rgba(92,44,22,.35)'); x.beginPath(); x.ellipse(0,0,rx,ry,0,0,7); x.save(); x.clip(); x.fillStyle = '#ffffff'; x.fillRect(-60,-60,120,120);
    const ix = -s*4+dx, iy = 3+dy, r = abre > 1 ? 17 : 23, g = x.createLinearGradient(0,iy-r*1.3,0,iy+r*1.3); g.addColorStop(0,'#3a1a0c'); g.addColorStop(.5,'#7d431b'); g.addColorStop(1,'#e39a45'); oval(ix,iy,r+2.5,r*1.3+2.5,LINHA); oval(ix,iy,r,r*1.3,g); oval(ix,iy-1,r*.56,r*.78,'#120a0d');
    x.fillStyle = 'rgba(70,40,60,.28)'; x.fillRect(-60,-ry-2,120,11); oval(ix+8,iy-12,8,9.5,'#ffffff'); oval(ix-9,iy+13,4,5,'rgba(255,255,255,.85)');
    if (tampa){ x.fillStyle = PELE; x.fillRect(-60,-ry-4,120,ry*2*tampa+4); x.fillStyle = LINHA; x.fillRect(-60,-ry+ry*2*tampa,120,6); } x.restore();
    if (!tampa){ x.beginPath(); x.ellipse(0,0,rx+1,ry+1,0,Math.PI*1.08,Math.PI*1.92); x.lineWidth = 8; x.strokeStyle = LINHA; x.stroke(); risco(6,LINHA,s*(rx-3),-ry*.42,s*(rx+3),-ry*.45,s*(rx+6),-ry*.56); }
    x.beginPath(); x.ellipse(0,0,rx+1,ry+1,0,Math.PI*.25,Math.PI*.75); x.lineWidth = 2.5; x.strokeStyle = 'rgba(70,30,14,.55)'; x.stroke(); x.restore(); };
  const fechado = (s, sobe) => { risco(9,LINHA, s*EX-33,EY+(sobe ? 14 : 2), s*EX,EY+(sobe ? -34 : 34), s*EX+33,EY+(sobe ? 14 : 2)); if (!sobe) risco(6,LINHA,s*(EX+30),EY+5,s*(EX+36),EY+8,s*(EX+42),EY+5); };
  const sobr = (s, dentro, fora, arco = 9) => risco(11,'#2c1a14', s*(EX-27),EY-64+dentro, s*EX,EY-66-arco+(dentro+fora)/2, s*(EX+31),EY-60+fora);
  const boca = (w, h, y = MY) => { x.save(); x.beginPath(); x.moveTo(-w,y); x.quadraticCurveTo(0,y+13,w,y); x.bezierCurveTo(w*.9,y+h*1.25,-w*.9,y+h*1.25,-w,y); x.closePath(); x.fillStyle = '#5a1719'; x.fill(); x.clip(); oval(0,y+h*.98,w*.55,h*.42,'#ff7f7a'); x.beginPath(); x.moveTo(-w,y-4); x.quadraticCurveTo(0,y+9,w,y-4); x.lineTo(w*.86,y+h*.26); x.quadraticCurveTo(0,y+h*.26+15,-w*.86,y+h*.26); x.closePath(); x.fillStyle = '#ffffff'; x.fill(); x.restore(); risco(5.5,'#3d1512',-w-2,y,0,y+13,w+2,y); for (const s of [-1,1]) risco(4.5,'#7d4422',s*(w+1),y-6,s*(w+8),y-1,s*(w+5),y+7); };
  const D = [
    () => { for (const s of [-1,1]){ olho(s); sobr(s,2,2); } boca(38,40); }, () => { for (const s of [-1,1]){ olho(s,-9,1); sobr(s,1,3); } boca(34,34); }, () => { for (const s of [-1,1]){ olho(s,9,1); sobr(s,1,3); } boca(34,34); },
    () => { for (const s of [-1,1]){ fechado(s); sobr(s,6,6); } boca(38,40); }, () => { olho(-1); sobr(-1,-4,-4); fechado(1,true); sobr(1,8,4); boca(44,46); }, () => { for (const s of [-1,1]){ fechado(s,true); sobr(s,-5,-1); } boca(46,52); },
    () => { for (const s of [-1,1]){ olho(s,0,2); x.save(); x.beginPath(); x.ellipse(s*EX,EY,37,49,0,0,7); x.clip(); x.fillStyle = PELE; x.beginPath(); x.moveTo(s*(EX-50),EY-60); x.lineTo(s*(EX+50),EY-60); x.lineTo(s*(EX+50),EY-38); x.lineTo(s*(EX-50),EY-20); x.fill(); x.restore(); risco(8,LINHA,s*(EX-31),EY-22,s*EX,EY-29,s*(EX+35),EY-34); sobr(s,13,-2,3); }
      risco(8,'#3d1512',-30,MY+8,4,MY+28,38,MY-2); risco(5,'#7d4422',34,MY-9,43,MY-3,42,MY+5); risco(4,'rgba(90,40,20,.5)',-12,MY+33,2,MY+37,14,MY+32); },
    () => { for (const s of [-1,1]){ olho(s,0,0,0,1.1); sobr(s,-12,-10,13); } oval(0,MY+20,21,27,'#3d1512'); oval(0,MY+22,16,22,'#5a1719'); oval(0,MY+36,11,9,'#ff7f7a'); },
    () => { for (const s of [-1,1]){ olho(s,0,7); sobr(s,-12,13,0); x.fillStyle = 'rgba(150,215,255,.9)'; oval(s*(EX+7),EY+39,17,7,'rgba(160,220,255,.9)'); } risco(8,'#3d1512',-30,MY+32,0,MY-4,30,MY+32); risco(5,'#7d4422',-14,MY+40,0,MY+34,14,MY+40); },
    () => { for (const s of [-1,1]){ oval(s*EX,EY,37,45,LINHA); oval(s*EX,EY,32,40,'#ffffff'); x.beginPath(); for (let a=0;a<17;a+=.25){ const r = 2+a*1.65; x.lineTo(s*EX+Math.cos(a)*r*s,EY+Math.sin(a)*r*1.15); } x.lineWidth = 5.5; x.strokeStyle = LINHA; x.stroke(); sobr(s,s*7-3,-s*7-3); } x.beginPath(); for (let i=0;i<=30;i++) x.lineTo(-36+i*2.4,MY+16+Math.sin(i*.63)*7); x.lineWidth = 8; x.strokeStyle = '#3d1512'; x.stroke(); x.beginPath(); x.roundRect(6,MY+16,24,27,[2,2,12,12]); x.fillStyle = '#ff7f7a'; x.fill(); x.lineWidth = 4; x.stroke(); },
    () => { for (const s of [-1,1]){ fechado(s); sobr(s,-10,14,0); oval(s*(EX+6),EY+48,8,13,'#8fd8ff'); oval(s*(EX+4),EY+44,3,5,'#ffffff'); } risco(8,'#3d1512',-28,MY+30,0,MY-2,28,MY+30); },
    () => { for (const s of [-1,1]){ olho(s,0,2,.42); sobr(s,5,5); } boca(36,36); } ];
  D.forEach((f,i) => { x.save(); x.beginPath(); x.rect((i%4)*Q,Math.floor(i/4)*Q,Q,Q); x.clip(); x.translate((i%4+.5)*Q, Math.floor(i/4)*Q);
    for (const s of [-1,1]){ const a = s*96, g = x.createRadialGradient(a,205,2,a,205,34); g.addColorStop(0,'rgba(236,92,70,.62)'); g.addColorStop(1,'rgba(236,92,70,0)'); x.fillStyle = g; x.fillRect(a-36,168,72,74); } f(); x.restore(); });
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.repeat.set(.25,1/3); t.offset.set(0,2/3); return t; })();
let caraAtual = 0; const cara = nome => { const i = CARAS[nome]; if (i !== caraAtual){ caraAtual = i; texRosto.offset.set((i%4)/4, (2-Math.floor(i/4))/3); } };
const ROSTO = comBrilho(new T.MeshLambertMaterial({ map:texRosto, vertexColors:true }), '1.,.85,.7', '.3', '2.8');
const geoRosto = (() => { const g = new T.SphereGeometry(.3,30,20), q = g.attributes.position, u = g.attributes.uv, n = q.count, c = new Float32Array(n*3); // queixo mais fino, bochechas cheias
  for (let i=0;i<n;i++){ let x = q.getX(i), y = q.getY(i), z = q.getZ(i); const b = clamp(-y/.3,0,1), f = clamp(-z/.3,0,1); x *= 1.03-.24*b*b; z *= z > 0 ? .88 : .97; y *= y < 0 ? 1.06 : .98; z -= .028*b*f; x *= 1+.06*sino(y+.1,.08); z -= f*.012*(sino(Math.abs(x)-.2,.07)*sino(y+.11,.07) + sino(Math.abs(x)-.115,.06)*sino(y+.005,.08));
    q.setXYZ(i,x,y,z); u.setXY(i, z > .01 ? (x < 0 ? .995 : .005) : clamp(.5-x*1.515,.005,.995), clamp((y+.35)/.66,.01,.99)); const k = 1.02-.32*sobe(y,.1,.17)*f-.3*sobe(-y,.2,.32)-.2*sobe(Math.abs(x),.24,.31); c.set([k,k*(.95+.05*k),k*(.9+.1*k)].map(q => Math.min(1,q)),i*3); }
  g.setAttribute('color', new T.BufferAttribute(c,3)); g.computeVertexNormals(); return g; })();
// aba do boné: curva dos lados e levemente para baixo
const aba = (off, cor) => casca([0,.25,.5,.75,.92,1].map(t => Array.from({ length:13 }, (_,j) => { const a = Math.PI*(.1+.8*j/12), b = (Math.sin(a)-.309)/.691, r = .315+t*.235*Math.max(0,b)**.55; return [Math.cos(a)*r*.98, .385+off-.045*Math.cos(a)**2*(1+t)-.04*t*t, -Math.sin(a)*r*1.02]; })), cor, { ref:[0,off > 0 ? -2 : 3,-.3] });
const bone = [
  peca(new T.SphereGeometry(.338,22,8,0,Math.PI*2,0,Math.PI/2).scale(1,.93,1.02),TENIS,0,.365,.01), ...[0,1,2].map(i => peca(new T.TorusGeometry(.336,.006,4,14,Math.PI).scale(1,.94,1.02),VINHO,0,.367,.01,0,i*Math.PI/3+Math.PI/6)), cilindro(.343,.343,.05,22,VINHO,0,.372,.01).scale(1,1,1.01), aba(.012,TENIS), aba(-.012,VINHO), bola(.034,BRANCO,0,.68,.01,1,.7,1,8),
  // painel branco na frente com o N
  bola(.122,BRANCO,0,.522,-.262,1.05,.92,.36,14), caixa(.027,.12,.03,VINHO,-.04,.522,-.306), caixa(.027,.12,.03,VINHO,.04,.522,-.306), caixa(.027,.132,.03,VINHO,0,.522,-.307,0,0,-.57),
  // fecho atrás
  bola(.1,CABELO,0,.41,.285,1.1,.75,.62,10), peca(new T.TorusGeometry(.105,.018,6,14,Math.PI),VINHO,0,.39,.335,-.2), suave(.23,.045,.03,.014,BLUSA,0,.38,.352), suave(.05,.055,.02,.008,TINTA,0,.38,.366)
].map(g => g.translate(0,-.365,0).rotateX(.13).translate(0,.392,.012));
const cabeca = membro(tronco, 0, .69, 0, [
  giro([[.1,-.1],[.09,-.03],[.094,.06]], '#8a4e2c', 1, 1, 12),
  ...[-1,1].flatMap(s => [bola(.07,PELE,s*.297,.235,.015,.5,1,.8,10), bola(.043,PELE2,s*.321,.235,.0,.4,.95,.75,8)]),
  bola(.04,'#c07a4b',0,.18,-.312,1.2,.8,.72,10), ...[-1,1].map(s => bola(.02,PELE,s*.036,.172,-.302,1.1,.9,.9,8)),
  // cachos nas têmporas e um solto na testa
  ...[-1,1].flatMap(s => [[.275,.345,-.09,.058],[.3,.3,-.045,.056],[.302,.352,-.01,.066]].map(([x,y,z,r]) => bola(r,'#3a2219',s*x,y,z,1,1,1,10))), bola(.036,'#3a2219',.06,.408,-.262,1.2,.8,.7,8), bola(.03,'#46291c',.108,.4,-.25,1.1,.8,.7,8),
]);
const boneG = membro(cabeca, 0, 0, 0, bone);
{ const r = new T.Mesh(geoRosto, ROSTO); r.position.y = .27; r.castShadow = r.receiveShadow = true; cabeca.add(r); }
// cabelo cacheado: uma massa só, com os cachos em relevo e as pontas mais claras
const geoCabelo = (() => { const N = 74, pt = Array.from({ length:N }, (_,i) => { const y = 1-2*(i+.5)/N, r = Math.sqrt(1-y*y), a = i*2.39996+Math.sin(i*7.1)*.16; return [Math.cos(a)*r, y+Math.sin(i*3.3)*.04, Math.sin(a)*r]; });
  const L = 27, C = 47, esc = new T.Color('#1a0d0a'), cl = new T.Color('#5a3322'), P = [], G = [];
  for (let k=0;k<=L;k++){ const el = 1.0-k/L*2.28, l = []; P.push([]); for (let j=0;j<=C;j++){ const az = -.34+(Math.PI+.68)*j/C, d = [Math.cos(az)*Math.cos(el), Math.sin(el), Math.sin(az)*Math.cos(el)]; let m = 9; for (const q of pt){ const e = (d[0]-q[0])**2+(d[1]-q[1])**2+(d[2]-q[2])**2; if (e < m) m = e; }
      const h = Math.sqrt(Math.max(0, 1-m/.066)), borda = Math.min(1, j/2, (C-j)/2, (L-k)/1.5), r = (.29+.052*h)*(.88+.12*borda)*(1-.1*sobe(-d[1],.45,1)); l.push(h*(.55+.45*borda)); P[k].push([d[0]*r*1.02, d[1]*r*1.02, d[2]*r]); } G.push(l); }
  const g = casca(P, '#ffffff'), c = g.attributes.color; let i = 0; for (let k=0;k<L;k++) for (let j=0;j<C;j++) for (const [m,n] of [[k,j],[k,j+1],[k+1,j],[k+1,j+1]]){ _c2.copy(esc).lerp(cl, clamp(G[m][n]*1.25-.2,0,1)); c.setXYZ(i++, _c2.r, _c2.g, _c2.b); }
  return g; })();
const cabelo = membro(cabeca, 0, .27, .02, [geoCabelo]);
// estrelinhas girando quando ele bate de cabeça
const zonzo = membro(cabeca, 0, .3, -.52, [0,1,2,3].map(i => peca(estrela.clone().scale(.4,.4,.5), i%2 ? BRANCO : BLUSA, Math.cos(i*Math.PI/2)*.43, Math.sin(i*Math.PI/2)*.43, 0))); zonzo.visible = false;

const bracos = [-1,1].map(s => { const a = membro(tronco, s*.288, .485, 0, sombreia([giro([[.001,.097],[.035,.092],[.072,.075],[.102,.028],[.104,-.04],[.099,-.1],[.1,-.112],[.098,-.13],[.099,-.142],[.092,-.21],[.088,-.29]], k => k === 6 ? TENIS : k === 7 ? BRANCO : k === 8 ? TENIS : BLUSA)], (x,y) => 1.05-.2*sobe(-x*s,.03,.1)-.12*sobe(-y,.18,.3)));
  a.b = membro(a, 0, -.275, 0, [...sombreia([bola(.09,BLUSA,0,0,0), giro([[.09,0],[.098,-.055],[.094,-.125],[.076,-.158],[.083,-.166],[.083,-.182],[.083,-.196],[.068,-.21],[.045,-.21]], k => k > 2 ? (k === 5 ? BRANCO : VINHO) : BLUSA)], (x,y) => 1.05-.22*sino(y+.158,.03)), cilindro(.045,.047,.06,10,PELE,0,-.225,0),
    // punho fechado
    bola(.076,PELE,0,-.3,0,.8,1,1.02,12), ...[0,1,2,3].map(i => pilula(.0235,.035,PELE,-s*.032,-.34+Math.abs(i-1.5)*.008,-.047+i*.033,0,0,s*.9)), pilula(.0245,.05,PELE,-s*.045,-.29,-.064,.5,0,s*.5),
    ...(s < 0 ? [cilindro(.057,.057,.036,12,TINTA,0,-.232,0), suave(.03,.055,.062,.012,CIANO,s*.056,-.232,0)] : [cilindro(.055,.055,.02,12,TENIS,0,-.236,0), cilindro(.055,.055,.014,12,CIANO,0,-.218,0)])]); return a; });
const pernas = [-1,1].map(s => { const a = membro(corpo, s*.12, .8, 0, sombreia([giro([[.05,.06],[.1,.045],[.12,-.02],[.121,-.11],[.112,-.22],[.106,-.36]], CALCA), caixa(.016,.32,.052,BRANCO,s*.112,-.17,0,0,0,-s*.05), caixa(.02,.32,.018,TENIS,s*.114,-.17,0,0,0,-s*.05),
    // bolso lateral
    suave(.03,.1,.105,.012,CALCA2,s*.104,-.235,.035,0,0,-s*.05)], (x,y) => 1.06-.34*sobe(-x*s,.03,.12)-.24*sobe(y,-.06,.06)));
  a.b = membro(a, 0, -.36, 0, [...sombreia([bola(.107,CALCA,0,0,0), giro([[.107,0],[.112,-.055],[.106,-.12],[.095,-.165],[.072,-.198],[.08,-.207],[.08,-.222],[.08,-.24],[.062,-.25],[.04,-.25]], k => k > 3 ? (k === 6 ? BRANCO : CALCA2) : CALCA), caixa(.016,.15,.045,BRANCO,s*.1,-.075,0,0,0,s*.03)], (x,y) => 1.06-.2*sino(y+.195,.03)-.16*sobe(-x*s,.04,.11)), cilindro(.055,.058,.09,10,BRANCO,0,-.275,0), cilindro(.0575,.0575,.018,10,TENIS,0,-.265,0)]);
  a.p = membro(a.b, 0, -.3, 0, [
    // tênis: cano, corpo, biqueira, sola grossa com desenho, cadarço e puxador
    estica([[.15,.02,-.1,-.06],[.14,.07,-.1,.0],[.1,.088,-.1,.048],[.02,.094,-.1,.054],[-.05,.098,-.1,.018],[-.13,.106,-.1,-.025],[-.2,.104,-.1,-.045],[-.255,.08,-.1,-.065],[-.285,.02,-.1,-.09]], k => k > 5 ? BRANCO : TENIS),
    ...(() => { const pe = (e,cor,y,g=0) => { const q = new T.Shape(); q.moveTo(0,.165+g); q.bezierCurveTo(.1+g,.165+g,.1+g,.06,.098+g,0); q.bezierCurveTo(.1+g,-.1,.135+g,-.31-g,0,-.31-g); q.bezierCurveTo(-.135-g,-.31-g,-.1-g,-.1,-.098-g,0); q.bezierCurveTo(-.1-g,.06,-.1-g,.165+g,0,.165+g); return peca(new T.ExtrudeGeometry(q,{ depth:e, bevelEnabled:true, bevelThickness:.008, bevelSize:.008, bevelSegments:1, curveSegments:6 }),cor,0,y,0,Math.PI/2); }; return [pe(.038,BRANCO,-.082,.008), pe(.012,'#2aa3cf',-.124,.002)]; })(),
    ...[-.225,-.165,-.105,.035,.095].map((z,i) => caixa(.15-(i === 0)*.03-(i === 4)*.01,.012,.026,BRANCO,0,-.146,z)),
    ...[0,1,2].map(i => suave(.105,.018,.026,.008,BRANCO,0,.036-i*.023,-.045-i*.042,-.45)), suave(.05,.09,.022,.01,BLUSA,0,.01,.15,-.12), ...[-1,1].flatMap(q => [caixa(.012,.026,.13,BRANCO,q*.099,-.03,-.03,.42), caixa(.012,.024,.1,CIANO,q*.1,-.05,.015,.42)]) ]); return a; });

/* ---- trajes de Natal: Papai Noel e Elfo. Cada malha diz em quais trajes aparece; 'normal' é o Nico de sempre ---- */
const vesteTraje = (raiz, t) => raiz.traverse(o => {
  const q = o.userData.traje, bloco = t === 'pixel' || t === 'neymar' || t === 'gabimaru' || t === 'esquelet' || t === 'ninja';
  if (q) o.visible = q.split(' ').includes(t || 'normal');
  // Skins em blocos substituem toda a malha arredondada, inclusive rosto e cabelo.
  // Nos outros trajes, a visibilidade original é restaurada sem esconder a prancha.
  if (o.userData.pixelNormal) o.visible = bloco ? false : q ? q.split(' ').includes(t || 'normal') : true;
});
{ const FESTA = comBrilho(new T.MeshLambertMaterial({ vertexColors:true }), '1.,.93,.8', '.34', '2.6'), marca = (g, t) => g.children[0].userData.traje = t;
  const poe2 = (pai, t, l) => { const m = malha(l, FESTA, true, BONECO); m.userData.traje = t; m.visible = false; pai.add(m); };
  marca(tronco,'normal'); marca(boneG,'normal'); bracos.forEach(a => marca(a,'normal elfo')); pernas.forEach(a => { marca(a,'normal'); marca(a.b,'normal'); marca(a.p,'normal'); });
  const RUBRO = '#d5202f', LA = '#fffaf2', PRETO2 = '#25222e', OURO2 = '#ffc93a', FOLHA = '#23994a', FOLHA2 = '#15703a', RED = '#e02a36', COURO = '#6e4224', SACO = '#b9834a', SACO2 = '#94632f', BARBA = '#fbfaf6';
  const la = (r, y, n, t, ox = 0, oz = 0, sx = 1, sz = 1) => Array.from({ length:n }, (_,i) => { const a = i/n*Math.PI*2; return bola(t*(i%2 ? 1 : .9), LA, ox+Math.cos(a)*r*sx, y+(i%3-1)*t*.08, oz+Math.sin(a)*r*sz, 1.15, 1, 1.15, 7); });
  // gorro mole: anéis que seguem um caminho curvo; pts = [x, y, z, raio]
  const gorro = (pts, cor) => casca(pts.map(([x,y,z,r],i) => { const a = pts[Math.max(0,i-1)], b = pts[Math.min(pts.length-1,i+1)]; let t = [b[0]-a[0],b[1]-a[1],b[2]-a[2]]; const l = Math.hypot(...t); t = t.map(q => q/l); let u = [1-t[0]*t[0],-t[0]*t[1],-t[0]*t[2]]; const m = Math.hypot(...u); u = u.map(q => q/m); const w = [t[1]*u[2]-t[2]*u[1], t[2]*u[0]-t[0]*u[2], t[0]*u[1]-t[1]*u[0]]; return Array.from({ length:19 }, (_,j) => { const q = j/18*Math.PI*2, c = Math.cos(q)*r, s = Math.sin(q)*r; return [x+u[0]*c+w[0]*s, y+u[1]*c+w[1]*s, z+u[2]*c+w[2]*s]; }); }), cor, { ref:[0,.5,.02], volta:true });
  const torso = (cor, meio, barra, calca, cinto, alca) => sombreia([giro(TORSO, (k,j) => k < 3 ? barra : j > 16 && j < 19 ? meio : cor, 1.08, .84, 24), giro([[.25,.085],[.279,.092],[.281,.165],[.25,.172]], cinto, 1.08, .86, 20), suave(.13,.105,.03,.012,OURO2,0,.128,-.243), suave(.075,.055,.02,.006,cinto,0,.128,-.256),
    giro([[.02,-.165],[.12,-.155],[.198,-.095],[.222,-.02],[.222,.03]], calca, 1.06, .86), ...[-1,1].map(s => bola(.1,cor,s*.24,.462,0,1.02,.86,1,12)), ...[-1,1].map(s => fita(s*.168, [[.19,-.2],[.32,-.2],[.42,-.192],[.5,-.166],[.572,-.095],[.6,0],[.58,.09],[.5,.17]], .05, .03, alca))], (x,y,z) => 1.04 - .26*sino(y-.6,.07)*(z < .05) - .2*sino(Math.abs(x)-.29,.05)*sino(y-.3,.13) - .16*sino(y-.07,.03) - .16*sobe(-y,.05,.17));

  /* Papai Noel */
  poe2(tronco, 'noel', [...torso(RUBRO, RUBRO, RUBRO, RUBRO, PRETO2, COURO), ...la(.245,-.035,16,.052,0,0,1.08,.88), ...[0,1,2,3,4].map(i => bola(.043,LA,0,.235+i*.07,-.222+Math.max(0,i-2)*.022,1.15,.95,.7,8)), ...la(.165,.6,12,.062,0,.01),
    // saco de presentes
    bola(.33,SACO,0,.27,.44,1,1.08,.8,14), bola(.27,SACO2,0,.03,.42,1.06,.55,.85,12), giro([[.21,.52],[.12,.585],[.115,.61],[.19,.68],[.205,.7]], SACO, 1, 1, 12).translate(0,0,.4), peca(new T.TorusGeometry(.122,.027,6,14),OURO2,0,.597,.4,Math.PI/2), peca(estrela.clone().scale(.62,.62,.5),OURO2,0,.27,.7),
    ...[[-.075,.72,.37,.17,'#2f9b57',LA,.3],[.09,.71,.45,.15,'#3f8fe0',OURO2,-.4]].flatMap(([x,y,z,t,c,f,a]) => [redonda(t,t,t,.015,c,x,y,z,0,a), caixa(t*1.04,t*1.02,t*.22,f,x,y,z,0,a), caixa(t*.22,t*1.02,t*1.04,f,x,y,z,0,a)]), ...[-1,1].map(s => bola(.036,LA,-.075+s*.035,.825,.37,1.1,.7,.7,8))]);
  bracos.forEach((a,i) => { const s = i ? 1 : -1; poe2(a, 'noel', sombreia([giro([[.001,.097],[.035,.092],[.072,.075],[.102,.028],[.104,-.04],[.099,-.12],[.092,-.21],[.088,-.29]], RUBRO)], (x,y) => 1.05-.2*sobe(-x*s,.03,.1)-.12*sobe(-y,.18,.3)));
    poe2(a.b, 'noel', [...la(.078,-.185,9,.044), bola(.093,PRETO2,0,-.312,0,.86,1.02,1.08,12), bola(.04,PRETO2,-s*.05,-.285,-.066,1,1.4,1,8)]); });
  pernas.forEach((a,i) => { const s = i ? 1 : -1; poe2(a, 'noel', sombreia([giro([[.05,.06],[.1,.045],[.12,-.02],[.121,-.11],[.112,-.22],[.106,-.36]], RUBRO)], (x,y) => 1.06-.34*sobe(-x*s,.03,.12)-.24*sobe(y,-.06,.06)));
    poe2(a.b, 'noel', [bola(.107,RUBRO,0,0,0), giro([[.107,0],[.112,-.055],[.106,-.12],[.1,-.16]], RUBRO), giro([[.1,-.13],[.124,-.15],[.12,-.24],[.106,-.31],[.1,-.33]], PRETO2), ...la(.108,-.135,11,.045)]);
    poe2(a.p, 'noel', [estica([[.155,.03,-.1,-.02],[.145,.085,-.1,.05],[.1,.1,-.1,.075],[.02,.104,-.1,.07],[-.06,.108,-.1,.03],[-.14,.116,-.1,-.005],[-.22,.112,-.1,-.025],[-.275,.085,-.1,-.05],[-.3,.02,-.1,-.085]], PRETO2), estica([[.165,.04,-.15,-.09],[.15,.1,-.15,-.09],[0,.11,-.15,-.09],[-.2,.122,-.15,-.09],[-.29,.09,-.15,-.09],[-.312,.04,-.15,-.09],[-.322,.001,-.13,-.11]], '#4a4456')]); });
  poe2(cabeca, 'noel', [gorro([[0,.37,.005,.345],[0,.46,.008,.348],[0,.55,.015,.325],[.005,.64,.035,.28],[.015,.72,.075,.225],[.035,.775,.14,.17],[.065,.785,.22,.125],[.095,.745,.295,.09],[.115,.68,.345,.06]], RUBRO), ...la(.336,.4,19,.066,0,.012,1,1.01), bola(.092,LA,.122,.615,.365,1,1,1,10), bola(.05,LA,.17,.64,.4,1,1,1,8), bola(.05,LA,.08,.58,.41,1,1,1,8),
    // barba: cachos que contornam o queixo; o bigode fica logo acima da boca
    ...Array.from({ length:13 }, (_,i) => { const a = (i/12*2-1)*1.42, p = Math.abs(a)/1.42; return bola(.082-.014*p, BARBA, Math.sin(a)*.29, lerp(-.075,.19,p**1.7), -Math.cos(a)*.27-.012, 1, 1.2, .8, 9); }), ...Array.from({ length:7 }, (_,i) => { const a = (i/6*2-1)*.72, p = Math.abs(a)/.72; return bola(.082-.012*p, BARBA, Math.sin(a)*.27, -.155+.075*p*p, -Math.cos(a)*.27-.02, 1, 1.15, .75, 9); }), ...[-1,0,1].map(i => bola(.066, BARBA, i*.075, -.225+Math.abs(i)*.03, -.262, 1, 1.25, .75, 9)),
    ...[-1,1].flatMap(s => [bola(.047,BARBA,s*.04,.142,-.312,1.25,.62,.6,9).rotateZ(s*-.0), bola(.036,BARBA,s*.092,.135,-.292,1.3,.62,.6,8)])]);

  /* Elfo */
  poe2(tronco, 'elfo', [...torso(FOLHA, FOLHA2, FOLHA, RED, COURO, COURO), ...Array.from({ length:12 }, (_,i) => { const a = (i+.5)/12*Math.PI*2, q = new T.ConeGeometry(.078,.17,4).rotateY(Math.PI/4).scale(1,1,.35).rotateX(Math.PI+.22).rotateY(Math.PI/2-a); return peca(q, i%2 ? RED : FOLHA, Math.cos(a)*.268, -.1, Math.sin(a)*.22); }),
    ...Array.from({ length:10 }, (_,i) => { const a = (i+.5)/10*Math.PI*2; return peca(new T.ConeGeometry(.085,.2,4).rotateY(Math.PI/4).scale(1,1,.3).rotateX(Math.PI-.75).rotateY(Math.PI/2-a), i%2 ? RED : LA, Math.cos(a)*.205, .555, Math.sin(a)*.17); }), ...Array.from({ length:10 }, (_,i) => { const a = (i+.5)/10*Math.PI*2; return bola(.021,OURO2,Math.cos(a)*.282,.478,Math.sin(a)*.24,1,1,1,8); }), peca(new T.TorusGeometry(.13,.042,6,16),RED,0,.612,.01,Math.PI/2-.15),
    ...[.27,.36].map(y => bola(.027,OURO2,0,y,-.232,1,1,.7,8)),
    // presente nas costas
    redonda(.46,.44,.27,.03,RED,0,.28,.345), redonda(.49,.1,.3,.025,'#c01f2b',0,.5,.345), caixa(.09,.45,.285,OURO2,0,.28,.345), caixa(.465,.08,.285,OURO2,0,.27,.345), caixa(.1,.11,.312,OURO2,0,.5,.345), ...[-1,1].map(s => bola(.095,OURO2,s*.09,.605,.345,1.1,.62,.6,10)), bola(.045,OURO2,0,.59,.345,1,1,1,8)]);
  const listra = (pts, n, c0) => { const y0 = pts[0][1], y1 = pts[pts.length-1][1], raio = y => { for (let i=1;i<pts.length;i++) if (y >= pts[i][1]-1e-9){ const [a,b] = [pts[i-1],pts[i]]; return lerp(a[0], b[0], (a[1]-y)/(a[1]-b[1])); } return pts[pts.length-1][0]; }; return giro(Array.from({ length:n*2+1 }, (_,k) => { const y = lerp(y0,y1,k/(n*2)); return [raio(y), y]; }), k => (Math.floor(k/2)+c0)%2 ? LA : RED); };
  pernas.forEach((a,i) => { const s = i ? 1 : -1; poe2(a, 'elfo', sombreia([listra([[.05,.06],[.1,.045],[.12,-.02],[.121,-.11],[.112,-.22],[.106,-.36]], 6, 0)], (x,y) => 1.05-.24*sobe(-x*s,.03,.12)-.2*sobe(y,-.06,.06)));
    poe2(a.b, 'elfo', [...sombreia([bola(.106,RED,0,0,0), listra([[.107,0],[.112,-.055],[.106,-.12],[.092,-.18],[.08,-.25],[.076,-.32]], 5, 0)], (x) => 1.05-.16*sobe(-x*s,.04,.11)), ...Array.from({ length:8 }, (_,k) => { const q = k/8*Math.PI*2; return peca(new T.ConeGeometry(.05,.11,4).rotateY(Math.PI/4).scale(1,1,.4).rotateX(-.35).rotateY(Math.PI/2-q), FOLHA, Math.cos(q)*.108, -.225, Math.sin(q)*.108); })]);
    poe2(a.p, 'elfo', [estica([[.155,.02,-.1,-.04],[.145,.075,-.1,.03],[.1,.092,-.1,.066],[.02,.096,-.1,.062],[-.05,.1,-.1,.02],[-.13,.104,-.1,-.02],[-.2,.092,-.1,-.036],[-.26,.062,-.1,-.045],[-.3,.035,-.095,-.05]], FOLHA), estica([[.165,.03,-.145,-.09],[.15,.09,-.145,-.09],[0,.1,-.145,-.09],[-.18,.106,-.145,-.09],[-.27,.06,-.145,-.09],[-.3,.03,-.14,-.09],[-.308,.001,-.12,-.11]], COURO), giro([[.075,.045],[.1,.05],[.104,.075],[.075,.085]], RED).translate(0,0,.06),
      ...[[-.3,-.068,.044],[-.335,-.052,.04],[-.362,-.024,.036],[-.374,.01,.034],[-.366,.044,.031],[-.342,.066,.029]].map(([z,y,q]) => bola(q,FOLHA,0,y,z,1,1,1,8)), bola(.038,OURO2,0,.066,-.302,1,1,1,10)]); });
  poe2(cabeca, 'elfo', [gorro([[0,.385,.005,.345],[0,.45,.008,.346],[0,.53,.012,.318],[0,.62,.025,.262],[.004,.71,.05,.2],[.01,.79,.09,.142],[.018,.85,.145,.095],[.028,.875,.21,.058],[.036,.86,.27,.03]], FOLHA), giro([[.33,.352],[.357,.362],[.36,.435],[.335,.448]], RED, 1, 1.01, 20).translate(0,0,.008), ...Array.from({ length:12 }, (_,i) => { const a = (i+.5)/12*Math.PI*2; return peca(new T.ConeGeometry(.085,.13,4).rotateY(Math.PI/4).scale(1,1,.25).rotateX(-.25).rotateY(Math.PI/2-a), RED, Math.cos(a)*.342, .49, Math.sin(a)*.345+.008); }), bola(.05,OURO2,.042,.825,.305,1,1,1,10),
    // orelhas pontudas
    ...[-1,1].flatMap(s => [peca(new T.ConeGeometry(.062,.24,8).scale(1,1,.5).rotateZ(-s*1.12), PELE, s*.385, .3, .02), peca(new T.ConeGeometry(.034,.17,6).scale(1,1,.4).rotateZ(-s*1.12), PELE2, s*.375, .292, -.008)])]);
}

/* ---- Sasuke: texturas da referência aplicadas a um personagem em blocos ---- */
// O atlas é gerado a partir das vistas FRENTE, LADO e COSTAS da imagem enviada.
// Os brancos do rosto, da cinta e dos emblemas foram preservados; só o fundo foi removido.
heroi.traverse(o => { if (o.isMesh) o.userData.pixelNormal = true; });
const pixelReferencia = new Image();
await new Promise((ok, erro) => { pixelReferencia.onload = ok; pixelReferencia.onerror = erro; pixelReferencia.src = 'assets/pixel-azul-atlas.png?v=20261224-28'; });
const pixelAtlas = new T.CanvasTexture(pixelReferencia);
pixelAtlas.colorSpace = T.SRGBColorSpace;
pixelAtlas.magFilter = T.NearestFilter; pixelAtlas.minFilter = T.NearestFilter; pixelAtlas.generateMipmaps = false;
const pixelCells = {"head_front":{"index":0,"u0":0.00390625,"u1":0.12109375,"v0":0.87890625,"v1":0.99609375},"head_side":{"index":1,"u0":0.12890625,"u1":0.24609375,"v0":0.87890625,"v1":0.99609375},"head_back":{"index":2,"u0":0.25390625,"u1":0.37109375,"v0":0.87890625,"v1":0.99609375},"collar_front":{"index":3,"u0":0.37890625,"u1":0.49609375,"v0":0.87890625,"v1":0.99609375},"collar_side":{"index":4,"u0":0.50390625,"u1":0.62109375,"v0":0.87890625,"v1":0.99609375},"collar_back":{"index":5,"u0":0.62890625,"u1":0.74609375,"v0":0.87890625,"v1":0.99609375},"torso_front":{"index":6,"u0":0.75390625,"u1":0.87109375,"v0":0.87890625,"v1":0.99609375},"torso_back":{"index":7,"u0":0.87890625,"u1":0.99609375,"v0":0.87890625,"v1":0.99609375},"torso_side":{"index":8,"u0":0.00390625,"u1":0.12109375,"v0":0.75390625,"v1":0.87109375},"arm_L_upper_front":{"index":9,"u0":0.12890625,"u1":0.24609375,"v0":0.75390625,"v1":0.87109375},"arm_L_upper_back":{"index":10,"u0":0.25390625,"u1":0.37109375,"v0":0.75390625,"v1":0.87109375},"arm_L_upper_side":{"index":11,"u0":0.37890625,"u1":0.49609375,"v0":0.75390625,"v1":0.87109375},"arm_L_lower_front":{"index":12,"u0":0.50390625,"u1":0.62109375,"v0":0.75390625,"v1":0.87109375},"arm_L_lower_back":{"index":13,"u0":0.62890625,"u1":0.74609375,"v0":0.75390625,"v1":0.87109375},"arm_L_lower_side":{"index":14,"u0":0.75390625,"u1":0.87109375,"v0":0.75390625,"v1":0.87109375},"arm_R_upper_front":{"index":15,"u0":0.87890625,"u1":0.99609375,"v0":0.75390625,"v1":0.87109375},"arm_R_upper_back":{"index":16,"u0":0.00390625,"u1":0.12109375,"v0":0.62890625,"v1":0.74609375},"arm_R_upper_side":{"index":17,"u0":0.12890625,"u1":0.24609375,"v0":0.62890625,"v1":0.74609375},"arm_R_lower_front":{"index":18,"u0":0.25390625,"u1":0.37109375,"v0":0.62890625,"v1":0.74609375},"arm_R_lower_back":{"index":19,"u0":0.37890625,"u1":0.49609375,"v0":0.62890625,"v1":0.74609375},"arm_R_lower_side":{"index":20,"u0":0.50390625,"u1":0.62109375,"v0":0.62890625,"v1":0.74609375},"leg_L_upper_front":{"index":21,"u0":0.62890625,"u1":0.74609375,"v0":0.62890625,"v1":0.74609375},"leg_L_upper_back":{"index":22,"u0":0.75390625,"u1":0.87109375,"v0":0.62890625,"v1":0.74609375},"leg_L_upper_side":{"index":23,"u0":0.87890625,"u1":0.99609375,"v0":0.62890625,"v1":0.74609375},"leg_L_lower_front":{"index":24,"u0":0.00390625,"u1":0.12109375,"v0":0.50390625,"v1":0.62109375},"leg_L_lower_back":{"index":25,"u0":0.12890625,"u1":0.24609375,"v0":0.50390625,"v1":0.62109375},"leg_L_lower_side":{"index":26,"u0":0.25390625,"u1":0.37109375,"v0":0.50390625,"v1":0.62109375},"leg_L_foot_front":{"index":27,"u0":0.37890625,"u1":0.49609375,"v0":0.50390625,"v1":0.62109375},"leg_L_foot_back":{"index":28,"u0":0.50390625,"u1":0.62109375,"v0":0.50390625,"v1":0.62109375},"leg_L_foot_side":{"index":29,"u0":0.62890625,"u1":0.74609375,"v0":0.50390625,"v1":0.62109375},"leg_R_upper_front":{"index":30,"u0":0.75390625,"u1":0.87109375,"v0":0.50390625,"v1":0.62109375},"leg_R_upper_back":{"index":31,"u0":0.87890625,"u1":0.99609375,"v0":0.50390625,"v1":0.62109375},"leg_R_upper_side":{"index":32,"u0":0.00390625,"u1":0.12109375,"v0":0.37890625,"v1":0.49609375},"leg_R_lower_front":{"index":33,"u0":0.12890625,"u1":0.24609375,"v0":0.37890625,"v1":0.49609375},"leg_R_lower_back":{"index":34,"u0":0.25390625,"u1":0.37109375,"v0":0.37890625,"v1":0.49609375},"leg_R_lower_side":{"index":35,"u0":0.37890625,"u1":0.49609375,"v0":0.37890625,"v1":0.49609375},"leg_R_foot_front":{"index":36,"u0":0.50390625,"u1":0.62109375,"v0":0.37890625,"v1":0.49609375},"leg_R_foot_back":{"index":37,"u0":0.62890625,"u1":0.74609375,"v0":0.37890625,"v1":0.49609375},"leg_R_foot_side":{"index":38,"u0":0.75390625,"u1":0.87109375,"v0":0.37890625,"v1":0.49609375},"solid_navy":{"index":39,"u0":0.87890625,"u1":0.99609375,"v0":0.37890625,"v1":0.49609375},"solid_dark":{"index":40,"u0":0.00390625,"u1":0.12109375,"v0":0.25390625,"v1":0.37109375},"solid_hair":{"index":41,"u0":0.12890625,"u1":0.24609375,"v0":0.25390625,"v1":0.37109375},"solid_skin":{"index":42,"u0":0.25390625,"u1":0.37109375,"v0":0.25390625,"v1":0.37109375},"solid_gray":{"index":43,"u0":0.37890625,"u1":0.49609375,"v0":0.25390625,"v1":0.37109375},"solid_white":{"index":44,"u0":0.50390625,"u1":0.62109375,"v0":0.25390625,"v1":0.37109375}};
const PIXELMAT = curvar(new T.MeshLambertMaterial({ map:pixelAtlas }));
// BoxGeometry: +x, -x, +y, -y, +z (costas), -z (frente).
const pixelFaces = ['direita','esquerda','topo','base','costas','frente'];
function pixelBox(w,h,d, faces, x=0, y=0, z=0){
  const g = new T.BoxGeometry(w,h,d), uv = g.attributes.uv;
  for (let f = 0; f < 6; f++){
    const nome = faces[pixelFaces[f]] || faces.lado;
    const cel = pixelCells[nome]; if (!cel) throw new Error('Textura Pixel ausente: '+nome);
    const vistos = new Set(), grupo = g.groups[f];
    for (let i = grupo.start; i < grupo.start+grupo.count; i++){
      const vi = g.index.getX(i); if (vistos.has(vi)) continue; vistos.add(vi);
      const u = uv.getX(vi), v = uv.getY(vi);
      uv.setXY(vi, cel.u0+u*(cel.u1-cel.u0), cel.v0+v*(cel.v1-cel.v0));
    }
  }
  const m = new T.Mesh(g, PIXELMAT); m.position.set(x,y,z); m.castShadow = m.receiveShadow = true;
  m.userData.traje = 'pixel'; m.visible = false; return m;
}
const pixelAdd = (pai,w,h,d,faces,x,y,z) => { const m=pixelBox(w,h,d,faces,x,y,z); pai.add(m); return m; };
const pixelBloco = (pai,w,h,d,cor,x,y,z) => pixelAdd(pai,w,h,d,{lado:cor},x,y,z);
// Cabeça: o rosto, a cinta e o cabelo vêm diretamente das três vistas.
pixelAdd(cabeca,.60,.50,.64,{frente:'head_front',costas:'head_back',direita:'head_side',esquerda:'head_side',topo:'solid_hair',base:'solid_skin'},0,.25,0);
// Pequenos espigões no topo, sem criar uma massa quadrada alta demais.
[[-.24,.06,.12],[-.12,.09,.14],[-.01,.04,.10],[.10,.07,.12],[.22,.10,.14],[.30,.05,.06]].forEach(([x,h,w],i) => pixelBloco(cabeca,w,h,.14,'solid_hair',x,.48+h/2,.02+i*.005));
[-1,1].forEach(s => pixelBloco(cabeca,.05,.36,.24,'solid_hair',s*.30,.23,.16));
// Gola separada do tronco, como na referência.
pixelAdd(tronco,.62,.13,.54,{frente:'collar_front',costas:'collar_back',direita:'collar_side',esquerda:'collar_side',topo:'solid_navy',base:'solid_dark'},0,.64,0);
// Jaqueta: zíper/faixa branca, emblema e o painel lateral sem listras de mão.
pixelAdd(tronco,.60,.76,.30,{frente:'torso_front',costas:'torso_back',direita:'torso_side',esquerda:'torso_side',topo:'solid_dark',base:'solid_dark'},0,.26,0);
// A câmera da frente vê +x à esquerda. Assim, a mesma perna/braço conserva
// o desenho da referência tanto na vista frontal quanto na vista traseira.
bracos.forEach((a,i) => {
  const s=i ? 1 : -1, frente=s>0?'L':'R', costas=s>0?'R':'L';
  const outer = s>0?'direita':'esquerda', inner = s>0?'esquerda':'direita';
  pixelAdd(a,.24,.38,.26,{frente:`arm_${frente}_upper_front`,costas:`arm_${costas}_upper_back`,[outer]:`arm_${frente}_upper_side`,[inner]:'solid_navy',topo:'solid_navy',base:'solid_skin'},s*.125,-.035,0);
  pixelAdd(a.b,.24,.38,.26,{frente:`arm_${frente}_lower_front`,costas:`arm_${costas}_lower_back`,[outer]:`arm_${frente}_lower_side`,[inner]:'solid_navy',topo:'solid_navy',base:'solid_skin'},s*.125,-.12,0);
});
pernas.forEach((p,i) => {
  const s=i ? 1 : -1, frente=s>0?'L':'R', costas=s>0?'R':'L';
  const outer=s>0?'direita':'esquerda', inner=s>0?'esquerda':'direita';
  pixelAdd(p,.28,.30,.27,{frente:`leg_${frente}_upper_front`,costas:`leg_${costas}_upper_back`,[outer]:`leg_${frente}_upper_side`,[inner]:'solid_hair',topo:'solid_gray',base:'solid_gray'},s*.02,-.27,0);
  pixelAdd(p.b,.28,.23,.27,{frente:`leg_${frente}_lower_front`,costas:`leg_${costas}_lower_back`,[outer]:`leg_${frente}_lower_side`,[inner]:'solid_hair',topo:'solid_gray',base:'solid_navy'},s*.04,-.155,0);
  // O pé usa as linhas 620–675 da referência: bota azul, sola e detalhes,
  // nunca a mão do antebraço (que fica nas linhas 340–455).
  pixelAdd(p.p,.28,.19,.32,{frente:`leg_${frente}_foot_front`,costas:`leg_${costas}_foot_back`,[outer]:`leg_${frente}_foot_side`,[inner]:'solid_hair',topo:'solid_navy',base:'solid_navy'},s*.04,-.045,-.06);
});
// Costura escura atrás do vão: mantém as pernas separadas sem mostrar o fundo claro.
pixelBloco(corpo,.035,.70,.20,'solid_hair',0,.35,.06);

/* ---- Neymar: o mesmo boneco em blocos, com o uniforme branco do Santos ---- */
// As quatro vistas da referência são recortadas no Atlas; nenhum arquivo da skin é alterado.
const neymarReferencia = new Image();
await new Promise((ok, erro) => { neymarReferencia.onload = ok; neymarReferencia.onerror = erro; neymarReferencia.src = 'assets/neymar-atlas.png?v=20261224-32'; });
const neymarAtlas = new T.CanvasTexture(neymarReferencia);
neymarAtlas.colorSpace = T.SRGBColorSpace;
neymarAtlas.magFilter = T.NearestFilter; neymarAtlas.minFilter = T.NearestFilter; neymarAtlas.generateMipmaps = false;
const neymarCells = {"head_front":{"index":0,"u0":0.00625,"u1":0.11875,"v0":0.8416666666666667,"v1":0.9916666666666667},"head_side_L":{"index":1,"u0":0.13125,"u1":0.24375,"v0":0.8416666666666667,"v1":0.9916666666666667},"head_side_R":{"index":2,"u0":0.25625,"u1":0.36875,"v0":0.8416666666666667,"v1":0.9916666666666667},"head_back":{"index":3,"u0":0.38125,"u1":0.49375,"v0":0.8416666666666667,"v1":0.9916666666666667},"torso_front":{"index":4,"u0":0.50625,"u1":0.61875,"v0":0.8416666666666667,"v1":0.9916666666666667},"torso_back":{"index":5,"u0":0.63125,"u1":0.74375,"v0":0.8416666666666667,"v1":0.9916666666666667},"torso_side_L":{"index":6,"u0":0.75625,"u1":0.86875,"v0":0.8416666666666667,"v1":0.9916666666666667},"torso_side_R":{"index":7,"u0":0.88125,"u1":0.99375,"v0":0.8416666666666667,"v1":0.9916666666666667},"arm_L_upper_front":{"index":8,"u0":0.00625,"u1":0.11875,"v0":0.675,"v1":0.825},"arm_L_upper_back":{"index":9,"u0":0.13125,"u1":0.24375,"v0":0.675,"v1":0.825},"arm_L_upper_side":{"index":10,"u0":0.25625,"u1":0.36875,"v0":0.675,"v1":0.825},"arm_L_lower_front":{"index":11,"u0":0.38125,"u1":0.49375,"v0":0.675,"v1":0.825},"arm_L_lower_back":{"index":12,"u0":0.50625,"u1":0.61875,"v0":0.675,"v1":0.825},"arm_L_lower_side":{"index":13,"u0":0.63125,"u1":0.74375,"v0":0.675,"v1":0.825},"arm_R_upper_front":{"index":14,"u0":0.75625,"u1":0.86875,"v0":0.675,"v1":0.825},"arm_R_upper_back":{"index":15,"u0":0.88125,"u1":0.99375,"v0":0.675,"v1":0.825},"arm_R_upper_side":{"index":16,"u0":0.00625,"u1":0.11875,"v0":0.5083333333333333,"v1":0.6583333333333333},"arm_R_lower_front":{"index":17,"u0":0.13125,"u1":0.24375,"v0":0.5083333333333333,"v1":0.6583333333333333},"arm_R_lower_back":{"index":18,"u0":0.25625,"u1":0.36875,"v0":0.5083333333333333,"v1":0.6583333333333333},"arm_R_lower_side":{"index":19,"u0":0.38125,"u1":0.49375,"v0":0.5083333333333333,"v1":0.6583333333333333},"leg_L_upper_front":{"index":20,"u0":0.50625,"u1":0.61875,"v0":0.5083333333333333,"v1":0.6583333333333333},"leg_L_upper_back":{"index":21,"u0":0.63125,"u1":0.74375,"v0":0.5083333333333333,"v1":0.6583333333333333},"leg_L_upper_side":{"index":22,"u0":0.75625,"u1":0.86875,"v0":0.5083333333333333,"v1":0.6583333333333333},"leg_L_lower_front":{"index":23,"u0":0.88125,"u1":0.99375,"v0":0.5083333333333333,"v1":0.6583333333333333},"leg_L_lower_back":{"index":24,"u0":0.00625,"u1":0.11875,"v0":0.3416666666666667,"v1":0.4916666666666667},"leg_L_lower_side":{"index":25,"u0":0.13125,"u1":0.24375,"v0":0.3416666666666667,"v1":0.4916666666666667},"leg_L_foot_front":{"index":26,"u0":0.25625,"u1":0.36875,"v0":0.3416666666666667,"v1":0.4916666666666667},"leg_L_foot_back":{"index":27,"u0":0.38125,"u1":0.49375,"v0":0.3416666666666667,"v1":0.4916666666666667},"leg_L_foot_side":{"index":28,"u0":0.50625,"u1":0.61875,"v0":0.3416666666666667,"v1":0.4916666666666667},"leg_R_upper_front":{"index":29,"u0":0.63125,"u1":0.74375,"v0":0.3416666666666667,"v1":0.4916666666666667},"leg_R_upper_back":{"index":30,"u0":0.75625,"u1":0.86875,"v0":0.3416666666666667,"v1":0.4916666666666667},"leg_R_upper_side":{"index":31,"u0":0.88125,"u1":0.99375,"v0":0.3416666666666667,"v1":0.4916666666666667},"leg_R_lower_front":{"index":32,"u0":0.00625,"u1":0.11875,"v0":0.17500000000000004,"v1":0.32499999999999996},"leg_R_lower_back":{"index":33,"u0":0.13125,"u1":0.24375,"v0":0.17500000000000004,"v1":0.32499999999999996},"leg_R_lower_side":{"index":34,"u0":0.25625,"u1":0.36875,"v0":0.17500000000000004,"v1":0.32499999999999996},"leg_R_foot_front":{"index":35,"u0":0.38125,"u1":0.49375,"v0":0.17500000000000004,"v1":0.32499999999999996},"leg_R_foot_back":{"index":36,"u0":0.50625,"u1":0.61875,"v0":0.17500000000000004,"v1":0.32499999999999996},"leg_R_foot_side":{"index":37,"u0":0.63125,"u1":0.74375,"v0":0.17500000000000004,"v1":0.32499999999999996},"solid_white":{"index":38,"u0":0.75625,"u1":0.86875,"v0":0.17500000000000004,"v1":0.32499999999999996},"solid_black":{"index":39,"u0":0.88125,"u1":0.99375,"v0":0.17500000000000004,"v1":0.32499999999999996},"solid_skin":{"index":40,"u0":0.00625,"u1":0.11875,"v0":0.008333333333333304,"v1":0.15833333333333333},"solid_hair":{"index":41,"u0":0.13125,"u1":0.24375,"v0":0.008333333333333304,"v1":0.15833333333333333},"solid_hair_light":{"index":42,"u0":0.25625,"u1":0.36875,"v0":0.008333333333333304,"v1":0.15833333333333333},"solid_orange":{"index":43,"u0":0.38125,"u1":0.49375,"v0":0.008333333333333304,"v1":0.15833333333333333},"solid_gold":{"index":44,"u0":0.50625,"u1":0.61875,"v0":0.008333333333333304,"v1":0.15833333333333333},"solid_gray":{"index":45,"u0":0.63125,"u1":0.74375,"v0":0.008333333333333304,"v1":0.15833333333333333}};
const NEYMARMAT = curvar(new T.MeshLambertMaterial({ map:neymarAtlas }));
const neymarFaces = ['direita','esquerda','topo','base','costas','frente'];
function neymarBox(w,h,d, faces, x=0, y=0, z=0){
  const g = new T.BoxGeometry(w,h,d), uv = g.attributes.uv;
  for (let f = 0; f < 6; f++){
    const nome = faces[neymarFaces[f]] || faces.lado;
    const cel = neymarCells[nome]; if (!cel) throw new Error('Textura Neymar ausente: '+nome);
    const vistos = new Set(), grupo = g.groups[f];
    for (let i = grupo.start; i < grupo.start+grupo.count; i++){
      const vi = g.index.getX(i); if (vistos.has(vi)) continue; vistos.add(vi);
      const u = uv.getX(vi), v = uv.getY(vi);
      uv.setXY(vi, cel.u0+u*(cel.u1-cel.u0), cel.v0+v*(cel.v1-cel.v0));
    }
  }
  const m = new T.Mesh(g, NEYMARMAT); m.position.set(x,y,z); m.castShadow = m.receiveShadow = true;
  m.userData.traje = 'neymar'; m.visible = false; return m;
}
const neymarAdd = (pai,w,h,d,faces,x,y,z) => { const m=neymarBox(w,h,d,faces,x,y,z); pai.add(m); return m; };
const neymarBloco = (pai,w,h,d,cor,x,y,z) => neymarAdd(pai,w,h,d,{lado:cor},x,y,z);
// Cabeça e cabelo em blocos, com as vistas frontal, laterais e costas.
neymarAdd(cabeca,.60,.62,.64,{frente:'head_front',costas:'head_back',direita:'head_side_R',esquerda:'head_side_L',topo:'solid_hair',base:'solid_skin'},0,.25,0);
[[-.24,.05,.10],[-.12,.07,.11],[.00,.05,.10],[.12,.07,.11],[.24,.05,.10]].forEach(([x,h,w],i) => neymarBloco(cabeca,w,h,.14,'solid_hair',x,.56+h/2,.02+i*.008));
[-1,1].forEach(s => { neymarBloco(cabeca,.05,.42,.24,'solid_hair',s*.30,.23,.16); neymarBloco(cabeca,.04,.20,.18,'solid_hair_light',s*.315,.36,.02); });
// Gola escura e camisa branca do Santos.
neymarAdd(tronco,.40,.11,.42,{frente:'solid_black',costas:'solid_black',direita:'solid_black',esquerda:'solid_black',topo:'solid_black',base:'solid_black'},0,.64,0);
neymarAdd(tronco,.60,.76,.30,{frente:'torso_front',costas:'torso_back',direita:'torso_side_R',esquerda:'torso_side_L',topo:'solid_white',base:'solid_white'},0,.26,0);
// Mangas com NETSHOES e antebraços aparentes.
bracos.forEach((a,i) => {
  const s=i ? 1 : -1, frente=s>0?'L':'R', costas=s>0?'R':'L';
  const outer = s>0?'direita':'esquerda', inner = s>0?'esquerda':'direita';
  neymarAdd(a,.24,.38,.26,{frente:`arm_${frente}_upper_front`,costas:`arm_${costas}_upper_back`,[outer]:`arm_${frente}_upper_side`,[inner]:'solid_white',topo:'solid_white',base:'solid_skin'},s*.125,-.035,0);
  neymarAdd(a.b,.24,.38,.26,{frente:`arm_${frente}_lower_front`,costas:`arm_${costas}_lower_back`,[outer]:`arm_${frente}_lower_side`,[inner]:'solid_skin',topo:'solid_skin',base:'solid_skin'},s*.125,-.12,0);
});
// Calção, perna, meia e chuteira mantêm os detalhes da referência.
pernas.forEach((p,i) => {
  const s=i ? 1 : -1, frente=s>0?'L':'R', costas=s>0?'R':'L';
  const outer=s>0?'direita':'esquerda', inner=s>0?'esquerda':'direita';
  neymarAdd(p,.28,.30,.27,{frente:`leg_${frente}_upper_front`,costas:`leg_${costas}_upper_back`,[outer]:`leg_${frente}_upper_side`,[inner]:'solid_white',topo:'solid_white',base:'solid_white'},s*.02,-.27,0);
  neymarAdd(p.b,.28,.30,.27,{frente:`leg_${frente}_lower_front`,costas:`leg_${costas}_lower_back`,[outer]:`leg_${frente}_lower_side`,[inner]:'solid_white',topo:'solid_skin',base:'solid_white'},s*.04,-.155,0);
  neymarAdd(p.p,.28,.19,.32,{frente:`leg_${frente}_foot_front`,costas:`leg_${costas}_foot_back`,[outer]:`leg_${frente}_foot_side`,[inner]:'solid_white',topo:'solid_white',base:'solid_black'},s*.04,-.045,-.06);
});


/* ---- Gabimaru: cabelo prata e roupa cinza-escura em blocos ---- */
const gabimaruReferencia = new Image();
await new Promise((ok, erro) => { gabimaruReferencia.onload = ok; gabimaruReferencia.onerror = erro; gabimaruReferencia.src = 'assets/gabimaru-atlas.png?v=20261224-34'; });
const gabimaruAtlas = new T.CanvasTexture(gabimaruReferencia);
gabimaruAtlas.colorSpace = T.SRGBColorSpace;
gabimaruAtlas.magFilter = T.NearestFilter; gabimaruAtlas.minFilter = T.NearestFilter; gabimaruAtlas.generateMipmaps = false;
const gabimaruCells = {"head_front":{"index":0,"u0":0.00625,"u1":0.11875,"v0":0.8416666666666667,"v1":0.9916666666666667},"head_side_L":{"index":1,"u0":0.13125,"u1":0.24375,"v0":0.8416666666666667,"v1":0.9916666666666667},"head_side_R":{"index":2,"u0":0.25625,"u1":0.36875,"v0":0.8416666666666667,"v1":0.9916666666666667},"head_back":{"index":3,"u0":0.38125,"u1":0.49375,"v0":0.8416666666666667,"v1":0.9916666666666667},"torso_front":{"index":4,"u0":0.50625,"u1":0.61875,"v0":0.8416666666666667,"v1":0.9916666666666667},"torso_back":{"index":5,"u0":0.63125,"u1":0.74375,"v0":0.8416666666666667,"v1":0.9916666666666667},"torso_side_L":{"index":6,"u0":0.75625,"u1":0.86875,"v0":0.8416666666666667,"v1":0.9916666666666667},"torso_side_R":{"index":7,"u0":0.88125,"u1":0.99375,"v0":0.8416666666666667,"v1":0.9916666666666667},"arm_L_upper_front":{"index":8,"u0":0.00625,"u1":0.11875,"v0":0.675,"v1":0.825},"arm_L_upper_back":{"index":9,"u0":0.13125,"u1":0.24375,"v0":0.675,"v1":0.825},"arm_L_upper_side":{"index":10,"u0":0.25625,"u1":0.36875,"v0":0.675,"v1":0.825},"arm_L_lower_front":{"index":11,"u0":0.38125,"u1":0.49375,"v0":0.675,"v1":0.825},"arm_L_lower_back":{"index":12,"u0":0.50625,"u1":0.61875,"v0":0.675,"v1":0.825},"arm_L_lower_side":{"index":13,"u0":0.63125,"u1":0.74375,"v0":0.675,"v1":0.825},"arm_R_upper_front":{"index":14,"u0":0.75625,"u1":0.86875,"v0":0.675,"v1":0.825},"arm_R_upper_back":{"index":15,"u0":0.88125,"u1":0.99375,"v0":0.675,"v1":0.825},"arm_R_upper_side":{"index":16,"u0":0.00625,"u1":0.11875,"v0":0.5083333333333333,"v1":0.6583333333333333},"arm_R_lower_front":{"index":17,"u0":0.13125,"u1":0.24375,"v0":0.5083333333333333,"v1":0.6583333333333333},"arm_R_lower_back":{"index":18,"u0":0.25625,"u1":0.36875,"v0":0.5083333333333333,"v1":0.6583333333333333},"arm_R_lower_side":{"index":19,"u0":0.38125,"u1":0.49375,"v0":0.5083333333333333,"v1":0.6583333333333333},"leg_L_upper_front":{"index":20,"u0":0.50625,"u1":0.61875,"v0":0.5083333333333333,"v1":0.6583333333333333},"leg_L_upper_back":{"index":21,"u0":0.63125,"u1":0.74375,"v0":0.5083333333333333,"v1":0.6583333333333333},"leg_L_upper_side":{"index":22,"u0":0.75625,"u1":0.86875,"v0":0.5083333333333333,"v1":0.6583333333333333},"leg_L_lower_front":{"index":23,"u0":0.88125,"u1":0.99375,"v0":0.5083333333333333,"v1":0.6583333333333333},"leg_L_lower_back":{"index":24,"u0":0.00625,"u1":0.11875,"v0":0.3416666666666667,"v1":0.4916666666666667},"leg_L_lower_side":{"index":25,"u0":0.13125,"u1":0.24375,"v0":0.3416666666666667,"v1":0.4916666666666667},"leg_L_foot_front":{"index":26,"u0":0.25625,"u1":0.36875,"v0":0.3416666666666667,"v1":0.4916666666666667},"leg_L_foot_back":{"index":27,"u0":0.38125,"u1":0.49375,"v0":0.3416666666666667,"v1":0.4916666666666667},"leg_L_foot_side":{"index":28,"u0":0.50625,"u1":0.61875,"v0":0.3416666666666667,"v1":0.4916666666666667},"leg_R_upper_front":{"index":29,"u0":0.63125,"u1":0.74375,"v0":0.3416666666666667,"v1":0.4916666666666667},"leg_R_upper_back":{"index":30,"u0":0.75625,"u1":0.86875,"v0":0.3416666666666667,"v1":0.4916666666666667},"leg_R_upper_side":{"index":31,"u0":0.88125,"u1":0.99375,"v0":0.3416666666666667,"v1":0.4916666666666667},"leg_R_lower_front":{"index":32,"u0":0.00625,"u1":0.11875,"v0":0.17500000000000004,"v1":0.32499999999999996},"leg_R_lower_back":{"index":33,"u0":0.13125,"u1":0.24375,"v0":0.17500000000000004,"v1":0.32499999999999996},"leg_R_lower_side":{"index":34,"u0":0.25625,"u1":0.36875,"v0":0.17500000000000004,"v1":0.32499999999999996},"leg_R_foot_front":{"index":35,"u0":0.38125,"u1":0.49375,"v0":0.17500000000000004,"v1":0.32499999999999996},"leg_R_foot_back":{"index":36,"u0":0.50625,"u1":0.61875,"v0":0.17500000000000004,"v1":0.32499999999999996},"leg_R_foot_side":{"index":37,"u0":0.63125,"u1":0.74375,"v0":0.17500000000000004,"v1":0.32499999999999996},"solid_white":{"index":38,"u0":0.75625,"u1":0.86875,"v0":0.17500000000000004,"v1":0.32499999999999996},"solid_black":{"index":39,"u0":0.88125,"u1":0.99375,"v0":0.17500000000000004,"v1":0.32499999999999996},"solid_skin":{"index":40,"u0":0.00625,"u1":0.11875,"v0":0.008333333333333304,"v1":0.15833333333333333},"solid_hair":{"index":41,"u0":0.13125,"u1":0.24375,"v0":0.008333333333333304,"v1":0.15833333333333333},"solid_hair_light":{"index":42,"u0":0.25625,"u1":0.36875,"v0":0.008333333333333304,"v1":0.15833333333333333},"solid_cloth":{"index":43,"u0":0.38125,"u1":0.49375,"v0":0.008333333333333304,"v1":0.15833333333333333},"solid_cloth_dark":{"index":44,"u0":0.50625,"u1":0.61875,"v0":0.008333333333333304,"v1":0.15833333333333333},"solid_sole":{"index":45,"u0":0.63125,"u1":0.74375,"v0":0.008333333333333304,"v1":0.15833333333333333}};
const GABIMARUMAT = curvar(new T.MeshLambertMaterial({ map:gabimaruAtlas }));
const gabimaruFaces = ['direita','esquerda','topo','base','costas','frente'];
function gabimaruBox(w,h,d, faces, x=0, y=0, z=0){
  const g = new T.BoxGeometry(w,h,d), uv = g.attributes.uv;
  for (let f = 0; f < 6; f++){
    const nome = faces[gabimaruFaces[f]] || faces.lado;
    const cel = gabimaruCells[nome]; if (!cel) throw new Error('Textura Gabimaru ausente: '+nome);
    const vistos = new Set(), grupo = g.groups[f];
    for (let i = grupo.start; i < grupo.start+grupo.count; i++){
      const vi = g.index.getX(i); if (vistos.has(vi)) continue; vistos.add(vi);
      const u = uv.getX(vi), v = uv.getY(vi);
      uv.setXY(vi, cel.u0+u*(cel.u1-cel.u0), cel.v0+v*(cel.v1-cel.v0));
    }
  }
  const m = new T.Mesh(g, GABIMARUMAT); m.position.set(x,y,z); m.castShadow = m.receiveShadow = true;
  m.userData.traje = 'gabimaru'; m.visible = false; return m;
}
const gabimaruAdd = (pai,w,h,d,faces,x,y,z) => { const m=gabimaruBox(w,h,d,faces,x,y,z); pai.add(m); return m; };
const gabimaruBloco = (pai,w,h,d,cor,x,y,z) => gabimaruAdd(pai,w,h,d,{lado:cor},x,y,z);
// Cabeça, rosto e cabelo prata das vistas frontal, lateral e costas.
gabimaruAdd(cabeca,.60,.62,.64,{frente:'head_front',costas:'head_back',direita:'head_side_R',esquerda:'head_side_L',topo:'solid_hair',base:'solid_skin'},0,.25,0);
[[-.24,.05,.10],[-.12,.07,.11],[.00,.05,.10],[.12,.07,.11],[.24,.05,.10]].forEach(([x,h,w],i) => gabimaruBloco(cabeca,w,h,.14,i%2?'solid_hair_light':'solid_hair',x,.56+h/2,.02+i*.008));
[-1,1].forEach(s => { gabimaruBloco(cabeca,.05,.42,.24,'solid_hair',s*.30,.23,.16); gabimaruBloco(cabeca,.04,.20,.18,'solid_hair_light',s*.315,.36,.02); });
// Gola e casaco(cinza-escuro, com a faixa clara na cintura.
gabimaruAdd(tronco,.44,.11,.42,{frente:'solid_cloth_dark',costas:'solid_cloth_dark',direita:'solid_cloth_dark',esquerda:'solid_cloth_dark',topo:'solid_cloth_dark',base:'solid_cloth_dark'},0,.64,0);
gabimaruAdd(tronco,.60,.76,.30,{frente:'torso_front',costas:'torso_back',direita:'torso_side_R',esquerda:'torso_side_L',topo:'solid_cloth',base:'solid_cloth_dark'},0,.26,0);
// Mangas escuras e mãos aparentes.
bracos.forEach((a,i) => {
  const s=i ? 1 : -1, frente=s>0?'L':'R', costas=s>0?'R':'L';
  const outer = s>0?'direita':'esquerda', inner = s>0?'esquerda':'direita';
  gabimaruAdd(a,.24,.38,.26,{frente:`arm_${frente}_upper_front`,costas:`arm_${costas}_upper_back`,[outer]:`arm_${frente}_upper_side`,[inner]:'solid_cloth',topo:'solid_cloth',base:'solid_cloth_dark'},s*.125,-.035,0);
  gabimaruAdd(a.b,.24,.38,.26,{frente:`arm_${frente}_lower_front`,costas:`arm_${costas}_lower_back`,[outer]:`arm_${frente}_lower_side`,[inner]:'solid_cloth_dark',topo:'solid_cloth_dark',base:'solid_skin'},s*.125,-.12,0);
});
// Calça, faixas escuras e calçados com os/details da referência. Não há
// barra ou costura vertical atrás das pernas.
pernas.forEach((p,i) => {
  const s=i ? 1 : -1, frente=s>0?'L':'R', costas=s>0?'R':'L';
  const outer=s>0?'direita':'esquerda', inner=s>0?'esquerda':'direita';
  gabimaruAdd(p,.28,.30,.27,{frente:`leg_${frente}_upper_front`,costas:`leg_${costas}_upper_back`,[outer]:`leg_${frente}_upper_side`,[inner]:'solid_cloth_dark',topo:'solid_cloth_dark',base:'solid_cloth_dark'},s*.04,-.27,0);
  gabimaruAdd(p.b,.28,.23,.27,{frente:`leg_${frente}_lower_front`,costas:`leg_${costas}_lower_back`,[outer]:`leg_${frente}_lower_side`,[inner]:'solid_cloth_dark',topo:'solid_cloth_dark',base:'solid_cloth_dark'},s*.04,-.155,0);
  gabimaruAdd(p.p,.28,.19,.32,{frente:`leg_${frente}_foot_front`,costas:`leg_${costas}_foot_back`,[outer]:`leg_${frente}_foot_side`,[inner]:'solid_cloth_dark',topo:'solid_cloth_dark',base:'solid_sole'},s*.04,-.045,-.06);
});


/* ---- ESQUELET: esqueleto vermelho em blocos, com a caveira da referência ---- */
const esqueletReferencia = new Image();
await new Promise((ok, erro) => { esqueletReferencia.onload = ok; esqueletReferencia.onerror = erro; esqueletReferencia.src = 'assets/esquelet-atlas.png?v=20261224-35'; });
const esqueletAtlas = new T.CanvasTexture(esqueletReferencia);
esqueletAtlas.colorSpace = T.SRGBColorSpace;
esqueletAtlas.magFilter = T.NearestFilter; esqueletAtlas.minFilter = T.NearestFilter; esqueletAtlas.generateMipmaps = false;
const esqueletCells = {"head_front":{"index":0,"u0":0.00625,"u1":0.11875,"v0":0.525,"v1":0.975},"head_side_L":{"index":1,"u0":0.13125,"u1":0.24375,"v0":0.525,"v1":0.975},"head_side_R":{"index":2,"u0":0.25625,"u1":0.36875,"v0":0.525,"v1":0.975},"head_back":{"index":3,"u0":0.38125,"u1":0.49375,"v0":0.525,"v1":0.975},"bone":{"index":4,"u0":0.50625,"u1":0.61875,"v0":0.525,"v1":0.975},"bone_light":{"index":5,"u0":0.63125,"u1":0.74375,"v0":0.525,"v1":0.975},"bone_dark":{"index":6,"u0":0.75625,"u1":0.86875,"v0":0.525,"v1":0.975},"bone_deep":{"index":7,"u0":0.88125,"u1":0.99375,"v0":0.525,"v1":0.975},"solid_black":{"index":8,"u0":0.00625,"u1":0.11875,"v0":0.025000000000000022,"v1":0.475},"solid_yellow":{"index":9,"u0":0.13125,"u1":0.24375,"v0":0.025000000000000022,"v1":0.475}};
const ESQUELET_MAT = curvar(new T.MeshLambertMaterial({ map:esqueletAtlas }));
const esqueletFaces = ['direita','esquerda','topo','base','costas','frente'];
function esqueletBox(w,h,d, faces, x=0, y=0, z=0){
  const g = new T.BoxGeometry(w,h,d), uv = g.attributes.uv;
  for (let f = 0; f < 6; f++){
    const nome = faces[esqueletFaces[f]] || faces.lado;
    const cel = esqueletCells[nome]; if (!cel) throw new Error('Textura ESQUELET ausente: '+nome);
    const vistos = new Set(), grupo = g.groups[f];
    for (let i = grupo.start; i < grupo.start+grupo.count; i++){
      const vi = g.index.getX(i); if (vistos.has(vi)) continue; vistos.add(vi);
      const u = uv.getX(vi), v = uv.getY(vi);
      uv.setXY(vi, cel.u0+u*(cel.u1-cel.u0), cel.v0+v*(cel.v1-cel.v0));
    }
  }
  const m = new T.Mesh(g, ESQUELET_MAT); m.position.set(x,y,z); m.castShadow = m.receiveShadow = true;
  m.userData.traje = 'esquelet'; m.visible = false; return m;
}
const esqueletAdd = (pai,w,h,d,faces,x,y,z) => { const m=esqueletBox(w,h,d,faces,x,y,z); pai.add(m); return m; };
const esqueletBloco = (pai,w,h,d,cor,x,y,z) => esqueletAdd(pai,w,h,d,{lado:cor},x,y,z);
// Caveira: as quatro vistas supply the face, eyes, cracks and the back of the skull.
esqueletAdd(cabeca,.62,.62,.66,{frente:'head_front',costas:'head_back',direita:'head_side_R',esquerda:'head_side_L',topo:'bone_light',base:'bone_dark'},0,.27,0);
// Neck and the horizontal clavicle.
esqueletBloco(tronco,.16,.15,.16,'bone_dark',0,.64,0);
esqueletBloco(tronco,.58,.09,.20,'bone',0,.57,0);
// Spine and separated ribs leave real gaps between the bones.
esqueletBloco(tronco,.12,.58,.14,'bone_dark',0,.22,0);
[.48,.36,.24,.12,0,-.12].forEach((y,i) => esqueletBloco(tronco,i%2?.16:.18,.065,.17,i%2?'bone_light':'bone',0,y,0));
for (let i=0;i<4;i++){
  const y=.43-i*.105, w=.22-i*.012;
  [-1,1].forEach(s => {
    const outer=esqueletBloco(tronco,w,.072,.28,'bone',s*(.13+i*.005),y,0); outer.rotation.z=-s*.08;
    const inner=esqueletBloco(tronco,.10,.055,.22,'bone_light',s*.055,y+.018,-.005); inner.rotation.z=s*.10;
  });
}
// Pelvis and hip bones, open around the central spine.
esqueletBloco(tronco,.16,.22,.20,'bone_dark',0,-.08,0);
[-1,1].forEach(s => {
  const hip=esqueletBloco(tronco,.22,.16,.26,'bone',s*.16,-.02,0); hip.rotation.z=-s*.18;
  const side=esqueletBloco(tronco,.10,.20,.20,'bone_light',s*.25,.02,0); side.rotation.z=-s*.25;
});
esqueletBloco(tronco,.20,.10,.20,'bone',0,-.17,0);
// Arms: shoulder, upper bone, elbow, forearm, palm and fingers.
bracos.forEach((a,i) => {
  const s=i?1:-1, dx=s*.06;
  esqueletBloco(a,.20,.15,.22,'bone_light',dx*.45,.08,0);
  const upper=esqueletBloco(a,.11,.32,.14,'bone',dx,-.10,0); upper.rotation.z=s*.025;
  esqueletBloco(a,.17,.12,.18,'bone_dark',dx,-.27,0);
  esqueletBloco(a.b,.17,.12,.18,'bone_light',dx,.02,0);
  const lower=esqueletBloco(a.b,.10,.30,.13,'bone',dx,-.15,0); lower.rotation.z=-s*.025;
  esqueletBloco(a.b,.17,.16,.16,'bone',dx,-.34,0);
  [-.045,0,.045].forEach((x,j) => esqueletBloco(a.b,.032,.11,.045,j===1?'bone_light':'bone',dx+x,-.43,-.025));
  const thumb=esqueletBloco(a.b,.045,.12,.05,'bone_light',dx+s*.11,-.37,-.02); thumb.rotation.z=s*.35;
});
// Legs: femur, knee, tibia, ankle and blocky skeletal feet.
pernas.forEach((p,i) => {
  const s=i?1:-1, dx=s*.035;
  esqueletBloco(p,.20,.15,.22,'bone_light',dx,0,0);
  const femur=esqueletBloco(p,.13,.34,.15,'bone',dx,-.20,0); femur.rotation.z=-s*.04;
  esqueletBloco(p,.18,.12,.18,'bone_dark',dx,-.35,0);
  esqueletBloco(p.b,.18,.12,.18,'bone_light',dx,.02,0);
  const tibia=esqueletBloco(p.b,.12,.32,.14,'bone',dx,-.15,0); tibia.rotation.z=s*.04;
  esqueletBloco(p.b,.16,.12,.18,'bone_dark',dx,-.29,0);
  esqueletBloco(p.p,.22,.15,.32,'bone',dx,-.045,-.06);
  [-.065,0,.065].forEach(x => esqueletBloco(p.p,.055,.10,.10,'bone_light',dx+x,-.07,-.22));
  esqueletBloco(p.p,.18,.10,.10,'bone_dark',dx,-.06,.13);
});


/* ---- Nico Ninja: referência azul com faixa, máscara e detalhes ciano ---- */
const ninjaReferencia = new Image();
await new Promise((ok, erro) => { ninjaReferencia.onload = ok; ninjaReferencia.onerror = erro; ninjaReferencia.src = 'assets/ninja-atlas.png?v=20261224-37'; });
const ninjaAtlas = new T.CanvasTexture(ninjaReferencia);
ninjaAtlas.colorSpace = T.SRGBColorSpace;
ninjaAtlas.magFilter = T.NearestFilter; ninjaAtlas.minFilter = T.NearestFilter; ninjaAtlas.generateMipmaps = false;
const ninjaCells = {"head_front":{"index":0,"u0":0.00625,"u1":0.11875,"v0":0.525,"v1":0.975},"head_side_L":{"index":1,"u0":0.13125,"u1":0.24375,"v0":0.525,"v1":0.975},"head_side_R":{"index":2,"u0":0.25625,"u1":0.36875,"v0":0.525,"v1":0.975},"head_back":{"index":3,"u0":0.38125,"u1":0.49375,"v0":0.525,"v1":0.975},"torso_front":{"index":4,"u0":0.50625,"u1":0.61875,"v0":0.525,"v1":0.975},"torso_back":{"index":5,"u0":0.63125,"u1":0.74375,"v0":0.525,"v1":0.975},"torso_side_L":{"index":6,"u0":0.75625,"u1":0.86875,"v0":0.525,"v1":0.975},"torso_side_R":{"index":7,"u0":0.88125,"u1":0.99375,"v0":0.525,"v1":0.975},"navy":{"index":8,"u0":0.00625,"u1":0.11875,"v0":0.025000000000000022,"v1":0.475},"blue":{"index":9,"u0":0.13125,"u1":0.24375,"v0":0.025000000000000022,"v1":0.475},"blue_light":{"index":10,"u0":0.25625,"u1":0.36875,"v0":0.025000000000000022,"v1":0.475},"cyan":{"index":11,"u0":0.38125,"u1":0.49375,"v0":0.025000000000000022,"v1":0.475},"cyan_light":{"index":12,"u0":0.50625,"u1":0.61875,"v0":0.025000000000000022,"v1":0.475},"deep":{"index":13,"u0":0.63125,"u1":0.74375,"v0":0.025000000000000022,"v1":0.475},"black":{"index":14,"u0":0.75625,"u1":0.86875,"v0":0.025000000000000022,"v1":0.475}};
const NINJAMAT = curvar(new T.MeshLambertMaterial({ map:ninjaAtlas }));
const NINJA_CYAN_MAT = curvar(new T.MeshBasicMaterial({ color:'#00d5f5' }));
const ninjaFaces = ['direita','esquerda','topo','base','costas','frente'];
function ninjaBox(w,h,d, faces, x=0, y=0, z=0){
  const g = new T.BoxGeometry(w,h,d), uv = g.attributes.uv;
  for (let f = 0; f < 6; f++){
    const nome = faces[ninjaFaces[f]] || faces.lado;
    const cel = ninjaCells[nome]; if (!cel) throw new Error('Textura NINJA ausente: '+nome);
    const vistos = new Set(), grupo = g.groups[f];
    for (let i = grupo.start; i < grupo.start+grupo.count; i++){
      const vi = g.index.getX(i); if (vistos.has(vi)) continue; vistos.add(vi);
      const u = uv.getX(vi), v = uv.getY(vi);
      uv.setXY(vi, cel.u0+u*(cel.u1-cel.u0), cel.v0+v*(cel.v1-cel.v0));
    }
  }
  const m = new T.Mesh(g, NINJAMAT); m.position.set(x,y,z); m.castShadow = m.receiveShadow = true;
  m.userData.traje = 'ninja'; m.visible = false; return m;
}
const ninjaAdd = (pai,w,h,d,faces,x,y,z) => { const m=ninjaBox(w,h,d,faces,x,y,z); pai.add(m); return m; };
const ninjaBloco = (pai,w,h,d,cor,x,y,z) => ninjaAdd(pai,w,h,d,{lado:cor},x,y,z);
function ninjaSpike(pai,r,h,x,y,z,rz=0,ry=0){
  const m = new T.Mesh(new T.ConeGeometry(r,h,4), NINJA_CYAN_MAT); m.position.set(x,y,z); m.rotation.set(0,ry,rz);
  m.castShadow = m.receiveShadow = true; m.userData.traje = 'ninja'; m.visible = false; pai.add(m); return m;
}
// Caveira encoberta: faixa com kanji, olhos ciano e máscara vêm do atlas.
ninjaAdd(cabeca,.62,.62,.66,{frente:'head_front',costas:'head_back',direita:'head_side_R',esquerda:'head_side_L',topo:'cyan_light',base:'navy'},0,.27,0);
// Espigas ciano no topo, como na referência.
ninjaSpike(cabeca,.09,.28,0,.72,0);
[-1,1].forEach(s => {
  ninjaSpike(cabeca,.075,.22,s*.20,.65,.02,-s*.28);
  ninjaSpike(cabeca,.055,.17,s*.29,.57,.04,-s*.45);
  ninjaSpike(cabeca,.065,.20,s*.17,.64,.20,-s*.20);
  ninjaSpike(cabeca,.045,.15,s*.11,.64,-.04,-s*.12);
});
// Pescoço e tronco com o decote em V e a faixa do kanji.
ninjaBloco(tronco,.16,.15,.16,'navy',0,.64,0);
ninjaAdd(tronco,.60,.76,.30,{frente:'torso_front',costas:'torso_back',direita:'torso_side_R',esquerda:'torso_side_L',topo:'blue_light',base:'navy'},0,.26,0);
// Placas e espigas dos ombros.
[-1,1].forEach(s => {
  const plate=ninjaBloco(tronco,.22,.07,.25,'blue_light',s*.28,.53,0);plate.rotation.z=-s*.15;
  ninjaSpike(tronco,.090,.38,s*.38,.65,0,-s*.65);
  ninjaSpike(tronco,.065,.28,s*.31,.68,-.02,-s*.35);
});
// Painel ciano na frente e nas costas, com pontinha inferior.
[-1,1].forEach(side => {
  const z=side*.17;ninjaBloco(tronco,.18,.24,.025,'cyan',0,-.20,z);
  const tip=ninjaBloco(tronco,.12,.12,.025,'cyan',0,-.35,z);tip.rotation.z=Math.PI/4;
});
// Braços em blocos, com faixas ciano nos antebraços e punhos.
bracos.forEach((a,i) => {
  ninjaBloco(a,.24,.38,.26,'blue',0,-.035,0);
  ninjaBloco(a,.25,.07,.27,'cyan',0,-.17,0);
  ninjaBloco(a.b,.24,.38,.26,'blue',0,-.12,0);
  ninjaBloco(a.b,.25,.07,.27,'cyan',0,-.20,0);
  ninjaBloco(a.b,.22,.18,.24,'navy',0,-.36,0);
  ninjaBloco(a.b,.23,.06,.25,'cyan_light',0,-.27,0);
});
// Pernas, joelhos, caneleiras e biqueiras ciano.
pernas.forEach((p,i) => {
  const s=i?1:-1;
  ninjaBloco(p,.28,.30,.27,'blue',s*.04,-.27,0);
  ninjaBloco(p,.29,.07,.28,'cyan',s*.04,-.34,0);
  ninjaBloco(p.b,.28,.23,.27,'blue',s*.04,-.155,0);
  ninjaBloco(p.b,.29,.06,.28,'cyan',s*.04,-.20,0);
  ninjaBloco(p.p,.28,.19,.32,'navy',s*.04,-.045,-.06);
  ninjaAdd(p.p,.20,.08,.025,{frente:'cyan',lado:'navy'},s*.04,-.02,-.225);
});


await Abertura.etapa(0.88);
/* ---- prancha voadora ---- */
const skate = (() => {
  const T0 = [1,.985,.95,.88,.76,.6,.42,.2,0,-.2,-.42,-.6,-.76,-.88,-.95,-.985,-1], dobra = t => .17*Math.max(0,Math.abs(t)-.45)**2/.3, larg = t => .29*Math.max(.004,1-Math.abs(t)**3)**.5;
  const camada = (e, a, b, cor) => estica(T0.map(t => [t*(.95-e), Math.max(.012,larg(t)-e), a+dobra(t), b+dobra(t)]), cor);
  const g = new T.Group(); g.add(malha([camada(0,-.07,.012,TENIS), camada(-.012,-.03,.022,BRANCO), camada(.045,-.01,.036,k => k < 4 || k > 11 ? CIANO : k === 4 || k === 11 ? BRANCO : BLUSA),
    estica(T0.map(t => [t*.95, larg(t), .02-dobra(t), .072-dobra(t)]), k => k === 7 || k === 8 ? BRANCO : k < 4 || k > 11 ? CIANO : TENIS).rotateZ(Math.PI),   // parte de baixo
    peca(estrela.clone().scale(.62,.62,.12).rotateX(-Math.PI/2), BRANCO, 0,.04,0),
    // propulsores e lemes
    ...[-1,1].flatMap(s => [cilindro(.075,.055,.34,10,TINTA,s*.17,-.085,.42,Math.PI/2), cilindro(.05,.06,.03,10,CIANO,s*.17,-.085,.6,Math.PI/2), suave(.03,.15,.24,.012,TENIS,s*.2,.1,.68,-.35,0,-s*.25)])], HEROI, true, BONECO));
  const luzP = cor => curvar(new T.MeshBasicMaterial({ map:texLuz, color:cor, transparent:true, depthWrite:false, blending:T.AdditiveBlending }));
  g.brilho = new T.Mesh(new T.PlaneGeometry(1.5,2.7).rotateX(-Math.PI/2), luzP('#2fd4ff')); g.brilho.position.y = -.12; g.add(g.brilho);
  g.jato = new T.Group(); for (const s of [-1,1]){ const j = new T.Mesh(new T.PlaneGeometry(.2,1.7).rotateX(-Math.PI/2), luzP('#8ff0ff')); j.position.set(s*.17,-.07,1.05); g.jato.add(j); } g.add(g.jato);
  g.visible = false; heroi.add(g); return g; })();
const PRANCHA = { tempo:8, espera:30, altura:.36 };   // segundos em cima da prancha, segundos até poder usar de novo, altura do voo

/* ============ Estado da corrida ============ */
const ALT = { G:53, V:16.45 };   // gravidade e impulso: altura parecida com a de antes (2,5 m), mas sobe e desce mais rápido
const ROLA = .6, TROCA = { max:55, k:34, min:14 };   // duração do rolamento; troca de trilho: arranca forte e freia no fim
const J = { modo:'menu', s:0, t:0, ceu:0, vel:9, pista:1, x:0, y:0, vy:0, noChao:true, rola:0, buffer:0, mergulho:false, bate:0, batePara:0, treme:0, fase:0, lento:1, piso:0, alt:0, coiote:0, quer:0, querT:0, inclina:0, tun:0, barro:0, zona:'cidade', evitadas:0, moedas:0, serie:0, pegouT:-9, triz:0, combo:0, trizT:-9, trocaT:-9, trocaDe:-1, largada:0, morto:0, marco:0, causa:'', prancha:0, espera:0, resgate:false };
let vitrine = false, giraT = 0;   // vitrine: tela Skins aberta, a câmera mostra o Nico inteiro; giraT: voltinha que ele dá ao trocar de skin
let vendo = null, emite = null, nItem = 0;   // vendo: jogador que o dono está assistindo; emite: tem um dono me assistindo
let itens = [], partida = null, tLinha = null;   // partida: corrida multiplayer em andamento
const G = { prox:0, ult:0, seguro:1, ocupado:[0,0,0], reservado:[0,0,0], moeda:[0,0,0] };
const px = l => (l-1)*PISTA;
// J.ritmo: velocidade própria da conta (perfis.ritmo no banco; 1 = igual a todo mundo). Fica fixa durante a corrida
const velEm = t => (cfg.velInicial + (Math.max(cfg.velMax, cfg.velInicial)-cfg.velInicial)*(1-Math.exp(-t*cfg.aceleracao/220)))*(J.ritmo || 1);

function limpa(){ itens.forEach(devolve); itens = []; Object.assign(G, { ult:J.s, seguro:1, ocupado:[J.s,J.s,J.s], reservado:[J.s,J.s,J.s], moeda:[J.s,J.s,J.s], linhas:[], postas:0, inicio:null, pouso:J.s, refugio:[false,false,false], ultimaTroca:J.s }); if (emite) emite.limpou(); }
function poe(t, l, d, extra){ const e = { t, l, d, len:0, k:0, id:++nItem, ...extra }; if (t === 'moeda') G.moeda[l] = Math.max(G.moeda[l] || 0, d); else e.m = pegaMalha(t); itens.push(e); return e; }
function trem(l, d, n, k, semFrente = false){
  const len = n*VAGAO + (n-1)*FOLGA, e = poe('trem', l, d, { len, k }), mod = pick(MODELOT), cg = Math.floor(sorte()*3); e.ap = [MODELOT.indexOf(mod), n, cg, semFrente ? 1 : 0]; vestirTrem(e);
  G.ocupado[l] = d + len/(1+k); if (k) G.reservado[l] = d + 62;
}
function vestirTrem(e){ const [im, n, cg, semFrente] = e.ap, mod = MODELOT[im];
  e.m.vagoes.forEach((c,i) => { c.visible = i < n; if (i >= n) return; c.position.y = 0; c.rotation.z = 0;
    const cab = i === 0 && !semFrente, q = mod.carga ? (cab ? mod.v[0] : CARGA[(cg+i)%3]) : mod.v[cab ? (n === 1 ? 3 : 0) : i === n-1 ? 2 : 1];
    c.lata.geometry = q.lata; c.vidro.visible = !!q.vidro; if (q.vidro) c.vidro.geometry = q.vidro; c.pintura.geometry = q.pintura; });
  if (NATAL){ e.m.luzes.geometry = geoLuzTrem[n-1]; e.m.luzes.visible = !mod.carga; e.m.guir.visible = !semFrente; }
  e.m.farol.geometry = mod.luz; e.m.farol.visible = e.m.clarao.visible = e.k > 0;
}
// Rampa + trem: dá para correr no teto. Depois do trem a pista fica livre para a descida.
function subida(l, d, n, v){ poe('rampa', l, d, { len:RAMPA }); trem(l, d+RAMPA, n, 0, true);
  if (pegaveis()){ const e = passoYes(v), fim = RAMPA+n*VAGAO+(n-1)*FOLGA-1.5; for (let z=2; z<fim; z+=e) ponto(l, d+z, Math.min(1, z/RAMPA)*TETO+.78); }   // no Yes Coin a subida é premiada
  return G.ocupado[l] = d+RAMPA+n*VAGAO+(n-1)*FOLGA + v*.55; }
const VAO = 1.7;   // distância entre as moedas de uma fileira
const passoYes = v => Math.max(VAO, v*.095), ponto = (l, d, y) => { poe('moeda', l, d, { y }); G.postas++; };
// Yes Coin: moedas no caminho livre, desenhando o que fazer: reta, arco por cima da barreira baixa ou fila por baixo da alta.
function trilha(p, ant, acao, d, gap, v){
  if (acao === 'teto' || acao === 'rampa' || G.reservado[p] > d) return; const e = passoYes(v);
  if (acao === 'pula'){ const R = v*.27; for (let i=-3;i<=3;i++) ponto(p, d+i*R/3, .85+2.05*(1-(i/3)**2)); return; }
  if (acao === 'rola'){ for (let i=-2;i<=3;i++) ponto(p, d+i*e, .6); return; }
  if (sorte() < .2) return;
  for (let z=Math.max(d-gap*(p === ant ? .62 : .5), G.ocupado[p]+1.5); z<=d+gap*.12; z+=e) ponto(p, z, .78);
}
// moedas em cima de trens sem rampa: enchem a vista e só importam para quem passar por aquele teto
function moedasNoTeto(l, d, n){ const len = n*VAGAO+(n-1)*FOLGA; for (let z=3; z<len-2; z+=VAO*1.15) poe('moeda', l, d+z, { y:TETO+.78 }); }
function fileira(l, d, n, alto){ for (let i=0;i<n;i++) poe('moeda', l, d+i*VAO, { y:alto ? 2.65 : .78, alto }); G.ocupado[l] = Math.max(G.ocupado[l], d+(n-1)*VAO+.6); G.postas += n; }

// Cada linha sempre deixa um caminho possível: o trilho "seguro" muda no máximo uma pista
// por vez e só recebe obstáculos que dão para pular, rolar ou ignorar.
function novaLinha(menu){
  const t = menu ? 0 : tLinha !== null ? tLinha : J.t + Math.max(0, (G.prox-J.s)/J.vel), dif = clamp((t-8)/140, 0, 1), v = menu ? 9 : Math.round(velEm(t)*1000)/1000;
  // Mais tempo entre decisões: a dificuldade sobe aos poucos e não obriga zig-zag a cada linha.
  const sim = pegaveis() && !menu, gap = v*(menu ? 2 : lerp(1.65, 1.25, dif)), d = G.prox, ant = G.seguro, dm = sim ? 0 : cfg.moedas/5;
  let p = 1, acao = 'livre';
  if (!menu){
    const ok = [ant-1, ant+1].filter(l => l >= 0 && l <= 2 && G.ocupado[l] <= G.ult + (d-G.ult)*.3 && (menu || pegaveis() || G.moeda[l] <= G.ult+1));
    const antMoeda = !menu && !pegaveis() && G.moeda[ant] > G.ult+1;
    const podeTrocar = d-G.ultimaTroca >= v*1.6 || antMoeda;
    const noTeto = G.ult < G.pouso;   // o caminho livre está em cima de um trem (ou descendo dele)
    p = !noTeto && ok.length && (antMoeda || (podeTrocar && sorte() < .62)) ? pick(ok) : ant;
    if (p !== ant) G.ultimaTroca = d;
    if (noTeto){ if (d < G.pouso) acao = 'teto'; }
    else if (t > 14 && G.reservado[p] <= d && sorte() < .13){ G.pouso = subida(p, d, 2+(dif > .25 && sorte() < .5 ? 1 : 0), v); acao = 'rampa'; }
    else if (G.reservado[p] <= d && t > 8){
      const r = sorte();
      if (r < .16) { poe('baixa', p, d); acao = 'pula'; }
      else if (r < .30) { poe('alta', p, d); acao = 'rola'; }
      else if (t > 12 && r < .30 + .11*dm) { const n = t > 50 ? 2 : 1; fileira(p, d-(n-1), n, false); acao = 'pula'; }
      else if (t > 12 && r < .30 + .19*dm) { fileira(p, d-1, 2, true); acao = 'corre'; }
      if (acao !== 'livre') G.ocupado[p] = Math.max(G.ocupado[p], d+.5);
    }
  }
  if (sim) trilha(p, ant, acao, d, gap, v);
  // Controle de moedas: mantém uma média fixa por 100 m. Se faltou, a próxima fileira é de moedas; se passou, espera.
  // As fileiras ficam fora do trilho livre e acabam antes da próxima troca, então nunca fecham o caminho.
  if (G.inicio === null) G.inicio = d;
  const meta = cfg.moedas*7.5; let falta = 5 + meta*(d-G.inicio)/100 - G.postas; if (falta > 18){ G.postas += falta-18; falta = 18; }
  let jaFoi = false;
  for (const l of sorte() < .5 ? [0,1,2] : [2,1,0]){
    if (l === p || G.ocupado[l] > d-1 || G.reservado[l] > d) continue;
    // quem desceu de um teto aqui precisa conseguir voltar para o caminho livre
    if (G.refugio[l]){ const ini = Math.max(d-gap*.35, G.ocupado[l]+v*.35), n = Math.floor((d+gap*.25-ini)/VAO)+1; if (n > 1) fileira(l, ini, Math.min(n, 8), true); if (Math.abs(p-l) === 1 && acao !== 'teto' && acao !== 'rampa') G.refugio[l] = false; continue; }
    if (acao === 'rampa' && sorte() < .7){ trem(l, d+RAMPA*.5, 2, 0); moedasNoTeto(l, d+RAMPA*.5, 2); continue; }
    // No Coin: não deixa moedas no trilho anterior, para a troca de pista não virar uma armadilha.
    if (falta > (jaFoi ? 5 : 1) && (pegaveis() || l !== ant) && !(menu ? sorte() < .42 : t > 3 && sorte() < .27)){
      const ini = Math.max(l === ant ? d-1 : d-gap*.4, G.ocupado[l]+1.5), n = clamp(Math.floor((d+gap*.28-ini)/VAO)+1, 1, 10);
      fileira(l, ini, n, !menu && t > 8 && sorte() < .18); falta -= n; jaFoi = true; continue;
    }
    const r = sorte();
    if (!menu && t > 3 && r < .26){ const n = 2+(sorte() < .4 ? 1 : 0); subida(l, d, n, v); G.refugio[l] = true;
      if (!sim && t > 20 && sorte() < .35 && (pegaveis() || l !== ant)){ poe('moeda', l, d+RAMPA+n*VAGAO*.55, { y:TETO+.78 }); G.postas++; } }
    else if (r < .40){ const n = 1+Math.floor(sorte()*(dif > .3 ? 3 : 2)); trem(l, d, n, 0); if (!menu && sorte() < .9 && (pegaveis() || l !== ant)) moedasNoTeto(l, d, n); }
    else if (r < .50 && cfg.trensMoveis && t > 12) trem(l, d, 2, .5);
    else if (r < .78) { // barreira com moedas logo atrás
      poe(sorte() < .6 ? 'baixa' : 'alta', l, d); G.ocupado[l] = d+.5; const n = Math.floor((gap*.28-2.5)/VAO)+1; if (!menu && n > 0) fileira(l, d+2.5, Math.min(n, 4), false); }
  }
  G.refugio[p] = false;
  G.linhas.push({ d, p, acao }); if (G.linhas.length > 30) G.linhas.shift();
  G.seguro = p; G.ult = d; G.prox = d + gap;
}
const frente = e => J.s - (e.d + (e.d-J.s)*e.k);     // z da frente do obstáculo

/* ============ Controles ============ */
// trem ou lateral de rampa ocupando o trilho ao lado: devolve a força do esbarrão, ou 0 se está livre
function barrado(l){
  for (const e of itens) if (e.l === l){ const z = frente(e);
    if (e.t === 'trem' && J.y < TETO-.7 && z > .5 && z-e.len < .4) return .25;
    if (e.t === 'rampa' && z > 0 && z < RAMPA && z/RAMPA*TETO > J.y+1.1) return .01; }
  return 0;
}
function mover(dir){
  if (J.modo !== 'jogo' || vendo) return;
  const alvo = J.pista + dir; J.quer = 0; if (alvo < 0 || alvo > 2){ J.bate = .16; J.batePara = dir; return; }
  const b = barrado(alvo); if (b){ J.bate = .2; J.batePara = dir*1.6; if (b > .1) J.treme = Math.max(J.treme, b); som.fx('batida'); J.quer = dir; J.querT = .3; return; }   // guarda o comando: se o trem acabar logo, ele passa
  J.trocaDe = J.pista; J.trocaT = J.t; J.pista = alvo; J.inclina = dir; som.fx('troca'); if (partida) mp.ja();
}
function pular(){ if (J.modo === 'jogo' && !vendo) J.buffer = .2; }
function rolar(){ if (J.modo !== 'jogo' || vendo) return; if (J.noChao){ J.rola = ROLA; som.fx('rola'); } else { J.vy = Math.min(J.vy, -44); J.mergulho = true; J.buffer = 0; } }
// Prancha: dura PRANCHA.tempo e aguenta uma batida; depois descansa PRANCHA.espera. O tempo é o da corrida, então a pausa também para a contagem.
const bPrancha = $('bPrancha');
function mexe(c){ bPrancha.classList.remove('nega','volta'); void bPrancha.offsetWidth; bPrancha.classList.add(c); }
function usarPrancha(){
  if (J.modo !== 'jogo' || vendo || J.prancha > 0) return; if (J.espera > 0){ mexe('nega'); return; }
  J.prancha = PRANCHA.tempo; som.fx('prancha'); sopra(J.x, 5, .2, J.y); if (vibrar && navigator.vibrate) navigator.vibrate(30); pintaPrancha();
}
function largaPrancha(){ J.prancha = 0; J.espera = PRANCHA.espera; pintaPrancha(); }
const pPint = {};
function pintaPrancha(){
  const e = J.prancha > 0 ? 'usa' : J.espera > 0 ? 'espera' : 'pronta', n = Math.ceil(J.prancha || J.espera), q = Math.round((e === 'usa' ? J.prancha/PRANCHA.tempo : 1-J.espera/PRANCHA.espera)*200)/2;
  if (e !== pPint.e){ bPrancha.dataset.e = e; bPrancha.classList.remove('nega','volta'); bPrancha.setAttribute('aria-label', { usa:'Prancha em uso', espera:'Prancha descansando', pronta:'Usar a prancha' }[e]); if (e === 'pronta' && pPint.e === 'espera' && J.modo === 'jogo') mexe('volta'); }
  if (n !== pPint.n){ $('pTempo').textContent = n || ''; bPrancha.classList.toggle('acaba', e === 'usa' && n <= 2); }
  if (q !== pPint.q) bPrancha.style.setProperty('--p', q); Object.assign(pPint, { e, n, q });
}
addEventListener('keydown', e => {
  if (e.target.matches('input,textarea')) return;
  const k = e.code; if (vendo){ if (k === 'Escape') assiste.para(); return; }
  if (J.modo === 'jogo' || J.modo === 'conta'){
    if (/^(Arrow|Space)/.test(k)) e.preventDefault();
    if (e.repeat) return;
    if (k === 'ArrowLeft' || k === 'KeyA') mover(-1); else if (k === 'ArrowRight' || k === 'KeyD') mover(1);
    else if (k === 'ArrowUp' || k === 'KeyW' || k === 'Space') pular(); else if (k === 'ArrowDown' || k === 'KeyS') rolar();
    else if (k === 'KeyE') usarPrancha(); else if (k === 'KeyP' || k === 'Escape') pausar();
  } else if (J.modo === 'pausa' && !$('pausa').hidden && !e.repeat && (k === 'KeyP' || k === 'Escape')) continuar();
  else if (J.modo === 'menu' && !$('menu').hidden && !e.repeat && (k === 'Enter' || k === 'Space') && !e.target.closest('button')){ e.preventDefault(); jogar(); }
  else if (k === 'Escape'){ const b = document.querySelector('.screen:not([hidden]) [data-back]'); if (b) b.click(); }
});
const toques = new Map();
bPrancha.addEventListener('pointerup', e => { const t = toques.get(e.pointerId); if (!(t && t.feito)) usarPrancha(); toques.delete(e.pointerId); });
bPrancha.addEventListener('click', e => { if (!e.detail) usarPrancha(); });   // leitor de tela
bPrancha.addEventListener('mousedown', e => e.preventDefault());
// Cada dedo guarda seu próprio gesto: um pode trocar de trilho enquanto outro usa a prancha.
for (const alvo of [palco, bPrancha]){
alvo.addEventListener('pointerdown', e => {
  toques.set(e.pointerId, { x:e.clientX, y:e.clientY, id:e.pointerId, alvo });
  try { alvo.setPointerCapture(e.pointerId); } catch {}
});
alvo.addEventListener('pointermove', e => {
  const t = toques.get(e.pointerId);
  if (!t || t.alvo !== alvo) return;
  const dx = e.clientX-t.x, dy = e.clientY-t.y, ax = Math.abs(dx), ay = Math.abs(dy), maior = Math.max(ax,ay);
  // Responde quando a direção fica clara; diagonais pedem um pouco mais de movimento.
  if (maior < (maior > Math.min(ax,ay)*1.6 ? 14 : 26)) return;
  const d = ax > ay ? Math.sign(dx) : Math.sign(dy)*2;
  // O mesmo dedo só repete a direção com um arrasto novo e longo.
  if (d === t.feito){ if (e.timeStamp-t.quando < 300){ t.x = e.clientX; t.y = e.clientY; return; } if (maior < 80) return; }
  if (ax > ay) mover(d); else if (dy < 0) pular(); else rolar();
  t.feito = d; t.quando = e.timeStamp; t.x = e.clientX; t.y = e.clientY;
});
for (const n of ['pointerup','pointercancel','lostpointercapture']) alvo.addEventListener(n, e => {
  const t = toques.get(e.pointerId); if (t && t.alvo === alvo) toques.delete(e.pointerId);
});
}

/* ============ Simulação ============ */
const PASSO = 1/120;
function simula(dt){
  J.t += dt; J.vel = velEm(J.t)*Math.min(1, .5 + J.t*.9); J.s += J.vel*dt;
  if (J.prancha > 0){ J.prancha -= dt; if (J.prancha <= 0){ largaPrancha(); som.fx('desce'); sopra(J.x, 4, .2, J.y); } }
  else if (J.espera > 0){ J.espera -= dt; if (J.espera <= 0){ J.espera = 0; som.fx('pronta'); pintaPrancha(); } }
  if (J.resgate){ J.inv = Math.max(J.inv, J.t+.8); if (J.noChao && J.y < .5) J.resgate = false; }   // jogado para cima do trem: protegido até voltar ao chão
  const dx = px(J.pista)-J.x; { const p = clamp(Math.abs(dx)*TROCA.k, TROCA.min, TROCA.max)*dt; J.x += clamp(dx, -p, p); } if (J.quer){ J.querT -= dt; if (J.querT <= 0) J.quer = 0; else if (!barrado(J.pista+J.quer)){ const q = J.quer; J.quer = 0; mover(q); } }
  J.buffer -= dt; J.rola = Math.max(0, J.rola-dt);
  // altura do piso sob os pés: chão, rampa ou teto de trem
  let piso = 0; for (const e of itens){ if ((e.t !== 'trem' && e.t !== 'rampa') || Math.abs(px(e.l)-J.x) > 1.22) continue; const z = frente(e); if (z < -.35 || z-e.len > .3) continue;
    if (e.t === 'rampa'){ if (z > 0) piso = Math.max(piso, Math.min(1, z/RAMPA)*TETO); } else if (J.y > TETO-.7) piso = TETO; }
  J.piso = piso; J.coiote -= dt;
  if (J.noChao){ if (piso < J.y-.02){ J.noChao = false; J.vy = 0; J.coiote = .12; } else { if (piso > .3 && J.y <= .3) som.fx('sobe'); J.y = piso; } }
  if (J.buffer > 0 && (J.noChao || J.coiote > 0)){ J.coiote = 0; J.vy = ALT.V; J.noChao = false; J.rola = 0; J.buffer = 0; J.mergulho = false; som.fx('pulo'); }
  if (!J.noChao){ J.vy -= ALT.G*dt; J.y += J.vy*dt; if (J.y <= piso && J.vy > 0) J.y = piso; else if (J.y <= piso){ if (J.vy < -4){ sopra(J.x, 3, .24, piso); if (J.vy < -19) som.fx('pousa'); } J.y = piso; J.vy = 0; J.noChao = true; if (J.mergulho){ J.rola = ROLA; J.mergulho = false; som.fx('rola'); } } }
  const pe = J.y, topo = J.y + (J.rola > 0 ? .8 : 1.6);
  for (const e of itens){
    const z = frente(e); if (z < -1.2) continue;
    if (z > .7 && !e.viu){ e.viu = true; if (e.t === 'moeda' && !e.pega) J.evitadas++;
      if (!(pegaveis() && e.t === 'moeda') && !e.alto && e.t !== 'rampa' && J.y < 2 && e.y !== TETO+.78 && J.trocaDe === e.l && J.pista !== e.l && J.t-J.trocaT < .36 && J.t-J.trizT > .7){ J.combo = J.t-J.trizT < 7 ? J.combo+1 : 1; J.trizT = J.t; J.triz++; quase(); } }
    if (e.t === 'moeda' && pegaveis()){ if (!e.pega && z > -.9 && z < .8 && Math.abs(px(e.l)-J.x) < 1 && pe < e.y+.45 && topo > e.y-.55) pega(e); continue; }
    if (Math.abs(px(e.l)-J.x) > (e.t === 'trem' ? 1.3 : e.t === 'moeda' ? .5 : 1.2)) continue;
    if (e.t === 'moeda'){ if (Math.abs(z) < .42 && pe < e.y-.1 && topo > e.y-.3) { e.pega = true; if (acerta('moeda', e)) return;; } }
    else if (e.t === 'rampa') continue;
    else if (e.t === 'trem'){ if (J.y < TETO-.7 && z > -.35 && z-e.len < .3 && acerta('trem', e)) return; if (e.k && !e.toca && z > -60){ e.toca = true; som.fx('buzina'); } }
    else if (Math.abs(z) < .4 && (e.t === 'baixa' ? pe < .4 : topo > 1.35 && pe < 2.7) && acerta('barreira', e)) return;
  }
}
// bateu: acaba a corrida; os códigos IMORTAL e VIDAEXTRA foram removidos.
function acerta(causa, e){
  if (e.passou || J.t < J.inv){ e.passou = true; if (causa === 'trem') J.inv = Math.max(J.inv, J.t+.35); return false; }
  if (J.prancha > 0){
    largaPrancha(); e.passou = true; J.inv = J.t+2; J.treme = .45; som.fx('quebra'); estoura(J.x, J.y+.6, -.4, '#5bc4e8'); if (vibrar && navigator.vibrate) navigator.vibrate(80); aviso('A prancha te salvou!');
    if (causa === 'trem') Object.assign(J, { vy:21.5, noChao:false, rola:0, buffer:0, coiote:0, mergulho:false, resgate:true });
    return false;
  }
  fim(causa, e); return true;
}
function pega(e){
  e.pega = true; J.moedas++; J.serie = J.t-J.pegouT < .7 ? J.serie+1 : 0; if (J.t-J.pegouT > .055 || !J.serie) som.fx('pega', Math.floor(J.serie/2)); J.pegouT = J.t; brilha(px(e.l), e.y);
  if (J.moedas%100 === 0){ aviso(`${num(J.moedas)} moedas!`); som.fx('marca'); }
}
function povoa(menu){ while (G.prox < J.s + 175) if (partida && !menu) mp.linha(); else novaLinha(menu); varre(menu ? 130 : 14); }
function varre(lim){ let n = 0; for (let i=0;i<itens.length;i++){ const e = itens[i]; if (frente(e)-e.len > lim) devolve(e); else itens[n++] = e; } itens.length = n; }

function fim(causa, e){
  J.modo = 'queda'; J.causa = causa; if (partida) mp.morri(); J.morto = 0; J.treme = causa === 'trem' ? .8 : .4; som.musica(false);
  if (causa === 'moeda'){ som.fx('moeda'); estoura(J.x, e.y, -.2, '#ffc62b'); } else { som.fx('trem'); estoura(J.x, J.y+1, -.4, '#fff3da'); }
  const f = $('flash'); f.style.background = causa === 'moeda' ? 'var(--sun)' : 'var(--flame)'; f.classList.remove('on'); void f.offsetWidth; if (!calm) f.classList.add('on');
  if (vibrar && navigator.vibrate) navigator.vibrate(causa === 'trem' ? 180 : 70);
}

/* ============ Animação do corredor e câmera ============ */
const cam = { p:new T.Vector3(3.4,2.1,5.2), a:new T.Vector3(0,1.2,-3), fov:50 }, _p = new T.Vector3(), _a = new T.Vector3();
Object.assign(anima, { monta:0, vira:false, mola:0, queda:0, chao:true, lado:0, ar:false, surfa:false, pulos:0 });
// escolhe a cara do Nico conforme o que está acontecendo
function expressao(agora, u){
  const pis = agora%3.1, pisca = pis < .05 || (pis > .13 && pis < .18) ? 'meia' : pis < .13 ? 'pisca' : null; let c;
  if (J.modo === 'queda' || J.modo === 'fim') c = J.causa === 'moeda' ? (J.morto < .35 ? 'susto' : (agora%2.6) < .5 ? 'chora' : 'triste') : J.morto < .12 ? 'susto' : 'tonto';
  else if (u >= 0) c = u < .3 ? 'feliz' : u < .38 ? 'piscadela' : 'foco';
  else if (J.modo === 'menu'){ const m = agora%11; c = m > 8.2 && m < 10.2 ? 'feliz' : m > 5 && m < 5.7 ? 'piscadela' : pisca || (m > 1.6 && m < 2.7 ? 'esquerda' : m > 3.2 && m < 4.2 ? 'direita' : 'normal'); }
  else c = !J.noChao || J.prancha > 0 || J.t-J.pegouT < .5 ? 'feliz' : 'foco';
  cara(c); zonzo.visible = c === 'tonto'; if (zonzo.visible) zonzo.rotation.z = agora*4.5;
}
function anima(dt, agora){
  const u = J.largada ? clamp((performance.now()-J.largada)/(PASSO_LARGADA*3), 0, 1) : -1;
  if (J.modo === 'jogo' || J.modo === 'menu') J.fase += dt*(8+J.vel*.32);
  const w = Math.sin(J.fase), c = Math.cos(J.fase), k = Math.min(1, dt*24), voa = J.prancha > 0;
  heroi.position.set(J.x, J.y, 0); mancha.position.set(J.x, J.piso+.22, .1); mancha.scale.setScalar(clamp(1-(J.y-J.piso)*.18, .35, 1));
  if (J.bate > 0){ J.bate -= dt; heroi.position.x += Math.sin(clamp(J.bate/.2,0,1)*Math.PI)*.3*J.batePara; }
  J.inclina *= Math.exp(-dt*8); const alvoGiro = -J.inclina*.62, kg = 1-Math.exp(-dt*34); heroi.rotation.y = lerp(heroi.rotation.y, alvoGiro, kg); heroi.rotation.z = lerp(heroi.rotation.z, alvoGiro*.5, kg);
  const P = (o, x, b, pe) => { o.rotation.x = lerp(o.rotation.x, x, k); if (b !== undefined) o.b.rotation.x = lerp(o.b.rotation.x, b, k); if (o.p) o.p.rotation.x = lerp(o.p.rotation.x, pe || 0, k); };
  // amassa ao cair e estica ao pular
  if (J.noChao && !anima.chao) anima.mola = -Math.min(1, anima.queda/16); else if (!J.noChao && anima.chao && J.vy > 5){ anima.mola = .7; anima.vira = voa && !calm; }
  anima.queda = J.noChao ? 0 : Math.max(0, -J.vy); anima.chao = J.noChao; anima.mola *= Math.exp(-dt*11);
  corpo.scale.set(1-anima.mola*.09, 1+anima.mola*.15, 1-anima.mola*.09); corpo.rotation.y = lerp(corpo.rotation.y, voa ? -1.05 : 0, voa ? k*.7 : k); corpo.rotation.z = lerp(corpo.rotation.z, 0, k); let by = 0, bolinha = 0;
  { const correndo = !voa && J.noChao && (J.modo === 'jogo' || J.modo === 'menu'); // mochila e chaveiro balançam com atraso
    mochila.rotation.x = lerp(mochila.rotation.x, correndo ? -.05+Math.cos(J.fase*2-.7)*.07 : J.noChao ? 0 : clamp(J.vy*.014, -.2, .1)*-1, k); mochila.position.y = .56+(correndo ? Math.sin(J.fase*2-.9)*.012 : 0);
    chaveiro.rotation.z = Math.sin(J.fase-.8)*.5*(correndo ? 1 : .2)-heroi.rotation.y*1.2; chaveiro.rotation.x = -.15-Math.max(0, Math.sin(J.fase*2))*.35; expressao(agora, u); const bal = correndo ? 1 : .3; cabelo.rotation.x = lerp(cabelo.rotation.x, Math.sin(J.fase*2-1.1)*.035*bal + (J.noChao ? 0 : clamp(-J.vy*.006,-.07,.1)), k); cabelo.rotation.z = Math.sin(J.fase-.9)*.03*bal + J.inclina*.06; cabelo.scale.y = 1+Math.sin(J.fase*2-1.4)*.018*bal; }
  for (const [i,b] of bracos.entries()) b.rotation.z = lerp(b.rotation.z, (i ? 1 : -1)*(voa ? (J.rola > 0 ? .5 : J.noChao ? .95 : 1.4) : J.noChao ? .13 : .5), k);
  for (const [i,p] of pernas.entries()){ const z = voa ? (i ? .4 : -.4) : 0; p.rotation.z = lerp(p.rotation.z, z, k*.6); p.p.rotation.z = lerp(p.p.rotation.z, -z, k*.6); }
  heroi.rotation.x = lerp(heroi.rotation.x, voa && !J.noChao ? clamp(J.vy*.014, -.22, .24) : 0, k*.6);
  anima.monta = voa ? lerp(anima.monta, 1, Math.min(1, dt*16)) : J.modo === 'jogo' && !(J.t < J.inv) ? lerp(anima.monta, 0, Math.min(1, dt*18)) : 0;
  const alturaP = PRANCHA.altura+Math.sin(agora*5.2)*.025*(J.noChao ? 1 : 0); let flip = 0;
  if ((skate.visible = anima.monta > .03 && (calm || !voa || J.prancha > 1.6 || Math.sin(J.prancha*24) > -.45))){ // a prancha dá uma volta completa em cada pulo
    if (J.noChao) anima.vira = false; const q = anima.vira ? clamp((ALT.V-J.vy)/(ALT.V*1.6), 0, 1) : 0; flip = Math.sin(q*Math.PI); skate.rotation.z = q*Math.PI*2 - J.inclina*.25; skate.position.y = alturaP-flip*.2; skate.scale.setScalar(anima.monta);
    skate.brilho.visible = skate.jato.visible = !flip; skate.jato.scale.z = 1+Math.sin(agora*41)*.12; }
  costas.visible = anima.monta < .4;
  if (J.modo === 'queda' || J.modo === 'fim'){
    const q = clamp(J.morto*2.6, 0, 1);
    if (J.causa === 'moeda'){ corpo.rotation.x = lerp(corpo.rotation.x, 0, k); const g = sobe(J.morto, .12, .5); corpo.rotation.y = -g*2.75; by = Math.sin(g*Math.PI)*.22 - g*.02; heroi.position.y = lerp(J.y, J.piso, clamp(J.morto*3,0,1)); const m = Math.sin(agora*3)*.04; P(tronco, -.1*g+m*.5); P(cabeca, .02+m); cabeca.rotation.z = Math.sin(agora*3)*.09*g; for (const [i,b] of bracos.entries()){ P(b, 2.55*g+.1, 1.75*g+.1); b.rotation.z = (i ? 1 : -1)*(.13+.42*g); } P(pernas[0], .12, -.12); P(pernas[1], -.1, -.1); }
    else { corpo.rotation.x = q*1.45; by = q*.22; heroi.position.y = J.y*(1-q); heroi.position.z = q*1.1; P(tronco, 0); P(cabeca, .34); P(bracos[0], 2.6, .2); P(bracos[1], 2.4, .3); P(pernas[0], .3, -.3); P(pernas[1], -.2, -.2); }
  } else if (u >= 0){
    corpo.rotation.x = 0; tronco.rotation.y = lerp(tronco.rotation.y, 0, k); cabeca.rotation.z = 0;
    if (u < .36){ // acena para a câmera, dando pulinhos
      by = Math.abs(Math.sin(agora*9))*.09; P(tronco, 0); P(cabeca, .05); P(bracos[0], .15, .9); P(bracos[1], 2.85, .3); bracos[1].rotation.z = .62+Math.sin(agora*15)*.3; P(pernas[0], .08, -.12); P(pernas[1], -.08, -.12);
    } else { // posição de largada: abaixa e vai inclinando
      const q = T.MathUtils.smoothstep(u, .36, .95); by = -.1 - q*.09 + Math.sin(agora*7)*.012; P(tronco, -.35-q*.4); P(cabeca, .3+q*.3); P(bracos[0], 1.1, 1.35); P(bracos[1], -.95, 1.2); P(pernas[0], .95+q*.12, -1.2-q*.1); P(pernas[1], -.35-q*.12, -.55); }
  } else if (voa){ // em cima da prancha: de lado, joelhos dobrados; para passar por baixo, agacha
    anima.ar = false; corpo.rotation.x = 0; tronco.rotation.y = lerp(tronco.rotation.y, 0, k); const m = Math.sin(agora*3.6), baixo = J.rola > 0;
    if (baixo){ P(tronco, -1.05); P(cabeca, .75); P(bracos[0], .9, .9); P(bracos[1], .7, .9); for (const p of pernas) P(p, 1.75, -2.45, .6); corpo.scale.multiplyScalar(.9); }
    else { const ar = J.noChao ? 0 : 1; P(tronco, -.3+m*.03); P(cabeca, .16); P(bracos[0], .25+m*.1, .35); P(bracos[1], .05-m*.12, .45); for (const p of pernas) P(p, .68+ar*.35+flip*.25, -1.15-ar*.35-flip*.35, .45); }
    const p = pernas[0], a = p.rotation.x, b = a+p.b.rotation.x; by = anima.monta*(alturaP+.04) + (((.36*Math.cos(a)+.3*Math.cos(b))*Math.cos(p.rotation.z)+.134)-.794)*corpo.scale.y;
  } else if (J.rola > 0){
    const f = clamp((1-J.rola/ROLA)/.88, 0, 1); bolinha = Math.min(1, (ROLA-J.rola)/.07, J.rola/.13); corpo.rotation.x = -f*Math.PI*2; by = 0; corpo.scale.setScalar(1-.2*bolinha);
    if (f < .93){ P(tronco, -1.25); P(cabeca, -.95); P(bracos[0], 1.25, 1.7); P(bracos[1], 1.25, 1.7); P(pernas[0], 2.15, -2.25, -.4); P(pernas[1], 2.0, -2.25, -.4); }
    else { P(tronco, -.4); P(cabeca, .3); P(bracos[0], .8, 1.4); P(bracos[1], -.7, 1.3); P(pernas[0], 1.1, -1.4); P(pernas[1], -.2, -.8); }
  } else {
    corpo.rotation.x = 0;
    if (!J.noChao){ // no ar: sobe com o joelho alto, desce abrindo as pernas; alterna o lado a cada pulo
      const q = clamp(J.vy/ALT.V, -1, 1), l = anima.lado, sobe = Math.max(0,q), cai = Math.max(0,-q); if (!anima.ar){ anima.ar = true; anima.lado = 1-l; anima.surfa = ++anima.pulos%3 === 0; }
      if (anima.surfa){ // surfando no ar: de lado, joelhos dobrados e braços abertos
        corpo.rotation.y = lerp(corpo.rotation.y, -1.05, Math.min(1, dt*30)); P(tronco, -.22); P(cabeca, .12); P(bracos[0], .15, .35); P(bracos[1], .1, .35); bracos[0].rotation.z = lerp(bracos[0].rotation.z, -1.45, k); bracos[1].rotation.z = lerp(bracos[1].rotation.z, 1.35, k); tronco.rotation.y = lerp(tronco.rotation.y, 0, k);
        P(pernas[0], .95-cai*.4, -1.25+cai*.7, .1); P(pernas[1], .55-cai*.4, -1.25+cai*.7, .1); pernas[0].rotation.z = lerp(pernas[0].rotation.z, -.42, k); pernas[1].rotation.z = lerp(pernas[1].rotation.z, .42, k); }
      else {
      P(tronco, -.16-cai*.1); P(cabeca, .12+cai*.18); P(bracos[l], 2.3+cai*.5, .35); P(bracos[1-l], -.9+cai*1.6, .7); tronco.rotation.y = lerp(tronco.rotation.y, (l ? -1 : 1)*.18, k);
      P(pernas[l], 1.45-cai*.85, -1.6+cai*1.15, -.25+cai*.3); P(pernas[1-l], -.5+cai*.45, -.55-cai*.35, -.6+cai*.5); } }
    else { // corrida: joelho dobra na passada, pé assenta no chão, quadril e ombros giram ao contrário
      anima.ar = false; const f = clamp((J.vel-12)/20, 0, 1);
      P(tronco, -.17-f*.13); P(cabeca, .13+f*.12+Math.sin(J.fase*2+.6)*.025);
      [w,-w].forEach((v,i) => { const m = i ? c : -c; P(bracos[i], v*(.95+f*.2)-.1, 1.45+v*.35); const coxa = -v*(.92+f*.16)+.2, jo = -(.2+1.55*Math.max(0, m*.82+.18)**1.15); P(pernas[i], coxa, jo, m > 0 ? -.5*m : clamp(-(coxa+jo)*.8, -.35, .5)); });
      if (J.modo === 'menu' && agora%11 > 8.2 && agora%11 < 10.2){ P(bracos[1], 2.7+Math.sin(agora*15)*.2, .4+Math.sin(agora*15)*.35); P(bracos[1], 2.7+Math.sin(agora*15)*.2, .4+Math.sin(agora*15)*.35); }
      by = Math.abs(Math.cos(J.fase-.25))*.1-.02; tronco.rotation.y = w*.2; corpo.rotation.y = -w*.09; corpo.rotation.z = c*.025; cabeca.rotation.y = 0; }
  }
  if (J.modo === 'menu'){ cabeca.rotation.y = Math.sin(agora*.7)*.22 - .16; cabeca.rotation.z = Math.sin(agora*.9)*.05; } else { cabeca.rotation.y = lerp(cabeca.rotation.y, u >= 0 && u < .4 ? -.45 : voa ? .85 : !J.noChao && anima.surfa && J.modo === 'jogo' ? .8 : 0, k); if (J.modo !== 'queda' && J.modo !== 'fim') cabeca.rotation.z = 0; }
  // rolagem gira em torno do centro do corpo, não dos pés
  if (bolinha > 0){ const a = corpo.rotation.x, c = Math.cos(a), q = Math.sin(a), e = corpo.scale.y, cy = .97*e, cz = -.46*e; corpo.position.y = bolinha*(.6-(cy*c-cz*q)); corpo.position.z = -bolinha*(cy*q+cz*c); } else { corpo.position.y = by; corpo.position.z = 0; }

  if (giraT > 0){ giraT = Math.max(0, giraT-dt/(capa.visible ? 2 : 1)); heroi.rotation.y = giraT && !calm ? T.MathUtils.smoothstep(1-giraT, 0, 1)*Math.PI*2 : 0; }
  const asp = camera.aspect, retrato = asp < 1;
  let fov;
  if (J.modo === 'menu'){
    if (vitrine && retrato){ const d = tem('CABECAO') ? 9.8 : 8.8; _p.set(0, 1.9, -d); _a.set(0, 1.2-.215*d, 0); fov = 50; }
    else if (retrato){ _p.set(.72, 2.35, -7.6); _a.set(.34, 2.65, 0); fov = 50; } else { _p.set(.8, 1.75, -4); fov = 44;
      const larg = palco.clientWidth || innerWidth, meio = vitrine ? .56 : Math.min(.74, (1 + (larg < 1000 && asp > 1.6 ? 340 : 440)/larg)/2);   // o Nico fica no meio do espaço à direita dos botões
      _a.set(.8 + 6.2*Math.tan(Math.atan(meio*.404*asp) - .197), 1.1, 2.2); }
    _p.x += Math.sin(agora*.4)*.1;   // a câmera fica sempre no trilho do meio (até .9): os trens dos lados começam em 1.3 e passam sem encostar
  } else {
    J.alt = lerp(J.alt, J.piso, Math.min(1, dt*(J.piso > J.alt ? 9 : 5))); const pulo = J.y-J.alt;
    _p.set(J.x*.72, 4.9 + J.alt*.8 + pulo*.18, retrato ? 8.2 : 7.3); _a.set(J.x*.6, 1.5 + J.alt*.7 + pulo*.1, -9);
    fov = (retrato ? 74 : FOV_BASE) + (calm ? 0 : clamp((J.vel-15)*.35, 0, 8));
    if (J.modo === 'queda' || J.modo === 'fim'){ const mo = J.causa === 'moeda'; _p.set(J.x*.8+(J.piso > 1 ? 0 : mo ? .9 : .6), (mo ? 2.3 : 3.5)+J.piso, mo ? 4.6 : 5); _a.set(J.x, (mo ? 1 : .4)+J.piso, mo ? -1 : 0); fov = retrato ? 62 : 50; }
  }
  if (u >= 0 && !calm){ // giro: começa de frente para o Nico e termina atrás dele
    const q = T.MathUtils.smootherstep(u, .12, 1), a = (1-q)*2.55, d = lerp(retrato ? 5.6 : 4.5, _p.z, q);
    _a.set(0, lerp(retrato ? 1.9 : 1.75, _a.y, q), -9*q*q); _p.set(Math.min(3.1, Math.sin(a)*d), lerp(1.25, _p.y, q), Math.cos(a)*d); fov = lerp(54, fov, q); cam.corta = true;
    luz.position.z = lerp(-9, 9, q); luz2.position.z = luz3.position.z = lerp(-7, 5, q);
  }
  const kc = cam.corta ? 1 : 1-Math.exp(-dt*(J.modo === 'jogo' ? 17 : 4)); cam.p.lerp(_p, kc); cam.a.lerp(_a, kc); cam.fov = cam.corta ? fov : lerp(cam.fov, fov, kc*.5); cam.corta = false;
  camera.position.copy(cam.p);
  if (J.treme > 0){ J.treme -= dt; if (!calm){ const q = Math.max(0,J.treme)*.5; camera.position.x += rnd(-q,q); camera.position.y += rnd(-q,q); } }
  camera.lookAt(cam.a); if (Math.abs(camera.fov-cam.fov) > .01){ camera.fov = cam.fov; camera.updateProjectionMatrix(); }
}

function desenhaItens(agora){
  let n = 0, m = 0, na = 0; const A = moedas.instanceMatrix.array, B = moedas2.instanceMatrix.array, lim = -30*detalhe;
  for (const e of itens){ const z = frente(e);
    if (e.t === 'moeda'){ if (e.pega || z < -150) continue; const perto = z > lim, M = perto ? A : B; if ((perto ? n : m) >= MAXM) continue;
      const o = (perto ? n++ : m++)*16, r = agora*3.2+e.d*.35, c = Math.cos(r), s = Math.sin(r); // giro escrito direto na matriz
      M[o] = c; M[o+1] = 0; M[o+2] = -s; M[o+3] = 0; M[o+4] = 0; M[o+5] = 1; M[o+6] = 0; M[o+7] = 0; M[o+8] = s; M[o+9] = 0; M[o+10] = c; M[o+11] = 0; M[o+12] = px(e.l); M[o+13] = e.y + Math.sin(agora*3+e.d*.5)*.05; M[o+14] = z; M[o+15] = 1;
      if (e.alto && na < 80){ _o.position.set(M[o+12], M[o+13], z); _o.rotation.set(0,0,0); _o.scale.set(1, 1.1+Math.sin(agora*14+e.d)*.75, 1); _o.updateMatrix(); asas.setMatrixAt(na++, _o.matrix); } }
    else { e.m.position.set(px(e.l), 0, z);
      if (e.t === 'trem') for (let i=0;i<3;i++){ const v = e.m.vagoes[i]; v.pintura.visible = z+v.position.z > -78*detalhe; if (e.k){ v.position.y = Math.abs(Math.sin(agora*15+i*1.3))*.035; v.rotation.z = Math.sin(agora*7+i)*.009; } } }
  }
  asas.count = na; moedas.count = n; moedas2.count = m;
  for (const [o,q] of [[asas,na],[moedas,n],[moedas2,m]]) if (q){ const a = o.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, q*16); a.needsUpdate = true; }
}
function desenhaPart(dt){
  if (!part.visible) return; pVida -= dt; if (pVida <= 0){ part.visible = false; return; }
  ps.forEach((q,i) => { q.v.y -= 22*dt; q.p.addScaledVector(q.v, dt); if (q.p.y < .15){ q.p.y = .15; q.v.y *= -.45; } _o.position.copy(q.p); _o.rotation.set(q.p.x*3, q.p.y*4, i); _o.scale.setScalar(clamp(pVida,0,1)); _o.updateMatrix(); part.setMatrixAt(i, _o.matrix); });
  part.instanceMatrix.needsUpdate = true;
}

/* ============ Laço principal ============ */
// Desenha uma vez tudo o que pode aparecer (cenários, trens, moedas, efeitos), para nada ser enviado
// à placa de vídeo no meio da corrida: era isso que causava engasgos.
function aquece(){
  const g = new T.Group(), poe1 = (geo, mat, s) => { const m = new T.Mesh(geo, mat); m.castShadow = !!s; m.receiveShadow = true; m.frustumCulled = false; g.add(m); };
  for (const m of MODELOT){ for (const v of m.v){ poe1(v.lata, LATA, 1); if (v.vidro) poe1(v.vidro, VIDROT); poe1(v.pintura, PINTURA); } poe1(m.luz, FAROL); }
  for (const c of CARGA){ poe1(c.lata, LATA, 1); poe1(c.pintura, PINTURA); } poe1(geoClarao, CLARAO); for (const q of [geoBaixa, geoAlta, geoRampa]) poe1(q, MAT, 1);
  const cen = Object.values(MODELOS).flat(), vis = cen.map(b => !!b.parent && b.visible), inst = [moedas, moedas2, asas, part, brilhos, poeira, vento, aves], ant = inst.map(o => [o.count, o.visible]); if (NATAL){ poe1(geoLuzTrem[2], PISCA); poe1(geoGuirTrem, MAT); }
  cen.forEach(b => { b.visible = true; if (!b.parent) scene.add(b); }); inst.forEach(o => { o.count = Math.max(1, o.count); o.visible = true; }); zonzo.visible = skate.visible = true; const comCapa = capa.visible; capa.visible = true; const nt = [...estrelas, lua, vagas]; nt.forEach(o => o.visible = true); POCA.visible = true; scene.add(g);
  for (const o of heroi.children) o.traverse(m => { if (m.isMesh) m.frustumCulled = false; });
  renderer.render(scene, camera); scene.remove(g); zonzo.visible = skate.visible = false; capa.visible = comCapa; nt.forEach(o => o.visible = false); POCA.visible = false; cen.forEach((b,i) => b.visible = vis[i]); inst.forEach((o,i) => { [o.count, o.visible] = ant[i]; });
  for (const [t,n] of [['trem',9],['baixa',9],['alta',8],['rampa',5]]) while (reserva[t].length < n && !aquece.pronto){ const l = reserva[t]; reserva[t] = []; const m = pegaMalha(t); m.visible = false; l.push(m); reserva[t] = l; }
  aquece.pronto = true;
}
function aplicaNivel(n){
  nivel = n; detalhe = [1, .8, .5][n]; mancha.visible = !SOMBRA[n]; luz.castShadow = !!SOMBRA[n];
  if (SOMBRA[n] && luz.shadow.mapSize.x !== SOMBRA[n]){ luz.shadow.mapSize.set(SOMBRA[n], SOMBRA[n]); if (luz.shadow.map){ luz.shadow.map.dispose(); luz.shadow.map = null; } }
  nitidez(Math.min(devicePixelRatio || 1, NITIDEZ[n]));
}
function nitidez(q){ qualidade = q; renderer.setPixelRatio(q); sujo = true; }
function escolheNivel(){ const g0 = db.get('nivel', TOQUE ? 1 : 0); aplicaNivel(grafico === 'leve' ? 2 : grafico === 'bonito' ? 0 : [0,1,2].includes(g0) ? g0 : 1); medidor.zera(); }
// Mede o tempo típico entre quadros (mediana) em janelas de 45 quadros.
const medidor = { v:new Float32Array(45), n:0, pula:30, antes:0, de:0, fim:false, zera(){ this.n = 0; this.pula = 30; this.antes = 0; this.fim = false; },
  soma(ms){ if (this.pula > 0){ this.pula--; return 0; } this.v[this.n++] = ms; if (this.n < 45) return 0; this.n = 0; return this.v.slice().sort()[22]; } };
function ajusta(ms){
  if (grafico !== 'auto' || ms > 300) return;
  if (J.modo === 'menu' && !medidor.fim){ const m = medidor.soma(ms); if (!m) return;
    if (medidor.antes && m > medidor.antes*.9){ // baixar não ajudou: o limite é da tela (ex.: economia de bateria), então volta
      aplicaNivel(medidor.de); aquece(); medidor.fim = true; return; }
    if (m > 21 && nivel < 2){ medidor.antes = m; medidor.de = nivel; aplicaNivel(nivel+1); aquece(); medidor.pula = 25; return; }
    medidor.fim = true; db.set('nivel', nivel); }
  else if (J.modo === 'jogo' && !medidor.preso){ const m = medidor.soma(ms); if (!m) return;
    if (medidor.correu && m > medidor.correu*.94){ medidor.preso = true; nitidez(medidor.nit); return; }   // não adiantou: para de mexer na imagem
    medidor.correu = 0; if (m > 21 && qualidade > .75){ medidor.correu = m; medidor.nit = qualidade; nitidez(Math.max(.75, qualidade*.8)); medidor.pula = 10; } }
}
let ultimo = performance.now(), sujo = true;
function quadro(agora){
  requestAnimationFrame(quadro);
  const bruto = (agora-ultimo)/1000, dt = clamp(bruto, 0, .5); ultimo = agora; const seg = agora/1000;   // tempo real respeitado mesmo com FPS baixo (era .05: em aparelho fraco o jogo andava em camera lenta); a simulacao fatia em PASSO em quadroJogo
  ajusta(bruto*1000);
  if (emite && J.modo === 'pausa') emite.quadro(agora);
  if (J.modo === 'pausa' && !sujo) return;   // parado: nada muda, então não gasta bateria redesenhando
  if (J.modo !== 'pausa'){ quadroJogo(dt, seg); if (emite) emite.quadro(agora); }
  sujo = false; renderer.render(scene, camera);
  const cargaEl = $('carga'); if (cargaEl) cargaEl.classList.add('fundo');   // a cena já entrou: tira o fundo azul do carregamento
}
let relogio = 0, barra = -1;   // o placar repinta 16 vezes por segundo, não a cada quadro
// aplica as roupas dos códigos e pisca o Nico enquanto ele está protegido
function veste(){ const c = Object.keys(CODIGOS).find(k => CODIGOS[k].roupa && tem(k)); roupa.uTroca.value = c ? 1 : 0; if (c) ['uBlusa','uTenis','uCalca'].forEach((u,i) => roupa[u].value.set(CODIGOS[c].roupa[i])); cabeca.scale.setScalar(tem('CABECAO') ? 1.55 : 1); capa.visible = !!(c && CODIGOS[c].capa); mochila.visible = !capa.visible && !(c && CODIGOS[c].traje); vesteTraje(heroi, c && CODIGOS[c].traje); }
function vesteNico(seg){
  if (tem('ARCOIRIS')) ['uBlusa','uTenis','uCalca'].forEach((u,i) => roupa[u].value.setHSL((seg*.18+i*.33)%1, .95, .55));
  corpo.visible = calm || J.modo !== 'jogo' || J.t >= J.inv || Math.sin(J.t*38) > -.35;
}
veste();
function quadroJogo(dt, seg){
  if (vendo && assiste.passo(dt)); else if (J.modo === 'jogo'){
    if (partida) dt = mp.acerta(dt);
    const n = Math.max(1, Math.ceil(dt/PASSO-.01)); for (let i=0;i<n && J.modo === 'jogo';i++) simula(dt/n);
    povoa(false); J.ceu = ceuModo === 'dia' ? 0 : J.t; if (Math.abs(J.t-relogio) > .06){ relogio = J.t; placar(); if (J.prancha || J.espera) pintaPrancha(); if (recorde && !J.rec && podePontuar()){ const p = Math.floor(clamp(valor()/recorde*100,0,100)); if (p !== barra){ barra = p; $('best').style.setProperty('--p', p+'%'); } } }
    const m = Math.floor(J.t/30); if (m > J.marco){ J.marco = m; aviso(m%2 ? `${Math.floor(m/2) ? Math.floor(m/2)+' min ' : ''}30 s` : `${m/2} min`); som.fx('marca'); }
    if (recorde && valor() > recorde && !J.rec && podePontuar()){ J.rec = true; $('best').textContent = 'Novo recorde!'; $('best').className = 'rec'; }
  } else if (J.modo === 'menu'){ J.vel = 9; J.s += 9*dt; povoa(true); J.ceu = 0; }
  else if (J.modo === 'queda'){ J.morto += dt; if (J.y > J.piso && J.causa === 'moeda') { J.vy -= ALT.G*dt; J.y = Math.max(J.piso, J.y+J.vy*dt); } if (J.morto > 1.15) mostraFim(); }
  else if (J.modo === 'fim') J.morto += dt;
  { const kz = Math.round(J.s/BLOCO), zn = zona(kz), dentro = zn === 'tunel' && Math.abs(J.s-kz*BLOCO) < 23, q = Math.min(1, dt*5);
    J.tun = lerp(J.tun, dentro && J.modo !== 'menu' ? 1 : 0, q); J.barro = lerp(J.barro, (zn === 'sertao' || zn === 'deserto') ? 1 : 0, q*.4);
    if (J.modo === 'jogo' && zn !== 'tunel' && zn !== J.zona){ J.zona = zn; aviso(NOME[zn]); som.fx('marca'); } }
  if (!calm){ const f = J.modo === 'jogo' ? 1 : .4; curva.value.x = Math.sin(J.s*.0045)*.00042*f; }
  rolaCenario(J.s, dt); desenhaVida(dt, seg); desenhaNatal(seg); desenhaItens(seg); desenhaPart(dt); desenhaBrilhos(dt); anima(dt, seg); if (capa.visible) capa.move(dt, seg); vesteNico(seg); if (partida) mp.desenha(dt, seg); atualizaCeu(J.ceu, dt, seg);
}
function tamanho(){ const w = palco.clientWidth || innerWidth, h = palco.clientHeight || innerHeight; renderer.setSize(w, h, false); camera.aspect = w/h; camera.updateProjectionMatrix(); sujo = true; }
addEventListener('resize', tamanho); tamanho();

/* ============ Fluxo e telas ============ */
const TELAS = ['entrada','conta','menu','perfil','meusTitulos','ranking','pausa','fim','adm','codigos','config','mp','sala','convida','mpFim','mpSai','mega','chat','skins','natal','espiar'];
const meuRecorde = () => {
  if (normal() || !conta || !conta.recordes) return 0;
  const r = conta.recordes[modo];
  return r ? Number(modo === 'yes' ? r.moedas : r.ms) || 0 : 0;
};
// Só uma corrida válida e elegível pode alterar o recorde local ou ser enviada.
const podePontuar = () => !!conta && !!sessao && !normal() && !(partida && partida.difere);
let recorde = meuRecorde(), volta = 'menu', contaId = 0;
let teclado = false; addEventListener('keydown', () => teclado = true, true); addEventListener('pointerdown', () => teclado = false, true);
function tela(n){ if (vitrine !== (n === 'skins')){ vitrine = n === 'skins'; giraT = 0; } document.documentElement.classList.remove('ja'); if (n === 'menu') pintaPerfil(); const l = document.querySelector('.logo'), d = n === 'menu' ? document.querySelector('#menu .title') : n === 'entrada' ? $('eLogo') : null; if (l && d && l.parentElement !== d) d.append(l); TELAS.forEach(t => $(t).hidden = t !== n); if (n){ const s = $(n), f = s.querySelector('[autofocus]') || (n === 'menu' ? $('bJogar') : s.querySelector('.btn:not([data-back])') || s.querySelector('button')); if (f && teclado) f.focus({ preventScroll:true }); else if (document.activeElement) document.activeElement.blur(); } }
function quase(){ const e = $('triz'); e.textContent = J.combo > 1 ? `Por um triz! x${J.combo}` : 'Por um triz!'; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); som.fx('triz', J.combo); if (vibrar && navigator.vibrate) navigator.vibrate(20); }
const valor = () => yes() ? J.moedas : J.t*1000;   // o que conta para o recorde neste modo
let mostradas = 0;
function placar(){
  if (!yes()){ $('time').textContent = fmt(J.t*1000); if (normal() && J.moedas !== mostradas){ mostradas = J.moedas; $('relo').textContent = num(J.moedas); } return; }
  $('relo').textContent = fmt(J.t*1000); if (J.moedas === mostradas) return;
  mostradas = J.moedas; $('time').textContent = num(J.moedas); if (!calm && J.moedas) $('icoMoeda').animate([{ transform:'scale(1.28)' }, { transform:'none' }], { duration:160, easing:'ease-out' });
}
function aviso(txt){ const e = $('toast'); e.textContent = txt; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
const espera = ms => new Promise(r => setTimeout(r, ms));
// Largada: 3, 2, 1 e "CORRE!". Na largada a câmera gira em volta do Nico; ao voltar da pausa é mais curta e sem giro.
const PASSO_LARGADA = 800, PASSO_VOLTA = 550;
async function contagem(largada){
  const id = ++contaId, e = $('count'), passo = largada ? PASSO_LARGADA : PASSO_VOLTA;
  J.modo = 'conta'; J.largada = largada ? performance.now() : 0; e.hidden = false; e.style.setProperty('--d', passo+'ms');
  for (const n of [3,2,1]){ e.dataset.n = n; som.fx('conta', n); if (vibrar && navigator.vibrate) navigator.vibrate(25); await espera(passo); if (id !== contaId) return; }
  e.dataset.n = 0; som.fx('vai'); if (vibrar && navigator.vibrate) navigator.vibrate(70);
  J.modo = 'jogo'; J.largada = 0; som.musica(true); if (largada) estoura(J.x, .3, .5, '#e8d3ae');
  await espera(850); if (id === contaId) e.hidden = true;
}
async function jogar(){
  if (!conta){ if (sessao){ tela('entrada'); diz('Carregando sua conta…'); try { await atualizaConta(); } catch (e){ diz(falou(e)); return; } tela('menu'); } else { tela('entrada'); diz('Crie uma conta ou entre para jogar.'); return; } }
  Object.assign(medidor, { n:0, pula:60, correu:0, preso:false });
  if (cfgNova && !partida){ cfg = cfgNova; cfgNova = null; }
  som.init(); som.musica(false); tela(null); $('hud').hidden = false;
  if (document.activeElement) document.activeElement.blur();
  J.ritmo = 1;
  Object.assign(J, { t:0, ceu:0, vel:cfg.velInicial*J.ritmo, pista:1, x:0, y:0, vy:0, noChao:true, rola:0, buffer:0, mergulho:false, bate:0, treme:0, marco:0, rec:false, morto:0, piso:0, alt:0, coiote:0, quer:0, querT:0, inclina:0, tun:0, barro:0, zona:'cidade', evitadas:0, moedas:0, serie:0, pegouT:-9, triz:0, combo:0, trizT:-9, trocaT:-9, trocaDe:-1, prancha:0, espera:0, resgate:false, inv:0, });
  ladoMenu(false); cam.p.set(.5, 2.3, 4); cam.a.set(0, 1.2, -4); cam.fov = 60;
  corpo.rotation.x = 0; heroi.position.z = 0; part.visible = false; J.s = 0; limpa(); G.prox = J.s + 48; povoa(false);
  relogio = 0; barra = -1; mostradas = -1; pintaPrancha(); $('hud').classList.toggle('yes', yes()); $('hud').classList.toggle('normal', normal()); placar(); brilhos.visible = false; bs.forEach(q => q.v = 0); $('best').className = ''; $('best').style.setProperty('--p','0%'); $('best').textContent = normal() ? 'Modo Normal' : recorde ? `Recorde ${yes() ? num(recorde) : fmt(recorde)}` : 'Sua primeira corrida'; $('toast').classList.remove('on'); $('triz').classList.remove('on');
  comecaCorrida(); contagem(true); mp.bate();
}
// configurações: valem na hora e ficam salvas
const cheia = () => document.fullscreenElement || document.webkitFullscreenElement;
function pintaConfig(){
  for (const [id, v] of [['sSom', som.ligado], ['sMusica', comMusica], ['sVibra', vibrar], ['sNaoPerturbe', naoPerturbe]]) $(id).setAttribute('aria-checked', v);
  document.querySelectorAll('[data-grafico]').forEach(b => b.setAttribute('aria-pressed', b.dataset.grafico === grafico));
  $('lVibra').hidden = !navigator.vibrate;
  $('bCheia').classList.toggle('ligada', !!cheia()); $('bCheia').setAttribute('aria-label', cheia() ? 'Sair da tela cheia' : 'Tela cheia');
}
$('sSom').onclick = () => { som.alternar(); pintaSom(); pintaConfig(); salvaPreferencias(); };
$('sMusica').onclick = () => { comMusica = !comMusica; pintaConfig(); salvaPreferencias(); };
$('sVibra').onclick = () => { vibrar = !vibrar; if (vibrar && navigator.vibrate) navigator.vibrate(60); pintaConfig(); salvaPreferencias(); };
document.querySelectorAll('[data-grafico]').forEach(b => b.onclick = () => { if (b.dataset.grafico === grafico) return; grafico = b.dataset.grafico; pintaConfig(); escolheNivel(); aquece(); salvaPreferencias(); });
let dicaT = 0; function dica(txt){ const e = $('dica'); e.textContent = txt; e.hidden = false; clearTimeout(dicaT); dicaT = setTimeout(() => e.hidden = true, 6000); }
async function telaCheia(){
  try { if (cheia()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else { const d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen; if (!f) throw 0; await f.call(d, { navigationUI:'hide' }); } }
  catch { dica(/iPhone|iPod/.test(navigator.userAgent) ? 'No iPhone: toque em Compartilhar e depois em “Adicionar à Tela de Início”. O jogo abre em tela cheia por lá.' : 'A tela cheia está bloqueada aqui. Abra o jogo direto no navegador.'); }
}
$('bCheia').onclick = telaCheia;
for (const n of ['fullscreenchange','webkitfullscreenchange']) document.addEventListener(n, () => { pintaConfig(); tamanho(); });
if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) $('bCheia').hidden = true;   // aberto pela tela de início: já está em tela cheia
pintaConfig();
function pausar(){ if (vendo) return; if (partida) return mp.pausa(); if (J.modo !== 'jogo' && J.modo !== 'conta') return; contaId++; $('count').hidden = true; if (J.largada){ J.largada = 0; cam.corta = true; ladoMenu(false); } J.modo = 'pausa'; som.musica(false); tela('pausa'); }
function continuar(){ som.init(); tela(null); if (document.activeElement) document.activeElement.blur(); contagem(false); }
function irMenu(){ if (vendo) assiste.solta(); contaId++; som.musica(false); $('hud').hidden = true; $('count').hidden = true; Object.assign(J, { modo:'menu', largada:0, pista:1, x:0, y:0, vy:0, noChao:true, rola:0, treme:0, t:0, piso:0, alt:0, prancha:0, espera:0, resgate:false }); part.visible = false; J.s = 0; limpa(); G.prox = J.s + 30; tela(conta ? 'menu' : 'entrada'); cam.corta = true; ladoMenu(true); }

// no menu a câmera olha para trás, então luz e morros viram junto
function ladoMenu(m){ fundo.rotation.y = m ? Math.PI : 0; luz.position.z = m ? -11 : 9; luz2.position.z = luz3.position.z = m ? -7 : 5; luz.target.position.z = m ? 7 : -9; }
const CAUSA = { moeda:'Você pegou uma moeda!', trem:'O trem te pegou!', barreira:'Você bateu na barreira!', saiu:'Você saiu da corrida.' };
// a imagem precisou baixar durante a corrida: a próxima já começa um nível mais leve
function alivia(){ if (grafico === 'auto' && nivel < 2 && qualidade < Math.min(devicePixelRatio || 1, NITIDEZ[nivel])*.75){ aplicaNivel(nivel+1); db.set('nivel', nivel); aquece(); } }
function mostraFim(){
  alivia();
  J.modo = 'fim'; const sim = yes(), ms = Math.floor(J.t*1000);
  $('hud').hidden = true; $('fCausa').textContent = CAUSA[J.causa]; $('fTempo').textContent = sim ? num(J.moedas) : fmt(ms); $('fim').classList.toggle('yes', sim);
  $('fDist').textContent = Math.round(J.s).toLocaleString('pt-BR')+' m'; $('fMoedasT').textContent = sim ? 'Tempo' : normal() ? 'Moedas' : 'Moedas evitadas'; $('fMoedas').textContent = sim ? fmt(ms) : normal() ? num(J.moedas) : J.evitadas; $('fTriz').textContent = J.triz;
  const ini = '';
  $('sInfo').textContent = ''; if (normal()) $('fInfo').textContent = 'Modo Normal: não conta no ranking.'; else if (partida && partida.difere) $('sInfo').textContent = 'Esta corrida não entrou no ranking.'; else { const c = corrida; if (c) c.salvando = terminaCorrida(ms, sim ? J.moedas : 0); }
  mp.bate(); if (partida) return mp.mostra(); tela('fim'); if (teclado) $('fDeNovo').focus({ preventScroll:true });
}
const X = '<svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>', SEMFOTO = '<svg class="i" viewBox="0 0 24 24"><path d="M3 9a2 2 0 0 1 2-2h2.500L9 4.500h6L16.500 7H19a2 2 0 0 1 2 2v8.500a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 3l18 18"/></svg>';
// botão que só vale no segundo toque
function confirma(b, txt, faz){ const antes = b.innerHTML; let t; b.onclick = async () => { if (!b.dataset.ok){ b.dataset.ok = 1; b.textContent = txt; b.classList.add('certo'); t = setTimeout(() => { delete b.dataset.ok; b.innerHTML = antes; b.classList.remove('certo'); }, 3500); return; } clearTimeout(t); b.disabled = true; await faz(); b.disabled = false; delete b.dataset.ok; b.innerHTML = antes; b.classList.remove('certo'); }; }
// selos de conta verificada: só o banco decide quem tem (perfis.verificado / x1 / influenciador).
// Quem tem mais de um selo mostra todos lado a lado: o azul primeiro e os outros do lado dele.
const ORDEM_SELOS = ['dev', 'verificado', 'influenciador', 'x1'];
function selosDe(s){
  const lista = [];
  const add = x => { if (!lista.includes(x)) lista.push(x); };
  const de = v => { if (v === true || v === 'verificado') add('verificado'); else if (v === 'influenciador' || v === 'x1' || v === 'dev') add(v); };
  if (Array.isArray(s)) s.forEach(de);
  else if (s && typeof s === 'object'){
    if (Array.isArray(s.selos)) s.selos.forEach(de);
    if (s.desenvolvedor === true) add('dev');
    if (s.influenciador === true) add('influenciador');
    if (s.x1 === true) add('x1');
    if (typeof s.verificado_azul === 'boolean'){ if (s.verificado_azul) add('verificado'); }
    else de(s.verificado);
  } else de(s);
  return ORDEM_SELOS.filter(x => lista.includes(x));
}
function poeNome(el, nome, selo, umaLinha){
  el.textContent = nome;
  const lista = selosDe(selo);
  if (!lista.length) return;
  const i = umaLinha ? 0 : nome.lastIndexOf(' ')+1, fim = document.createElement('span'), txt = document.createElement('span');
  txt.className = 'txt'; txt.textContent = nome.slice(i); fim.className = 'fim'; if (nome.length-i > 11) fim.style.whiteSpace = 'normal'; fim.append(txt); el.replaceChildren(nome.slice(0, i), fim);   // os selos nunca se separam da última palavra
  for (const tipo of lista){
    const v = document.createElement('span');
    v.className = tipo === 'dev' ? 'selo dev' : tipo === 'influenciador' ? 'selo inf' : tipo === 'x1' ? 'selo x1' : 'selo';
    v.setAttribute('role', 'img'); v.setAttribute('aria-label', tipo === 'dev' ? 'Desenvolvedor' : tipo === 'influenciador' ? 'Influenciador' : tipo === 'x1' ? 'Verificado X1' : 'Conta verificada');
    v.title = tipo === 'dev' ? 'Desenvolvedor' : tipo === 'influenciador' ? 'Influenciador' : 'Conta verificada';
    v.innerHTML = tipo === 'dev' ? '<svg viewBox="-1 -1 26 26" aria-hidden="true"><path class="f" d="M9.34 3.82Q12 -0.1 14.66 3.82Q19.11 2.21 18.96 6.95Q23.51 8.26 20.6 12Q23.51 15.74 18.96 17.05Q19.11 21.79 14.66 20.18Q12 24.1 9.34 20.18Q4.89 21.79 5.04 17.05Q0.49 15.74 3.4 12Q0.49 8.26 5.04 6.95Q4.89 2.21 9.34 3.82z"/><path class="v" d="m8.4 9.4-3.1 3.1 3.1 3.1M16.2 9.4l3.1 3.1-3.1 3.1M13.9 8.6l-2.7 7.8"/></svg>' : '<svg viewBox="-1 -1 26 26" aria-hidden="true"><path class="f" d="M9.34 3.82Q12 -0.1 14.66 3.82Q19.11 2.21 18.96 6.95Q23.51 8.26 20.6 12Q23.51 15.74 18.96 17.05Q19.11 21.79 14.66 20.18Q12 24.1 9.34 20.18Q4.89 21.79 5.04 17.05Q0.49 15.74 3.4 12Q0.49 8.26 5.04 6.95Q4.89 2.21 9.34 3.82z"/><path class="b" d="M6.700 9.300a6.200 6.200 0 0 1 6-3.700"/><path class="v" d="m7.900 12.400 2.800 2.800 5.500-5.900"/></svg>';
    fim.append(v);
  }
}
function linhas(ol, apagar, periodo = periodoRanking){
  const deQuem = vista; ol.classList.toggle('yes', vista === 'yes'); ol.replaceChildren(...rankings[periodo][vista].map((r,i) => { const li = document.createElement('li'), a = (c,t) => { const s = document.createElement('span'); s.className = c; s.textContent = t; li.append(s); };
    a('p', i+1); li.append(fotoDe(r)); a('n', ''); poeNome(li.lastChild, r.nome, r); if (r.titulo){ const t = document.createElement('small'); t.textContent = r.titulo; li.lastChild.append(t); } a('s', vista === 'yes' ? num(r.moedas) : fmt(r.ms)); if (conta && r.id === conta.id) li.className = 'me';
    if (apagar){ const bt = (rotulo, icone, txt, faz) => { const b = document.createElement('button'); b.className = 'x'; b.type = 'button'; b.setAttribute('aria-label', rotulo); b.innerHTML = icone; confirma(b, txt, async () => { try { await faz(); await buscaRanking(deQuem, 'geral'); } catch (e){ avisaAdm(falou(e), true); } pintaListaAdm(); }); li.append(b); };
      bt(`Apagar o resultado de ${r.nome}`, X, 'Apagar?', () => rpc('adm_apaga', { p_modo:deQuem, p_jogador:r.id })); }
    return li; }));
}
let buscando = null;   // null, 'indo' ou 'erro'
function pintaRanking(){ pintaModos(); document.querySelectorAll('[data-periodo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.periodo === periodoRanking)); $('rTit').textContent = (periodoRanking === 'semanal' ? 'Semanal · ' : 'Geral · ') + (vista === 'yes' ? 'mais moedas; em empate, quem ficou mais tempo' : 'melhores tempos'); linhas($('lista')); const v = $('vazio'), tem = rankings[periodoRanking][vista].length > 0; v.hidden = tem && buscando !== 'erro';
  v.textContent = buscando === 'erro' ? (tem ? 'Sem internet: esta é a última lista que chegou.' : 'Sem internet. O ranking aparece quando ela voltar.') : buscando ? 'Carregando o ranking…' : `Ninguém ${vista === 'yes' ? 'pegou moeda' : 'marcou tempo'} ainda. O primeiro lugar está livre.`; }
// botões No Coin / Yes Coin: no menu escolhem o modo; no ranking e no painel, só qual lista aparece
function pintaModos(){ document.querySelectorAll('[data-modo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.modo === (b.closest('#menu') ? modo : vista))); const m = document.querySelector('#menu .seg'); m.dataset.v = modo; }
function escolheModo(m, menu){ vista = listaDe(m); if (menu){ modo = m; recorde = meuRecorde(); pintaPerfil(); salvaPreferencias(); } if (!$('ranking').hidden) abreRanking(); else if (!$('adm').hidden) pintaAdm(); else pintaModos(); }
pintaModos();
async function abreRanking(){
  const v = vista, periodo = periodoRanking;
  const mostra = () => { if (vista !== v || periodoRanking !== periodo || $('ranking').hidden) return; pintaRanking(); const me = $('lista').querySelector('.me'); if (me) me.scrollIntoView({ block:'nearest' }); };
  buscando = 'indo'; pintaRanking(); if ($('ranking').hidden) tela('ranking');
  try { await buscaRanking(v, periodo); if (vista === v && periodoRanking === periodo) buscando = null; } catch { if (vista === v && periodoRanking === periodo) buscando = 'erro'; } mostra();
}

document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; som.init(); if (b.id !== 'bSom' && b.id !== 'sSom' && b !== bPrancha) som.fx('clique');
  if (b.dataset.modo) return escolheModo(b.dataset.modo, !!b.closest('#menu'));
  if (b.dataset.periodo){ periodoRanking = b.dataset.periodo === 'semanal' ? 'semanal' : 'geral'; if (!$('ranking').hidden) abreRanking(); else pintaRanking(); salvaPreferencias(); return; }
  if (b.id === 'espAtual') return assiste.abreEspiar();
  if (b.dataset.go){ vista = listaDe(modo); volta = J.modo === 'fim' || J.modo === 'pausa' ? J.modo : 'menu'; if (b.dataset.go === 'ranking') abreRanking(); else if (b.dataset.go === 'adm') abreAdm(); else if (b.dataset.go === 'codigos') abreCodigos(); else if (b.dataset.go === 'skins') abreSkins(); else if (b.dataset.go === 'perfil') abrePerfil(); else if (b.dataset.go === 'meusTitulos') abreMeusTitulos(); else if (b.dataset.go === 'config'){ pintaConfig(); tela('config'); } else if (b.dataset.go === 'espiar') assiste.abreEspiar(); else tela(b.dataset.go); }
  else if ('back' in b.dataset){ logado = false; tela(volta); } else if ('menu' in b.dataset) irMenu(); else if ('replay' in b.dataset) jogar(); });
$('bJogar').onclick = jogar; $('bPause').onclick = pausar; $('bContinuar').onclick = continuar;
function pintaSom(){ const b = $('bSom'); b.querySelector('.on').style.display = som.ligado ? '' : 'none'; b.querySelector('.off').style.display = som.ligado ? 'none' : ''; b.setAttribute('aria-label', som.ligado ? 'Desligar som' : 'Ligar som'); }
const NOMECEU = { auto:['Auto','Céu: automático'], noite:['Noite','Céu: sempre noite'], dia:['Dia','Céu: sempre dia'] };
// botão do céu: abre as três opções; o ícone do botão é o da opção escolhida
function pintaNoite(){ const b = $('bNoite'); b.dataset.ceu = ceuModo; b.setAttribute('aria-label', NOMECEU[ceuModo][1]); $('ceuOp').querySelectorAll('button').forEach(o => { const s = o.dataset.ceu === ceuModo; o.setAttribute('aria-checked', s); if (s) b.replaceChildren(o.querySelector('svg').cloneNode(true)); }); }
function abreCeu(v){ $('ceuOp').hidden = !v; $('bNoite').setAttribute('aria-expanded', v); }
$('bNoite').onclick = () => abreCeu($('ceuOp').hidden);
$('ceuOp').onclick = e => { const o = e.target.closest('button'); if (!o) return; ceuModo = o.dataset.ceu; noite = ehNoite(); pintaNoite(); abreCeu(false); salvaPreferencias(); if (teclado) $('bNoite').focus(); };
addEventListener('pointerdown', e => { if (!e.target.closest || !e.target.closest('.ceu')) abreCeu(false); }, true);
addEventListener('keydown', e => { if (e.code === 'Escape') abreCeu(false); });
pintaNoite();
$('bSom').onclick = () => { som.alternar(); pintaSom(); salvaPreferencias(); }; pintaSom();
document.addEventListener('visibilitychange', () => { if (!document.hidden) return; if (partida) mp.sumiu(); else pausar(); }); addEventListener('blur', () => { if (J.modo === 'jogo' && !partida) pausar(); });

/* ============ Códigos ============ */
function dizCodigo(txt, tipo = ''){ const e = $('cMsg'); e.textContent = txt; e.className = 'note '+tipo; }
function ligaCodigo(c, on){
  if (on && CODIGOS[c].roupa) for (const k in codigos) if (CODIGOS[k] && CODIGOS[k].roupa) codigos[k] = false;   // uma roupa por vez
  codigos[c] = on; veste(); pintaCodigos(); salvaCodigos();
}
function pintaCodigos(){
  const meus = Object.keys(CODIGOS).filter(c => c in codigos && CODIGOS[c].roupa);
  $('cTit').textContent = 'Suas skins'; $('cTit').hidden = !meus.length; $('cVazio').hidden = meus.length > 0;
  $('cLista').replaceChildren(...meus.map(c => { const d = CODIGOS[c], li = document.createElement('li'), t = document.createElement('div'), n = document.createElement('b'), p = document.createElement('span'), b = document.createElement('button');
    n.textContent = d.nome; p.textContent = d.diz; t.append(n, p);
    b.type = 'button'; b.className = 'btn small '+(tem(c) ? 'verde' : 'blue'); b.textContent = tem(c) ? 'Equipada' : 'Usar'; b.setAttribute('aria-pressed', tem(c)); b.setAttribute('aria-label', d.nome); b.onclick = () => { ligaCodigo(c, !tem(c)); const x = $('cLista').children[meus.indexOf(c)]; if (teclado && x) x.querySelector('button').focus(); };
    li.append(t, b); return li; }));
}
function abreCodigos(){ $('cCampo').value = ''; $('cUsar').disabled = true; dizCodigo('Digite um código secreto para ganhar um prêmio.'); pintaCodigos(); tela('codigos'); if (teclado || matchMedia('(hover:hover)').matches) $('cCampo').focus({ preventScroll:true }); }
$('cCampo').addEventListener('input', () => $('cUsar').disabled = !limpaCodigo($('cCampo').value));
$('cForm').addEventListener('submit', e => { e.preventDefault(); const c = limpaCodigo($('cCampo').value); if (!c) return;
  if (!Object.hasOwn(CODIGOS, c) || (CODIGOS[c].natal && !NATAL && !(c in codigos))){ dizCodigo('Esse código não existe. Confira e tente de novo.', 'erro'); som.fx('batida'); return; }
  const ja = c in codigos; ligaCodigo(c, true); $('cCampo').value = ''; $('cUsar').disabled = true; som.fx('marca');
  dizCodigo(ja ? `Você já tinha a skin ${CODIGOS[c].nome}. Está equipada!` : `Você ganhou a skin ${CODIGOS[c].nome}! Ela já está equipada.`, 'bom'); });

/* ============ Skins ============ */
// Tudo o que muda o visual do Nico fica aqui para equipar. As skins são ganhas na tela Códigos; as que faltam aparecem trancadas e sem nome, porque o nome entregaria o código.
const SKINS = ['', ...Object.keys(CODIGOS).filter(c => CODIGOS[c].roupa), ...Object.keys(CODIGOS).filter(c => !CODIGOS[c].roupa)], retratos = {};   // '' é a roupa normal
const mostraSkin = c => temSkin(c) || !CODIGOS[c].natal;   // skin de Natal que a pessoa não pegou some da lista depois do evento
const temSkin = c => !c || c in codigos, usaSkin = c => c ? tem(c) : !Object.keys(CODIGOS).some(k => CODIGOS[k].roupa && tem(k));
const blocoSkin = k => k === 'PIXEL' || k === 'NEYMAR' || k === 'GABIMARU' || k === 'ESQUELET' || k === 'NINJA';
// foto de corpo inteiro com fundo transparente: desenha sobre preto e sobre branco, e a diferença entre as duas diz o que é fundo
function retrata(quais){
  const W = 220, H = 238, cam1 = new T.PerspectiveCamera(21.5, W/H, .1, 60), vis = scene.children.map(o => [o, o.visible]), bg = scene.background, cor = new T.Color(), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently:true }), v0 = codVe, bal = zonzo.visible;
  c.width = W; c.height = H; vis.forEach(([o]) => { if (o !== heroi && !o.isLight && o !== luz.target) o.visible = false; }); renderer.setPixelRatio(1); renderer.setSize(W, H, false);
  try { for (const k of quais){ codVe = k ? { [k]:true } : {}; veste(); vesteNico(1.05); const grande = k === 'CABECAO', costas1 = !!(k && CODIGOS[k].capa);
    heroi.position.set(0,0,0); heroi.rotation.set(0, costas1 ? Math.PI-.55 : blocoSkin(k) ? .08 : .38, 0); corpo.position.set(0,0,0); corpo.rotation.set(0,0,0); corpo.scale.set(1,1,1); corpo.visible = true; skate.visible = false; costas.visible = true; tronco.rotation.set(0,0,0); cabeca.rotation.set(.04, costas1 ? -.75 : 0, 0); cara('feliz'); zonzo.visible = false;
    bracos.forEach((b,i) => { if (blocoSkin(k)){ b.rotation.set(0,0,(i ? 1 : -1)*.07); b.b.rotation.x = .12; } else { b.rotation.set(i ? .2 : -.15, 0, (i ? 1 : -1)*.3); b.b.rotation.x = .45; } }); pernas.forEach((p,i) => { if (blocoSkin(k)){ p.rotation.set(0,0,0); p.b.rotation.x = .08; p.p.rotation.set(0,0,0); } else { p.rotation.set(i ? .1 : -.1, 0, 0); p.b.rotation.x = -.08; p.p.rotation.set(0,0,0); } });
    if (costas1) for (let i=0;i<50;i++) capa.move(.02, 1+i*.02);
    cam1.position.set(0, grande ? 1.75 : 1.5, grande ? -7.6 : blocoSkin(k) ? -6.7 : -6.3); cam1.lookAt(0, grande ? 1.45 : blocoSkin(k) ? 1.04 : 1.17, 0); cam1.updateMatrixWorld();
    const tira = q => { scene.background = cor.set(q); renderer.render(scene, cam1); x.drawImage(renderer.domElement, 0, 0, W, H); return x.getImageData(0, 0, W, H); }, P = tira('#000000'), B = tira('#ffffff');
    for (let i=0;i<P.data.length;i+=4){ const a = 1-clamp(Math.max(B.data[i]-P.data[i], B.data[i+1]-P.data[i+1], B.data[i+2]-P.data[i+2])/255, 0, 1); for (let j=0;j<3;j++) P.data[i+j] = a > .02 ? Math.min(255, P.data[i+j]/a) : 0; P.data[i+3] = a*255; }
    x.putImageData(P, 0, 0); retratos[k] = c.toDataURL('image/png'); x.clearRect(0, 0, W, H); } }
  finally { codVe = v0; veste(); scene.background = bg; zonzo.visible = bal; vis.forEach(([o,v]) => o.visible = v); heroi.rotation.set(0,0,0); renderer.setPixelRatio(qualidade); tamanho(); anima(0, performance.now()/1000); renderer.render(scene, camera); }
}
function pintaSkins(){
  const minhas = SKINS.filter(temSkin), falta = minhas.filter(c => !retratos[c]); if (falta.length) retrata(falta);
  $('skGrade').replaceChildren(...[...minhas, ...SKINS.filter(c => !temSkin(c) && mostraSkin(c))].map(c => { const meu = temSkin(c), usa = meu && usaSkin(c), b = document.createElement('button'), f = document.createElement('span'), i = new Image(), n = document.createElement('b'), e = document.createElement('span'), nome = !meu ? '???' : c ? CODIGOS[c].nome : 'Nico';
    b.type = 'button'; b.className = 'skin'+(meu ? '' : ' presa'); b.dataset.skin = c && meu ? c : ''; f.className = 'fig'; i.alt = ''; i.draggable = false; i.src = retratos[meu ? c : '']; f.append(i); if (!meu) f.insertAdjacentHTML('beforeend', '<svg class="cad" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.500 10.500V8a4.500 4.500 0 0 1 9 0v2.500" fill="none" stroke="#151a33" stroke-width="5.500"/><rect x="3.800" y="9.500" width="16.400" height="12" rx="3" fill="#ffc62b" stroke="#151a33" stroke-width="2"/><path d="M7.500 10V8a4.500 4.500 0 0 1 9 0v2" fill="none" stroke="#e6ecff" stroke-width="2.400"/><circle cx="12" cy="14.700" r="1.700" fill="#151a33"/><path d="M12 15v2.700" stroke="#151a33" stroke-width="1.800" stroke-linecap="round"/></svg>'); n.textContent = nome; if (meu && c && CODIGOS[c].natal) b.insertAdjacentHTML('beforeend', '<i class="fest">Natal</i>'); e.className = 'est'; e.textContent = !meu ? 'Bloqueada' : usa ? 'Equipada' : 'Equipar'; if (meu) b.setAttribute('aria-pressed', usa); b.setAttribute('aria-label', meu ? `${nome}: ${e.textContent}` : 'Skin bloqueada'); b.append(f, n, e);
    b.onclick = () => meu ? equipa(c) : dizSkin('Essa skin está bloqueada. Use um código para ganhar.'); return b; }));
}
function dizSkin(t){ $('skMsg').textContent = t; }
function equipa(c){
  const extra = c && !CODIGOS[c].roupa; if (usaSkin(c) && !extra) return dizSkin(`${c ? CODIGOS[c].nome : 'Nico'} já está com você.`);
  if (c) ligaCodigo(c, extra ? !tem(c) : true); else { for (const k in codigos) if (CODIGOS[k] && CODIGOS[k].roupa) codigos[k] = false; veste(); salvaCodigos(); }
  dizSkin(!c ? 'Nico equipado!' : tem(c) ? `${CODIGOS[c].nome} equipado!${extra ? ' Combina com qualquer skin.' : ''}` : `${CODIGOS[c].nome} desligado.`); giraT = 1; som.fx('marca'); const r = $('skGrade').parentElement.scrollTop; pintaSkins(); $('skGrade').parentElement.scrollTop = r; if (teclado){ const b = [...$('skGrade').children].find(q => q.dataset.skin === c && !q.classList.contains('presa')); if (b) b.focus(); }
}
function abreSkins(){ if (J.modo !== 'menu') return; tela('skins'); pintaSkins(); const n = SKINS.filter(temSkin).length, todas = SKINS.filter(mostraSkin).length; dizSkin(n > 1 ? `Suas skins: ${n} de ${todas}. Toque para equipar.` : 'Ganhe skins novas usando códigos.'); $('skCod').hidden = n === todas; $('skGrade').parentElement.scrollTop = 0; cam.corta = true; }

/* ============ Presente de Natal ============ */
// Durante o evento, toda conta que abre o jogo ganha as skins de Natal; a tela do presente aparece quando a pessoa está parada no menu
let mimo = false;
function daNatal(){
  if (!NATAL || !conta) return; const novas = Object.keys(CODIGOS).filter(c => CODIGOS[c].natal && !(c in codigos)); if (!novas.length) return;
  novas.forEach(c => codigos[c] = false); salvaCodigos(); if (!mimo){ mimo = true; abreNatal(); }
}
function abreNatal(){
  if (!conta){ mimo = false; return; }
  if (J.modo !== 'menu' || $('menu').hidden || document.documentElement.classList.contains('monta') || document.getElementById('carga')) return setTimeout(abreNatal, 400);
  mimo = false; const l = SKINS.filter(c => c && CODIGOS[c].natal), f = l.filter(c => !retratos[c]); if (f.length) retrata(f);
  $('naSkins').replaceChildren(...l.map(c => { const b = document.createElement('button'), q = document.createElement('span'), i = new Image(), n = document.createElement('b'), e = document.createElement('span'); b.type = 'button'; b.className = 'skin'; q.className = 'fig'; i.alt = ''; i.src = retratos[c]; q.append(i); n.textContent = CODIGOS[c].nome; e.className = 'est'; e.textContent = 'Equipar'; b.append(q, n, e); b.onclick = () => { abreSkins(); equipa(c); }; return b; }));
  tela('natal'); som.fx('marca');
}

/* ============ Painel ADM ============ */
// Só entra quem está na lista de donos do banco (privado.admins). O servidor confere de novo em cada mudança.
let logado = false, salvaT = 0;
function avisaAdm(t, erro){ const e = $('aSalvo'); e.hidden = !t; e.textContent = t || ''; e.className = erro ? 'err' : 'ok'; }
let categoriaAdm = 'rankings';
function abreCategoria(nome){
  const botoes = [...document.querySelectorAll('#aPainel [data-categoria]')], botao = botoes.find(b => b.dataset.categoria === nome);
  if (!botao) return;
  categoriaAdm = nome;
  botoes.forEach(b => { const aberta = b === botao; b.setAttribute('aria-expanded', aberta ? 'true' : 'false'); b.classList.toggle('aberta', aberta); });
  document.querySelectorAll('#aPainel [data-categoria-painel]').forEach(p => { p.hidden = p.dataset.categoriaPainel !== nome; });
}
document.querySelectorAll('#aPainel [data-categoria]').forEach(b => b.addEventListener('click', () => abreCategoria(b.dataset.categoria)));
async function abreAdm(){
  logado = false; $('aLogin').hidden = false; $('aPainel').hidden = true; avisaAdm(); $('aNota').textContent = sessao ? 'Conferindo a sua conta…' : 'Entre na conta do dono do jogo para abrir o painel.'; volta = J.modo === 'fim' || J.modo === 'pausa' ? J.modo : 'menu'; tela('adm'); if (!sessao) return;
  try { await atualizaConta(); if (cfgNova){ cfg = cfgNova; cfgNova = null; } } catch (e){ $('aNota').textContent = falou(e); return; }
  if ($('adm').hidden) return; if (!conta || !conta.admin){ $('aNota').textContent = 'Só a conta do dono do jogo abre este painel.'; return; }
  logado = true; $('aLogin').hidden = true; $('aPainel').hidden = false; abreCategoria(categoriaAdm); pintaAdm(); abreTitulos(); abreInfl(); $('aPainel').parentElement.scrollTop = 0;
}
function salvaCfg(){ db.set('cfg', cfg); avisaAdm('Salvando…'); clearTimeout(salvaT); salvaT = setTimeout(async () => { try { await rpc('adm_ajustes', { p:cfg }); avisaAdm('Salvo para todos os jogadores.'); } catch (e){ avisaAdm(falou(e), true); } }, 500); }
const SETS = [['velInicial','Velocidade inicial',10,24,1,v=>`${v} m/s`],['velMax','Velocidade máxima',24,44,1,v=>`${v} m/s`],['aceleracao','Aceleração',1,10,1,v=>`${v} de 10`],['moedas','Quantidade de moedas',1,10,1,v=>`${v} de 10`],['trensMoveis','Trens em movimento']];
function pintaAdm(){
  $('aSets').replaceChildren(...SETS.map(([k,nome,min,max,passo,f]) => { const d = document.createElement('div'); d.className = 'set';
    const l = document.createElement('label'); l.textContent = nome; l.htmlFor = 's-'+k; const i = document.createElement('input'); i.id = 's-'+k; d.append(l);
    if (f){ const o = document.createElement('output'); Object.assign(i, { type:'range', min, max, step:passo, value:cfg[k] }); o.textContent = f(cfg[k]); i.oninput = () => { cfg[k] = +i.value; o.textContent = f(cfg[k]); salvaCfg(); }; d.append(o, i); }
    else { i.type = 'checkbox'; i.checked = cfg[k]; i.onchange = () => { cfg[k] = i.checked; salvaCfg(); }; d.append(i); } return d; }));
  const modoChatCfg = modoChatDe(cfg);
  document.querySelectorAll('#admCategoriaChat [data-chatmodo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.chatmodo === modoChatCfg ? 'true' : 'false'));
  $('aChatEstado').textContent = modoChatCfg === 'fechado' ? 'Chat fechado no momento.' : modoChatCfg === 'adm' ? 'Só o ADM e o dono podem mandar mensagens.' : modoChatCfg === 'influenciador' ? 'Só influencer, ADM e o dono podem mandar mensagens.' : 'Chat aberto para todos.';
  pintaListaAdm(); const v = vista; buscaRanking(v, 'geral').then(() => { if (vista === v && !$('adm').hidden) pintaListaAdm(); }, e => avisaAdm(falou(e), true));
}
function pintaListaAdm(){ pintaModos(); linhas($('aLista'), true, 'geral'); $('aVazio').hidden = rankings.geral[vista].length > 0; }
$('aPadrao').onclick = () => { cfg = { ...PADRAO }; salvaCfg(); pintaAdm(); };
document.querySelectorAll('#admCategoriaChat [data-chatmodo]').forEach(b => b.onclick = () => { cfg.chatModo = b.dataset.chatmodo; cfg.chatFechado = b.dataset.chatmodo === 'fechado'; salvaCfg(); pintaAdm(); });
// títulos: o dono cria, toca em um e escolhe quem ganha. Cada jogador pode ter vários e usa um por vez (tela Títulos, no Perfil)
let titulos = [], tSel = null, tBuscaN = 0, tEspera = 0;
function avisaTit(t, erro){ const e = $('tMsg'); e.hidden = !t; e.textContent = t || ''; e.className = erro ? 'err' : 'ok'; }
async function buscaTitulos(){ titulos = await pede('/rest/v1/titulos?select=id,texto&order=id.desc') || []; if (!titulos.some(t => t.id === tSel)) tSel = null; }
async function abreTitulos(){ avisaTit(); tSel = null; $('tTexto').value = $('tBusca').value = ''; pintaTitulos(); try { await buscaTitulos(); pintaTitulos(); } catch (e){ avisaTit(falou(e), true); } }
function pintaTitulos(){
  $('tChips').replaceChildren(...titulos.map(t => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t.texto; b.setAttribute('aria-pressed', t.id === tSel); b.onclick = () => { tSel = tSel === t.id ? null : t.id; avisaTit(); pintaTitulos(); }; return b; }));
  const t = titulos.find(o => o.id === tSel); $('tDar').hidden = !t; if (!t) return; $('tQual').textContent = `Dar “${t.texto}” para:`; pintaJogadores();
}
async function pintaJogadores(){
  const vez = ++tBuscaN, q = $('tBusca').value.trim().replace(/[^\p{L}\p{N} ._-]/gu, ''), ul = $('tLista'), nota = t => { const li = document.createElement('p'); li.className = 'note'; li.textContent = t; ul.replaceChildren(li); };
  if (!ul.children.length) nota('Carregando…'); let l;
  try { l = await comConta('/rest/v1/perfis?select=id,nome,avatar,foto,verificado,influenciador,x1,desenvolvedor,titulo,titulos_jogador(titulo)&order=nome&limit=50'+(q ? '&nome=ilike.'+encodeURIComponent('*'+q+'*') : '')); } catch (e){ if (vez === tBuscaN) nota(falou(e)); return; }
  if (vez !== tBuscaN) return; if (!l.length) return nota('Nenhum jogador com esse nome.');
  ul.replaceChildren(...l.map(j => { const li = document.createElement('li'), d = document.createElement('div'), n = document.createElement('span'), s = document.createElement('small'), b = document.createElement('button'), meus = j.titulos_jogador || [], tem = meus.some(t => t.titulo === tSel), dele = titulos.find(t => t.id === j.titulo);
    n.className = 'n'; poeNome(n, j.nome, j); s.textContent = (dele ? dele.texto : 'Sem título')+(meus.length > 1 ? ` · tem ${meus.length} títulos` : ''); d.append(n, s); b.type = 'button'; b.textContent = tem ? 'Tirar' : 'Dar'; b.classList.toggle('tira', tem); b.setAttribute('aria-label', `${tem ? 'Tirar o título de' : 'Dar o título para'} ${j.nome}`);
    b.onclick = async () => { b.disabled = true; try { await rpc(tem ? 'adm_tira_titulo' : 'adm_da_titulo', { p_jogador:j.id, p_titulo:tSel }); avisaTit(tem ? `${j.nome} não tem mais esse título.` : `${j.nome} ganhou o título!${dele ? ' Agora pode escolher no Perfil, em Títulos.' : ''}`); if (conta && j.id === conta.id) await atualizaConta(); } catch (e){ avisaTit(falou(e), true); } await pintaJogadores(); b.disabled = false; };
    li.append(fotoDe(j), d, b); return li; }));
}
$('tBusca').addEventListener('input', () => { clearTimeout(tEspera); tEspera = setTimeout(pintaJogadores, 300); });
// selos azul (verificado), vermelho (influencer) e roxo (X1): dono e admin escolhem o tipo nos botões, procuram o jogador e dão ou tiram
let iBuscaN = 0, iEspera = 0, seloTipo = 'influenciador';
const SELOS = {
  verificado: { campo:'verificado', frase:'selo de verificado', ninguem:'Ninguém tem o selo de verificado ainda.', ajuda:'Gerencie o selo de verificado (azul). Procure o jogador e toque em Dar ou Tirar. Sem procurar, aparece quem já tem.' },
  influenciador: { campo:'influenciador', frase:'selo de influencer', ninguem:'Ninguém tem o selo de influencer ainda.', ajuda:'Gerencie o selo de influencer (vermelho). Procure o jogador e toque em Dar ou Tirar. Sem procurar, aparece quem já tem.' },
  x1: { campo:'x1', frase:'selo roxo de X1', ninguem:'Ninguém tem o selo roxo de X1 ainda.', ajuda:'Gerencie o selo roxo de X1. Procure o jogador e toque em Dar ou Tirar. Sem procurar, aparece quem já tem.' }
};
function pintaSeloTipo(){
  document.querySelectorAll('#admCategoriaVerificados [data-selo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.selo === seloTipo ? 'true' : 'false'));
  const s = SELOS[seloTipo];
  $('iAjuda').textContent = s.ajuda;
  $('iBusca').setAttribute('aria-label', `Procurar jogador para o ${s.frase}`);
}
document.querySelectorAll('#admCategoriaVerificados [data-selo]').forEach(b => b.addEventListener('click', () => { if (seloTipo === b.dataset.selo) return; seloTipo = b.dataset.selo; pintaSeloTipo(); pintaInfl(); }));
function avisaInfl(t, erro){ const e = $('iMsg'); e.hidden = !t; e.textContent = t || ''; e.className = erro ? 'err' : 'ok'; }
function abreInfl(){ avisaInfl(); $('iBusca').value = ''; pintaSeloTipo(); pintaInfl(); }
async function pintaInfl(){
  const vez = ++iBuscaN, tipo = seloTipo, s = SELOS[tipo], q = $('iBusca').value.trim().replace(/[^\p{L}\p{N} ._-]/gu, ''), ul = $('iLista'), nota = t => { const li = document.createElement('p'); li.className = 'note'; li.textContent = t; ul.replaceChildren(li); };
  nota('Carregando…'); let l;
  try { l = await comConta('/rest/v1/perfis?select=id,nome,avatar,foto,verificado,influenciador,x1,desenvolvedor,titulo&order=nome&limit=50' + (q ? '&nome=ilike.'+encodeURIComponent('*'+q+'*') : `&${s.campo}=eq.true`)); } catch (e){ if (vez === iBuscaN) nota(falou(e)); return; }
  if (vez !== iBuscaN) return; if (!l.length) return nota(q ? 'Nenhum jogador com esse nome.' : s.ninguem);
  ul.replaceChildren(...l.map(j => { const li = document.createElement('li'), d = document.createElement('div'), n = document.createElement('span'), s2 = document.createElement('small'), b = document.createElement('button'), tem = !!j[s.campo];
    n.className = 'n'; poeNome(n, j.nome, j);
    const selos = [j.desenvolvedor ? 'Desenvolvedor' : null, j.verificado ? 'Tem selo de verificado' : null, j.influenciador ? 'Tem selo de influencer' : null, j.x1 ? 'Tem selo roxo de X1' : null].filter(Boolean);
    s2.textContent = selos.length ? selos.join(' · ') : 'Sem selo'; d.append(n, s2);
    b.type = 'button'; b.textContent = tem ? 'Tirar' : 'Dar'; b.classList.toggle('tira', tem); b.setAttribute('aria-label', `${tem ? 'Tirar' : 'Dar'} ${s.frase} ${tem ? 'de' : 'para'} ${j.nome}`);
    b.onclick = async () => { b.disabled = true; try { await rpc('adm_selo', { p_jogador:j.id, p_tipo:tipo, p_on:!tem }); avisaInfl(tem ? `${j.nome} não tem mais o ${s.frase}.` : `${j.nome} ganhou o ${s.frase}!`); if (conta && j.id === conta.id) await atualizaConta(); } catch (e){ avisaInfl(falou(e), true); } await pintaInfl(); b.disabled = false; };
    li.append(fotoDe(j), d, b); return li; }));
}
$('iBusca').addEventListener('input', () => { clearTimeout(iEspera); iEspera = setTimeout(pintaInfl, 300); });
$('tForm').addEventListener('submit', async e => { e.preventDefault(); const c = $('tTexto'), t = c.value.trim().replace(/\s+/g, ' '), b = $('tForm').querySelector('button'); if (b.disabled) return; if (t.length < 2) return avisaTit('Escreva o título primeiro.', true);
  b.disabled = true; try { const id = await rpc('adm_cria_titulo', { p_texto:t }); c.value = ''; await buscaTitulos(); tSel = id; avisaTit('Título criado! Agora escolha quem vai ganhar.'); pintaTitulos(); } catch (x){ avisaTit(x.codigo === '23505' ? 'Esse título já existe.' : falou(x), true); } b.disabled = false; });
confirma($('tApaga'), 'Toque de novo para apagar', async () => { try { await rpc('adm_apaga_titulo', { p_titulo:tSel }); tSel = null; await buscaTitulos(); avisaTit('Título apagado.'); if (conta) await atualizaConta(); } catch (e){ avisaTit(falou(e), true); } pintaTitulos(); });
$('aSair').onclick = () => { logado = false; tela(volta); };

/* ============ Perfil ============ */
// avatar: número do desenho ou 'foto'. Com conta, a escolha vai para o banco e a foto para o armazenamento do Supabase
const AVATARES = [
  { nome:'Clássico', fundo:'linear-gradient(#8fe0ff,#2f8fe8)', img:'data:image/webp;base64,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' },
  { nome:'Dourado', fundo:'linear-gradient(#ffb27a,#e8452a)', img:'data:image/webp;base64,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' },
  { nome:'Brasil', fundo:'linear-gradient(#ffe98a,#3fae3a)', img:'data:image/webp;base64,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' },
  { nome:'Ninja', fundo:'linear-gradient(#ffd98a,#f08a24)', img:'data:image/webp;base64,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' },
  { nome:'Neon', fundo:'linear-gradient(#c9b0ff,#6a45dc)', img:'data:image/webp;base64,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' },
  { nome:'Roxo', fundo:'linear-gradient(#b9ffd9,#1fb487)', img:'data:image/webp;base64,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' }
];
let avatar = 0, foto = null;
const fundoFoto = '#22357a', meuRosto = () => avatar === 'foto' && foto ? { img:foto, fundo:fundoFoto } : AVATARES[avatar] || AVATARES[0];
function poeRosto(i, a, reserva = AVATARES[0]){ i.onerror = () => { i.onerror = null; i.src = reserva.img; i.parentElement.style.setProperty('--fundo', reserva.fundo); }; if (i.getAttribute('src') !== a.img) i.src = a.img; i.parentElement.style.setProperty('--fundo', a.fundo); }
function fotoDe(r){ const s = document.createElement('span'), i = new Image(), d = AVATARES[r.avatar] || AVATARES[0]; s.className = 'foto'; i.alt = ''; i.draggable = false; i.decoding = 'async'; s.append(i); poeRosto(i, r.foto ? { img:urlFoto(r.id, r.foto), fundo:fundoFoto } : d, d); return s; }
// contador do menu: moedas livres (o total que a conta pegou menos o que já virou nota). Quando aumenta, o número sobe contando
// notas: 100 moedas livres viram 1 nota. A troca é feita no servidor (troca_moedas), então o número vem de lá
let notasTem = null, trocando = false;
function pintaNota(){
  const el = $('bNota'), b = el.querySelector('b'), n = conta ? conta.notas || 0 : null;
  if (n === null || n === notasTem) return; const de = notasTem; notasTem = n;
  el.setAttribute('aria-label', `Você tem ${n} ${n === 1 ? 'nota' : 'notas'}. Tocar para trocar 100 moedas por 1 nota`);
  b.textContent = num(n);
  if (de !== null && n > de && !matchMedia('(prefers-reduced-motion:reduce)').matches){ el.classList.remove('sobe'); void el.offsetWidth; el.classList.add('sobe'); }
}
async function trocaNota(){
  if (!conta || trocando) return;
  const livres = conta.moedas_livres ?? conta.moedas_total ?? 0;
  if (livres < 100){ aviso(`Faltam ${num(100 - livres)} moedas para trocar por 1 nota.`); return; }
  trocando = true;
  try { const q = await rpc('troca_moedas'); conta.notas = q.notas; conta.moedas_livres = q.livres; pintaBolso(); pintaNota(); aviso('Você trocou 100 moedas por 1 nota!'); }
  catch (x){ aviso(x.message === 'moedas insuficientes' ? 'Você ainda não tem 100 moedas livres.' : falou(x)); }
  finally { trocando = false; }
}
$('bNota').addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); trocaNota(); });
$('bNota').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); e.stopPropagation(); trocaNota(); } });
let bolsoTem = null, bolsoVez = 0;
function pintaBolso(){
  const el = $('bolso'), b = el.querySelector('b'), vai = conta ? (conta.moedas_livres ?? conta.moedas_total) || 0 : null; el.hidden = vai === null; $('bNota').hidden = vai === null; pintaNota(); if (vai === bolsoTem) return;
  const de = bolsoTem, vez = ++bolsoVez; bolsoTem = vai; if (vai === null) return; el.setAttribute('aria-label', `Você tem ${nMoedas(vai)}`);
  if (de === null || vai < de || matchMedia('(prefers-reduced-motion:reduce)').matches){ b.textContent = num(vai); return; }
  el.classList.remove('sobe'); void el.offsetWidth; el.classList.add('sobe'); const t0 = performance.now(), passo = t => { if (vez !== bolsoVez) return; const k = Math.min(1, Math.max(0, (t-t0)/900)); b.textContent = num(Math.round(de+(vai-de)*(1-(1-k)**3))); if (k < 1) requestAnimationFrame(passo); }; requestAnimationFrame(passo);
}
function pintaPerfil(){
  $('pContaSeg').hidden = !(conta && sessao);
  $('bMega').hidden = !(conta && (conta.admin || conta.mensagem));
  pintaBolso();
  const nome = conta ? conta.nome : 'Jogador'; for (const k of ['pNome','pNomeG']) poeNome($(k), nome, conta, k === 'pNome'); const tit = conta && conta.titulo; $('pRec').textContent = tit || (conta ? 'Sem título' : 'Sem conta'); $('pTit').textContent = tit || ''; $('pTit').hidden = !tit;
  document.querySelector('#menu .perfil').setAttribute('aria-label', `Perfil de ${nome}${conta && conta.verificado ? ', conta verificada' : ''}. Tocar para mudar`);
  document.querySelectorAll('.pFoto').forEach(i => poeRosto(i, meuRosto()));
  const rn = conta && conta.recordes && conta.recordes.no, ry = conta && conta.recordes && conta.recordes.yes;
  const n = rn ? rn.ms || 0 : 0, y = ry ? ry.moedas || 0 : 0; $('pNo').textContent = n ? fmt(n) : '–'; $('pYes').textContent = y ? num(y) : '–'; $('pTot').textContent = conta ? num(conta.moedas_total || 0) : '–';
  $('pDesde').textContent = conta ? `${num(conta.corridas || 0)} ${conta.corridas === 1 ? 'corrida' : 'corridas'}` : 'Sem conta: nada vai para o ranking'; $('pSair').textContent = conta ? 'Sair da conta' : 'Criar conta ou entrar';
}
function pintaFotos(caixa){
  const l = AVATARES.map((a,i) => ({ ...a, id:i })); if (foto) l.push({ id:'foto', nome:'Minha foto', img:foto, fundo:fundoFoto }); const atual = avatar === 'foto' && foto ? 'foto' : AVATARES[avatar] ? avatar : 0;
  caixa.replaceChildren(...l.map(a => { const b = document.createElement('button'), s = document.createElement('span'), i = new Image(); b.type = 'button'; b.setAttribute('aria-label', a.nome); b.setAttribute('aria-pressed', a.id === atual); s.className = 'foto'; i.alt = ''; i.draggable = false; s.append(i); poeRosto(i, a); b.append(s);
    b.onclick = () => { escolheRosto(a.id); [...caixa.children].forEach(q => q.hasAttribute('aria-pressed') && q.setAttribute('aria-pressed', q === b)); }; return b; }),
    (() => { const b = document.createElement('button'); b.type = 'button'; b.className = 'nova'; b.setAttribute('aria-label', foto ? 'Trocar a minha foto' : 'Escolher uma foto da galeria'); b.innerHTML = '<span class="foto"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9a2 2 0 0 1 2-2h2.500L9 4.500h6L16.500 7H19a2 2 0 0 1 2 2v8.500a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.500"/></svg>'+(foto ? 'Trocar' : 'Galeria')+'</span>'; b.onclick = () => $('pArq').click(); return b; })());
}
const erroFoto = t => { const e = $('conta').hidden ? $('pErro') : $('kErro'); e.textContent = t || ''; e.hidden = !t; };
function guardaRosto(a, f = foto){ avatar = a; foto = f; pintaPerfil(); }
// muda na tela na hora e manda para o banco; se não der, volta como estava
async function escolheRosto(a){
  const antes = avatar; erroFoto(); guardaRosto(a); if (!conta) return;
  try { await mudaRosto(a); } catch (e){ guardaRosto(antes); if (!$('perfil').hidden) pintaFotos($('pFotos')); erroFoto(e.codigo === '23514' ? 'O dono do jogo não deixa mais esta conta usar foto.' : falou(e)); }
}
function abrePerfil(){ erroFoto(); $('pErro').hidden = true; pintaPerfil(); fechaEditaSenha(); mostraEmailVer(); pintaFotos($('pFotos')); tela('perfil'); if (conta && sessao) carregaEmailPerfil(); }
// títulos do jogador: toca em um para usar. A lista vem do banco toda vez que a tela abre
let mChega = Promise.resolve(), mSalva = false;
function erroTit(t){ $('mErro').textContent = t || ''; $('mErro').hidden = !t; }
function pintaMeusTitulos(){
  const l = conta && conta.titulos || [], uso = conta && conta.titulo_id || null;
  $('mNota').textContent = !conta ? 'Crie uma conta ou entre para ter títulos.' : l.length ? 'Toque no título que você quer usar.' : 'Você ainda não tem títulos. Quem dá é o dono do jogo.';
  $('mLista').replaceChildren(...(l.length ? [...l, { id:null, texto:'Sem título' }] : []).map(t => { const b = document.createElement('button'), s = document.createElement('span'); b.type = 'button'; s.textContent = t.texto; b.append(s); b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4.500 12.500 5 5 10-11"/></svg>'); b.setAttribute('aria-pressed', t.id === uso); b.onclick = () => usaTitulo(t); return b; }));
}
function poeTitulo(id, texto){ if (!conta) return; conta.titulo_id = id; conta.titulo = texto; pintaPerfil(); pintaMeusTitulos(); }
async function usaTitulo(t){
  if (mSalva || !conta || t.id === (conta.titulo_id || null)) return; mSalva = true; erroTit(); const antes = [conta.titulo_id || null, conta.titulo], novo = [t.id, t.id === null ? null : t.texto]; poeTitulo(...novo);
  try { await mChega; await rpc('usa_titulo', { p_titulo:t.id }); poeTitulo(...novo); }
  catch (e){ poeTitulo(...antes); erroTit(e.codigo === 'P0001' ? 'Você não tem mais esse título.' : falou(e)); if (e.codigo === 'P0001') atualizaConta().then(pintaMeusTitulos, () => {}); }
  mSalva = false;
}
function abreMeusTitulos(){ erroTit(); pintaMeusTitulos(); tela('meusTitulos'); if (conta && !mSalva) mChega = atualizaConta().then(() => { if (!mSalva) pintaMeusTitulos(); }, e => { if (!$('meusTitulos').hidden && !(conta && conta.titulos)) erroTit(falou(e)); }); }
$('pForm').addEventListener('submit', e => { e.preventDefault(); tela('menu'); });
// e-mail e senha: só no perfil, só com conta logada. A senha atual fica criptografada no banco e não pode ser mostrada;
// o olho mostra apenas o que a pessoa digita nos campos de nova senha.
function msgConta(erro, texto){
  const e = $('pContaErro'), o = $('pContaOk');
  e.textContent = erro || ''; e.hidden = !erro;
  o.textContent = texto || ''; o.hidden = !texto;
}
function mostraEmailVer(){
  $('pEmailTxt').textContent = emailSalvo;
  $('pEmailVer').hidden = !emailSalvo;
  $('pEmailForm').hidden = !!emailSalvo;
  $('pCancelaEmail').hidden = !emailSalvo;
}
function abreEditaEmail(){
  msgConta();
  $('pEmailVer').hidden = true; $('pEmailForm').hidden = false; $('pCancelaEmail').hidden = !emailSalvo;
  $('pEmail').value = emailSalvo;
  setTimeout(() => { $('pEmail').focus(); $('pEmail').select(); }, 0);
}
$('pEditaEmail').onclick = abreEditaEmail;
$('pCancelaEmail').onclick = () => { msgConta(); $('pEmail').value = emailSalvo; mostraEmailVer(); };
async function carregaEmailPerfil(){
  const dono = conta && conta.id; if (!dono || !sessao) return;
  try {
    const u = await comConta('/auth/v1/user');
    if (!u || !conta || conta.id !== dono || $('perfil').hidden) return;
    emailSalvo = String(u.new_email || (u.email && !String(u.email).endsWith('@nicosurfes.invalid') ? u.email : '') || '').toLowerCase();
    if (document.activeElement !== $('pEmail')){
      $('pEmail').value = emailSalvo;
      mostraEmailVer();
    }
  } catch {}
}
$('pSalvaEmail').onclick = async () => {
  const b = $('pSalvaEmail'); if (b.disabled) return;
  msgConta();
  if (!conta || !sessao) return msgConta('Entre na sua conta para salvar o e-mail.');
  const em = $('pEmail').value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) || em.endsWith('@nicosurfes.invalid')) return msgConta('Escreva um e-mail de verdade, que você consiga abrir.', $('pEmail'));
  const dono = conta.id; b.disabled = true; b.textContent = 'Salvando…';
  try {
    const salvo = await rpc('troca_email_conta', { p_email:em });
    if (!conta || conta.id !== dono) return;
    emailSalvo = String(salvo || em).toLowerCase(); $('pEmail').value = emailSalvo; mostraEmailVer();
    msgConta('', 'E-mail salvo. Se esquecer a senha, dá para recuperar por ele na tela de entrar.');
  } catch (e) {
    if (conta && conta.id === dono) msgConta(e.codigo === '23505' ? 'Esse e-mail já está em outra conta.' : e.message === 'email invalido' ? 'Escreva um e-mail válido.' : falou(e));
  } finally { if (conta && conta.id === dono){ b.disabled = false; b.textContent = 'Salvar e-mail'; } }
};
function olhoPerfil(inp, btn, v){ inp.type = v ? 'text' : 'password'; btn.setAttribute('aria-pressed', v); btn.setAttribute('aria-label', v ? 'Esconder senha' : 'Mostrar senha'); }
for (const [campo, botao] of [['pNovaSenha', 'pOlho1'], ['pConfirmaSenha', 'pOlho2']]) $(botao).onclick = () => olhoPerfil($(campo), $(botao), $(campo).type === 'password');
function abreEditaSenha(){ msgConta(); $('pSenhaVer').hidden = true; $('pSenhaForm').hidden = false; setTimeout(() => $('pNovaSenha').focus(), 0); }
function fechaEditaSenha(){
  $('pNovaSenha').value = ''; $('pConfirmaSenha').value = '';
  olhoPerfil($('pNovaSenha'), $('pOlho1'), false); olhoPerfil($('pConfirmaSenha'), $('pOlho2'), false);
  $('pSenhaForm').hidden = true; $('pSenhaVer').hidden = false;
}
$('pEditaSenha').onclick = abreEditaSenha;
$('pCancelaSenha').onclick = () => { msgConta(); fechaEditaSenha(); };
$('pMudaSenha').onclick = async () => {
  const b = $('pMudaSenha'); if (b.disabled) return;
  msgConta();
  if (!conta || !sessao) return msgConta('Entre na sua conta para mudar a senha.');
  const n1 = $('pNovaSenha').value, n2 = $('pConfirmaSenha').value;
  if (n1.length < 6) return msgConta('A nova senha precisa ter 6 letras ou números, ou mais.', $('pNovaSenha'));
  if (n1 !== n2) return msgConta('As senhas não conferem.', $('pConfirmaSenha'));
  const dono = conta.id; b.disabled = true; b.textContent = 'Mudando…';
  try {
    await comConta('/auth/v1/user', { metodo:'PUT', corpo:{ password:n1 } });
    if (!conta || conta.id !== dono) return;
    fechaEditaSenha();
    msgConta('', 'Senha mudada. Use a nova senha na próxima vez que entrar.');
  } catch (e) {
    if (conta && conta.id === dono) msgConta(e.codigo === 'weak_password' ? 'Essa senha é fraca. Escolha outra.' : e.status === 403 ? 'Sua sessão não vale para trocar a senha. Saia da conta, entre de novo e tente de novo.' : falou(e));
  } finally { if (conta && conta.id === dono){ b.disabled = false; b.textContent = 'Mudar senha'; } }
};
for (const [campo, botao] of [['pEmail', 'pSalvaEmail'], ['pNovaSenha', 'pMudaSenha'], ['pConfirmaSenha', 'pMudaSenha']])
  $(campo).addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); $(botao).click(); } });
$('pArq').addEventListener('change', () => {
  const f = $('pArq').files[0]; $('pArq').value = ''; if (!f) return; const u = URL.createObjectURL(f), i = new Image(), falha = () => { URL.revokeObjectURL(u); erroFoto('Não consegui ler essa imagem. Escolha JPG, PNG ou WEBP.'); };
  i.onerror = falha; i.onload = async () => { const w = i.naturalWidth, a = i.naturalHeight, q = Math.min(w, a); if (!q) return falha();   // corta em quadrado (um pouco para cima, onde fica o rosto) e reduz
    const c = document.createElement('canvas'); c.width = c.height = 192; const x = c.getContext('2d'); x.fillStyle = fundoFoto; x.fillRect(0,0,192,192); x.imageSmoothingQuality = 'high'; x.drawImage(i, (w-q)/2, (a-q)*.35, q, q, 0, 0, 192, 192); URL.revokeObjectURL(u);
    const antes = [avatar, foto], pinta = () => pintaFotos($('conta').hidden ? $('pFotos') : $('kFotos')); erroFoto(); guardaRosto('foto', c.toDataURL('image/jpeg', .85)); pinta();
    if (conta) try { await mandaFoto(); await mudaRosto('foto'); } catch (e){ guardaRosto(...antes); pinta(); erroFoto(e.codigo === '23514' ? 'O dono do jogo não deixa mais esta conta usar foto.' : falou(e)); } };
  i.src = u; });

/* ============ Conta e banco de dados (Supabase) ============ */
// A chave abaixo é a pública: pode ficar no jogo. Quem protege os dados são as regras do banco (supabase/banco.sql).
const BANCO = 'https://xtdvildlboveymtmnisn.supabase.co', CHAVEPUB = 'sb_publishable_3nnc_WAv-ql1ychpjrzAqw_1bTx5Bal';
let cfgNova = null, renovando = null, corrida = null, recuperouSenha = false, emailSalvo = '';
const urlFoto = (id, v) => `${BANCO}/storage/v1/object/public/fotos/${id}.jpg?v=${v}`;
const falha = (status, codigo, msg) => Object.assign(new Error(msg || codigo || 'falha'), { status, codigo });
function falou(e){ return !e || e.status === 0 ? 'Sem internet. Confira a conexão e tente de novo.' : e.status === 429 ? 'Muitas tentativas seguidas. Espere um pouco e tente de novo.' : e.status === 401 ? 'Entre na sua conta de novo.' : e.status === 403 ? 'Só a conta do dono do jogo pode fazer isso.' : e.status === 413 || e.codigo === 'foto_grande' ? 'A foto ficou grande demais. Escolha uma imagem menor.' : 'Não deu certo agora. Tente de novo daqui a pouco.'; }
async function pede(caminho, { metodo = 'GET', corpo, tipo = 'application/json', cab = {}, token, ms } = {}){
  if (OFFLINE) throw falha(0, 'offline');
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 15000); let r, txt;
  try { r = await fetch(BANCO+caminho, { method:metodo, signal:c.signal, headers:{ apikey:CHAVEPUB, ...(token ? { Authorization:'Bearer '+token } : {}), ...(corpo === undefined ? {} : { 'Content-Type':tipo }), ...cab }, body:corpo === undefined ? undefined : tipo === 'application/json' ? JSON.stringify(corpo) : corpo }); txt = await r.text(); }
  catch { throw falha(0, 'rede'); } finally { clearTimeout(t); }
  let j = null; try { j = txt ? JSON.parse(txt) : null; } catch {}
  if (!r.ok) throw falha(r.status, j && (j.error_code || j.code), j && (j.msg || j.message)); return j;
}
function guardaSessao(j, renovacao = false){
  if (!j || typeof j.access_token !== 'string' || typeof j.refresh_token !== 'string') throw falha(401, 'sessao_invalida');
  const expira = Number(j.expires_in || 3600);
  if (!Number.isFinite(expira) || expira <= 0) throw falha(401, 'sessao_invalida');
  if (!renovacao){
    // Login/signup é uma troca de sessão; não deixar saves da conta anterior
    // serem executados com o token novo.
    contaVersao++; conta = contaAplicada = null; codigos = {}; recorde = 0; naoPerturbe = false;
  }
  sessao = { a:j.access_token, r:j.refresh_token, exp:Date.now()+expira*1000 };
  db.set('sessao', sessao);
}
async function token(novo){
  if (!sessao) throw falha(401, 'sem conta'); if (!novo && sessao.exp-Date.now() > 60000) return sessao.a;
  if (!renovando) renovando = (async () => {
    const versao = contaVersao, s = db.get('sessao', sessao) || sessao;
    if (!s || !sessao) throw falha(401, 'sem conta');
    if (s.r !== sessao.r && s.exp-Date.now() > 60000){ sessao = s; return; }   // outra aba já renovou
    const ancora = () => versao === contaVersao && !!sessao && sessao.r === s.r;
    try {
      const resposta = await pede('/auth/v1/token?grant_type=refresh_token', { metodo:'POST', corpo:{ refresh_token:s.r } });
      // Login, logout ou outra renovação não podem ser sobrescritos por esta resposta.
      if (!ancora()) return;
      guardaSessao(resposta, true);
    } catch (e){
      if (!ancora()) return;   // um erro da conta antiga não desloga a conta nova
      if (e.status >= 400 && e.status < 500 && e.status !== 429){ esquece(); if (J.modo === 'menu'){ diz('Sua entrada venceu. Entre de novo.'); tela('entrada'); } throw falha(401, 'venceu'); }
      throw e;
    }
  })().finally(() => renovando = null);
  await renovando; if (!sessao) throw falha(401, 'sem conta'); return sessao.a;
}
function contextoValido(c){
  return !c || (c.versao === contaVersao && !!sessao && !!conta && conta.id === c.dono);
}
async function comConta(caminho, o = {}, contexto = null){
  if (!contextoValido(contexto)) return null;
  try {
    const t = await token();
    if (!contextoValido(contexto)) return null;
    return await pede(caminho, { ...o, token:t });
  } catch (e){
    const deNovo = e.status === 401 || (e.status === 403 && caminho.startsWith('/auth/'));
    if (!deNovo || !sessao || !contextoValido(contexto)) throw e;
    const t = await token(true);
    if (!contextoValido(contexto)) return null;
    return await pede(caminho, { ...o, token:t });
  }
}
const rpc = (nome, corpo = {}, contexto = null) => comConta('/rest/v1/rpc/'+nome, { metodo:'POST', corpo }, contexto);

// o que veio do banco passa a valer neste aparelho
let salvandoPreferencias = Promise.resolve();
function preferenciasAtuais(){ return { modo, som:som.ligado, musica:comMusica, vibrar, grafico, ceu:ceuModo, periodo:periodoRanking }; }
function salvaPreferencias(){
  if (!conta) return salvandoPreferencias;
  const snapshot = preferenciasAtuais(), contexto = { versao:contaVersao, dono:conta.id }; conta.preferencias = snapshot;
  salvandoPreferencias = salvandoPreferencias.catch(() => {}).then(() => rpc('salva_preferencias', { p_dados:snapshot }, contexto));
  salvandoPreferencias.catch(() => {});
  return salvandoPreferencias;
}
function redefinePreferencias(){
  naoPerturbe = false;
  modo = 'no'; vista = 'no'; periodoRanking = 'geral';
  comMusica = true; vibrar = true; grafico = 'auto'; ceuModo = 'auto';
  som.definir(true);
}
function aplicaPreferencias(p, forcarGrafico = false){
  const graficoAntes = grafico;
  if (p && typeof p === 'object'){
    if (['no','yes','normal'].includes(p.modo)){ modo = p.modo; vista = listaDe(modo); }
    if (typeof p.som === 'boolean') som.definir(p.som);
    if (typeof p.musica === 'boolean') comMusica = p.musica;
    if (typeof p.vibrar === 'boolean') vibrar = p.vibrar;
    if (['auto','leve','bonito'].includes(p.grafico)) grafico = p.grafico;
    if (['auto','noite','dia'].includes(p.ceu)) ceuModo = p.ceu;
    if (p.periodo === 'semanal' || p.periodo === 'geral') periodoRanking = p.periodo;
  }
  if (forcarGrafico || grafico !== graficoAntes){ escolheNivel(); aquece(); }
  noite = ehNoite(); recorde = meuRecorde(); pintaSom(); pintaConfig(); pintaModos(); pintaNoite();
}
function aplicaConta(e){
  if (!e || !e.id) throw falha(401, 'sem perfil');
  const trocou = contaAplicada !== e.id;
  if (trocou && contaAplicada !== null) contaVersao++;
  if (trocou) redefinePreferencias();
  conta = e; contaAplicada = e.id;
  naoPerturbe = e.nao_perturbe === true;
  codigos = {};
  for (const c in e.codigos || {}) if (Object.hasOwn(CODIGOS, c) && c !== 'IMORTAL' && c !== 'VIDAEXTRA') codigos[c] = e.codigos[c] === true;
  veste(); daNatal(); aplicaPreferencias(e.preferencias, trocou);
  recorde = meuRecorde(); pintaPerfil(); pintaBolso(); pintaNota();
  foto = e.foto ? urlFoto(e.id, e.foto) : null;
  db.set('fotoV', e.foto || null);
  guardaRosto(e.foto ? 'foto' : (Number.isInteger(e.avatar) ? e.avatar : 0), foto);
}
async function atualizaConta(){
  const versao = contaVersao, dono = conta ? conta.id : contaAplicada, consulta = ++consultaConta;
  const donoAtual = () => conta ? conta.id : contaAplicada;
  try {
    const e = await rpc('meu_estado');
    if (consulta !== consultaConta || versao !== contaVersao || !sessao || donoAtual() !== dono) return conta;
    aplicaConta(e); return conta;
  } catch (e){
    if (consulta !== consultaConta || versao !== contaVersao) return conta;
    throw e;
  }
}
function esquece(){
  contaVersao++; consultaConta++;
  sessao = conta = null; contaAplicada = null; codigos = {}; recorde = 0;
  for (const k in memoria) if (k !== 'sessao') delete memoria[k];
  redefinePreferencias(); db.set('sessao', null); avatar = 0; foto = null;
  veste(); escolheNivel(); pintaPerfil(); pintaSom(); pintaConfig(); pintaModos(); pintaNoite();
}
async function mudaRosto(a){
  const v = a === 'foto' ? db.get('fotoV', null) || Date.now() : null;
  await rpc('salva_rosto', { p_avatar:a === 'foto' ? null : a, p_foto:v });
  if (v) db.set('fotoV', v);
  if (conta){ conta.foto = v; if (a !== 'foto') conta.avatar = a; }
}
function blobDaFoto(f){
  // A foto escolhida é um data URL do canvas. Converter localmente evita
  // que o CSP bloqueie um fetch(data:...) durante o upload.
  if (typeof f !== 'string' || !f.startsWith('data:')) return fetch(f).then(r => r.blob());
  const virgula = f.indexOf(',');
  if (virgula < 0) throw falha(400, 'foto_invalida', 'foto inválida');
  const bin = atob(f.slice(virgula + 1)), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return Promise.resolve(new Blob([bytes], { type:'image/jpeg' }));
}
function carregarImagem(f){
  return new Promise((ok, err) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => err(falha(400, 'foto_invalida', 'imagem inválida')); i.src = f; });
}
async function comprimirFoto(f){
  const i = await carregarImagem(f), w = i.naturalWidth, h = i.naturalHeight, q = Math.min(w, h);
  if (!q) throw falha(400, 'foto_invalida', 'imagem vazia');
  // O bucket aceita 100 KB: reduz qualidade e tamanho até caber.
  for (const [lado, qualidade] of [[160,.78],[128,.68],[96,.58]]){
    const c = document.createElement('canvas'); c.width = c.height = lado;
    const x = c.getContext('2d'); if (!x) continue;
    x.fillStyle = fundoFoto; x.fillRect(0, 0, lado, lado); x.imageSmoothingQuality = 'high';
    x.drawImage(i, (w-q)/2, (h-q)*.35, q, q, 0, 0, lado, lado);
    const b = c.toBlob ? await new Promise(ok => c.toBlob(ok, 'image/jpeg', qualidade)) : await blobDaFoto(c.toDataURL('image/jpeg', qualidade));
    if (b && b.size <= 100000) return b;
  }
  throw falha(413, 'foto_grande', 'foto grande');
}
async function mandaFoto(){
  let b = await blobDaFoto(foto);
  if (b.size > 100000) b = await comprimirFoto(foto);
  await comConta(`/storage/v1/object/fotos/${conta.id}.jpg`, { metodo:'POST', corpo:b, tipo:'image/jpeg', cab:{ 'x-upsert':'true' } });
  db.set('fotoV', Date.now());
}
async function tiraFoto(id){ await rpc('adm_tira_foto', { p_jogador:id }); await comConta(`/storage/v1/object/fotos/${id}.jpg`, { metodo:'DELETE' }).catch(() => {}); }
let salvandoCodigos = Promise.resolve();
function salvaCodigos(){
  if (!conta) return salvandoCodigos;
  const snapshot = { ...codigos }, contexto = { versao:contaVersao, dono:conta.id }; delete snapshot.IMORTAL; delete snapshot.VIDAEXTRA;
  // Serializa as mudanças para a última escolha ser também a última gravada.
  salvandoCodigos = salvandoCodigos.catch(() => {}).then(() => rpc('salva_codigos', { p_codigos:snapshot }, contexto));
  salvandoCodigos.catch(() => {});   // a tela não fica com uma rejeição não tratada
  return salvandoCodigos;
}
async function buscaRanking(m, periodo = periodoRanking){
  const limite = MAX_RANK[m];
  let l;
  if (periodo === 'semanal'){
    const q = await pede('/rest/v1/rpc/ranking_semanal', { metodo:'POST', corpo:{ p_modo:m, p_limite:limite } });
    l = q && Array.isArray(q.jogadores) ? q.jogadores : [];
  } else {
    const ordem = m === 'yes' ? 'moedas.desc,ms.desc,jogador.asc' : 'ms.desc,jogador.asc';
    l = await pede(`/rest/v1/recordes?select=jogador,ms,moedas,perfis(nome,avatar,foto,verificado,influenciador,x1,desenvolvedor,t:titulos!perfis_titulo_fkey(texto))&modo=eq.${m}&order=${ordem}&limit=${limite}`);
  }
  rankings[periodo][m] = l.map(o => {
    const perfil = o.perfis || o;
    return { id:o.jogador || o.id, ms:o.ms, moedas:o.moedas, nome:perfil.nome, avatar:perfil.avatar, foto:perfil.foto,
      verificado:perfil.verificado, verificado_azul:perfil.verificado_azul, desenvolvedor:perfil.desenvolvedor, influenciador:perfil.influenciador, x1:perfil.x1,
      titulo:perfil.titulo || (perfil.t && perfil.t.texto) || null };
  });
}

// corrida: o banco marca a hora da largada e, no fim, confere se o tempo é possível
function comecaCorrida(){
  const contexto = conta && sessao ? { versao:contaVersao, dono:conta.id } : null;
  const c = corrida = { modo, id:null, contexto };
  if (!podePontuar()){ c.pedido = Promise.resolve(null); return; }
  c.pedido = rpc('comeca_corrida', { p_modo:modo }, contexto).then(id => { c.id = id; return id; }, () => null);
}
async function manda(o){
  const contexto = o.contexto || null;
  const q = await rpc('salva_corrida', { p_id:o.id, p_ms:o.ms, p_moedas:o.moedas }, contexto);
  if (conta && q && contextoValido(contexto)){
    conta.corridas = q.corridas; conta.moedas_total = q.moedas_total; conta.moedas_livres = q.moedas_livres;
    if (q.modo && q.ms != null && q.moedas != null){
      conta.recordes = { ...(conta.recordes || {}), [q.modo]:{ ms:q.ms, moedas:q.moedas } };
    }
    if (corrida && corrida.modo === q.modo) recorde = meuRecorde();
    pintaBolso(); if (!$('menu').hidden) pintaPerfil();
  }
  return q;
}
async function terminaCorrida(ms, moedas){
  const c = corrida, info = $(partida ? 'sInfo' : 'fInfo'), diz = t => { if (corrida === c) info.textContent = t; };
  if (!conta) return diz('Sem conta, a corrida não vai para o ranking.');
  if (!contextoValido(c.contexto)) return;
  diz('Salvando…'); if (c.pedido) await c.pedido;
  if (!contextoValido(c.contexto)) return;
  if (!c.id){ c.salvamentoFalhou = true; return diz('Sem internet na largada: esta corrida não entrou no ranking.'); }
  try {
    const q = await manda({ id:c.id, ms, moedas, contexto:c.contexto });
    if (!q || corrida !== c || !contextoValido(c.contexto)) return;
    const ineligivel = q.elegivel === false || q.elegivel === null;
    const texto = ineligivel ? 'Esta corrida não entrou no ranking.' : q.pos ? (q.novo ? `Você está em ${q.pos}º lugar no ranking!` : `Seu recorde continua em ${q.pos}º lugar no ranking.`) : 'Pegue moedas para entrar no ranking.';
    diz((q.novo && q.pos ? 'Novo recorde pessoal! ' : '') + texto);
  } catch (e){
    c.salvamentoFalhou = true; diz('Não consegui salvar esta corrida. Tente de novo quando a conexão voltar.');
  }
}

// telas de entrar e criar conta
const chaveNome = t => t.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, ''); let criando = true;
function diz(t){ $('eMsg').textContent = t || ''; $('eMsg').hidden = !t; }
function erroConta(t, campo){ $('kErro').textContent = t || ''; $('kErro').hidden = !t; if (t && campo) campo.focus(); }
function abreConta(criar){
  criando = criar; erroConta(); $('kMsg').hidden = true; $('kEsqueci').hidden = criar; $('kTit').textContent = $('kIr').textContent = criar ? 'Criar conta' : 'Entrar'; $('kFoto').hidden = $('kAviso').hidden = !criar; $('kTroca').textContent = criar ? 'Já tenho conta' : 'Ainda não tenho conta'; $('kSenha').autocomplete = criar ? 'new-password' : 'current-password'; $('kSenha').placeholder = criar ? '6 letras ou números, ou mais' : 'Sua senha';
  $('kSenha').value = ''; olho(false); if (criar) pintaFotos($('kFotos')); if ($('conta').hidden) tela('conta'); $('conta').querySelector('.card>div').scrollTop = 0; if (matchMedia('(hover:hover)').matches) $('kNome').focus({ preventScroll:true });
}
function olho(v){ $('kSenha').type = v ? 'text' : 'password'; $('kOlho').setAttribute('aria-pressed', v); $('kOlho').setAttribute('aria-label', v ? 'Esconder senha' : 'Mostrar senha'); }
$('kOlho').onclick = () => olho($('kSenha').type === 'password'); $('eCriar').onclick = () => abreConta(true); $('eEntrar').onclick = () => abreConta(false); $('kTroca').onclick = () => abreConta(!criando); $('kVolta').onclick = () => tela('entrada');
$('pSair').onclick = async () => { const s = sessao; if (s) pede('/auth/v1/logout?scope=local', { metodo:'POST', token:s.a }).catch(() => {}); esquece(); diz(); tela('entrada'); };
// entrar/recuperar pode ser com o nome (acha o e-mail atual da conta) ou direto com o e-mail
async function emailDeLogin(id){
  const t = String(id || '').trim();
  if (t.includes('@')) return t.toLowerCase();
  try {
    const r = await pede('/rest/v1/rpc/email_por_nome', { metodo:'POST', corpo:{ p_nome:t } });
    if (typeof r === 'string' && r.includes('@')) return r.toLowerCase();
  } catch {}
  return (chaveNome(t) || 'x') + '@nicosurfes.invalid';
}
$('kEsqueci').onclick = async () => {
  if (criando) return;
  const b = $('kEsqueci'); if (b.disabled) return;
  erroConta(); $('kMsg').hidden = true;
  const id = $('kNome').value.trim();
  if (!id) return erroConta('Escreva seu nome ou e-mail para recuperar a senha.', $('kNome'));
  b.disabled = true; b.textContent = 'Mandando…';
  try {
    const email = await emailDeLogin(id);
    if (email.endsWith('@nicosurfes.invalid')) return erroConta('Esta conta ainda não tem e-mail salvo. Entre na conta e salve seu e-mail no perfil.');
    await pede('/auth/v1/recover', { metodo:'POST', corpo:{ email, redirect_to: location.origin + location.pathname } });
    const m = $('kMsg'); m.textContent = 'Enviamos um link para o seu e-mail. Abra o link e troque a senha no perfil.'; m.hidden = false;
  } catch (e) {
    erroConta(e.status === 0 ? 'Sem internet. Confira a conexão e tente de novo.' : 'Não deu para mandar agora. Confira o nome ou e-mail e tente de novo.');
  } finally { b.disabled = false; b.textContent = 'Esqueci minha senha'; }
};
$('kForm').addEventListener('submit', async e => {
  e.preventDefault(); const b = $('kIr'); if (b.getAttribute('aria-busy') === 'true') return; erroConta();
  const nome = $('kNome').value.trim().replace(/\s+/g, ' '), senha = $('kSenha').value, chave = chaveNome(nome);
  if (!nome) return erroConta('Escreva o seu nome.', $('kNome'));
  if (criando && (nome.length < 3 || chave.length < 3)) return erroConta('O nome precisa ter pelo menos 3 letras.', $('kNome'));
  if (criando && !/^[\p{L}\p{N} ._-]+$/u.test(nome)) return erroConta('No nome, use só letras, números e espaço.', $('kNome'));
  if (senha.length < (criando ? 6 : 1)) return erroConta(criando ? 'A senha precisa ter 6 letras ou números, ou mais.' : 'Escreva a sua senha.', $('kSenha'));
  b.setAttribute('aria-busy', 'true'); b.textContent = criando ? 'Criando…' : 'Entrando…'; let email = (chave || 'x')+'@nicosurfes.invalid'; const nova = criando, rosto = avatar, minha = foto, cods = { ...codigos };
  try {
    if (!nova) email = await emailDeLogin(nome);   // nome ou e-mail: usa o e-mail atual da conta
    if (nova) guardaSessao(await pede('/auth/v1/signup', { metodo:'POST', corpo:{ email, password:senha, data:{ nome, avatar:rosto === 'foto' ? 0 : rosto } } })); else guardaSessao(await pede('/auth/v1/token?grant_type=password', { metodo:'POST', corpo:{ email, password:senha } }));
    db.set('fotoV', null); foto = null; await atualizaConta();
    if (nova){ if (Object.keys(cods).length){ codigos = cods; veste(); salvaCodigos(); }   // os códigos que já estavam neste aparelho vão junto
      if (rosto === 'foto' && minha){ guardaRosto('foto', minha); try { await mandaFoto(); await mudaRosto('foto'); } catch { guardaRosto(0, null); aviso('A foto não foi enviada'); } } }
    $('kSenha').value = ''; $('kNome').value = ''; tela('menu'); som.fx('marca');
  } catch (x){ if (sessao && !conta) esqueceSo(); erroConta(x.codigo === 'user_already_exists' ? 'Esse nome já tem dono. Escolha outro, ou toque em "Já tenho conta".' : x.codigo === 'invalid_credentials' ? 'Nome/e-mail ou senha errados.' : x.codigo === 'weak_password' ? 'Essa senha é fraca. Escolha outra.' : /nome invalido/.test(x.message) ? 'Esse nome não pode. Escolha outro.' : falou(x)); }
  finally { b.removeAttribute('aria-busy'); b.textContent = criando ? 'Criar conta' : 'Entrar'; }
});
function esqueceSo(){ esquece(); }
async function ligaBanco(){
  try {   // volta do link de recuperação do e-mail: já entra logado e troca a senha no perfil
    const h = new URLSearchParams(location.hash.replace(/^#/, ''));
    if (h.get('access_token') && h.get('refresh_token')){
      guardaSessao({ access_token:h.get('access_token'), refresh_token:h.get('refresh_token'), expires_in:Number(h.get('expires_in') || 3600) });
      recuperouSenha = h.get('type') === 'recovery';
      history.replaceState(null, '', location.pathname + location.search);
    } else if (h.get('error_description')){
      history.replaceState(null, '', location.pathname + location.search);
      diz('O link do e-mail venceu ou não vale mais. Na tela de entrar, use “Esqueci minha senha” de novo.');
    }
  } catch {}
  try {
    const l = await pede('/rest/v1/ajustes?select=dados&id=eq.1');
    if (l && l[0]){
      const n = { ...PADRAO };
      for (const k in PADRAO) if (typeof l[0].dados[k] === typeof PADRAO[k]) n[k] = l[0].dados[k];
      db.set('cfg', n); if (J.modo === 'menu') cfg = n; else cfgNova = n;
    }
    if (!sessao) diz();
  } catch { if (!sessao) diz('Sem internet. Para criar a conta ou entrar, você precisa estar conectado.'); }
  if (!sessao) return;
  try {
    await atualizaConta();
    if (!conta) throw falha(401, 'sem perfil');
    if (!recuperouSenha && !$('perfil').hidden) pintaFotos($('pFotos'));   // vindo do link do e-mail, o perfil abre no arranque, depois do irMenu
  } catch (e) {
    if (e.status === 401) esquece();
    if (!conta && J.modo === 'menu'){ tela('entrada'); diz(e.status === 401 ? 'Sua entrada venceu. Entre de novo.' : falou(e)); }
  }
}
addEventListener('online', ligaBanco);

// Mensagem global: o dono escreve e ela aparece por cima do jogo de todo mundo, sem atrapalhar o toque de quem está correndo
const mensagem = (() => {
  const caixa = $('global'), fila = []; let vez = false, some = null;
  function chega(m){ const id = Number(m && m.id) || 0; if (!id || !m.de || typeof m.texto !== 'string' || id <= (Number(db.get('mensagem', 0)) || 0)) return; db.set('mensagem', id); fila.push(m); if (!vez) mostra(); }
  async function mostra(){
    vez = true; let m; while ((m = fila.shift())){
      $('gFoto').replaceChildren(fotoDe(m.de)); poeNome($('gNome'), String(m.de.nome), m.de); $('gDiz').textContent = m.texto; caixa.hidden = false; som.fx('marca');
      const acerta = () => caixa.classList.toggle('corre', J.modo === 'jogo' || J.modo === 'conta'); acerta(); const t = setInterval(acerta, 200);
      await new Promise(ok => { some = ok; setTimeout(ok, 6000+m.texto.length*35); }); clearInterval(t); caixa.hidden = true; await new Promise(ok => setTimeout(ok, 250)); }
    vez = false; }
  caixa.onclick = () => some && some();
  const campo = $('gTexto'), diz = (t, c) => { const e = $('gMsg'); e.hidden = !t; e.className = c || 'ok'; e.textContent = t || ''; }, pinta = () => { $('gConta').textContent = `${campo.value.length} de 120`; $('gVai').disabled = !campo.value.trim(); };
  $('bMega').onclick = () => { volta = 'menu'; diz(); pinta(); tela('mega'); };
  campo.addEventListener('input', () => { diz(); pinta(); }); campo.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing){ e.preventDefault(); $('gForm').requestSubmit(); } });
  $('gForm').addEventListener('submit', async e => { e.preventDefault(); const b = $('gVai'), t = campo.value.trim(); if (!t || b.disabled) return; b.disabled = true; b.textContent = 'Mandando…'; campo.blur();
    try { const n = await rpc('adm_mensagem', { p_texto:t }); campo.value = ''; diz(n === 1 ? 'Enviada para 1 jogador online.' : `Enviada para ${n} jogadores online.`); } catch (x){ diz(x.message === 'espere' ? 'Espere 3 segundos para mandar outra.' : falou(x), 'err'); }
    b.textContent = 'Mandar para todos'; pinta(); });
  return { chega };
})();

// Música para todo mundo: o dono escolhe um MP3, ele sobe para o banco e toca no jogo de quem está online
const musicaGeral = (() => {
  const MAX = 15 * 1024 * 1024, arq = $('gMp3'), escolhe = $('gEscolhe'), toca = $('gToca'), nomeEl = $('gArq'), msg = $('gMusMsg'), botao = $('musicaGlobalBotao');
  let escolhido = null, aud = null, ultimo = null;
  const diz = (t, c) => { msg.hidden = !t; msg.className = c || 'ok'; msg.textContent = t || ''; };
  function para(){
    if (aud){ aud.onended = aud.onerror = null; aud.pause(); aud = null; }
    if (botao) botao.hidden = true;
    festa.on = false;
  }
  function chega(p){
    if (!p || typeof p.arquivo !== 'string' || !/^g-\d+-[a-z0-9]+\.mp3$/.test(p.arquivo)) return;
    if (p.arquivo === ultimo) return;
    ultimo = p.arquivo;
    if (!som.ligado){ para(); return; }
    para();
    const a = new Audio(`${BANCO}/storage/v1/object/public/musica/${p.arquivo}`);
    aud = a; a.volume = .9;
    const fim = () => { if (aud === a) para(); };
    const erro = e => {
      if (aud !== a) return;
      if (e && e.name === 'NotAllowedError'){ if (botao) botao.hidden = false; return; }
      fim();
    };
    const tocar = () => {
      if (aud !== a) return;
      let resultado;
      try { resultado = a.play(); } catch (e){ erro(e); return; }
      Promise.resolve(resultado).then(() => {
        if (aud !== a) return;
        if (botao) botao.hidden = true;
        festa.t0 = performance.now(); festa.on = true;
      }).catch(erro);
    };
    a.onended = fim; a.onerror = fim;
    if (botao) botao.onclick = () => { if (aud === a){ som.init(); tocar(); } };
    tocar();
  }
  escolhe.onclick = () => arq.click();
  arq.addEventListener('change', () => {
    const f = arq.files && arq.files[0]; escolhido = null; toca.disabled = true;
    if (!f){ nomeEl.textContent = 'Nenhuma música escolhida'; diz(); return; }
    if (!(f.type === 'audio/mpeg' || f.type === 'audio/mp3' || /\.mp3$/i.test(f.name))){ nomeEl.textContent = ''; diz('Escolha um arquivo MP3.', 'err'); return; }
    if (f.size > MAX){ nomeEl.textContent = ''; diz('Essa música passa de 15 MB. Escolha uma menor.', 'err'); return; }
    escolhido = f; nomeEl.textContent = `${f.name} (${(f.size / 1048576).toFixed(1)} MB)`; diz(); toca.disabled = false;
  });
  toca.onclick = async () => {
    if (!escolhido) return;
    const f = escolhido; toca.disabled = true; toca.textContent = 'Enviando…'; diz();
    try {
      const nome = `g-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.mp3`;
      await comConta(`/storage/v1/object/musica/${nome}`, { metodo:'POST', corpo:f, tipo:'audio/mpeg', ms:120000 });
      const n = await rpc('adm_musica', { p_arquivo:nome });
      chega({ arquivo:nome });
      diz(n === 1 ? 'Tocando para 1 jogador online.' : `Tocando para ${n} jogadores online.`);
    } catch (x){ diz(falou(x), 'err'); }
    toca.textContent = 'Tocar para todos'; toca.disabled = !escolhido;
  };
  return { chega };
})();

// Chat: todo mundo que tem conta lê e escreve. O banco guarda as últimas mensagens e avisa quem está com o jogo aberto pelo canal "chat"
const chat = (() => {
  const lista = $('chLista'), rola = $('chRola'), campo = $('chTexto'), LIM = 80; let l = [], calados = new Set(), calado = 0, dono = null, abertaEm = 0, veio = false, rel = 0, buscando = false, modo = 'todos', podeServidor = null;
  const aberto = () => !$('chat').hidden, perto = () => rola.scrollHeight-rola.scrollTop-rola.clientHeight < 90, fundo = () => { rola.scrollTop = rola.scrollHeight; $('chBaixo').hidden = true; };
  const lido = () => Number(db.get('chatLido', 0)) || 0, erro = t => { $('chErro').textContent = t || ''; $('chErro').hidden = !t; };
  const souAdm = () => !!(conta && conta.admin), souInf = () => !!(conta && (conta.influenciador || conta.verificado === 'influenciador'));
  const podeFalar = () => souAdm() || (podeServidor !== null ? podeServidor : modo === 'todos' || (modo === 'influenciador' && souInf()));
  function aplicaModoChat(){
    const pode = podeFalar();
    $('chForm').hidden = !pode;
    $('chBloqueado').hidden = pode;
    campo.disabled = !pode;
    if (pode) $('chBaixo').hidden = true; else erro('');
    botao();
  }
  const hora = t => { const d = new Date(t), h = new Date(), p = n => String(n).padStart(2, '0'); return d.toDateString() === h.toDateString() ? `${p(d.getHours())}:${p(d.getMinutes())}` : `${p(d.getDate())}/${p(d.getMonth()+1)}`; };
  function novas(){ const n = conta ? l.filter(m => m.id > lido() && m.de.id !== conta.id).length : 0, e = $('chNovas'), t = n > 9 ? '9+' : String(n); if (e.textContent !== t) e.textContent = t; e.hidden = !n; $('bChat').setAttribute('aria-label', n ? `Chat, ${n} mensagens novas` : 'Chat'); }
  function leu(){ if (l.length && !document.hidden) db.set('chatLido', Math.max(lido(), l[l.length-1].id)); novas(); }
  const vale = m => m && Number(m.id) > 0 && typeof m.texto === 'string' && m.de && typeof m.de.nome === 'string';
  // marcar: tocar no nome de alguém põe @Nome no campo; quem é marcado vê a mensagem destacada
  const menciona = (t, nome) => !!nome && new RegExp('(^|\\s)@' + nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[\\s.,!?;:])', 'i').test(String(t || ''));
  function marca(nome){ const base = campo.value.trimEnd(); campo.value = (base ? base + ' ' : '') + '@' + nome + ' '; erro(); botao(); campo.focus(); }
  function linha(m){
    const li = document.createElement('li'), f = document.createElement('div'), topo = document.createElement('div'), b = document.createElement('b'), h = document.createElement('time'), p = document.createElement('p'), meu = !!conta && m.de.id === conta.id, chefe = !!(conta && conta.admin);
    li.dataset.id = m.id; f.className = 'fala'; topo.className = 'topo'; if (meu) li.className = 'meu'; poeNome(b, m.de.nome, m.de); h.textContent = hora(m.quando); topo.append(b, h); f.append(topo);
    if (!meu){ b.className = 'marca'; b.tabIndex = 0; b.setAttribute('role', 'button'); b.setAttribute('aria-label', `Marcar ${m.de.nome} no chat`); const usa = e => { e.stopPropagation(); e.preventDefault(); marca(m.de.nome); }; b.onclick = usa; b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') usa(e); };
      if (menciona(m.texto, conta && conta.nome)){ li.classList.add('citado'); const c = document.createElement('small'); c.className = 'citou'; c.textContent = 'Te marcou'; topo.insertBefore(c, h); } }
    if (m.de.titulo){ const t = document.createElement('small'); t.className = 'tit'; t.textContent = m.de.titulo; f.append(t); }
    p.textContent = m.texto; f.append(p); li.append(fotoDe(m.de), f);
    if (meu || chefe){ f.classList.add('mexe'); f.tabIndex = 0; f.setAttribute('role', 'button'); const abre = () => { abertaEm = abertaEm === m.id ? 0 : m.id; pinta(); }; f.onclick = e => { if (!e.target.closest('.acoes') && !String(getSelection())) abre(); }; f.onkeydown = e => { if (e.target === f && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); abre(); } }; }
    if (abertaEm === m.id && (meu || chefe)){ const a = document.createElement('div'); a.className = 'acoes'; const bt = (txt, faz, c) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = txt; if (c) x.className = c; x.onclick = async () => { x.disabled = true; erro(); try { await faz(); abertaEm = 0; } catch (e){ erro(e.message === 'e dono' ? 'Não dá para silenciar um dono.' : falou(e)); } pinta(); }; a.append(x); };
      bt('Apagar', async () => { await rpc('chat_apaga', { p_id:m.id }); tira(m.id); }); if (chefe && !meu){ const c = calados.has(m.de.id); bt(c ? 'Deixar falar' : 'Silenciar por 1 dia', async () => { await rpc('adm_cala', { p_jogador:m.de.id, p_cala:!c }); if (c) calados.delete(m.de.id); else calados.add(m.de.id); }, 'cala'); } f.append(a); }
    return li;
  }
  function pinta(){ const v = $('chVazio'); lista.replaceChildren(...l.map(linha)); v.hidden = l.length > 0; v.textContent = veio ? 'Ninguém falou nada ainda. Mande a primeira mensagem!' : 'Carregando as mensagens…'; }
  function chega(m){
    if (!vale(m) || l.some(x => x.id === m.id)) return; const p = perto(), meu = conta && m.de.id === conta.id, fim = !l.length || m.id > l[l.length-1].id; l.push(m); if (!fim) l.sort((a,b) => a.id-b.id); l = l.slice(-LIM);
    if (aberto()){ if (fim && lista.children.length === l.length-1){ lista.append(linha(m)); $('chVazio').hidden = true; } else pinta(); if (p || meu) fundo(); else $('chBaixo').hidden = false; leu(); if (!meu) som.fx('clique'); } else novas();
  }
  function tira(id){ const n = l.length; l = l.filter(m => m.id !== id); if (l.length !== n){ if (aberto()) pinta(); novas(); } }
  async function busca(){
    if (buscando || !sessao || !conta) return; buscando = true; const de = conta.id;
    try { const r = await rpc('chat_le'); if (!conta || conta.id !== de) return; const antes = l.map(m => m.id).join(), p = !veio || perto(); l = (r.msgs || []).filter(vale); calados = new Set(r.calados || []); calado = Number(r.calado) || 0; modo = modoChatDe({ chatModo:r.modo, chatFechado:r.fechado }); podeServidor = typeof r.pode === 'boolean' ? r.pode : null; aplicaModoChat(); const mudou = !veio || l.map(m => m.id).join() !== antes; veio = true; if (aberto()){ if (mudou){ pinta(); if (p) fundo(); else $('chBaixo').hidden = false; } leu(); } else novas(); }
    catch (e){ if (aberto() && !veio){ $('chVazio').textContent = falou(e); $('chVazio').hidden = false; } } finally { buscando = false; }
  }
  const botao = () => $('chVai').disabled = !campo.value.trim() || campo.dataset.indo === '1' || !podeFalar();
  // com o teclado do celular aberto, a tela do chat encolhe para o campo e as últimas mensagens continuarem à vista
  const vv = window.visualViewport; function cabe(){ const t = $('chat'); if (!vv || !aberto()) return; const p = perto(), menor = innerHeight-vv.height > 80 && vv.scale < 1.05; t.style.height = menor ? vv.height+'px' : ''; t.style.top = menor ? vv.offsetTop+'px' : ''; t.style.bottom = menor ? 'auto' : ''; if (p) fundo(); }
  if (vv){ vv.addEventListener('resize', cabe); vv.addEventListener('scroll', cabe); }
  $('bChat').onclick = () => { if (!conta || !sessao) return dica('Entre na sua conta para usar o chat.'); volta = 'menu'; abertaEm = 0; erro(''); aplicaModoChat(); tela('chat'); pinta(); fundo(); leu(); busca(); clearInterval(rel); rel = setInterval(() => { if (!aberto()) return clearInterval(rel); if (!document.hidden) busca(); }, 20000); };
  $('chBaixo').onclick = fundo; rola.addEventListener('scroll', () => { if (perto()) $('chBaixo').hidden = true; }, { passive:true });
  campo.addEventListener('input', () => { erro(); botao(); }); $('chVai').addEventListener('pointerdown', e => e.preventDefault());   // mantém o teclado aberto depois de enviar
  $('chForm').addEventListener('submit', async e => { e.preventDefault(); const t = campo.value.trim(); if (!t || campo.dataset.indo === '1') return; campo.dataset.indo = '1'; campo.value = ''; botao(); erro();
    try { chega(await rpc('chat_manda', { p_texto:t })); fundo(); }
    catch (x){ if (!campo.value) campo.value = t; const bloq = ['chat_fechado','chat_adm','chat_influenciador'].includes(x.message); if (bloq){ modo = x.message === 'chat_fechado' ? 'fechado' : x.message === 'chat_adm' ? 'adm' : 'influenciador'; podeServidor = false; } if (x.message === 'calado' && !calado) await busca(); if (!bloq) erro(x.message === 'espere' ? 'Calma! Espere um pouquinho para mandar outra.' : x.message === 'calado' ? `Um dono do jogo silenciou você no chat${calado ? ` até ${new Date(calado).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' })}` : ''}.` : falou(x)); }
    campo.dataset.indo = ''; aplicaModoChat(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) busca(); });
  return { ouve(ev, p){ if (ev === 'fala') chega(p); else if (ev === 'apaga') tira(Number(p.id)); else if (ev === 'modo') busca(); },
    troca(id){ if (id === dono) return; dono = id; l = []; veio = false; calados.clear(); calado = 0; modo = 'todos'; podeServidor = null; campo.disabled = false; aplicaModoChat(); novas(); if (id) busca(); } };
})();

/* ============ Assistir um jogador ============ */
// O dono pede (adm_ve) e o jogo da pessoa passa a transmitir no canal "ver:<id>", 4 vezes por segundo: a pista que nasceu, as moedas que ela pegou e
// onde o Nico esteve a cada 45 ms. O aparelho do dono guarda meio segundo disso e redesenha a corrida igual. O pedido vale 25 s e é renovado enquanto ele assiste.
const V_MODOS = ['menu','conta','jogo','pausa','queda','fim'], V_CAUSAS = ['','moeda','trem','barreira','saiu'], V_TIPOS = ['moeda','trem','baixa','alta','rampa'], V_CAMPOS = ['t','s','x','y','vy','vel','rola','prancha','piso','inv'];
function transmite(novo){
  if (emite){ emite.ate = performance.now()+25000; if (novo) emite.novo = true; return; } if (!conta) return;
  const nome = 'ver:'+conta.id, eu = conta.id, r3 = v => Math.round(v*1000)/1000; let a = [], pg = [], modoAnt = -1, ult = -1e9, foi = -1e9, visto = 0, n = 0, corridaN = 0;
  const canal = mp.rede.entra(nome, () => {}), fala = p => mp.rede.fala(canal.t, 'broadcast', { type:'broadcast', event:'v', payload:p }, canal.ref);
  const some = () => { if (document.hidden && canal.ok) fala({ n:++n, fora:1 }); }; document.addEventListener('visibilitychange', some);
  const E = emite = { ate:performance.now()+25000, novo:true, limpou(){ E.novo = true; corridaN++; a = []; pg = []; },
    quadro(agora){
      if (performance.now() > E.ate || !conta || conta.id !== eu){ emite = null; document.removeEventListener('visibilitychange', some); if (mp.rede.canais.get(canal.t) === canal) mp.rede.larga(nome); return; }
      const m = vendo ? 0 : V_MODOS.indexOf(J.modo), corre = m > 0; if (!canal.ok){ a = []; pg = []; E.novo = true; return; }
      if (m !== modoAnt || agora-ult >= (m === 1 || m === 2 || m === 4 ? 45 : 400)){ modoAnt = m; ult = agora; a.push([Math.round(agora), m, ...V_CAMPOS.map(k => r3(J[k])), J.pista, J.noChao ? 1 : 0, J.moedas, Math.max(0, V_CAUSAS.indexOf(J.causa))]);
        if (corre) for (const e of itens) if (e.pega && !e.dito){ e.dito = true; pg.push([e.id, Math.round(agora)]); } }
      if (agora-foi < 240 || !a.length) return; foi = agora; const p = { n:++n, r:corridaN, a };
      if (corre){ p.it = itens.filter(e => E.novo || e.id > visto).map(e => [e.id, V_TIPOS.indexOf(e.t), e.l, r3(e.d), r3(e.len), e.k, r3(e.y || 0), e.alto ? 1 : 0, e.ap || 0, E.novo && e.pega && !pg.some(q => q[0] === e.id) ? 1 : 0]); if (itens.length) visto = Math.max(visto, itens[itens.length-1].id); if (pg.length) p.pg = pg; }
      if (E.novo) Object.assign(p, { novo:1, modo, pele:mp.minhaPele() }); if (document.hidden) p.fora = 1; E.novo = false; a = []; pg = []; fala(p); } };
}
function linhaEspia(j, de){
  const li = document.createElement('li'), fala = document.createElement('div'), info = document.createElement('div'), topo = document.createElement('div'), n = document.createElement('b'), s = document.createElement('small'), bt = document.createElement('button');
  fala.className = 'fala'; info.className = 'info'; topo.className = 'topo'; poeNome(n, j.nome, j); topo.append(n);
  const vivo = de === 'mp' || !!j.correndo; s.className = vivo ? 'tit on' : 'tit'; s.textContent = de === 'mp' ? 'Ainda correndo' : j.correndo ? 'Correndo agora' : 'Fora da corrida';
  bt.className = 'btn small laranja'; bt.type = 'button'; bt.textContent = 'Spectar'; bt.setAttribute('aria-label', `Spectar ${j.nome}`); bt.onclick = () => assiste.comeca(j, de);
  info.append(topo, s); fala.append(info, bt); li.append(fotoDe(j), fala); return li;
}
const assiste = (() => {
  const agora = () => performance.now(), LAG = 260, NOMES = { normal:'Modo Normal', no:'No Coin', yes:'Yes Coin' }; let gente = null, trinco = null;
  // Espiar: qualquer pessoa vê quem está jogando agora
  function pintaEspia(){
    const ul = $('espLista'), msg = $('espMsg');
    const l = [...gente].sort((a,b) => b.correndo-a.correndo || a.nome.localeCompare(b.nome)); msg.textContent = 'Ninguém mais está com o jogo aberto agora.'; msg.hidden = l.length > 0;
    ul.replaceChildren(...l.map(j => linhaEspia(j, 'espiar'))); }
  async function abreEspiar(){ const msg = $('espMsg'), ul = $('espLista'); tela('espiar'); ul.replaceChildren(); msg.hidden = false; msg.textContent = 'Procurando jogadores…'; try { gente = await rpc('mp_online') || []; pintaEspia(); } catch (e){ msg.hidden = false; msg.textContent = falou(e); } }
  /* ---- assistir ---- */
  const diz = t => { const e = $('veDiz'); if (e.textContent !== t) e.textContent = t; e.hidden = !t; };
  async function pede(novo){ const V = vendo; if (!V) return; if (novo){ if (agora()-V.pediu < 1500) return; V.pediu = agora(); } try { await rpc('adm_ve', { p_jogador:V.j.id, p_novo:novo }); V.erro = ''; } catch (e){ V.erro = falou(e); } }
  function comeca(j, de = 'adm'){
    if (vendo || !conta) return; irMenu(); corrida = null; tela(null); luzTela(true);
    const V = vendo = { j, de, n:0, r:null, buf:[], pg:[], mapa:new Map(), tp:0, taxa:1, estado:'', m:'', modo:'', visto:0, desde:agora(), pediu:-1e9, fora:false, erro:'', pisca:0 };
    $('ve').hidden = false; $('veConta').hidden = true; $('veFoto').replaceChildren(fotoDe(j)); poeNome($('veNome'), j.nome, j); $('veModo').textContent = 'Ligando…'; diz(`Ligando com o jogo de ${j.nome}…`);
    const nome = V.nome = 'ver:'+j.id; mp.rede.entra(nome, (ev, p) => { if (vendo === V && ev === 'v') chega(V, p); }); mp.rede.pronto(nome).then(() => vendo === V && pede(true), e => { V.erro = falou(e); });
    V.renova = setInterval(() => { if (!document.hidden) pede(false); }, 8000); V.olho = setInterval(() => { if (!conta) return irMenu(); estado(V); }, 300); }
  function solta(){ const V = vendo; if (!V) return; vendo = null; clearInterval(V.renova); clearInterval(V.olho); mp.rede.larga(V.nome); codVe = null; veste(); $('ve').hidden = true; J.causa = ''; J.inv = 0; J.moedas = 0; J.t = 0; luzTela(false); }
  function para(){ if (!vendo) return; const de = vendo.de; irMenu(); if (de === 'mp') mp.volta(); else if (de === 'espiar') abreEspiar(); else abreAdm(); }
  async function luzTela(v){ if (!v){ if (trinco) trinco.release().catch(() => {}); trinco = null; return; } if (navigator.wakeLock) try { trinco = await navigator.wakeLock.request('screen'); if (!vendo) luzTela(false); } catch {} }
  function estado(V){
    const q = V.j.nome, calado = agora()-(V.visto || V.desde);
    diz(V.fora ? `${q} saiu da tela do jogo.` : calado > 7000 ? V.erro || (V.visto ? `O sinal de ${q} parou. A pessoa pode ter fechado o jogo ou ficado sem internet.` : `Nada chegou do jogo de ${q}. A pessoa pode ter fechado o jogo ou estar com a versão antiga.`) : !V.visto || !V.m ? `Ligando com o jogo de ${q}…` : V.m === 'menu' ? `${q} não está correndo agora. Quando começar, aparece aqui.` : V.m === 'conta' ? 'A corrida vai começar…' : V.m === 'pausa' ? `${q} pausou a corrida.` : V.m === 'queda' || V.m === 'fim' ? { moeda:`${q} pegou uma moeda!`, trem:`O trem pegou ${q}!`, barreira:`${q} bateu na barreira!` }[J.causa] || 'A corrida acabou.' : '');
    $('veModo').textContent = V.fora || calado > 7000 ? 'Sem sinal' : NOMES[V.modo] ? `Ao vivo · ${NOMES[V.modo]}` : 'Ligando…'; }
  function chega(V, p){
    const n = Number(p.n) || 0, buraco = n !== V.n+1; V.n = n; V.visto = agora(); V.fora = !!p.fora; if (!Array.isArray(p.a)) return;
    if (p.novo){ const outra = V.r !== p.r || !V.buf.length; V.r = p.r; V.modo = Object.hasOwn(NOMES, p.modo) ? p.modo : 'no'; V.mapa.clear(); V.pg = [];
      if (outra){ V.buf = []; J.s = 0; } if (outra || V.estado === 'menu') V.estado = ''; limpa(); const pele = mp.limpaPele(p.pele); codVe = { [pele.r]:true, CABECAO:pele.c }; veste(); $('veMoedas').hidden = V.modo === 'no'; }
    else if (V.r === null || buraco || p.r !== V.r){ V.r = null; return pede(true); }   // perdi um pedaço: peço a pista inteira de novo
    for (const i of p.it || []) if (Array.isArray(i) && V_TIPOS[i[1]] && !V.mapa.has(i[0])){ const [id, t, l, d, len, k, y, alto, ap, pegou] = i, tr = V_TIPOS[t] === 'trem'; if (tr && !(Array.isArray(ap) && MODELOT[ap[0]])) continue; const e = poe(V_TIPOS[t], l, d, { len, k, y, alto:!!alto, ap, pega:!!pegou, dito:true }); if (tr) vestirTrem(e); V.mapa.set(id, e); }
    V.pg.push(...p.pg || []); const vazio = !V.buf.length; V.buf.push(...p.a.filter(q => Array.isArray(q) && V_MODOS[q[1]])); if (V.buf.length > 400) V.buf.splice(0, V.buf.length-400); if (!V.buf.length) return;
    const fim = V.buf[V.buf.length-1][0], folga = fim-V.tp; if (vazio || folga > 2200 || folga < 0){ V.tp = fim-(vazio && p.a.length > 1 ? Math.min(LAG, fim-p.a[0][0]) : LAG); V.taxa = 1; } else V.taxa = 1+clamp((folga-LAG)/2500, -.1, .12); }
  function largada(){ J.pegouT = -9; J.alt = J.piso; J.treme = 0; J.morto = 0; J.zona = zona(Math.round(J.s/BLOCO)); part.visible = false; brilhos.visible = false; corpo.rotation.x = 0; heroi.position.z = 0; ladoMenu(false); cam.corta = true; }
  // um quadro da corrida que estou assistindo. Devolve false quando a pessoa está no menu (aí o fundo é o do menu)
  function passo(dt){
    const V = vendo, B = V.buf; if (B.length){ V.tp = Math.min(V.tp+dt*1000*V.taxa, B[B.length-1][0]); while (B.length > 1 && B[1][0] <= V.tp) B.shift(); }
    const a = B[0], m = a ? V_MODOS[a[1]] : 'menu', ant = V.m; if (a) V.m = m;
    if (m === 'menu'){ if (V.estado !== 'menu'){ V.estado = 'menu'; Object.assign(J, { modo:'menu', largada:0, x:0, y:0, vy:0, pista:1, noChao:true, rola:0, prancha:0, piso:0, alt:0, t:0, s:0, treme:0, inv:0, causa:'' }); limpa(); G.prox = 30; part.visible = false; ladoMenu(true); cam.corta = true; $('veConta').hidden = true; } return false; }
    const b = B[1] || a, f = b === a ? 0 : clamp((V.tp-a[0])/(b[0]-a[0]), 0, 1), nova = V.estado !== 'corre', muda = nova || ant !== m;
    V_CAMPOS.forEach((k,i) => { const p = a[2+i], q = b[2+i]; J[k] = k === 'inv' || (k === 'rola' || k === 'prancha') && q > p ? p : lerp(p, q, f); });
    const i = 2+V_CAMPOS.length, pista = a[i]; if (!nova && pista !== J.pista) J.inclina = Math.sign(pista-J.pista); J.pista = pista; J.noChao = !!a[i+1]; J.moedas = a[i+2];
    if (nova){ V.estado = 'corre'; largada(); $('veConta').hidden = false; V.pisca = -1; }
    if (muda){ J.modo = m === 'pausa' ? 'conta' : m; J.largada = m === 'conta' && J.t === 0 ? performance.now() : 0; if (m === 'jogo'){ ladoMenu(false); if (ant === 'conta' && J.t < .3){ som.fx('vai'); estoura(J.x, .3, .5, '#e8d3ae'); } }
      if (m === 'queda' || m === 'fim'){ J.causa = V_CAUSAS[a[i+3]] || ''; if (m === 'queda' && !nova){ J.morto = 0; J.treme = J.causa === 'trem' ? .8 : .4; som.fx(J.causa === 'moeda' ? 'moeda' : 'trem'); estoura(J.x, J.y+1, -.3, J.causa === 'moeda' ? '#ffc62b' : '#fff3da'); } else if (nova) J.morto = 2; } }
    if (m === 'queda' || m === 'fim') J.morto += dt;
    while (V.pg.length && V.pg[0][1] <= V.tp){ const e = V.mapa.get(V.pg.shift()[0]); if (e && !e.pega){ e.pega = true; if (m === 'jogo' && V.modo !== 'no'){ J.pegouT = J.t; som.fx('pega', 0); brilha(px(e.l), e.y); } } }
    varre(14); if (V.mapa.size > 900) for (const [id, e] of V.mapa) if (!itens.includes(e)) V.mapa.delete(id);
    J.ceu = ceuModo === 'dia' ? 0 : J.t; if (Math.abs(J.t-V.pisca) > .06 || muda){ V.pisca = J.t; $('veTempo').textContent = fmt(J.t*1000); $('veMoedas').textContent = num(J.moedas); } return true; }
  $('veFecha').onclick = para; document.addEventListener('visibilitychange', () => { if (vendo && !document.hidden){ luzTela(true); pede(false); } });
  return { comeca, passo, para, solta, abreEspiar };
})();

// Reiniciar para todos: o dono aumenta `ajustes.reinicio`; quem está com o jogo aberto vê o número subir e recarrega a página, já na versão nova
const reinicio = (() => {
  let base = null, indo = false; const caixa = $('reinicio'), feito = () => Number(db.get('reinicio', 0)) || 0;
  async function vai(n){
    if (indo || !(n > feito())) return; indo = true;
    const b = caixa.querySelector('b'), t = caixa.querySelector('span'); t.textContent = 'O jogo vai reiniciar para atualizar'; caixa.hidden = false;
    if (!document.hidden) for (let i = 10; i > 0; i--){ b.textContent = i; await new Promise(r => setTimeout(r, 1000)); if (document.hidden) break; }
    // Não recarregar no meio da corrida: esperar o resultado ser salvo evita perder a run.
    const emCorrida = () => ['jogo','conta','pausa','queda'].includes(J.modo) || !!(partida && partida.vai && !partida.acabou);
    while (emCorrida()){
      t.textContent = 'Termine a corrida para não perder o resultado';
      await new Promise(r => setTimeout(r, 1500));
    }
    const c = corrida;
    try {
      if (c && c.pedido) await c.pedido;
      if (c && c.pedido && !c.id && conta) throw new Error('corrida não iniciada');
      if (c && c.salvando) await c.salvando;
      if (c && c.salvamentoFalhou) throw new Error('resultado não salvo');
    } catch {
      t.textContent = 'Não consegui salvar. Tente atualizar de novo.';
      indo = false; return;
    }
    db.set('reinicio', n);   // marca somente depois de todos os salvamentos
    caixa.classList.add('vai'); t.textContent = 'Atualizando o jogo…'; await new Promise(r => setTimeout(r, 1200)); location.reload();
  }
  async function olha(){ if (indo) return; try { const l = await pede('/rest/v1/rpc/novidades', { metodo:'POST', corpo:{} }), n = l && Number(l.reinicio) || 0; if (l && l.mensagem) mensagem.chega(l.mensagem); if (base === null){ base = n; if (n > feito()) db.set('reinicio', n); } else if (n > base) vai(n); } catch {} }
  olha(); setInterval(() => { if (!document.hidden) olha(); }, 60000); addEventListener('online', olha); document.addEventListener('visibilitychange', () => { if (!document.hidden) olha(); });
  return { vai };
})();
{ const m = $('aReMsg'); confirma($('aReinicia'), 'Toque de novo para atualizar', async () => { m.hidden = false; m.className = 'ok'; m.textContent = 'Atualizando…'; try { const n = await rpc('adm_reinicia'); m.textContent = n === 1 ? 'Pronto. 1 jogador online vai reiniciar.' : `Pronto. ${n} jogadores online vão reiniciar.`; } catch (e){ m.className = 'err'; m.textContent = falou(e); } }); }

/* ============ Multiplayer ============ */
// O celular de quem cria a sala é o servidor (host). Cada um corre no próprio aparelho, com a mesma pista sorteada; o host junta a posição de todos
// e devolve para todos TAXA vezes por segundo, direto de celular para celular (WebRTC). A corrida nunca passa pelo Supabase: ele só entrega o convite
// e o "aperto de mão" para um celular achar o outro. Cada aparelho calcula onde os outros estão agora, com a mesma física do jogo.
const mp = (() => {
  const TAXA = 300, VERSAO = 4, PISTA_VERSAO = 2, MAXJ = 4, LARGADA = PASSO_LARGADA*3, CORES = ['#ffd02e','#46dcf0','#ff8d6e','#8be04e'];
  const SITE = /\.vercel\.app$/.test(location.hostname) ? location.origin : 'https://nico-surfes.vercel.app';
  const ms = () => performance.now(), tenta = f => { try { return f(); } catch {} };
  let sala = null;   // { id, codigo, host, souHost, gente, modo, links|link, ok, desvio, rtt }

  /* ---- canal de recados (Supabase Realtime) ---- */
  const rede = { ws:null, eu:null, ref:0, tentou:0, canais:new Map(), tk:null,
    fala(topico, evento, corpo, jr){ if (rede.ws && rede.ws.readyState === 1) rede.ws.send(JSON.stringify({ topic:topico, event:evento, payload:corpo, ref:String(++rede.ref), join_ref:jr || null })); return String(rede.ref); },
    abre(){
      if (rede.ws || !rede.eu || !window.WebSocket) return; let ws; try { ws = rede.ws = new WebSocket(BANCO.replace('https', 'wss')+'/realtime/v1/websocket?apikey='+CHAVEPUB+'&vsn=1.0.0'); } catch { return; }
      ws.onopen = () => { rede.tentou = 0; rede.canais.forEach(junta); };
      ws.onmessage = e => { const m = tenta(() => JSON.parse(e.data)); if (!m || rede.ws !== ws) return; const c = rede.canais.get(m.topic); if (!c) return;
        if (m.event === 'phx_reply' && m.ref === c.ref){ c.ok = m.payload.status === 'ok'; if (!c.ok) setTimeout(() => junta(c), 2500); }
        else if (m.event === 'phx_error' || m.event === 'phx_close' || (m.event === 'system' && m.payload && m.payload.status === 'error')){ if (c.ok){ c.ok = false; setTimeout(() => junta(c), 1500); } }
        else if (m.event === 'broadcast' && m.payload) tenta(() => c.ouve(m.payload.event, m.payload.payload || {})); };
      ws.onclose = () => { if (rede.ws !== ws) return; rede.ws = null; rede.canais.forEach(c => c.ok = false); setTimeout(rede.abre, Math.min(15000, 700*2**rede.tentou++)); };
    },
    entra(nome, ouve){ const c = { t:'realtime:'+nome, ouve, ok:false, ref:null }; rede.canais.set(c.t, c); if (rede.ws) junta(c); else rede.abre(); return c; },
    larga(nome){ const c = rede.canais.get('realtime:'+nome); if (!c) return; rede.canais.delete(c.t); rede.fala(c.t, 'phx_leave', {}, c.ref); },
    async pronto(nome, limite = 9000){ const fim = ms()+limite; while (ms() < fim){ const c = rede.canais.get('realtime:'+nome); if (c && c.ok) return; await espera(60); } throw falha(0, 'rede'); },
    apaga(){ const w = rede.ws; rede.ws = null; rede.canais.clear(); if (w) tenta(() => w.close()); }
  };
  async function junta(c){ if (!rede.ws || rede.ws.readyState !== 1 || c.ok || rede.canais.get(c.t) !== c) return; try { rede.tk = await token(); } catch { return; }
    c.ref = rede.fala(c.t, 'phx_join', { config:{ broadcast:{ ack:false, self:false }, presence:{ key:'', enabled:false }, postgres_changes:[], private:true }, access_token:rede.tk }, String(rede.ref+1)); }
  setInterval(() => rede.fala('phoenix', 'heartbeat', {}), 25000);
  setInterval(async () => { if (!rede.ws) return; try { const t = await token(); if (t !== rede.tk){ rede.tk = t; rede.canais.forEach(c => c.ok && rede.fala(c.t, 'access_token', { access_token:t }, c.ref)); } } catch {} }, 60000);
  const sinal = (para, dados) => rpc('mp_sinal', { p_para:para, p_dados:dados });

  /* ---- ligação direta com um celular (WebRTC) ---- */
  function novaLigacao(id, n, recebe, abriu, caiu){
    const L = { id, n, pc:null, r:null, u:null, aberto:false, visto:ms(), guardados:[], resposta:null, mandou:false,
      manda(o){ if (L.r && L.r.readyState === 'open') tenta(() => L.r.send(JSON.stringify(o))); },
      bin(b){ if (L.u && L.u.readyState === 'open' && L.u.bufferedAmount < 6000) tenta(() => L.u.send(b)); },   // fila cheia: pula, a próxima posição já vem mais nova
      chega(d){ L.visto = ms(); if (typeof d === 'string'){ const o = tenta(() => JSON.parse(d)); if (o) recebe(L, o); } else recebe(L, null, new DataView(d.buffer || d, d.byteOffset || 0, d.byteLength)); },
      solta(){
        const p = L.pc; if (L.cancela) L.cancela(); L.pc = L.r = L.u = null; L.cancela = null;
        L.aberto = false; L.resposta = null; L.mandou = false; L.guardados = []; L.enviados = [];
        if (p) tenta(() => p.close());
      },
      cria(){
        // Candidatos que chegaram antes da oferta precisam sobreviver; os de uma conexão antiga não.
        const guardados = L.pc ? [] : (L.guardados || []); L.solta(); L.guardados = guardados;
        let fila = null, t = 0; L.enviados = []; const cancela = () => { clearTimeout(t); fila = null; }; L.cancela = cancela;
        const p = L.pc = new RTCPeerConnection({ iceServers:[{ urls:['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }, { urls:['turn:openrelay.metered.ca:80', 'turns:openrelay.metered.ca:443', ], username:'openrelay.metered.ca', credential:'openrelay.metered.ca' }] }); L.mandou = false;
        p.onicecandidate = e => { if (!e.candidate || L.pc !== p) return; (fila = fila || []).push(e.candidate.toJSON()); clearTimeout(t); t = setTimeout(() => { const c = fila; fila = null; if (L.pc !== p || !c || !c.length) return; L.enviados = [...(L.enviados || []), ...c].slice(-60); sinal(id, { t:'cand', n:L.n, c }).catch(() => {}); }, 250); };
        p.onconnectionstatechange = () => { if (L.pc === p && p.connectionState === 'failed'){ L.aberto = false; caiu(L); } };
        p.ondatachannel = e => liga(e.channel); return p;
      },
      reenviaCaminhos(){ if (L.pc && L.enviados && L.enviados.length) sinal(id, { t:'cand', n:L.n, c:L.enviados }).catch(() => {}); },
      liga:c => liga(c)
    };
    function liga(c){
      c.binaryType = 'arraybuffer'; L[c.label === 'u' ? 'u' : 'r'] = c; c.onmessage = e => L.chega(e.data);
      c.onopen = () => { if (L.r && L.u && L.r.readyState === 'open' && L.u.readyState === 'open' && !L.aberto){ L.aberto = true; abriu(L); } };
      c.onclose = () => { if (L[c.label] === c && L.pc){ L.aberto = false; caiu(L); } };
    }
    return L;
  }
  // espera juntar os caminhos possíveis, para o convite de ligação ir num recado só
  const caminhos = p => new Promise(ok => { if (p.iceGatheringState === 'complete') return ok(); const t = setTimeout(ok, 1100); p.addEventListener('icegatheringstatechange', () => { if (p.iceGatheringState === 'complete'){ clearTimeout(t); ok(); } }); });
  async function poeCaminhos(L, c){ if (!L) return; c = c || []; if (!L.pc || !L.pc.remoteDescription){ L.guardados = [...(L.guardados || []), ...c]; return; } for (const x of c) await L.pc.addIceCandidate(x).catch(() => {}); }

  /* ---- recados que chegam para mim ---- */
  function ouveMeu(ev, p){
    if (ev === 'x1_desbloqueado'){
      if (!conta || !p || p.ok !== true || p.jogador !== conta.id || !p.ganhou) return;
      aviso('Você ganhou o verificado roxo!');
      atualizaConta().catch(() => {});
      return;
    }
    if (ev === 'titulo_desbloqueado'){
      const id = Number(p && p.titulo_id), partida = Number(p && p.partida);
      if (!conta || !p || p.ok !== true || p.jogador !== conta.id || p.titulo !== 'THE KILL OWNER' || !Number.isInteger(id) || id < 1 || typeof p.sala !== 'string' || !Number.isInteger(partida) || partida < 1) return;
      const chave = `${p.sala}:${partida}`;
      if (db.get('killOwnerAviso', '') === chave) return;
      db.set('killOwnerAviso', chave);
      poeTitulo(id, p.titulo);
      aviso('Novo Titulo Desbloqueado');
      atualizaConta().catch(() => {});
      return;
    }
    if (ev === 'mensagem') return mensagem.chega(p);
    if (ev === 'musica') return musicaGeral.chega(p);
    if (ev === 'assiste') return transmite(!!p.novo);
    if (ev === 'reinicia') return reinicio.vai(Number(p.n) || 0);
    if (ev === 'nao_perturbe'){
      if (!p || typeof p.ativo !== 'boolean') return;
      naoPerturbe = p.ativo; if (conta) conta.nao_perturbe = naoPerturbe;
      if (naoPerturbe) limpaConvites();
      pintaConfig(); return;
    }
    if (ev === 'convite') return recebeConvite(p);
    if (ev === 'recusou'){ if (sala) recado(`${p.de.nome} não quis jogar agora.`); marcaConvidado(p.de.id, 'recusou'); return; }
    if (ev !== 'sinal' || !sala || p.sala !== sala.id) return; const d = p.dados || {};
    if (sala.souHost) sinalHost(p.de, d); else if (p.de.id === sala.host.id) sinalGuest(d);
  }

  /* ---- lado do host: é o servidor ---- */
  const limpaPele = p => ({ r:p && typeof p.r === 'string' && Object.hasOwn(CODIGOS, p.r) && CODIGOS[p.r].roupa ? p.r : null, c:!!(p && p.c) });
  const minhaPele = () => ({ r:Object.keys(CODIGOS).find(k => CODIGOS[k].roupa && tem(k)) || null, c:tem('CABECAO') });
  const cartao = () => ({ id:conta.id, nome:conta.nome, avatar:conta.avatar, foto:conta.foto, verificado:conta.verificado, verificado_azul:conta.verificado_azul, desenvolvedor:conta.desenvolvedor, influenciador:conta.influenciador, x1:conta.x1, titulo:conta.titulo });
  async function sinalHost(de, d){
    if (!sala) return;
    let L = sala.links.get(de.id);
    if (d.t === 'ola'){
      if (d.v !== VERSAO){ recado(`${de.nome} está com uma versão diferente. Peça para atualizar o jogo.`); return sinal(de.id, { t:'cheia', n:d.n, motivo:'versao' }).catch(() => {}); }
      if (L && L.n === d.n){ if (L.oferta && !L.aberto){ L.reenviaCaminhos(); sinal(de.id, L.oferta).catch(() => {}); } return; }
      if (!sala.gente.some(g => g.id === de.id) && sala.gente.length+[...sala.links.values()].filter(l => !l.aberto && ms()-l.visto < 15000).length >= MAXJ) return sinal(de.id, { t:'cheia', n:d.n }).catch(() => {});
      if (L) L.solta(); L = novaLigacao(de.id, d.n, daGente, entrou, () => {}); L.quem = de; L.pele = limpaPele(d.pele); sala.links.set(de.id, L);
      const p = L.cria(); L.liga(p.createDataChannel('r')); L.liga(p.createDataChannel('u', { ordered:false, maxRetransmits:0 }));
      try { await p.setLocalDescription(await p.createOffer()); await caminhos(p); if (L.pc !== p) return; L.oferta = { t:'oferta', v:VERSAO, n:d.n, sdp:p.localDescription.sdp }; L.mandou = true; await sinal(de.id, L.oferta); } catch {}
    } else if (!L || L.n !== d.n) return;
    else if (d.t === 'resposta' && L.pc && !L.pc.remoteDescription) (async () => { try { await L.pc.setRemoteDescription({ type:'answer', sdp:d.sdp }); const g = L.guardados || []; L.guardados = []; await poeCaminhos(L, g); } catch {} })();
    else if (d.t === 'cand') poeCaminhos(L, d.c || []);
  }
  function entrou(L){   // celular ligado: ganha uma vaga
    if (!sala || !sala.souHost) return; let g = sala.gente.find(x => x.id === L.id);
    if (!g){ const usados = sala.gente.map(x => x.vaga), vaga = [1,2,3].find(v => !usados.includes(v)); if (!vaga){ L.manda({ t:'cheia' }); return; } g = { ...L.quem, vaga }; sala.gente.push(g); som.fx('marca'); recado(`${g.nome} entrou na sala.`); marcaConvidado(g.id, 'entrou'); }
    g.pele = L.pele; contaSala();
  }
  function contaSala(){ if (!sala || !sala.souHost) return; const m = { t:'sala', gente:sala.gente, modo:sala.modo, corre:!!(partida && !partida.acabou) }; sala.links.forEach(L => L.aberto && L.manda(m)); pintaSala(); }
  function daGente(L, o, b){   // tudo o que os convidados mandam para o servidor
    if (!sala || !sala.souHost) return; const g = sala.gente.find(x => x.id === L.id);
    if (b){ const tipo = b.getUint8(0);
      if (tipo === 3){ const r = new DataView(new ArrayBuffer(17)); r.setUint8(0, 4); r.setFloat64(1, b.getFloat64(1)); r.setFloat64(9, ms()); L.bin(new Uint8Array(r.buffer)); }
      else if ((tipo === 1 || tipo === 5) && g && partida && b.byteLength === 1+TAM){ const tm=b.getInt32(1), sp=b.getFloat32(5), mt=(partida.posesMeta=partida.posesMeta||{})[g.vaga]; if (!mt || !(sp < mt.s-1 || sp-mt.s > (partida.cfg.velMax*3+4)*Math.max(0, tm-mt.tm)/1000+.25)){ partida.posesMeta[g.vaga]={tm, s:sp}; partida.poses[g.vaga] = new Uint8Array(b.buffer.slice(b.byteOffset+1, b.byteOffset+1+TAM)); recebePose(g.vaga, b, 1); if (tipo === 5 && sala.links.size > 1) espalha(); } }   // o servidor sabe onde cada um está e se andou: teleporte é descartado aqui   // 5: acabou de trocar de trilho, pular ou rolar; repassa na hora
      return; }
    if (o.t === 'oi') contaSala();
    else if (o.t === 'sai') tira(L.id, 'saiu da sala.');
    else if (o.t === 'fim' && g && partida && o.n === partida.n) anota(g.vaga, o);
  }
  function tira(id, txt, avisar = false){ const g = sala.gente.find(x => x.id === id), L = sala.links.get(id); if (avisar && L && L.aberto) L.manda({ t:'fora' }); sala.links.delete(id); if (L) setTimeout(() => L.solta(), 300); rpc('mp_tira', { p_jogador:id }).catch(() => {});
    if (!g) return; sala.gente = sala.gente.filter(x => x !== g); recado(`${g.nome} ${txt}`); if (partida && !partida.acabou && partida.gente.some(x => x.vaga === g.vaga)){ const r = partida.outros[g.vaga]; anota(g.vaga, { ms:r ? r.tm : 0, moedas:r ? r.moedas : 0, saiu:true }); } contaSala(); }
  // placar oficial: fica no host, que avisa todo mundo
  function anota(vaga, o){ const p = partida; if (!p || (p.res[vaga] && p.res[vaga].fora)) return; p.res[vaga] = { ms:Math.max(0, Math.floor(Number(o.ms) || 0)), moedas:Math.max(0, Math.floor(Number(o.moedas) || 0)), fora:true, saiu:!!o.saiu };
    const acabou = p.gente.every(g => p.res[g.vaga] && p.res[g.vaga].fora), m = { t:'placar', n:p.n, res:p.res, acabou }; sala.links.forEach(L => L.aberto && L.manda(m)); recebePlacar(m); if (acabou) contaSala(); }

  /* ---- lado de quem foi convidado ---- */
  function sinalGuest(d){
    const L = sala && sala.link; if (!L || d.n !== L.n) return;
    if (d.t === 'cheia') return perdeu(d.motivo === 'versao' ? 'A sala usa uma versão diferente. Atualize o jogo e tente de novo.' : 'A sala está cheia.');
    if (d.t === 'cand') return poeCaminhos(L, d.c || []);
    if (d.t !== 'oferta') return;
    if (d.v !== VERSAO || !d.sdp) return perdeu('A sala usa uma versão diferente. Atualize o jogo e tente de novo.');
    if (L.pc && (L.pc.signalingState === 'closed' || L.pc.connectionState === 'failed')) L.solta();
    if (L.pc && L.resposta) return sinal(sala.host.id, { t:'resposta', n:L.n, sdp:L.resposta }).catch(() => {});
    if (L.pc) return;   // outra oferta/resposta já está sendo negociada; o host pode reenviar
    (async () => {
      const p = L.cria();
      try {
        await p.setRemoteDescription({ type:'offer', sdp:d.sdp });
        const g = L.guardados || []; L.guardados = []; await poeCaminhos(L, g);
        await p.setLocalDescription(await p.createAnswer()); await caminhos(p);
        if (L.pc !== p) return;
        L.resposta = p.localDescription.sdp; L.mandou = true;
        await sinal(sala.host.id, { t:'resposta', n:L.n, sdp:L.resposta });
      } catch {
        if (sala && sala.link === L) setTimeout(() => { if (sala && sala.link === L && !L.aberto) ligaNoHost(); }, 150);
      }
    })();
  }
  // liga direto no celular do host. Se cair, tenta de novo sozinho; sem caminho direto, avisa o que fazer (não existe servidor no meio)
  async function ligaNoHost(){
    const s = sala; if (!s || s.souHost || s.ligando) return;
    const tentativa = (s.tentativa || 0) + 1; s.tentativa = tentativa; s.ligando = true;
    const valida = () => sala === s && s.tentativa === tentativa, fim = ms()+45000;
    while (valida() && window.RTCPeerConnection){
      if (s.link) s.link.solta();
      const L = s.link = novaLigacao(s.host.id, Math.random().toString(36).slice(2), doHost,
        l => { if (!valida()) return; s.visto = ms(); s.ligando = false; l.manda({ t:'oi' }); },
        () => { if (valida() && s.link === L){ s.ligando = false; ligaNoHost(); } });
      const ola = () => { if (valida() && s.link === L) sinal(s.host.id, { t:'ola', v:VERSAO, n:L.n, pele:minhaPele() }).catch(() => {}); };
      const reenviar = () => { if (!valida() || s.link !== L || L.aberto) return; L.reenviaCaminhos(); if (L.resposta) sinal(s.host.id, { t:'resposta', n:L.n, sdp:L.resposta }).catch(() => {}); else ola(); };
      ola();
      for (let i=1; i<12; i++){ await espera(1000); if (!valida() || L.aberto) return; if (i === 3 || i === 6 || i === 9) reenviar(); }
      if (!valida() || ms() > fim) break;
    }
    if (valida()) perdeu(`Não deu para ligar direto no celular de ${s.host.nome}. Entrem no mesmo Wi-Fi, ou um liga o roteador do celular para o outro, e tentem de novo.`);
  }
  function doHost(L, o, b){
    if (!sala || sala.link !== L) return; sala.visto = ms();
    if (b){ const tipo = b.getUint8(0);
      if (tipo === 4){ const eu = ms(), rtt = eu-b.getFloat64(1); sala.pings.push([rtt, b.getFloat64(9)+rtt/2-eu]); if (sala.pings.length > 24) sala.pings.shift(); const m = sala.pings.reduce((a,q) => q[0] < a[0] ? q : a); sala.desvio = m[1]; sala.rtt = rtt; }
      else if (tipo === 2 && partida){ const n = b.getUint8(1); if (b.byteLength !== 2+n*(1+TAM)) return; partida.pacotes++; for (let i=0,q=2;i<n;i++,q+=1+TAM) recebePose(b.getUint8(q), b, q+1); }
      return; }
    if (o.t === 'sala'){ sala.gente = o.gente || []; sala.modo = o.modo === 'yes' ? 'yes' : 'no'; sala.corre = !!o.corre; if (!sala.ok){ sala.ok = true; som.fx('marca'); } pintaSala(); }
    else if (o.t === 'comeca'){ if (o.pista !== PISTA_VERSAO) return perdeu('A sala usa uma versão diferente da pista. Atualize o jogo e tente de novo.'); larga(o); }
    else if (o.t === 'placar') recebePlacar(o);
    else if (o.t === 'cheia') perdeu('A sala está cheia.');
    else if (o.t === 'fora') perdeu('O host tirou você da sala.');
    else if (o.t === 'fechou') perdeu('O host fechou a sala.');
  }
  // a sala acabou para mim. Se eu ainda estiver correndo, termino a corrida e o resultado aparece no fim
  function perdeu(txt){ if (!sala) return; const L = sala.link; if (L) setTimeout(() => L.solta(), 200); if (!sala.souHost) rpc('mp_sai').catch(() => {}); const correndo = partida && J.modo !== 'menu'; volteModo(); sala = null; acorda(false); motor(false);
    if (correndo){ partida.solta = txt; if (!partida.acabou){ partida.gente.forEach(g => { if (g.vaga !== partida.eu && !(partida.res[g.vaga] && partida.res[g.vaga].fora)){ const r = partida.outros[g.vaga]; partida.res[g.vaga] = { ms:r ? Math.max(0, r.tm) : 0, moedas:r ? r.moedas : 0, fora:true, saiu:true }; } }); } if (J.modo === 'fim') pintaFimMp(); else aviso('A sala fechou'); }
    else { encerra(); abreMp(txt, true); } }

  /* ---- entrar, criar e sair ---- */
  const FALAS = { 'sala nao existe':'Essa sala não existe ou já fechou.', 'sala cheia':'A sala está cheia.', 'sala e sua':'Essa sala é a sua.', 'convite venceu':'Esse convite já venceu. Peça outro.', 'fora da sala':'A sala fechou.', 'muitos convites':'Muitos convites seguidos. Espere um minuto.', 'nao_perturbe':'Essa pessoa está com Não perturbe ativado.' };
  const explica = e => FALAS[e && e.message] || falou(e);
  let ocupado = false;
  async function comSala(faz){   // cria ou entra; um pedido por vez
    if (ocupado) return; if (!conta || !sessao){ dica('Entre na sua conta para jogar com amigos.'); return; } ocupado = true; trava(true); errou();
    try { if (sala) await sai(true); await rede.pronto('jogador:'+conta.id); const q = await faz(); if (!q) throw falha(0, 'rede'); if (J.modo !== 'menu') irMenu();
      sala = { ...q, souHost:q.host.id === conta.id, gente:[], modo:listaDe(modo), modoAntes:modo, links:new Map(), link:null, ok:false, desvio:0, rtt:0, pings:[], visto:ms(), n:0, chamados:{} }; rec = '';
      if (sala.souHost){ sala.ok = true; sala.gente = [{ ...cartao(), vaga:0, pele:minhaPele() }]; } motor(true); acorda(true); tela('sala'); pintaSala(); if (!sala.souHost) ligaNoHost(); bate(); }
    catch (e){ if ($('mp').hidden && J.modo === 'menu') abreMp(); errou(explica(e)); } finally { ocupado = false; trava(false); }
  }
  const cria = () => comSala(() => rpc('mp_cria')), entra = cod => comSala(() => rpc('mp_entra', { p_codigo:cod }));
  async function sai(quieto){ if (!sala) return; const s = sala; if (s.souHost) s.links.forEach(L => { L.manda({ t:'fechou' }); setTimeout(() => L.solta(), 400); }); else if (s.link){ s.link.manda({ t:'sai' }); setTimeout(() => s.link.solta(), 400); }
    volteModo(); motor(false); acorda(false); sala = null; encerra(); if (!quieto) irMenu(); await rpc('mp_sai').catch(() => {}); }
  function volteModo(){ if (sala && modo !== sala.modoAntes){ modo = sala.modoAntes; vista = listaDe(modo); recorde = meuRecorde(); pintaModos(); } }
  addEventListener('pagehide', () => { if (!sala) return; if (sala.souHost) sala.links.forEach(L => L.manda({ t:'fechou' })); else if (sala.link) sala.link.manda({ t:'sai' }); });
  // enquanto a sala existe a tela não apaga sozinha: se o celular do host dormir, o servidor para
  let trinco = null; async function acorda(v){ if (!v){ if (trinco) tenta(() => trinco.release()); trinco = null; return; } if (navigator.wakeLock && !trinco) try { trinco = await navigator.wakeLock.request('screen'); trinco.onrelease = () => trinco = null; if (!sala) acorda(false); } catch {} }

  /* ---- posição de um corredor em poucos bytes ---- */
  const JUNTAS = [[heroi,'x'],[heroi,'y'],[heroi,'z'],[corpo,'x'],[corpo,'y'],[corpo,'z'],[tronco,'x'],[tronco,'y'],[cabeca,'x'],[cabeca,'y'],[cabeca,'z'], ...bracos.flatMap(b => [[b,'x'],[b,'z'],[b.b,'x']]), ...pernas.flatMap(p => [[p,'x'],[p,'z'],[p.b,'x'],[p.p,'x'],[p.p,'z']]), [skate,'z']];
  const NJ = JUNTAS.length, NP = 7, BASE = 11+NJ+NP*2+3, TAM = BASE+10, VOLTA = Math.PI*2, FORA = 1, CHAO = 2, ROLOU = 4, PRAN = 8, VISTO = 16;
  function minhaPose(b, o){ const morto = J.modo === 'queda' || J.modo === 'fim'; b.setInt32(o, morto ? Math.floor(J.t*1000) : Math.round(ms()-partida.t0)); b.setFloat32(o+4, J.s); b.setUint16(o+8, Math.min(65535, J.moedas)); b.setUint8(o+10, (morto && FORA)|(J.noChao && CHAO)|(J.rola > 0 && ROLOU)|(skate.visible && PRAN)|(corpo.visible && VISTO));
    let q = o+11; for (const [p,e] of JUNTAS){ let a = p.rotation[e] % VOLTA; if (a < 0) a += VOLTA; b.setUint8(q++, Math.round(a/VOLTA*256) & 255); }
    for (const v of [heroi.position.x, heroi.position.y, heroi.position.z, corpo.position.y, corpo.position.z, skate.position.y, skate.scale.x]){ b.setInt16(q, clamp(Math.round(v*1000), -32768, 32767)); q += 2; }
    for (const e of ['x','y','z']) b.setUint8(q++, clamp(Math.round(corpo.scale[e]*100), 0, 255));
    // o que os outros precisam para calcular o próximo movimento: idade desta posição, trilho de destino, velocidade de subida, piso, x e y
    b.setUint8(q, clamp(Math.round(ms()-(partida.quadro || ms())), 0, 255)); b.setUint8(q+1, J.pista); [J.vy*100, J.piso*1000, J.x*1000, J.y*1000].forEach((v,i) => b.setInt16(q+2+i*2, clamp(Math.round(v), -32768, 32767))); }
  function recebePose(vaga, b, o){
    const r = partida && partida.outros[vaga]; if (!r) return; const tm = b.getInt32(o), f = b.getUint8(o+10), u = r.fila[r.fila.length-1]; r.moedas = b.getUint16(o+8); r.fora = !!(f & FORA); if (u && tm < u.tm && !(r.fora && !(u.f & FORA))) return;
    const p = { tm:r.fora && u ? Math.max(tm, u.tm+1) : tm, s:b.getFloat32(o+4), f, a:new Uint8Array(NJ), p:new Float32Array(NP+3) }; let q = o+11; for (let i=0;i<NJ;i++) p.a[i] = b.getUint8(q++); for (let i=0;i<NP;i++, q+=2) p.p[i] = b.getInt16(q)/1000; for (let i=0;i<3;i++) p.p[NP+i] = b.getUint8(q++)/100;
    p.em = p.tm-b.getUint8(q); p.pista = Math.min(2, b.getUint8(q+1)); p.vy = b.getInt16(q+2)/100; p.piso = b.getInt16(q+4)/1000; p.x = b.getInt16(q+6)/1000; p.y = b.getInt16(q+8)/1000;
    r.fila.push(p); if (r.fila.length > 64) r.fila.shift(); r.tm = tm; r.chegou++; }
  // onde ele está agora: continua o movimento a partir da última posição que chegou, com as mesmas contas de `simula`
  function preve(u, agora){
    if (u.f & FORA) return { x:u.p[0], y:u.p[1], s:u.s }; const d = clamp(agora-u.em, 0, 900)/1000, alvo = px(u.pista); let x = u.x, y = u.y, vy = u.vy, ar = !(u.f & CHAO);
    for (let t=d; t>0 && (x !== alvo || ar); t-=1/120){ const h = Math.min(t, 1/120), dx = alvo-x, m = clamp(Math.abs(dx)*TROCA.k, TROCA.min, TROCA.max)*h; x += clamp(dx, -m, m); if (ar){ vy -= ALT.G*h; y += vy*h; if (y <= u.piso && vy <= 0){ y = u.piso; ar = false; } } }
    const t = Math.max(0, u.em/1000+d/2); return { x:x+u.p[0]-u.x, y, s:u.s+velEm(t)*Math.min(1, .5+t*.9)*d }; }

  /* ---- os outros corredores na tela ---- */
  const cofre = [];   // bonecos prontos, um por vaga
  function boneco(i){
    if (cofre[i]) return cofre[i]; const a = [], b = []; heroi.traverse(o => a.push(o)); const h = heroi.clone(true); h.traverse(o => b.push(o)); const M = new Map(a.map((o,k) => [o, b[k]])), D = o => M.get(o);
    const u = novaRoupa(), mat = fazHeroi(u), g = new T.Group(), Jf = { modo:'jogo', rola:0, vel:0, vy:0, noChao:true, fase:i*2, inclina:0 }; D(capa).removeFromParent(); g.add(h); g.visible = false; scene.add(g);
    const cp = fazCapa({ J:Jf, tronco:D(tronco), heroi:h, corpo:D(corpo) }), malhas = []; g.traverse(o => { if (o.isMesh){ if (o.material === HEROI) o.material = mat; o.frustumCulled = false; if (o.castShadow) malhas.push(o); } });
    const chao = new T.Mesh(mancha.geometry, mancha.material); chao.frustumCulled = false; g.add(chao);
    const c = document.createElement('canvas'); c.width = 512; c.height = 112; const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; const placa = new T.Mesh(new T.PlaneGeometry(2.3,.503), curvar(new T.MeshBasicMaterial({ map:tx, transparent:true, depthWrite:false, fog:false }))); placa.frustumCulled = false; placa.renderOrder = 6; g.add(placa);
    D(zonzo).visible = false; return cofre[i] = { g, h, u, Jf, capa:cp, corpo:D(corpo), cabeca:D(cabeca), skate:D(skate), mochila:D(mochila), costas:D(costas), malhas, chao, placa, tx, x2:c.getContext('2d'), J2:JUNTAS.map(([o,e]) => [D(o).rotation, e]) }; }
  function vesteOutro(B, g){ const p = limpaPele(g.pele), c = p.r && CODIGOS[p.r]; B.u.uTroca.value = c ? 1 : 0; if (c) ['uBlusa','uTenis','uCalca'].forEach((k,i) => B.u[k].value.set(c.roupa[i])); B.gira = !!(c && c.gira); B.capa.visible = !!(c && c.capa); B.mochila.visible = !B.capa.visible && !(c && c.traje); vesteTraje(B.h, c && c.traje); B.cabeca.scale.setScalar(p.c ? 1.55 : 1); B.alto = (p.c ? 2.95 : 2.42)+(c && c.traje ? .33 : 0);
    const x = B.x2; x.clearRect(0,0,512,112); x.font = '400 62px Anton, Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; const n = String(g.nome).toUpperCase(); x.lineWidth = 18; x.strokeStyle = '#151a33'; x.strokeText(n,256,58,480); x.fillStyle = CORES[g.vaga] || '#fff'; x.fillText(n,256,58,480); B.tx.needsUpdate = true; }
  function desenha(dt, seg){
    const p = partida; if (!p || !p.vai) return; if (vendo){ for (const k in p.outros) p.outros[k].B.g.visible = false; return; } const agora = ms()-p.t0, conta = J.modo === 'conta', vivo = conta || J.modo === 'jogo'; p.abre = conta ? 1 : Math.max(0, p.abre-dt*1.4); let ordem = 0, i = 0;
    for (const g of p.gente){ if (g.vaga === p.eu) continue; const r = p.outros[g.vaga], B = r.B, F = r.fila, u = F[F.length-1], k = i++;
      if (!u){ B.g.visible = conta; B.g.position.set([-PISTA, PISTA, 0][k], 0, k === 2 ? -2.4 : 0); B.placa.position.set(0, B.alto, 0); continue; }
      // braços e pernas: a última pose que chegou, levada para a frente pelo pouco tempo que ela gastou no caminho
      let a = F[0]; for (let q=F.length-2;q>0;q--) if (F[q].tm <= u.tm-22){ a = F[q]; break; } const f = !r.fora && u.tm > a.tm && u.tm-a.tm < 120 ? clamp(agora-u.em, 0, 50)/(u.tm-a.tm) : 0, mole = 1-Math.exp(-dt*45);
      B.J2.forEach(([rot,e],q) => { let d = u.a[q]-a.a[q]; if (d > 128) d -= 256; else if (d < -128) d += 256; const alvo = (u.a[q]+(Math.abs(d) > 60 ? 0 : clamp(d*f, -18, 18)))/256*VOLTA; let v = alvo-rot[e]; v -= Math.round(v/VOLTA)*VOLTA; rot[e] = Math.abs(v) > 1.2 ? alvo : rot[e]+v*mole; });
      // posição: a de agora. Quando chega um movimento novo, a diferença some em poucos quadros, sem pulo na tela
      const P = q => u.p[q], n = preve(u, agora); if (r.u && r.u !== u){ const v = preve(r.u, agora); r.ex = clamp(r.ex+v.x-n.x, -5.4, 5.4); r.ey = clamp(r.ey+v.y-n.y, -6, 6); } r.u = u; r.ex *= Math.exp(-dt*75); r.ey *= Math.exp(-dt*36);
      const x = n.x+r.ex, y = Math.max(0, n.y+r.ey), vx = r.x === undefined ? 0 : (x-r.x)/Math.max(dt,.004), vy = r.y === undefined ? 0 : (y-r.y)/Math.max(dt,.004); r.x = x; r.y = y;
      const lado = p.abre*p.abre*[-PISTA, PISTA, 0][k]; B.h.position.set(r.x, r.y, P(2)); B.corpo.position.set(0, P(3), P(4)); B.skate.position.y = P(5); B.skate.scale.setScalar(Math.max(.001, P(6))); B.corpo.scale.set(P(7)||1, P(8)||1, P(9)||1);
      B.skate.visible = !!(u.f & PRAN); B.costas.visible = !B.skate.visible; B.corpo.visible = !!(u.f & VISTO);
      // todos largam juntos: calcula onde ele está agora, sem o atraso da internet
      const morreu = r.fora, alvo = conta ? 0 : J.s-n.s; r.z = r.z === undefined || Math.abs(alvo-r.z) > 9 ? alvo : lerp(r.z, alvo, 1-Math.exp(-dt*(morreu ? 60 : 9)));
      // no mesmo trilho, ele aparece um pouco à frente para os bonecos não se misturarem
      const junto = vivo && !morreu && Math.abs(r.x+lado-J.x) < 1.1 ? 1.75+1.5*ordem++ : 0; r.f = lerp(r.f || 0, junto, 1-Math.exp(-dt*9));
      B.g.position.set(lado, 0, r.z-r.f); B.g.visible = B.g.position.z < 9 && B.g.position.z > -150; B.placa.position.set(r.x, r.y+B.alto, .1); B.placa.visible = !morreu;
      const som3 = nivel === 0; if (B.som !== som3){ B.som = som3; B.malhas.forEach(m => m.castShadow = som3); } B.chao.visible = !som3; B.chao.position.set(r.x, Math.max(0, r.y > 3 ? TETO : 0)+.2, .1);
      if (B.gira) ['uBlusa','uTenis','uCalca'].forEach((q,n) => B.u[q].value.setHSL((seg*.18+n*.33+k*.2)%1, .95, .55));
      if (B.capa.visible){ const Q = B.Jf; Q.modo = morreu ? 'fim' : 'jogo'; Q.rola = u.f & ROLOU ? 1 : 0; Q.noChao = !!(u.f & CHAO); Q.vel = morreu ? 0 : J.vel; Q.vy = lerp(Q.vy, clamp(vy,-30,20), .4); Q.fase += dt*(8+Q.vel*.32); Q.inclina = lerp(Q.inclina, clamp(vx/18,-1,1), 1-Math.exp(-dt*12)); B.capa.move(dt, seg+k); } }
    // trocou de trilho, pulou ou rolou: conta para todos já, sem esperar a próxima batida
    p.quadro = ms(); const sinalJ = J.pista+(J.noChao ? 4 : 0)+(J.rola > 0 ? 8 : 0)+(J.vy < -40 ? 16 : 0); if (sinalJ !== p.sinalJ){ p.sinalJ = sinalJ; ja(); }
    if (seg-p.hud > .25){ p.hud = seg; pintaHud(); }
  }

  /* ---- partida ---- */
  const NUMCFG = { velInicial:[10,24], velMax:[24,44], aceleracao:[1,10], moedas:[1,10] };
  const cfgLimpa = c => { const n = {}; for (const k in NUMCFG) n[k] = clamp(Number(c && c[k]) || PADRAO[k], ...NUMCFG[k]); n.trensMoveis = !(c && c.trensMoveis === false); return n; };
  function comeca(){ if (!sala || !sala.souHost || sala.gente.length < 2 || (partida && !partida.acabou)) return; encerra();
    const m = { t:'comeca', n:++sala.n, seed:Math.floor(Math.random()*2**31), pista:PISTA_VERSAO, modo:sala.modo, cfg:cfgLimpa(cfgNova || cfg), em:ms()+LARGADA+900, gente:sala.gente }; sala.links.forEach(L => L.aberto && L.manda(m)); larga(m); contaSala(); }
  function larga(m){
    if (!sala || !Array.isArray(m.gente) || !m.gente.some(g => g.id === conta.id)) return;
    if (m.pista !== PISTA_VERSAO){ if (!sala.souHost) perdeu('A sala usa uma versão diferente da pista. Atualize o jogo e tente de novo.'); return; }
    encerra(); if (J.modo !== 'menu') irMenu(); $('convite').hidden = true;
    const minha = cfgNova || cfg, c = cfgLimpa(m.cfg), p = partida = { n:m.n, seed:m.seed|0, pista:m.pista, modo:m.modo === 'yes' ? 'yes' : 'no', t0:m.em-sala.desvio, cfg:c, antes:minha, difere:JSON.stringify(c) !== JSON.stringify(cfgLimpa(minha)), gente:m.gente.slice(0, MAXJ), eu:m.gente.find(g => g.id === conta.id).vaga, salaId:sala.id, outros:{}, res:{}, poses:{}, posesMeta:{}, acabou:false, vai:false, linha:0, tt:0, ss:0, hud:0, abre:1, pacotes:0, solta:'' };
    let i = 0; for (const g of p.gente) if (g.vaga !== p.eu){ const B = boneco(i++); vesteOutro(B, g); p.outros[g.vaga] = { B, fila:[], ex:0, ey:0, moedas:0, tm:0, chegou:0, fora:false }; }
    modo = vista = p.modo; recorde = meuRecorde(); pintaModos(); status('Preparar…');
    setTimeout(() => { if (partida !== p) return; cfg = c; p.vai = true; jogar(); pintaHud(); $('mpHud').hidden = false; }, Math.max(0, p.t0-LARGADA-ms()));
  }
  function encerra(){ const p = partida; if (!p) return; partida = null; if (p.vai){ cfg = cfgNova || p.antes; cfgNova = null; } Object.values(p.outros).forEach(r => r.B.g.visible = false); $('mpHud').hidden = true; clearInterval(relFim); }
  // o relógio da partida é o do host: quem atrasou um pouco acelera de leve até alcançar
  function acerta(dt){ const falta = (ms()-partida.t0)/1000-(J.t+dt), k = J.t < 2 ? .5 : .12; return falta > .25 && dt > .045 ? Math.min(.5, dt+falta) : clamp(dt*(1+clamp(falta*1.5, -k, k)), 0, .5); }
  // pista igual para todos: cada linha sai do mesmo sorteio e do tempo em que se chega nela, não do aparelho
  function linha(){
    const p = partida; if (!p) return;
    // A pista pertence à partida, não às preferências salvas de cada celular.
    const cfgAntes = cfg, ritmoAntes = J.ritmo, modoAntes = modo, sorteAntes = sorte, tLinhaAntes = tLinha;
    cfg = p.cfg; J.ritmo = 1; modo = p.modo || modo;
    try {
      while (p.ss < G.prox && p.tt < 7200){ p.tt += 1/60; p.ss += velEm(p.tt)*Math.min(1, .5+p.tt*.9)/60; }
      let a = (p.seed+Math.imul(++p.linha, 0x9E3779B1))|0;
      sorte = () => { a = a+0x6D2B79F5|0; let t = Math.imul(a^a>>>15, 1|a); t = t+Math.imul(t^t>>>7, 61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
      tLinha = Math.round(p.tt*100)/100; novaLinha(false);
    } finally { sorte = sorteAntes; tLinha = tLinhaAntes; cfg = cfgAntes; J.ritmo = ritmoAntes; modo = modoAntes; }
  }
  function morri(){
    const o = { t:'fim', n:partida.n, ms:Math.floor(J.t*1000), moedas:J.moedas, saiu:J.causa === 'saiu' };
    // Só a morte real do NICO OWNER vale o prêmio; sair da sala não conta.
    if (sala && conta && conta.id === NICO_OWNER && !o.saiu && !partida.killOwnerRegistrada){
      const s = sala, p = partida, outro = p.gente.find(g => g.id !== NICO_OWNER);
      const outroMorto = outro && ((p.res[outro.vaga] && p.res[outro.vaga].fora) || (p.outros[outro.vaga] && p.outros[outro.vaga].fora));
      if (p.gente.length === 2 && outro && !outroMorto){
        const tenta = tentativa => {
          if (sala !== s || partida !== p || p.killOwnerRegistrada) return;
          rpc('kill_owner_morreu', { p_sala:s.id, p_partida:p.n }).then(r => {
            if (r && r.ok && partida === p) p.killOwnerRegistrada = true;
          }).catch(() => { if (tentativa < 5) setTimeout(() => tenta(tentativa+1), 500); });
        };
        tenta(0);
      }
    }
    // adm morto no 1v1: quem ficou vivo ganha o verificado roxo (só 1 vez; se já tiver, não ganha de novo)
    if (sala && conta && conta.admin && !o.saiu && !partida.roxoRegistrada){
      const s = sala, p = partida, outro = p.gente.find(g => g.id !== conta.id);
      const outroMorto = outro && ((p.res[outro.vaga] && p.res[outro.vaga].fora) || (p.outros[outro.vaga] && p.outros[outro.vaga].fora));
      if (p.gente.length === 2 && outro && !outroMorto){
        const tenta = tentativa => {
          if (sala !== s || partida !== p || p.roxoRegistrada) return;
          rpc('mp_roxo_1v1_morreu', { p_sala:s.id, p_partida:p.n }).then(() => { if (partida === p) p.roxoRegistrada = true; }).catch(() => { if (tentativa < 5) setTimeout(() => tenta(tentativa+1), 500); });
        };
        tenta(0);
      }
    }
    if (!sala){ partida.res[partida.eu] = { ...o, fora:true }; partida.acabou = true; return; }
    if (sala.souHost) anota(partida.eu, o); else { partida.res[partida.eu] = { ...o, fora:true }; partida.meu = o; sala.link.manda(o); }
  }
    function recebePlacar(m){ const p = partida; if (!p || m.n !== p.n) return; for (const g of p.gente){ const q = m.res[g.vaga]; if (!q) continue; if (q.fora && !(p.res[g.vaga] && p.res[g.vaga].fora) && g.vaga !== p.eu){ if (J.modo === 'jogo' && !(p.gente.length === 2 && g.id === NICO_OWNER && !q.saiu)) aviso(q.saiu ? `${g.nome} saiu` : `${g.nome} caiu!`); } p.res[g.vaga] = q; if (p.outros[g.vaga]) p.outros[g.vaga].fora = true; } if (m.acabou) p.acabou = true; pintaHud(); if (!$('mpFim').hidden) pintaFimMp(); }
  const sumiu = () => { if (partida && J.modo === 'jogo') fim('saiu'); };

  /* ---- batida do servidor: TAXA vezes por segundo ---- */
  let maquina = null, segundo = 0, ping = 0;
  function motor(v){ if (maquina){ maquina(); maquina = null; } if (!v) return; const fonte = `let t=performance.now(),n=0;setInterval(()=>{const q=Math.floor((performance.now()-t)*${TAXA}/1000);if(q>n){n=q;postMessage(0)}},2)`;
    try { const url = URL.createObjectURL(new Blob([fonte], { type:'text/javascript' })), w = new Worker(url); let ok = false; w.onmessage = () => { ok = true; bateServidor(); }; const r = setTimeout(() => { if (!ok){ w.terminate(); simples(); } }, 1500); w.onerror = () => {}; maquina = () => { clearTimeout(r); w.terminate(); URL.revokeObjectURL(url); }; } catch { simples(); } }   // num trabalhador, o relógio não para quando a tela está ocupada
  function simples(){ const t = setInterval(bateServidor, 1000/TAXA); maquina = () => clearInterval(t); }
  const minha = tipo => { const b = new DataView(new ArrayBuffer(1+TAM)); b.setUint8(0, tipo); minhaPose(b, 1); return new Uint8Array(b.buffer); };
  function espalha(){ const p = partida; p.poses[p.eu] = minha(1).subarray(1); const l = p.gente.filter(g => p.poses[g.vaga]), q = new Uint8Array(2+l.length*(1+TAM)); q[0] = 2; q[1] = l.length; l.forEach((g,i) => { q[2+i*(1+TAM)] = g.vaga; q.set(p.poses[g.vaga], 3+i*(1+TAM)); }); sala.links.forEach(L => L.aberto && L.bin(q)); }
  function ja(){ if (!sala || !partida || !partida.vai || partida.acabou) return; if (sala.souHost) espalha(); else sala.link.bin(minha(5)); }
  function bateServidor(){
    if (!sala) return; const agora = ms(), p = partida;
    if (p && p.vai && !p.acabou){ if (document.hidden) sumiu(); if (sala.souHost) espalha(); else sala.link.bin(minha(1)); }
    if (!sala.souHost && agora-ping > 50){ ping = agora; const b = new DataView(new ArrayBuffer(9)); b.setUint8(0, 3); b.setFloat64(1, ms()); sala.link.bin(new Uint8Array(b.buffer)); }
    if (agora-segundo > 1000){ segundo = agora;
      if (sala.souHost) sala.links.forEach(L => { const s = agora-L.visto; if (s > (partida && !partida.acabou ? 12000 : 30000)) tira(L.id, 'caiu da sala.', true); });
      else { const L = sala.link; if (p && p.meu && !p.acabou) L.manda(p.meu); if (L && L.aberto && agora-sala.visto > 4000) ligaNoHost(); }
      if (!$('sala').hidden) pintaRede(); }
  }

  /* ---- convites ---- */
  const convites = new Map(), vistos = new Map(); let mostrando = null;
  function limpaConvites(){ convites.clear(); vistos.clear(); mostrando = null; $('convite').hidden = true; }
  function recebeConvite(c){ if (naoPerturbe){ limpaConvites(); return; } if (!c || !c.id || !c.de) return; const fim = ms()+Math.min(120, Number(c.resta) || 0)*1000; if (vistos.has(c.id) && fim-vistos.get(c.id) < 5000) return; vistos.set(c.id, fim); convites.set(c.id, { ...c, fim }); mostraConvite(); }
  const livre = () => !vendo && !partida && !ocupado && (J.modo === 'menu' || J.modo === 'pausa' || J.modo === 'fim') && $('conta').hidden && $('entrada').hidden;
  function mostraConvite(){ if (naoPerturbe){ limpaConvites(); return; } const agora = ms(); for (const [id,c] of convites) if (c.fim < agora || (sala && sala.host.id === c.de.id)) convites.delete(id); if (mostrando && !convites.has(mostrando)){ mostrando = null; $('convite').hidden = true; } if (!livre()){ $('convite').hidden = true; mostrando = null; return; }
    const c = [...convites.values()].pop(); if (!c) return; if (mostrando !== c.id){ mostrando = c.id; const f = $('iFoto'); f.replaceChildren(fotoDe(c.de)); poeNome($('iNome'), c.de.nome, c.de, true); $('convite').hidden = false; som.init(); som.fx('marca'); if (vibrar && navigator.vibrate) navigator.vibrate([60,60,60]); } $('iTempo').style.setProperty('--p', clamp((c.fim-agora)/120000, 0, 1)); }
  async function responde(sim){ const id = mostrando; if (!id) return; convites.delete(id); mostrando = null; $('convite').hidden = true; if (!sim) return rpc('mp_responde', { p_convite:id, p_aceita:false }).catch(() => {}); await comSala(() => rpc('mp_responde', { p_convite:id, p_aceita:true })); }
  $('iSim').onclick = () => responde(true); $('iNao').onclick = () => responde(false);

  // O switch fica em Configurações, mas a preferência vale para a conta inteira.
  let alternandoNaoPerturbe = false;
  async function alternaNaoPerturbe(){
    if (alternandoNaoPerturbe) return;
    if (!conta || !sessao){ dica('Entre na sua conta para usar Não perturbe.'); return; }
    const novo = !naoPerturbe, dono = conta.id, versao = contaVersao;
    const valido = () => !!conta && conta.id === dono && contaVersao === versao && !!sessao;
    alternandoNaoPerturbe = true; $('sNaoPerturbe').disabled = true;
    try {
      const r = await rpc('mp_nao_perturbe', { p_ativo:novo }, { versao, dono });
      if (!valido()) return;
      if (typeof r !== 'boolean') throw falha(0, 'rede');
      naoPerturbe = r; conta.nao_perturbe = r;
      if (naoPerturbe) limpaConvites();
      pintaConfig();
      dica(naoPerturbe ? 'Não perturbe ativado. Você não receberá convites.' : 'Não perturbe desativado. Você pode receber convites.');
    } catch (e){
      if (valido()){ pintaConfig(); dica(falhou(e)); }
    } finally {
      alternandoNaoPerturbe = false; $('sNaoPerturbe').disabled = false;
    }
  }
  $('sNaoPerturbe').onclick = alternaNaoPerturbe;

  // diz que estou aqui (para aparecer na lista de convidar) e busca convites que chegaram com o jogo fechado
  let batendo = false; async function bate(){ if (batendo || !rede.eu || (document.hidden && !sala)) return; batendo = true; try { (await rpc('mp_batida', { p_correndo:!vendo && (J.modo === 'jogo' || J.modo === 'conta') }) || []).forEach(recebeConvite); } catch {} batendo = false; }
  setInterval(bate, 10000); document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (rede.eu){ if (!rede.ws) rede.abre(); bate(); } if (sala) acorda(true); });
  let pedida = tenta(() => (new URLSearchParams(location.search).get('sala') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0,4)) || ''; if (pedida) tenta(() => history.replaceState(null, '', location.pathname));
  setInterval(() => { const id = sessao && conta ? conta.id : null; if (id !== rede.eu){ if (sala){ const s = sala; if (s.link) s.link.solta(); s.links.forEach(L => L.solta()); motor(false); acorda(false); sala = null; encerra(); } rede.apaga(); limpaConvites(); rede.eu = id; chat.troca(id); if (id){ rede.entra('jogador:'+id, ouveMeu); rede.entra('chat', chat.ouve); bate(); } }
    if (id && pedida && J.modo === 'menu' && !$('menu').hidden && !ocupado && !sala){ const c = pedida; pedida = ''; entra(c); } mostraConvite(); }, 1000);

  /* ---- telas ---- */
  let rec = '', relFim = 0; const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  function errou(t){ $('mErroMp').textContent = t || ''; $('mErroMp').hidden = !t; }
  function trava(v){ for (const i of ['mCria','mVai','iSim']) $(i).disabled = v; if (!v) $('mVai').disabled = $('mCod').value.length < 4; $('mCria').textContent = v ? 'Só um momento…' : 'Criar sala'; }
  function abreMp(txt, erro){ if (!conta || !sessao) return dica('Entre na sua conta para jogar com amigos.'); if (sala){ tela('sala'); pintaSala(); return; } volta = 'menu'; if (J.modo !== 'menu') irMenu(); errou(erro ? txt : ''); $('mCod').value = ''; trava(false); tela('mp'); }
  function recado(t){ rec = t; if (!$('sala').hidden) pintaSala(); clearTimeout(recado.t); recado.t = setTimeout(() => { rec = ''; if (sala && !$('sala').hidden) pintaSala(); }, 5000); }
  const status = t => $('sMsg').textContent = t;
  function pintaRede(){ if (!sala) return; const host = sala.souHost; $('sRede').textContent = host ? `O servidor é o seu celular: ${TAXA} atualizações por segundo. Não feche o jogo.` : !sala.ok ? '' : `Servidor: celular de ${sala.host.nome} · ligação direta, ${TAXA} por segundo${sala.rtt ? ` · ${Math.round(sala.rtt)} ms` : ''}`; }
  function pintaSala(){ if (!sala) return; const s = sala, host = s.souHost, corre = host ? !!(partida && !partida.acabou) : s.corre; $('sCod').textContent = s.codigo; $('sala').classList.toggle('convidado', !host);
    document.querySelectorAll('[data-smodo]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.smodo === s.modo); b.disabled = !host; });
    const vagas = []; let livres = 0; for (let v=0; v<MAXJ; v++){ const g = s.gente.find(x => x.vaga === v) || (v === 0 && !s.ok ? { ...s.host, vaga:0 } : null), li = el('li'); if (!g){ livres++; continue; }
      li.style.setProperty('--cor', CORES[v]); const n = el('div','n'), b = el('span'); poeNome(b, g.nome, g); n.append(b); const sub = v === 0 ? 'Host' : g.titulo || ''; if (sub) n.append(el('small','',sub)); li.append(fotoDe(g), n); if (g.id === conta.id) li.classList.add('eu');
      if (host && v){ const x = el('button','x'); x.type = 'button'; x.setAttribute('aria-label', `Tirar ${g.nome} da sala`); x.innerHTML = X; confirma(x, 'Tirar?', async () => { tira(g.id, 'foi tirado da sala.', true); }); li.append(x); } vagas.push(li); }
    if (livres && s.ok) vagas.push(el('li','livre', livres === 1 ? 'Mais 1 vaga livre' : `Mais ${livres} vagas livres`));
    $('sGente').replaceChildren(...vagas); $('sGente').setAttribute('aria-label', `Jogadores: ${s.gente.length} de ${MAXJ}`);
    $('sComeca').hidden = !host; $('sComeca').disabled = s.gente.length < 2 || corre; $('sConvida').disabled = !s.ok || s.gente.length >= MAXJ;
    status(rec || (!s.ok ? `Ligando com o celular de ${s.host.nome}…` : corre ? 'Tem uma corrida acontecendo. Você entra na próxima.' : host ? (s.gente.length < 2 ? 'Convide alguém para começar.' : 'Tudo pronto. É só começar!') : `Esperando ${s.host.nome} começar.`)); pintaRede(); }
  function pintaHud(){ const p = partida; if (!p) return; const sim = yes(); $('mpHud').replaceChildren(...p.gente.map(g => { const r = p.outros[g.vaga], fora = !!(p.res[g.vaga] && p.res[g.vaga].fora), li = el('li', fora ? 'fora' : ''); li.style.setProperty('--cor', CORES[g.vaga]); li.append(el('i'), el('span','', g.vaga === p.eu ? 'Você' : g.nome)); if (sim) li.append(el('b','', num(g.vaga === p.eu ? J.moedas : fora ? p.res[g.vaga].moedas : r ? r.moedas : 0))); return li; })); }
  let fmChave = null;
  function pintaFimMp(){ const p = partida; if (!p) return; const sim = yes(), agora = Math.max(0, Math.floor(ms()-p.t0)); const l = p.gente.map(g => { const q = p.res[g.vaga], r = p.outros[g.vaga]; return { g, fora:!!(q && q.fora), saiu:!!(q && q.saiu), ms:q && q.fora ? q.ms : agora, moedas:q && q.fora ? q.moedas : r ? r.moedas : 0 }; }).sort((a,b) => sim ? b.moedas-a.moedas || b.ms-a.ms : b.ms-a.ms), fim = p.acabou || !!p.solta;
    $('fmTit').textContent = !fim ? CAUSA[J.causa] : l[0].g.vaga === p.eu ? 'Você venceu!' : `${l[0].g.nome} venceu!`; $('fmSub').textContent = p.solta || (!fim ? 'Esperando quem ainda está correndo…' : ''); $('fmSub').hidden = !$('fmSub').textContent;
    $('fmLista').className = 'rank'+(sim ? ' yes' : ''); $('fmLista').replaceChildren(...l.map((q,i) => { const li = el('li', q.g.vaga === p.eu ? 'me' : ''); const n = el('span','n'); poeNome(n, q.g.nome, q.g); n.append(el('small','', !q.fora ? 'Correndo' : q.saiu ? 'Saiu' : sim ? fmt(q.ms) : 'Caiu')); li.append(el('span','p',i+1), fotoDe(q.g), n, el('span','s', sim ? num(q.moedas) : fmt(q.ms))); return li; }));
    const host = sala && sala.souHost; $('fmDeNovo').hidden = !host; $('fmDeNovo').disabled = !fim || (sala && sala.gente.length < 2); $('fmSala').disabled = !fim && !!sala; $('fmSala').textContent = sala ? 'Voltar para a sala' : 'Menu'; $('fmHost').hidden = !sala || !fim || host; const vivos = fim ? [] : p.gente.filter(g => g.vaga !== p.eu && !(p.res[g.vaga] && p.res[g.vaga].fora)), chave = p.n+':'+vivos.map(g => g.id).join();
    if (chave !== fmChave){ fmChave = chave; $('fmEspia').replaceChildren(...vivos.map(g => linhaEspia(g, 'mp'))); $('fmVivosBox').hidden = !vivos.length; }
    if (fim) clearInterval(relFim); }
  function mostra(){ $('mpHud').hidden = true; tela('mpFim'); pintaFimMp(); clearInterval(relFim); if (partida && !partida.acabou) relFim = setInterval(pintaFimMp, 250); if (partida && partida.acabou && !partida.solta) som.fx('marca'); }
  function voltaSala(){ encerra(); irMenu(); if (sala){ tela('sala'); pintaSala(); } }
  $('bMulti').onclick = () => abreMp(); $('mCria').onclick = cria; $('mCod').addEventListener('input', () => { const c = $('mCod'); c.value = c.value.toUpperCase().replace(/[^A-Z]/g, ''); $('mVai').disabled = c.value.length < 4; errou(); }); $('mForm').addEventListener('submit', e => { e.preventDefault(); const c = $('mCod').value; if (c.length === 4){ $('mCod').blur(); entra(c); } });
  $('sComeca').onclick = comeca; $('fmDeNovo').onclick = comeca; $('fmSala').onclick = voltaSala; $('fmSai').onclick = () => sala ? sai() : voltaSala(); $('vContinua').onclick = () => tela(null); $('vSai').onclick = () => { tela(null); sumiu(); };
  confirma($('sSai'), 'Toque de novo para sair', () => sai());
  document.querySelectorAll('[data-smodo]').forEach(b => b.onclick = () => { if (!sala || !sala.souHost) return; sala.modo = b.dataset.smodo; contaSala(); });
  $('sLink').onclick = async () => { if (!sala) return; const url = `${SITE}/?sala=${sala.codigo}`, texto = `Vem jogar Nico Surfes comigo! Código da sala: ${sala.codigo}`; try { if (navigator.share) return await navigator.share({ title:'Nico Surfes', text:texto, url }); await navigator.clipboard.writeText(`${texto} ${url}`); recado('Link copiado. Cole na conversa com seu amigo.'); } catch (e){ if (!e || e.name !== 'AbortError') recado(`Mande este código: ${sala.codigo}`); } };
  // lista de quem está com o jogo aberto agora
  let relOn = 0; function marcaConvidado(id, v){ if (sala && sala.chamados){ sala.chamados[id] = v; if (!$('convida').hidden) pintaOnline(); } }
  let online = null; async function buscaOnline(){ try { online = await rpc('mp_online'); $('oErro').hidden = true; } catch (e){ $('oErro').textContent = falou(e); $('oErro').hidden = false; } if (!$('convida').hidden) pintaOnline(); else clearInterval(relOn); }
  function pintaOnline(){ if (!sala) return; const l = (online || []).filter(j => !sala.gente.some(g => g.id === j.id)); $('oVazio').hidden = l.length > 0; $('oVazio').textContent = online ? 'Ninguém mais está com o jogo aberto agora. Mande o link da sala para seus amigos.' : 'Procurando jogadores…';
    $('oLista').replaceChildren(...l.map(j => { const li = el('li'), n = el('div','n'), b = el('span'), v = sala.chamados[j.id], bt = el('button','', v === 'chamado' ? 'Chamado' : 'Convidar'); poeNome(b, j.nome, j); n.append(b, el('small','', v === 'recusou' ? 'Não quis agora' : j.correndo ? 'Está correndo' : j.na_sala ? 'Está em outra sala' : 'Livre')); bt.type = 'button'; bt.disabled = v === 'chamado'; bt.setAttribute('aria-label', `Convidar ${j.nome}`);
      bt.onclick = async () => { marcaConvidado(j.id, 'chamado'); const s = sala; try { await rpc('mp_convida', { p_para:j.id }); setTimeout(() => { if (sala === s && s.chamados[j.id] === 'chamado'){ delete s.chamados[j.id]; if (!$('convida').hidden) pintaOnline(); } }, 15000); } catch (e){ marcaConvidado(j.id); $('oErro').textContent = explica(e); $('oErro').hidden = false; } }; li.append(fotoDe(j), n, bt); return li; })); }
  $('sConvida').onclick = () => { if (!sala) return; $('oErro').hidden = true; tela('convida'); pintaOnline(); buscaOnline(); clearInterval(relOn); relOn = setInterval(buscaOnline, 6000); }; $('oVolta').onclick = () => { clearInterval(relOn); if (sala){ tela('sala'); pintaSala(); } else tela('menu'); };

  return { get sala(){ return sala; }, desenha, ja, linha, acerta, morri, sumiu, mostra, volta(){ if (partida){ tela('mpFim'); pintaFimMp(); } }, pausa(){ if (J.modo === 'jogo') tela($('mpSai').hidden ? 'mpSai' : null); }, rede, bate, limpaPele, minhaPele };
})();


escolheNivel(); await Abertura.etapa(.9, 4); aquece(); const banco = ligaBanco(); await banco; irMenu(); if (recuperouSenha && conta){ recuperouSenha = false; abrePerfil(); msgConta('', 'Link aceito. Troque sua senha aqui no perfil.'); } requestAnimationFrame(quadro); await Abertura.etapa(.95);
await Abertura.termina(banco); await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))); Abertura.abre();
})().catch(e => Abertura.falhou(e));
