/* MeteoAle 2 · I prossimi quattro giorni sulla mappa
   Il radar vede solo quello che cade adesso. Per dopo si chiede a Open-Meteo la previsione di 13×13 punti intorno alla località, uno ogni 35 km:
   pioggia, nuvole, nebbia e quota della neve, ora per ora. Fra un punto e l'altro la mappa passa con curve morbide: le macchie sono larghe di proposito,
   perché a quattro giorni i modelli non sono più precisi di così. Pioggia e neve invece si dividono sul terreno vero: nevica in quota, piove in valle. */
import { json, nebbiaDa } from "./dati.js";
import { chiave } from "./stato.js";

/* il servizio gratuito conta un punto come una richiesta, e ne accetta 600 al minuto da ogni connessione: 169 lasciano posto anche al resto dell'app */
const ORA = 3600e3, RAD = Math.PI / 180, N = 13, KM = 460, DURA = 90 * 60e3, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ORE = 96;
/* quello che si sa adesso. "per" è la località a cui appartengono i dati; punti = N × N × ore × 4: pioggia, limite della neve (km), nuvole, nebbia */
export const V = { per: "", area: null, t0: 0, n: 0, punti: null, quando: 0, errore: "", riprova: 0, troppe: 0, chiede: "", terra: null, nebbia: false, app: null };
const mx = (lon) => (lon + 180) / 360, my = (lat) => (1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2;

/* ================= dati ================= */
const PUNTO = (a, i, j) => [(Math.atan(Math.sinh(Math.PI * (1 - 2 * (a.y0 + (j + .5) / N * a.lato)))) / RAD).toFixed(2), ((a.x0 + (i + .5) / N * a.lato) * 360 - 180).toFixed(2)];
/* il punto in mezzo è proprio la località: lì la mappa dice la stessa cosa del resto dell'app */
export function posto(l) {
  const k = chiave(l); if (V.per === k) return; const lato = KM / (40075 * Math.cos(l.lat * RAD));
  Object.assign(V, { per: k, area: { x0: mx(l.lon) - lato / 2, y0: my(l.lat) - lato / 2, lato }, punti: null, grezzi: null, terra: null, quando: 0, errore: "", riprova: 0, troppe: 0 });
}
/* la previsione della mappa resta sul telefono: se si riapre l'app entro 90 minuti non si scarica di nuovo, e se la rete manca vale ancora per quattro ore
   (per questo se ne chiede qualche ora in più). Si tengono le ultime tre località */
const MEMORIA = "meteoale-giorni-1", IN_PIU = 6, RISERVA = 4 * ORA;
async function inMemoria(u) { try { const x = await (await caches.open(MEMORIA)).match(u); return x ? { quando: +x.headers.get("x-quando") || 0, r: await x.json() } : null; } catch { return null; } }
async function ricorda(u, r) { try { const c = await caches.open(MEMORIA); await c.put(u, new Response(JSON.stringify(r), { headers: { "x-quando": String(Date.now()) } })); for (const x of (await c.keys()).slice(0, -3)) await c.delete(x); } catch { } }
/* scarica se serve. "fatto" viene chiamata quando c'è qualcosa di nuovo, anche solo un errore da dire */
export async function chiedi(l, op, fatto) {
  posto(l); const k = V.per, a = V.area; if (V.chiede === k || (V.punti && Date.now() - V.quando < DURA) || Date.now() < V.riprova) return; V.chiede = k;
  if (!V.terra) op.postMessage({ quote: true, per: k, ...a });
  const la = [], lo = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const [y, x] = PUNTO(a, i, j); la.push(y); lo.push(x); }
  /* il quarto d'ora non serve alla mappa: ma se lo si chiede, Open-Meteo sceglie per la pioggia lo stesso modello della previsione principale */
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&hourly=precipitation,snowfall,cloud_cover_low,cloud_cover_mid,cloud_cover_high,freezing_level_height,weather_code,relative_humidity_2m,visibility&minutely_15=precipitation&forecast_minutely_15=1&past_hours=2&forecast_hours=${ORE + IN_PIU}&timeformat=unixtime&timezone=GMT`;
  const pronta = (r, quando) => { V.grezzi = r; V.quando = quando; V.errore = ""; V.troppe = 0; prepara(); }, m = await inMemoria(u), eta = m ? Date.now() - m.quando : 1e15;
  try {
    if (V.per !== k) return; if (eta < DURA) pronta(m.r, m.quando);
    else { const r = await json(u, 20000); if (!Array.isArray(r) || r.length !== N * N) throw new Error("previsione incompleta"); ricorda(u, r); if (V.per !== k) return; pronta(r, Date.now()); }
  } catch (e) {
    if (V.per !== k) return; console.warn("prossimi giorni:", e.message); if (eta < RISERVA) { pronta(m.r, m.quando); V.riprova = Date.now() + 61e3; fatto(); return; }
    const troppe = /^429/.test(e.message); V.riprova = Date.now() + (troppe ? (V.troppe++ ? 300e3 : 61e3) : navigator.onLine ? 20e3 : 0);
    V.errore = troppe ? "Il servizio meteo chiede di aspettare un po': poi la mappa arriva da sola." : navigator.onLine ? "La mappa dei prossimi giorni non risponde. Riprovo fra poco." : "Senza rete la mappa dei prossimi giorni non si vede.";
  } finally { if (V.chiede === k) V.chiede = ""; }
  fatto();
}
/* le quote del terreno arrivano dal programma del radar (metri divisi per 20, un punto ogni 850 metri circa) */
export function terreno(x) { if (x.per !== V.per) return; V.terra = x; V.nuovaTerra = true; if (V.grezzi) prepara(); }
const altezza = (i, j) => { const q = V.terra, a = V.area, x = Math.round((a.x0 + (i + .5) / N * a.lato - q.x0) / q.lx * q.w - .5), y = Math.round((a.y0 + (j + .5) / N * a.lato - q.y0) / q.ly * q.h - .5); return q.quote[clamp(y, 0, q.h - 1) * q.w + clamp(x, 0, q.w - 1)] * 20; };

/* curve che passano esattamente dai punti: si trovano i pesi giusti riga per riga, poi colonna per colonna */
const CP = [1 / 5]; for (let i = 1; i < N; i++) CP[i] = 1 / ((i === N - 1 ? 5 : 4) - CP[i - 1]);
function pesi(v, da, passo) { let d = v[da] = v[da] * 6 * CP[0]; for (let i = 1, o = da + passo; i < N; i++, o += passo) d = v[o] = (v[o] * 6 - d) * CP[i]; for (let i = N - 2, o = da + i * passo; i >= 0; i--, o -= passo) d = v[o] -= CP[i] * d; }
/* asciutto vale molto meno della pioggerella più debole: così il bordo della macchia cade a metà strada fra un punto asciutto e uno bagnato, e non addosso a quello bagnato */
const pioggia = (mm) => mm < .1 ? 0 : clamp((10 * Math.log10(200 * Math.pow(mm, 1.6)) + 35) / 95);
const coperto = (b, m, a) => 1 - (1 - b) * (1 - .8 * m) * (1 - .38 * a);
/* le ore dell'app per la località: nel punto in mezzo valgono loro */
export function casa(M) { if (V.app === M) return; V.app = M; if (V.grezzi) prepara(); }
/* uno strato per ora, con le stesse regole del resto dell'app: la pioggia che cade da quell'ora alla successiva, nuvole e nebbia al suo inizio.
   Così a mappa ferma, sopra casa, si vede proprio il tempo scritto accanto all'ora */
function prepara() {
  const r = V.grezzi, H = r[0].hourly.time.length - 1, v = new Float32Array(N * N * H * 4), qui = V.app && chiave(V.app.luogo) === V.per ? new Map(V.app.ore.map((o) => [o.t, o])) : null; let quanta = 0;
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
    const h = r[k].hourly, q = V.terra ? altezza(i, j) : r[k].elevation || 0, mio = k === (N * N - 1) / 2 && qui, nebbia = (t) => nebbiaDa(h.weather_code[t], h.precipitation[t] || 0, h.relative_humidity_2m[t] || 0, h.visibility[t] ?? 20000);
    for (let t = 0; t < H; t++) {
      const o = (t * N * N + k) * 4, d = t + 1, a = mio && mio.get(h.time[t] * 1000), mm = a ? a.mm : h.precipitation[d] || 0, z0 = h.freezing_level_height[t] ?? 2500, z1 = h.freezing_level_height[d] ?? z0;
      const ne = mm < .1 ? 0 : a && a.tipo !== "acquaneve" ? +/^neve/.test(a.tipo) : clamp((a ? a.nv : h.snowfall[d] || 0) / .7 / mm), neb = mm >= .1 ? 0 : a ? a.neb : nebbia(t), si = neb > .55;
      /* i fiocchi arrivano circa 200 metri sotto lo zero termico; se in quel punto il modello dice neve più in basso (o pioggia più in alto), vale lui */
      let lim = (z0 + z1) / 2 - 200; if (mm >= .1) lim = ne >= .5 ? Math.min(lim, q - 150) : Math.max(lim, q + 150);
      v[o] = pioggia(mm); v[o + 1] = lim / 1000; v[o + 2] = a ? coperto(a.basse, a.medie, a.alte) : coperto((h.cloud_cover_low[t] || 0) / 100, (h.cloud_cover_mid[t] || 0) / 100, (h.cloud_cover_high[t] || 0) / 100); v[o + 3] = si ? .8 : neb * .55; if (si) quanta++;
      if (!V.terra) v[o + 1] = ne >= .5 ? -1 : 1;                                    // senza le quote del terreno decide il punto più vicino
    }
  }
  for (let t = 0; t < H; t++) for (let c = 0; c < 4; c++) { const o = t * N * N * 4 + c; for (let i = 0; i < N; i++) pesi(v, o + i * N * 4, 4); for (let i = 0; i < N; i++) pesi(v, o + i * 4, N * 4); }
  V.punti = v; V.n = H; V.nebbia = quanta > H * N * N * .004; V.t0 = r[0].hourly.time[0] * 1000; V.nuovi = true;
}

/* ================= disegno ================= */
const VS = `#version 300 es
in vec2 a; uniform mat4 M; uniform vec3 R; out vec2 p; void main(){ p = a; gl_Position = M * vec4(R.xy + a * R.z, 0., 1.); }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2D; precision highp sampler2DArray; in vec2 p; out vec4 o;
uniform sampler2DArray A; uniform sampler2D E; uniform float N, f, px, S[6], buio; uniform vec2 org, k; uniform vec3 C[6], Cn, Cv; uniform vec4 Q;
vec4 morbida(float s){ vec2 x = p * N - .5, i = floor(x), q = x - i, q2 = q * q, q3 = q2 * q, w0 = (1. - 3. * q + 3. * q2 - q3) / 6., w1 = (4. - 6. * q2 + 3. * q3) / 6., w3 = q3 / 6., w2 = 1. - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, a = (i - .5 + w1 / g0) / N, b = (i + 1.5 + w3 / g1) / N;
  return g0.y * (g0.x * texture(A, vec3(a, s)) + g1.x * texture(A, vec3(b.x, a.y, s))) + g1.y * (g0.x * texture(A, vec3(a.x, b.y, s)) + g1.x * texture(A, vec3(b, s))); }
void main(){
  vec4 v = mix(morbida(k.x), morbida(k.y), f); float d = v.r * 95. - 35., w = fwidth(d) * .75 + .05, al = smoothstep(S[0] - w, S[0] + w, d);
  /* nuvole: due velature, alle soglie che nel resto dell'app si chiamano "nuvoloso" e "coperto" */
  float wq = fwidth(v.b) * .75 + .004, nu = .5 * smoothstep(.38 - wq, .38 + wq, v.b) + .5 * smoothstep(.72 - wq, .72 + wq, v.b), an = nu * mix(.42, .36, buio);
  /* nebbia: righe orizzontali, come nell'icona */
  float wn = fwidth(v.a) * .75 + .01, y = abs(fract((gl_FragCoord.y - org.y) / px / 5.6) - .5) * 2., sy = 1.2 / px / 5.6 * 2.; an = mix(an, max(an, mix(.12, .78, smoothstep(.56 - sy, .56 + sy, y))), smoothstep(.4 - wn, .4 + wn, v.a));
  vec3 c = C[0]; for (int i = 1; i < 6; i++) c = mix(c, C[i], smoothstep(S[i] - w, S[i] + w, d)); float a = al * mix(.8, .93, smoothstep(14., 36., d));
  /* neve dove il terreno è più alto del limite: puntini, più grossi dove nevica forte */
  float z = texture(E, p * Q.zw + Q.xy).r * 5.1, n = smoothstep(-.07, .07, z - v.g);
  if (n * al > .001) { vec2 g = mat2(.7071, -.7071, .7071, .7071) * (gl_FragCoord.xy - org) / px / 6.4, e = fract(g) - .5; float r = mix(.2, .47, smoothstep(12., 38., d)), s = .5 / px / 6.4 * 2.; float pt = smoothstep(r + s, r - s, length(e)); c = mix(c, Cn, n); a = mix(a, al * mix(.26, buio > .5 ? .96 : .9, pt), n); }
  o = vec4(c * a + Cv * an * (1. - a), a + an * (1. - a));
}`;
const G = {};
/* scheda grafica nuova (o ritrovata dopo che il telefono l'aveva tolta): si ricomincia da capo */
export function scheda(g) {
  const P = g.createProgram(); for (const [ti, s] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS]]) { const x = g.createShader(ti); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) console.error("prossimi giorni:", g.getShaderInfoLog(x)); g.attachShader(P, x); }
  g.bindAttribLocation(P, 0, "a"); g.linkProgram(P); G.P = P; G.u = {}; for (const k of ["M", "R", "A", "E", "N", "f", "k", "px", "S", "buio", "org", "C", "Cn", "Cv", "Q"]) G.u[k] = g.getUniformLocation(P, k);
  G.A = G.E = null; V.nuovi = !!V.punti; V.nuovaTerra = !!V.terra;
}
const liscio = (g, tipo) => { for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(tipo, k, v); };
/* c = colori e misure che la mappa usa già per il radar. A mappa ferma si vede un'ora intera, senza mescolarla con la prossima: quando il dito si sposta
   si scivola da un'ora all'altra. Risponde "sì" finché sta ancora scivolando */
let xv = null, prima = 0;
export function disegna(g, va, M, t, c) {
  if (!G.P || !V.punti || !V.area) return false; if (V.nuovi) xv = null; g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
  g.activeTexture(g.TEXTURE0); if (V.nuovi || !G.A) { if (G.A) g.deleteTexture(G.A); G.A = g.createTexture(); g.bindTexture(g.TEXTURE_2D_ARRAY, G.A); g.texImage3D(g.TEXTURE_2D_ARRAY, 0, g.RGBA16F, N, N, V.n, 0, g.RGBA, g.FLOAT, V.punti); liscio(g, g.TEXTURE_2D_ARRAY); V.nuovi = false; }
  if (V.nuovaTerra || !G.E) { if (G.E) g.deleteTexture(G.E); G.E = g.createTexture(); g.bindTexture(g.TEXTURE_2D, G.E); const q = V.terra; g.texImage2D(g.TEXTURE_2D, 0, g.R8, q ? q.w : 1, q ? q.h : 1, 0, g.RED, g.UNSIGNED_BYTE, q ? q.quote : new Uint8Array(1)); liscio(g, g.TEXTURE_2D); V.nuovaTerra = false; }
  const u = G.u, a = V.area, q = V.terra, vero = clamp((t - V.t0) / ORA, 0, V.n - 1), meta = c.ferma ? Math.floor(vero + 1e-6) : vero, adesso = performance.now(), dt = adesso - prima; prima = adesso;
  xv = xv == null || !c.ferma || c.calmo || Math.abs(meta - xv) > 3 ? meta : meta + (xv - meta) * Math.exp(-(dt > 100 ? 16 : dt) / 55); if (Math.abs(meta - xv) < .01) xv = meta; const x = xv, i = Math.min(V.n - 2, Math.floor(x));
  g.useProgram(G.P); g.bindVertexArray(va); g.uniformMatrix4fv(u.M, false, new Float32Array(M)); g.uniform3f(u.R, a.x0, a.y0, a.lato); g.uniform1f(u.N, N); g.uniform2f(u.k, i, i + 1); g.uniform1f(u.f, x - i); g.uniform1f(u.px, c.px); g.uniform1f(u.buio, c.buio); g.uniform2f(u.org, ...c.org); g.uniform1fv(u.S, c.S); g.uniform3fv(u.C, c.C); g.uniform3fv(u.Cn, c.Cn); g.uniform3fv(u.Cv, c.Cv);
  if (q) g.uniform4f(u.Q, (a.x0 - q.x0) / q.lx, (a.y0 - q.y0) / q.ly, a.lato / q.lx, a.lato / q.ly); else g.uniform4f(u.Q, 0, 0, 1, 1);
  g.bindTexture(g.TEXTURE_2D_ARRAY, G.A); g.uniform1i(u.A, 0); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, G.E); g.uniform1i(u.E, 1);
  g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.disable(g.DEPTH_TEST); g.disable(g.STENCIL_TEST); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D_ARRAY, null); g.bindVertexArray(null); return xv !== meta;
}
