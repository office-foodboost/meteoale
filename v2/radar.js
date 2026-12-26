/* MeteoAle 2 · Radar
   Una mappa disegnata come il resto dell'app, con sopra le piogge vere delle ultime due ore e la stima della prossima. Le immagini del radar
   sono 13, una ogni dieci minuti: qui non si scambiano una con l'altra, scorrono seguendo il movimento misurato in radar-worker.js.
   Pioggia a tinte piatte, neve a puntini, stima a righe: si capisce anche senza distinguere i colori.
   La stessa mappa mostra anche la previsione dei prossimi quattro giorni (radar-giorni.js): si sceglie con i due bottoni sotto. */
import { S, $ } from "./stato.js";
import { fuso as orario } from "./dati.js";
import { daDove } from "./fisica.js";
import * as T from "./parole.js";
import * as Q from "./radar-giorni.js";

const LIB = "https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.2/dist/maplibre-gl.js", FIRMA = "sha256-6ZgdNFWrBbxJPxG37BYUjURFM1ci3B9I7/uKvM+Jbbk=", ELENCO = "https://api.rainviewer.com/public/weather-maps.json";
const N = 704, PRIMA = 120, DOPO = 60, MIN = 60e3, ORA = 3600e3, VICINO = 35 * MIN, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const calmo = () => S.imp.fermo || matchMedia("(prefers-reduced-motion: reduce)").matches, scuro = () => document.documentElement.dataset.tema === "scuro";
/* soglie in dBZ (circa 0,3 · 1 · 3 · 9 · 27 · 80 mm/h) e tinte piatte */
const SOGLIE = [13, 22, 30, 38, 46, 54], TINTE = { chiaro: ["#A6D0F4", "#5BA6EE", "#2470D8", "#4B3CB4", "#A02C9C", "#E6447A"], scuro: ["#3766A8", "#3486DE", "#63BBFF", "#A98BFF", "#F07BE0", "#FFD3EE"] }, NEVE = { chiaro: "#5A6CC2", scuro: "#FFFFFF" }, NUVOLE = { chiaro: "#7F8FA9", scuro: "#A9B8D2" };
/* nella previsione conta anche la pioggerella: il bordo è a metà fra "asciutto" (vedi radar-giorni.js) e 0,1 mm/h */
const SOGLIE4 = [-7, ...SOGLIE.slice(1)];
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255);

let box = null, map = null, gl = null, op = null, idN = 0, area = null, T0 = [], fine = 0, t = 0, info = null, prova = true, scoperto = false, casa = null, errore = "", gioca = false, prec = 0, attesaFine = 0, unaVolta = false, visto = false, inVista = false, grande = false, chiudo = null, casaEl = null, oraElenco = 0, elenco = null;
const tele = new Map(), grezze = new Map(), G = {};
/* che cosa mostra la mappa: "ore" = radar, "giorni" = previsione. da = primo istante della previsione */
let modo = "ore", da = 0, vista4 = ""; const giorni = () => modo === "giorni", estremi = () => giorni() ? [da, da + Q.ORE * ORA] : [fine - PRIMA * MIN, fine + DOPO * MIN];
/* a tutto schermo ci si può allontanare: sotto al ritaglio preciso ce n'è uno più grande e meno fine */
const W = { area: null, T: [], tele: new Map(), grezze: new Map(), per: -1 }, NW = 512; let salto = 0;

/* ================= la mappa di sotto ================= */
const K = (s) => s ? { terra: "#1B2A48", alto: "#33456B", cima: "#5A6C92", acqua: "#0C1629", ombra: "#0A1226", lume: "#7F93BC", bordo: "#7888A6", regione: "#46587C", testo: "#E9EEF6", alone: "#14203A", strada: "#2C3D61" }
  : { terra: "#E6ECEB", alto: "#EDEDE6", cima: "#FFFFFF", acqua: "#BFD5E6", ombra: "#7D8FBA", lume: "#FFFFFF", bordo: "#6D7C97", regione: "#A9B6C8", testo: "#1B2A44", alone: "#F2F5F8", strada: "#D3DAE0" };
const VERNICE = (s) => { const k = K(s); return {
  terra: { "background-color": k.terra }, quota: { "color-relief-color": ["interpolate", ["linear"], ["elevation"], 0, k.terra, 500, k.terra, 1500, k.alto, 3000, k.cima], "color-relief-opacity": .9 }, rilievo: { "hillshade-shadow-color": k.ombra, "hillshade-highlight-color": k.lume, "hillshade-accent-color": k.ombra, "hillshade-exaggeration": s ? .55 : .42 },
  acqua: { "fill-color": k.acqua }, fiumi: { "line-color": k.acqua }, strade: { "line-color": k.strada }, regioni: { "line-color": k.regione }, stati: { "line-color": k.bordo },
  paesi: { "text-color": k.testo, "text-halo-color": k.alone }, citta: { "text-color": k.testo, "text-halo-color": k.alone } }; };
const NOME = ["coalesce", ["get", "name:it"], ["get", "name:latin"], ["get", "name"]], LETTERE = ["Noto Sans Regular"];
function stile() {
  const v = VERNICE(scuro()), conf = (l) => ["all", ["==", ["get", "admin_level"], l], ["!=", ["get", "maritime"], 1]];
  return { version: 8, glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf", sources: { o: { type: "vector", url: "https://tiles.openfreemap.org/planet" }, q: { type: "raster-dem", tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"], encoding: "terrarium", tileSize: 256, maxzoom: 9 } },
    layers: [
      { id: "terra", type: "background", paint: v.terra }, { id: "quota", type: "color-relief", source: "q", paint: v.quota }, { id: "rilievo", type: "hillshade", source: "q", paint: v.rilievo },
      { id: "acqua", type: "fill", source: "o", "source-layer": "water", paint: v.acqua },
      { id: "fiumi", type: "line", source: "o", "source-layer": "waterway", minzoom: 7, filter: ["==", ["get", "class"], "river"], paint: { ...v.fiumi, "line-width": ["interpolate", ["linear"], ["zoom"], 7, .8, 11, 2.4] } },
      { id: "strade", type: "line", source: "o", "source-layer": "transportation", minzoom: 7.5, filter: ["match", ["get", "class"], ["motorway", "trunk", "primary"], true, false], paint: { ...v.strade, "line-width": ["interpolate", ["linear"], ["zoom"], 7.5, .6, 11, 2.2] } },
      { id: "regioni", type: "line", source: "o", "source-layer": "boundary", minzoom: 5, filter: conf(4), paint: { ...v.regioni, "line-width": .8, "line-dasharray": [3, 2] } }, { id: "stati", type: "line", source: "o", "source-layer": "boundary", filter: conf(2), paint: { ...v.stati, "line-width": 1.2 } },
      { id: "paesi", type: "symbol", source: "o", "source-layer": "place", minzoom: 7.4, filter: ["match", ["get", "class"], ["town", "village"], true, false], layout: { "text-field": NOME, "text-font": LETTERE, "text-size": 12, "symbol-sort-key": ["coalesce", ["get", "rank"], 20], "text-padding": 9, "text-max-width": 7 }, paint: { ...v.paesi, "text-halo-width": 1.3, "text-opacity": .85 } },
      { id: "citta", type: "symbol", source: "o", "source-layer": "place", filter: ["==", ["get", "class"], "city"], layout: { "text-field": NOME, "text-font": LETTERE, "text-size": ["interpolate", ["linear"], ["zoom"], 5, 12, 9, 15.5], "symbol-sort-key": ["coalesce", ["get", "rank"], 20], "text-padding": 12, "text-max-width": 7, "text-anchor": "top", "text-offset": [0, .3] }, paint: { ...v.citta, "text-halo-width": 1.4 } }
    ] };
}

/* ================= le piogge sopra la mappa ================= */
const VS = `#version 300 es
in vec2 a; uniform mat4 M; uniform vec3 R; out vec2 p; void main(){ p = a; gl_Position = M * vec4(R.xy + a * R.z, 0., 1.); }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 p; out vec4 o;
uniform sampler2D A, B, U; uniform float N, f, h, stima, px, S[6], buio; uniform vec2 org; uniform vec3 C[6], Cn; uniform vec4 D;
vec2 morbida(sampler2D t, vec2 u){ if (min(u.x, u.y) < 0. || max(u.x, u.y) > 1.) return vec2(0.);
  vec2 x = u * N - .5, i = floor(x), q = x - i, q2 = q * q, q3 = q2 * q, w0 = (1. - 3. * q + 3. * q2 - q3) / 6., w1 = (4. - 6. * q2 + 3. * q3) / 6., w3 = q3 / 6., w2 = 1. - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, a = (i - .5 + w1 / g0) / N, b = (i + 1.5 + w3 / g1) / N;
  return g0.y * (g0.x * texture(t, a).rg + g1.x * texture(t, vec2(b.x, a.y)).rg) + g1.y * (g0.x * texture(t, vec2(a.x, b.y)).rg + g1.x * texture(t, b).rg); }
void main(){
  vec2 u = texture(U, p).rg / N, v = f <= 0. ? morbida(A, p) : stima > 0. ? morbida(A, p - texture(U, p - u * f * .5).rg / N * f) : mix(morbida(A, p - u * f * h), morbida(B, p + u * (1. - f) * h), f);
  float tot = v.r + v.g, d = tot * 85. - 10., w = fwidth(d) * .75 + .05, al = smoothstep(S[0] - w, S[0] + w, d); if (al < .004) discard;
  vec3 c = C[0]; for (int i = 1; i < 6; i++) c = mix(c, C[i], smoothstep(S[i] - w, S[i] + w, d)); float a = al * mix(.8, .93, smoothstep(14., 36., d));
  /* neve: puntini, più grossi dove nevica forte */
  float n = smoothstep(.4, .6, v.g / max(tot, 1e-4)); if (n > .001) { vec2 g = mat2(.7071, -.7071, .7071, .7071) * (gl_FragCoord.xy - org) / px / 6.4, e = fract(g) - .5; float r = mix(.2, .47, smoothstep(12., 38., d)), s = .5 / px / 6.4 * 2.; float pt = smoothstep(r + s, r - s, length(e)); c = mix(c, Cn, n); a = mix(a, al * mix(.26, buio > .5 ? .96 : .9, pt), n); }
  /* stima: righe in diagonale, sempre più leggere man mano che si va avanti */
  if (stima > 0.) { float r = (gl_FragCoord.x - org.x + gl_FragCoord.y - org.y) / px / 8.5, z = abs(fract(r) - .5) * 2., s = 2. / px / 8.5 * 1.2; a *= mix(1., mix(.34, 1., smoothstep(.42 - s, .42 + s, z)), clamp(stima * 5., 0., 1.)) * (1. - .3 * stima); }
  vec2 b = smoothstep(vec2(0.), vec2(.035), min(p, 1. - p)); a *= b.x * b.y;
  /* dove c'è il ritaglio preciso, quello largo si fa da parte */
  if (D.w > 0.) { vec2 q = (p - D.xy) / D.z; q = smoothstep(vec2(0.), vec2(.035), min(q, 1. - q)); a *= 1. - q.x * q.y; }
  o = vec4(c * a, a);
}`;
const strato = { id: "radar", type: "custom", renderingMode: "2d",
  onAdd(m, g) {
    gl = g; tele.clear(); W.tele.clear(); W.U = null; const P = g.createProgram(); for (const [ti, s] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS]]) { const x = g.createShader(ti); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) console.error("radar:", g.getShaderInfoLog(x)); g.attachShader(P, x); }
    g.bindAttribLocation(P, 0, "a"); g.linkProgram(P); G.P = P; G.u = {}; for (const k of ["M", "R", "A", "B", "U", "f", "h", "stima", "px", "S", "buio", "org", "C", "Cn", "N", "D"]) G.u[k] = g.getUniformLocation(P, k);
    G.va = g.createVertexArray(); g.bindVertexArray(G.va); G.b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, G.b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.bindVertexArray(null); G.U = null; for (const q of [G, W]) if (q.moto) q.nuovoMoto = true; Q.scheda(g);
  },
  render(g, args) {
    carica(g); if (!G.P) return; const m = args && args.defaultProjectionData ? args.defaultProjectionData.mainMatrix : args, u = G.u, sc = scuro() ? "scuro" : "chiaro", d = devicePixelRatio || 1, c = casaEl ? map.project(casaEl.getLngLat()) : { x: 0, y: 0 };
    if (giorni()) { const o = S.adesso(); if (Q.disegna(g, G.va, m, !gioca && Math.abs(t - o) < VICINO ? o : t, { ferma: !gioca, calmo: calmo(), px: d, buio: sc === "scuro" ? 1 : 0, org: [c.x * d, g.drawingBufferHeight - c.y * d], S: SOGLIE4, C: TINTE[sc].flatMap(rgb), Cn: rgb(NEVE[sc]), Cv: rgb(NUVOLE[sc]) })) map.triggerRepaint(); return; }
    g.useProgram(G.P); g.bindVertexArray(G.va); g.uniformMatrix4fv(u.M, false, new Float32Array(m)); g.uniform1f(u.px, d); g.uniform1f(u.buio, sc === "scuro" ? 1 : 0); g.uniform2f(u.org, c.x * d, g.drawingBufferHeight - c.y * d); g.uniform1fv(u.S, SOGLIE); g.uniform3fv(u.C, TINTE[sc].flatMap(rgb)); g.uniform3fv(u.Cn, rgb(NEVE[sc]));
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.disable(g.DEPTH_TEST); g.disable(g.STENCIL_TEST);
    const lega = (n, x, k) => { g.activeTexture(g.TEXTURE0 + n); g.bindTexture(g.TEXTURE_2D, x); g.uniform1i(k, n); };
    const stendi = (R, T, te, q, n, dentro) => {
      const tt = R ? T.filter((x) => te.has(x)) : []; if (!tt.length) return; let i = tt.length - 1, f = 0, h = 1, st = 0; const ult = tt[i];
      if (t >= ult) { f = (t - ult) / (10 * MIN); st = clamp((t - fine) / (DOPO * MIN)); if (!q.moto) f = 0; if (f > 0) st = Math.max(st, .001); } else { while (i > 0 && tt[i] > t) i--; h = (tt[i + 1] - tt[i]) / (10 * MIN); f = clamp((t - tt[i]) / (tt[i + 1] - tt[i])); }
      g.uniform3f(u.R, R.x0, R.y0, R.lato); g.uniform1f(u.N, n); g.uniform4f(u.D, ...dentro); g.uniform1f(u.f, f); g.uniform1f(u.h, h); g.uniform1f(u.stima, st);
      lega(0, te.get(tt[i]), u.A); lega(1, te.get(tt[Math.min(i + 1, tt.length - 1)]), u.B); lega(2, q.U || G.zero, u.U); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    };
    if (grande) stendi(W.area, W.T, W.tele, W, NW, area && tele.size && W.area ? [(area.x0 - W.area.x0) / W.area.lato, (area.y0 - W.area.y0) / W.area.lato, area.lato / W.area.lato, 1] : [0, 0, 1, 0]);
    stendi(area, T0, tele, G, N, [0, 0, 1, 0]); g.bindVertexArray(null); g.activeTexture(g.TEXTURE0);
  } };
/* le immagini nuove passano alla scheda grafica qui, dentro il disegno della mappa */
function carica(g) {
  const nuova = (fi, w, h, form, tipo, dati, lin) => { const x = g.createTexture(); g.bindTexture(g.TEXTURE_2D, x); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, fi, w, h, 0, form, tipo, dati); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, lin], [g.TEXTURE_MAG_FILTER, lin], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); return x; };
  g.activeTexture(g.TEXTURE0); if (!G.zero) G.zero = nuova(g.RG16F, 1, 1, g.RG, g.FLOAT, new Float32Array(2), g.NEAREST);
  for (const [q, T, te, gr, n] of [[G, T0, tele, grezze, N], [W, W.T, W.tele, W.grezze, NW]]) {
    if (q.butta) { for (const x of te.values()) g.deleteTexture(x); te.clear(); q.butta = false; } for (const [k, x] of te) if (!T.includes(k)) { g.deleteTexture(x); te.delete(k); }
    for (const [k, d] of gr) { if (!te.has(k)) te.set(k, nuova(g.RG8, n, n, g.RG, g.UNSIGNED_BYTE, d, g.LINEAR)); gr.delete(k); }
    if (q.nuovoMoto) { if (q.U) g.deleteTexture(q.U); q.U = nuova(g.RG16F, 7, 7, g.RG, g.FLOAT, q.moto, g.LINEAR); q.nuovoMoto = false; }
  }
}

/* ================= parole ================= */
const forza = (v) => { const d = v / 3 - 10; return d < 22 ? "debole" : d < 32 ? "moderata" : d < 42 ? "forte" : "molto forte"; }, minuti = (m) => m < 57 ? `${Math.max(5, Math.round(m / 5) * 5)} minuti` : m < 75 ? "un'ora" : "un'ora e mezza";
function frase() {
  if (scoperto) return "Il radar non arriva in questa zona."; if (errore) return errore; const x = info; if (!x) return "Guardo il radar…";
  const eta = (S.adesso() - fine) / MIN; if (eta > 45) return `Il radar è fermo ${T.alleMin(fuso(), fine)}: da allora le piogge si sono spostate.`; const qn = x.quiNeve ? "neve" : "pioggia", fra = (m) => { const r = m - Math.max(0, eta); return r < 8 ? "da un momento all'altro" : `fra circa ${minuti(r)}`; }, im = S.M && T.imminente(S.M, S.adesso());
  /* il radar vede passare questa, le previsioni sanno se ne arriva altra */
  if (x.qui) return `${maiusc(qn)} ${forza(x.qui)} sopra di te.` + (prova ? "" : x.passa == null ? " Continua almeno per la prossima ora." : im && im.piove && (im.finisce || im.fine) - fine > (x.passa + 40) * MIN ? ` Questa dovrebbe passare ${fra(x.passa)}, ma secondo le previsioni ne arriva altra.` : ` Dovrebbe smettere ${fra(x.passa)}.`);
  /* le previsioni dicono che scende qualcosa e il radar non la vede: fra i monti capita, con quella debole o bassa */
  if (im && im.piove && x.arriva == null && (x.km == null || x.km > 4)) return `Sopra di te il radar non vede niente: se ${im.neve ? "nevica, è neve" : "piove, è pioggia"} debole o troppo bassa per lui.`;
  if (x.km == null) return "Nessuna precipitazione nel raggio di 250 km."; const che = x.neve ? "neve" : "pioggia", d = x.km < 15 ? Math.max(2, x.km) : Math.round(x.km / 5) * 5, dove = `a ${d} km verso ${daDove(x.dove)}`;
  if (!prova && x.arriva != null) return `${maiusc(che)} ${dove}, in arrivo: qui ${fra(x.arriva)}, se non cambia strada.`; return `La ${che} più vicina è ${dove}.` + (prova ? "" : x.km > 90 ? " Per la prossima ora qui niente." : " Passa altrove.");
}
const maiusc = T.maiusc;
const fuso = () => S.M ? S.M.F : orario(Intl.DateTimeFormat().resolvedOptions().timeZone);
/* i prossimi quattro giorni in una frase: quando comincia, quando smette, quando ricomincia */
function frase4() {
  if (Q.V.errore && !Q.V.punti) return Q.V.errore; const M = S.M; if (!M) return "Guardo i prossimi giorni…"; const { F } = M, ora = S.adesso(), al = ora + Q.ORE * ORA, ore = M.ore.filter((o) => o.t > ora - ORA && o.t < al), b = T.tratti(ore, T.piove, 4), poco = ore.filter((o) => o.mm >= .1 && !T.piove(o)), gocce = (o) => `al massimo qualche ${/^neve/.test(o.tipo) ? "fiocco" : "goccia"}`, che = (x) => x.nv > .35 * x.mm ? "neve" : x.mm < 1 ? "qualche goccia" : "pioggia", q = (ms) => T.momento(F, ora, ms);
  if (!b.length) { const [p] = poco; return p ? `Qui ${gocce(p)}${poco[poco.length - 1].t - p.t > 12 * ORA ? " ogni tanto" : `, ${q(p.t)}`}.` : "Qui niente pioggia né neve per i prossimi quattro giorni."; }
  const [x, y] = b, dopo = poco.find((o) => o.t >= x.a), c = che(x), i = q(x.da), f = q(x.a - 1);
  return maiusc(`${x.da <= ora ? `${{ neve: "nevica", pioggia: "piove" }[c] || c} fino a ${f}` : `${c} ${i === f ? i : `da ${i} a ${f}`}`}${y ? `, poi ${che(y) === c ? "di nuovo" : che(y)} ${q(y.da)}` : x.a < al - 10 * ORA ? !dopo ? ", poi asciutto" : /goccia/.test(c) ? `, forse altre ${q(dopo.t)}` : `, poi ${gocce(dopo)}` : ""}.`);
}
function oraParole() { const d = Math.round((t - S.adesso()) / MIN), p = (n) => { const h = Math.floor(n / 60), m = n % 60; return h ? `${h === 1 ? "un'ora" : h + " ore"}${m >= 5 ? ` e ${m}` : ""}` : `${n} min`; }; return t > fine + 30e3 ? (Math.abs(d) < 3 ? "adesso, stima" : d < 0 ? "stima" : `fra ${p(d)}, stima`) : d > -3 ? "adesso" : `${p(-d)} fa`; }

/* ================= comandi ================= */
const ICO = { via: '<path d="M8 5.2v13.6L19 12z"/>', ferma: '<path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"/>' };
function costruisci() {
  box.innerHTML = `<p class="r-frase" aria-live="polite"></p>
  <div class="r-tutto"><div class="r-mappa"><div class="r-tela"></div><button type="button" class="r-apri" aria-label="Apri la mappa del radar a tutto schermo"><span class="r-tasto"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg></span></button>
    <div class="r-alto"><button type="button" class="r-tasto r-qui" aria-label="Torna sulla tua località"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5L12 5l8 6.5V20H4z"/><path d="M10 20v-5h4v5"/></svg></button><button type="button" class="r-tasto r-chiudi" aria-label="Chiudi la mappa"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div></div>
  <div class="r-sotto"><div class="scelte r-modo" role="group" aria-label="Che cosa mostra la mappa"><button type="button" data-m="ore" aria-pressed="true">Adesso</button><button type="button" data-m="giorni" aria-pressed="false">Prossimi 4 giorni</button></div>
    <div class="r-comandi"><button type="button" class="r-gioca" aria-label="Fai scorrere le piogge"><svg viewBox="0 0 24 24" aria-hidden="true">${ICO.via}</svg></button><p class="r-ora"><b></b> <span></span></p></div>
    <div class="r-linea"><canvas aria-hidden="true"></canvas><input type="range" min="${-PRIMA}" max="${DOPO}" step="1" value="0" aria-label="Ora della mappa"></div><div class="r-tacche" aria-hidden="true"><span>−2 ore</span><span>−1 ora</span><span class="u">ultima immagine</span><span>+1 ora</span></div><div class="r-giorni" aria-hidden="true"></div>
    <div class="r-legenda"><span class="r-scala">debole<span class="r-colori"></span>forte</span><span class="r-s"><canvas width="66" height="42" data-m="neve"></canvas>neve</span><span class="r-s r-solo"><canvas width="66" height="42" data-m="stima"></canvas>stima</span><span class="r-s r-solo4"><canvas width="66" height="42" data-m="nuvole"></canvas>nuvole</span><span class="r-s r-neb"><canvas width="66" height="42" data-m="nebbia"></canvas>nebbia</span></div>
    <p class="r-fonti"><a class="r-solo" href="https://www.rainviewer.com/" rel="noopener" target="_blank">RainViewer</a><a class="r-solo4" href="https://open-meteo.com/" rel="noopener" target="_blank">Open-Meteo</a>, <a href="https://openfreemap.org/" rel="noopener" target="_blank">OpenFreeMap</a>, ©&nbsp;<a href="https://www.openstreetmap.org/copyright" rel="noopener" target="_blank">OpenStreetMap</a></p></div></div>`;
  const inp = $("input", box); let mosso = 0; inp.addEventListener("input", () => { ferma(); mosso = Date.now(); vaiA((giorni() ? da : fine) + +inp.value * MIN); });
  /* sull'iPhone la barra segue solo il pallino: così invece basta toccare il punto, o il nome del giorno */
  for (const q of [".r-linea", ".r-giorni"]) $(q, box).addEventListener("click", (e) => { if (Date.now() - mosso < 400 || !(e.clientX || e.clientY)) return; const r = $(".r-linea canvas", box).getBoundingClientRect(), [a, b] = estremi(); if (b > PRIMA * MIN) { ferma(); vaiA(a + clamp((e.clientX - r.left) / r.width) * (b - a)); } });
  $(".r-modo", box).addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) cambia(b.dataset.m); });
  $(".r-gioca", box).addEventListener("click", () => { if (!gioca) return parti(true); ferma(); if (giorni()) vaiA(t); }); $(".r-apri", box).addEventListener("click", apri); $(".r-chiudi", box).addEventListener("click", chiudi); $(".r-qui", box).addEventListener("click", () => { const l = S.luogo(); map?.easeTo({ center: [l.lon, l.lat], zoom: zoom0(), duration: calmo() ? 0 : 600 }); });
  addEventListener("keydown", (e) => { if (grande && e.key === "Escape") chiudi(); }); new ResizeObserver(() => { map?.resize(); linea(); segni(); }).observe($(".r-mappa", box)); colora();
}
function vaiA(x) {
  const [a, z] = estremi(); t = clamp(x, a, z); if (giorni()) return vaiA4(a); if (T0.length && t < T0[0]) t = T0[0]; const inp = $("input", box), F = fuso(), p = oraParole(), o = T.orologio(F, t - 30e3); inp.value = Math.round((t - fine) / MIN); inp.setAttribute("aria-valuetext", `${o}, ${p}`); $(".r-ora b", box).textContent = o; $(".r-ora span", box).textContent = p; map?.triggerRepaint();
}
/* nella previsione accanto all'ora c'è scritto che tempo fa qui. Mentre scorre da sola le parole cambiano ogni tre ore, altrimenti non si leggono */
function vaiA4(a) {
  const F = fuso(), ora = S.adesso(), inp = $("input", box); let x = t; if (gioca) { const d = F.a(t); x = Math.max(a, t - (d.h % 3 * 60 + d.mi) * MIN); } const vicino = Math.abs(x - ora) < VICINO, s = S.M && S.M.statoA(vicino ? ora : x), o = vicino ? "Adesso" : `${maiusc(T.giornoDi(F, ora, x))}, ore ${F.a(x).h}`, p = s ? `qui ${T.NOMI[s.tipo].toLowerCase()}, ${T.gradi(s.T)}` : "previsione";
  inp.value = Math.round((t - a) / MIN); inp.setAttribute("aria-valuetext", `${o}, ${p}`); const b = $(".r-ora b", box), c = $(".r-ora span", box); if (b.textContent !== o) b.textContent = o; if (c.textContent !== p) c.textContent = p; map?.triggerRepaint();
}
function parti(sempre) { if (giorni() ? !Q.V.punti : !fine) return; gioca = sempre ? 2 : 1; prec = 0; attesaFine = 0; if (giorni()) { const [a, b] = estremi(); if (!sempre || t >= b - 30 * MIN) vaiA(a); } else if (sempre && t >= fine + (DOPO - 1) * MIN || (sempre && Math.abs(t - fine) < MIN)) vaiA(fine - PRIMA * MIN); if (!sempre && !giorni()) vaiA(fine - 90 * MIN); tasto(); requestAnimationFrame(passo); }
function ferma() { gioca = false; tasto(); }
function tasto() { const b = $(".r-gioca", box); $("svg", b).innerHTML = gioca ? ICO.ferma : ICO.via; b.setAttribute("aria-label", gioca ? "Ferma" : "Fai scorrere le piogge"); }
/* tre ore in nove secondi, con una piccola sosta sull'ultima immagine vera e una alla fine; quattro giorni in sedici */
function passo(o) {
  if (!gioca) return; if (document.hidden || !inVista) { prec = 0; if (gioca === 1) { ferma(); vaiA(giorni() ? S.adesso() : fine); return; } return void setTimeout(() => requestAnimationFrame(passo), 300); } const dt = prec ? Math.min(60, o - prec) : 0; prec = o; if (giorni()) return passo4(dt);
  if (attesaFine > 0) { attesaFine -= dt; if (attesaFine <= 0) { if (t >= fine + (DOPO - 1) * MIN) { if (gioca === 1) { ferma(); vaiA(fine); return; } vaiA(fine - PRIMA * MIN); } } return void requestAnimationFrame(passo); }
  const p = t, n = t + dt * 20 * MIN / 1000; if (p < fine && n >= fine) { vaiA(fine); attesaFine = 550; } else if (n >= fine + DOPO * MIN) { vaiA(fine + DOPO * MIN); attesaFine = 1100; } else vaiA(n); requestAnimationFrame(passo);
}
function passo4(dt) {
  const [a, b] = estremi(); if (attesaFine > 0) { attesaFine -= dt; if (attesaFine <= 0) { if (gioca === 1) { ferma(); vaiA(S.adesso()); return; } vaiA(a); } } else { vaiA(t + dt * 6 * ORA / 1000); if (t >= b) attesaFine = 1300; } requestAnimationFrame(passo);
}
/* i nomi dei giorni sotto la linea: per intero se ci stanno, altrimenti le prime tre lettere */
function segni() {
  const q = $(".r-giorni", box), W = q ? q.clientWidth : 0; if (!giorni() || !W) return; const F = fuso(), [a, b] = estremi(), s = getComputedStyle(q), c = document.createElement("canvas").getContext("2d"); c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; let h = "";
  for (let g = 0; g < 6; g++) { const x0 = Math.max(a, F.quando(a, g, 0)), x1 = Math.min(b, F.quando(a, g + 1, 0)); if (x1 <= x0) continue; const w = (x1 - x0) / (b - a), n = T.giornoDi(F, a, x0 + MIN), k = [n, g ? T.SETT[F.a(x0 + MIN).sett].slice(0, 3) : ""].find((y) => c.measureText(y).width < w * W - 5); if (k) h += `<span style="left:${((x0 - a) / (b - a) * 100).toFixed(2)}%;width:${(w * 100).toFixed(2)}%">${k}</span>`; }
  q.innerHTML = h;
}
/* la linea del tempo: barre = pioggia proprio sopra casa */
function linea4(c, w, y, v, sc) {
  const F = fuso(), [a, b] = estremi(), X = (ms) => (ms - a) / (b - a) * w; c.strokeStyle = v("--inchiostro2"); c.lineWidth = 3; c.lineCap = "round"; c.beginPath(); c.moveTo(1.5, y); c.lineTo(w - 1.5, y); c.stroke();
  if (S.M) for (const o of S.M.ore) { if (o.t + ORA <= a || o.t >= b || o.mm < .1) continue; const z = 10 * Math.log10(200 * Math.pow(o.mm, 1.6)); let i = 0; while (i < 5 && z >= SOGLIE[i + 1]) i++; const l = X(o.t), q = w / Q.ORE, h = clamp((z - 2) / 44) * (y - 4) + 3; c.globalAlpha = clamp(.4 + o.prob / 100 * .6, .4, 1); c.fillStyle = /^neve/.test(o.tipo) || (o.tipo === "acquaneve" && o.nv > .35 * o.mm) ? NEVE[sc] : TINTE[sc][Math.max(1, i)]; c.fillRect(Math.max(0, l) + .3, y - 3 - h, q - .6, h); }
  c.globalAlpha = 1; c.fillStyle = v("--inchiostro"); for (let g = 1; g < 6; g++) { const x = X(F.quando(a, g, 0)); if (x > 0 && x < w) c.fillRect(x - .75, y - 6, 1.5, 12); }
}
function linea() {
  const cv = $(".r-linea canvas", box); if (!cv) return; const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(3, devicePixelRatio || 1); if (!w) return; cv.width = w * d; cv.height = h * d; const c = cv.getContext("2d"), s = getComputedStyle(document.documentElement), v = (k) => s.getPropertyValue(k).trim(), sc = scuro() ? "scuro" : "chiaro", X = (m) => (m + PRIMA) / (PRIMA + DOPO) * w, y = h / 2; c.scale(d, d); if (giorni()) return linea4(c, w, y, v, sc);
  c.strokeStyle = v("--inchiostro2"); c.lineWidth = 3; c.lineCap = "round"; c.beginPath(); c.moveTo(1.5, y); c.lineTo(X(0), y); c.stroke(); c.setLineDash([.1, 7]); c.beginPath(); c.moveTo(X(0) + 7, y); c.lineTo(w - 1.5, y); c.stroke(); c.setLineDash([]);
  if (casa) for (const [m, x, ne] of casa) { const z = x / 3 - 10; if (z < SOGLIE[0] - 1) continue; let i = 0; while (i < 5 && z >= SOGLIE[i + 1]) i++; const a = clamp((z - 8) / 42) * (y - 4) + 3, b = w / 36 - 1.2; c.globalAlpha = m > 0 ? .6 : 1; c.fillStyle = ne ? NEVE[sc] : TINTE[sc][Math.max(1, i)]; c.fillRect(X(m) - b / 2, y - 3 - a, b, a); }
  c.globalAlpha = 1; c.fillStyle = v("--inchiostro"); c.fillRect(X(0) - 1, y - 6, 2, 12);
}
function colora() {
  const sc = scuro() ? "scuro" : "chiaro"; $(".r-colori", box).innerHTML = TINTE[sc].map((x) => `<i style="background:${x}"></i>`).join(""); linea();
  for (const cv of box.querySelectorAll("canvas[data-m]")) { const c = cv.getContext("2d"), W = 66, H = 42; c.clearRect(0, 0, W, H); if (cv.dataset.m === "neve") { c.fillStyle = NEVE[sc]; c.globalAlpha = .26; c.fillRect(0, 0, W, H); c.globalAlpha = sc === "scuro" ? .96 : .9; for (let j = -1; j < 8; j++) for (let i = -1; i < 10; i++) { c.beginPath(); c.arc(i * 13.6 + (j & 1) * 6.8 + 3, j * 6.8 + 4, 3.5, 0, 7); c.fill(); } c.globalAlpha = 1; } else if (cv.dataset.m === "nuvole") { c.fillStyle = NUVOLE[sc]; c.globalAlpha = sc === "scuro" ? .3 : .28; c.fillRect(0, 0, W / 2, H); c.globalAlpha = sc === "scuro" ? .5 : .55; c.fillRect(W / 2, 0, W / 2, H); c.globalAlpha = 1; } else if (cv.dataset.m === "nebbia") { c.fillStyle = NUVOLE[sc]; c.globalAlpha = .12; c.fillRect(0, 0, W, H); c.globalAlpha = .85; for (let y = 5; y < H; y += 13) c.fillRect(0, y, W, 6); c.globalAlpha = 1; } else { c.fillStyle = TINTE[sc][1]; c.globalAlpha = .34; c.fillRect(0, 0, W, H); c.globalAlpha = 1; c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip(); c.strokeStyle = TINTE[sc][1]; c.lineWidth = 7; for (let x = -50; x < W + 50; x += 18) { c.beginPath(); c.moveTo(x, H + 6); c.lineTo(x + H + 12, -6); c.stroke(); } c.restore(); } }
}
const vernicia = () => { for (const [l, o] of Object.entries(VERNICE(scuro()))) for (const [k, v] of Object.entries(o)) try { map.setPaintProperty(l, k, v); } catch { } };      // se la mappa non è ancora pronta ci pensa "load"
export function tema() { if (!box) return; colora(); if (map) { vernicia(); map.triggerRepaint(); } }

/* ================= a tutto schermo ================= */
/* si parte da vicino; se la pioggia è più lontana la mappa si allarga quanto basta per farla vedere */
const zoom0 = () => { const l = S.luogo(), m = $(".r-mappa", box), w = Math.min(m.clientWidth || 390, (m.clientHeight || 340) * 1.15), km = info && info.km, k = giorni() ? (grande ? 430 : 330) : grande ? clamp((km ?? 225) * 2.2, 330, 600) : km != null && km < 225 ? clamp(km * 2.2, 235, 460) : 235; return clamp(Math.log2(40075 * Math.cos(l.lat * Math.PI / 180) * w / (512 * k)), 4.6, 9); };
const altri = () => { const o = []; for (let n = box; n && n !== document.body; n = n.parentElement) for (const x of n.parentElement.children) if (x !== n && !/SCRIPT|DIALOG/.test(x.tagName)) o.push(x); return o; };
function apri() {
  /* il posto nella pagina resta occupato, così chiudendo ci si ritrova dov'era */
  if (grande || !map) return; grande = true; salto = scrollY; box.parentElement.style.minHeight = box.parentElement.offsetHeight + "px"; box.classList.add("grande"); if (W.per !== idN) { map.setMaxBounds(null); chiediLargo(); } else confini(); document.documentElement.classList.add("ferma"); for (const x of altri()) x.inert = true; map.resize(); const l = S.luogo(); map.jumpTo({ center: [l.lon, l.lat], zoom: zoom0() });
  for (const k of ["dragPan", "scrollZoom", "touchZoomRotate", "doubleClickZoom", "keyboard"]) map[k].enable(); map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation?.(); $(".r-chiudi", box).focus({ preventScroll: true }); if (window.CloseWatcher) try { chiudo = new CloseWatcher(); chiudo.onclose = () => { chiudo = null; chiudi(); }; } catch { } linea();
}
function chiudi() {
  if (!grande) return; grande = false; box.classList.remove("grande"); box.parentElement.style.minHeight = ""; confini(); document.documentElement.classList.remove("ferma"); for (const x of altri()) x.inert = false; const c = chiudo; chiudo = null; c?.destroy();
  for (const k of ["dragPan", "scrollZoom", "touchZoomRotate", "doubleClickZoom", "keyboard"]) map[k].disable(); map.resize(); const l = S.luogo(); map.jumpTo({ center: [l.lon, l.lat], zoom: zoom0() }); $(".r-apri", box).focus({ preventScroll: true }); scrollTo({ top: salto, behavior: "instant" }); linea();
}

/* ================= avvio e dati ================= */
const libreria = () => window.maplibregl ? Promise.resolve() : new Promise((si, no) => { const s = document.createElement("script"); s.src = LIB; s.integrity = FIRMA; s.crossOrigin = "anonymous"; s.onload = () => si(); s.onerror = () => { s.remove(); no(new Error("mappa non disponibile")); }; document.head.append(s); });
function creaMappa() {
  const l = S.luogo(), M = window.maplibregl; map?.remove(); G.P = G.U = W.U = G.zero = null; tele.clear(); W.tele.clear(); W.T = []; W.per = -1;
  map = S.mappa = new M.Map({ container: $(".r-tela", box), style: stile(), center: [l.lon, l.lat], zoom: zoom0(), minZoom: 4.4, maxZoom: 10.5, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, fadeDuration: 150, renderWorldCopies: false, maxTileCacheSize: 60, localIdeographFontFamily: false });
  for (const k of ["dragPan", "scrollZoom", "touchZoomRotate", "doubleClickZoom", "keyboard", "boxZoom"]) map[k].disable();
  const e = document.createElement("div"); e.className = "r-casa"; e.innerHTML = '<svg viewBox="0 0 34 40" aria-hidden="true"><path class="o" d="M17 39.2L11.2 31H4V13.2L17 2.2l13 11V31h-7.2z"/><path class="f" d="M12 15h10v10.4H12z"/><path class="c" d="M17 15v10.4M12 19.8h10"/></svg>'; casaEl = new M.Marker({ element: e, anchor: "bottom" }).setLngLat([l.lon, l.lat]).addTo(map);
  map.on("load", () => { vernicia(); map.addLayer(strato, "paesi"); confini(); $(".r-tela", box).classList.add("si"); }); map.on("error", (x) => console.warn("mappa:", x.error && x.error.message)); map.on("webglcontextrestored", () => setTimeout(() => { creaMappa(); chiedi(); }, 50));
}
/* fuori dal riquadro del radar non c'è niente da vedere: la mappa non ci va */
function confini() { const q = giorni() ? Q.V.area : grande && W.area || area; if (!map || !q) return; const la = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI, lo = (x) => x * 360 - 180; map.setMaxBounds([[lo(q.x0), la(q.y0 + q.lato)], [lo(q.x0 + q.lato), la(q.y0)]]); }
function chiedi() { const l = S.luogo(); if (!elenco || !l) return; op.postMessage({ id: ++idN, lat: l.lat, lon: l.lon, host: elenco.host, past: elenco.radar.past.slice(-13) }); if (grande) chiediLargo(); }
function chiediLargo() { const l = S.luogo(); if (!elenco || !l) return; W.per = idN; op.postMessage({ largo: true, id: idN, lat: l.lat, lon: l.lon, host: elenco.host, past: elenco.radar.past.slice(-13) }); }
function arrivaLargo(x) {
  if (x.area) { if (!W.area || W.area.x0 !== x.area.x0 || W.area.y0 !== x.area.y0) { W.butta = true; W.T = []; W.moto = W.U = null; } W.area = x.area; confini(); }
  if (x.rg) { W.grezze.set(x.t, x.rg); if (!W.T.includes(x.t)) W.T = [...W.T, x.t].sort((a, b) => a - b).slice(-13); } if (x.moto) { W.moto = x.moto; W.nuovoMoto = true; } map?.triggerRepaint();
}
const MUTO = () => navigator.onLine ? "Il radar non risponde. Riprovo fra poco." : "Senza rete il radar non si vede.";
async function aggiorna() {
  try { const r = await fetch(ELENCO); if (!r.ok) throw new Error(r.status); const e = await r.json(); oraElenco = Date.now(); if (elenco && e.generated === elenco.generated && !errore) return; elenco = e; errore = ""; chiedi(); }
  catch { if (!fine) { errore = MUTO(); scrivi(); } }
}
function scrivi() { const f = T.lega(giorni() ? frase4() : frase()), p = $(".r-frase", box); if (p.textContent !== f) p.textContent = f; box.classList.toggle("scoperto", scoperto); }
function arriva(e) {
  const x = e.data; if ("quote" in x) { if (x.quote) { Q.terreno(x); map?.triggerRepaint(); } return; } if (x.id !== idN) return; if (x.largo) return arrivaLargo(x);
  if (x.area) { const k = area && area.x0 === x.area.x0 && area.y0 === x.area.y0; if (!k) { G.butta = true; T0 = []; } area = x.area; confini(); }
  if (x.scoperto) { scoperto = true; scrivi(); }
  if (x.rg) { grezze.set(x.t, x.rg); if (!T0.includes(x.t)) T0 = [...T0, x.t].sort((a, b) => a - b); const eraFine = !fine || Math.abs(t - fine) < 30e3; if (x.t > fine) { fine = x.t; if (eraFine && !giorni()) t = fine; } if (T0.length > 13) T0 = T0.slice(-13); if (!giorni()) vaiA(t); }
  if (x.moto) { G.moto = x.moto; G.nuovoMoto = true; prova = false; casa = x.casa; linea(); visto = true; avviaUna(); map?.triggerRepaint(); }
  if (x.info) { const era = zoom0(); info = x.info; S.dalRadar = { ...info, fine }; S.pagina(["pioggia"]); scrivi(); const ora = zoom0(); if (map && !grande && !giorni() && Math.abs(era - ora) > .08) map.easeTo({ zoom: ora, duration: calmo() ? 0 : 900 }); }
  if (x.errore) { errore = MUTO(); if (!info) scrivi(); setTimeout(() => { if (errore) aggiorna(); }, 30000); }
}
/* la prima volta che si vede, e solo se c'è qualcosa da vedere, le piogge scorrono da sole */
function avviaUna() { if (giorni()) return avvia4(); if (unaVolta || !visto || !inVista || calmo() || !info || info.piena < .004 || !map || !map.getLayer("radar")) return; unaVolta = true; setTimeout(() => { if (!gioca && Math.abs(t - fine) < MIN) parti(false); }, 700); }
/* ================= adesso o prossimi giorni ================= */
function cambia(m) {
  if (m === modo) return; ferma(); modo = m; box.classList.toggle("giorni", giorni()); for (const b of box.querySelectorAll(".r-modo button")) b.setAttribute("aria-pressed", b.dataset.m === m);
  const i = $("input", box); if (giorni()) { da = Math.floor(S.adesso() / ORA) * ORA; i.min = 0; i.max = Q.ORE * 60; i.step = 15; t = S.adesso(); prossimi(); } else { i.min = -PRIMA; i.max = DOPO; i.step = 1; t = fine; if (Date.now() - oraElenco > 2 * MIN) aggiorna(); }
  confini(); const l = S.luogo(); map?.easeTo({ center: [l.lon, l.lat], zoom: zoom0(), duration: calmo() ? 0 : 700 }); if (giorni() || fine) vaiA(t); else $(".r-ora b", box).textContent = $(".r-ora span", box).textContent = ""; segni(); linea(); scrivi();
}
function prossimi() { const l = S.luogo(); if (!l || !giorni()) return; Q.casa(S.M); Q.chiedi(l, op, () => { if (!giorni()) return; scrivi(); box.classList.toggle("nebbia", Q.V.nebbia); map?.triggerRepaint(); avvia4(); if (Q.V.errore && navigator.onLine) setTimeout(prossimi, Math.max(1000, Q.V.riprova - Date.now() + 500)); }); confini(); }
/* la prima volta i quattro giorni scorrono da soli, poi si torna ad adesso */
function avvia4() { if (vista4 === Q.V.per || !inVista || calmo() || !Q.V.punti || !map || !map.getLayer("radar")) return; vista4 = Q.V.per; setTimeout(() => { if (giorni() && !gioca && Math.abs(t - S.adesso()) < 20 * MIN) parti(false); }, 900); }
/* l'app resta aperta per ore: la linea riparte sempre da adesso */
function avanza() { const x = Math.floor(S.adesso() / ORA) * ORA; if (x !== da) { if (Math.abs(t - da) < ORA) t = S.adesso(); da = x; segni(); linea(); } prossimi(); }
/* previsioni nuove per la pagina: cambiano anche la frase e le barre */
export function nuovi() { if (!box || !giorni()) return; prossimi(); if (!gioca) vaiA(t); segni(); linea(); scrivi(); }
export function vai() {
  if (!box) return; const l = S.luogo(); ferma(); info = S.dalRadar = null; prova = true; scoperto = false; casa = null; errore = ""; G.moto = null; G.U = null; unaVolta = visto = false; fine = 0; T0 = []; G.butta = true; grezze.clear(); if (giorni()) { da = Math.floor(S.adesso() / ORA) * ORA; t = S.adesso(); prossimi(); vaiA(t); segni(); } scrivi(); linea(); if (map) { map.setMaxBounds(null); casaEl.setLngLat([l.lon, l.lat]); map.jumpTo({ center: [l.lon, l.lat], zoom: zoom0() }); } if (elenco && Date.now() - oraElenco < 4 * MIN) chiedi(); else aggiorna();
}
export function avvia(b) {
  box = b; costruisci(); scrivi(); op = new Worker(new URL("./radar-worker.js", import.meta.url), { type: "module" }); op.onmessage = arriva; op.onerror = (e) => console.warn("radar:", e.message);
  libreria().then(creaMappa).catch(() => { box.classList.add("senza-mappa"); }); aggiorna();
  new IntersectionObserver((v) => { inVista = v[v.length - 1].intersectionRatio > .45 || grande; avviaUna(); }, { threshold: [0, .45, .8] }).observe($(".r-mappa", box));
  setInterval(() => { if (!document.hidden) { aggiorna(); if (giorni()) avanza(); if (!gioca) vaiA(t); scrivi(); } }, 2 * MIN); addEventListener("online", () => setTimeout(() => { aggiorna(); prossimi(); }, 800)); document.addEventListener("visibilitychange", () => { if (document.hidden) return; if (Date.now() - oraElenco > 2 * MIN) aggiorna(); if (giorni()) avanza(); });
}
