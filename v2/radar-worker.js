/* MeteoAle 2 · Radar, in secondo piano
   Le immagini del radar (RainViewer) arrivano già colorate: qui si torna indietro dai colori all'intensità vera, poi si misura come si
   spostano le piogge confrontando due ore di immagini. Così la mappa le fa scorrere invece di farle saltare, e si può dire fra quanto arrivano. */
import { leggiPng } from "./orizzonte.js";
const PIOGGIA = "6361591466635a1969665c1e6c685d246f6b5f29726e612e75706234787364397c75653e7f786744827b6949857d6a4e88806c548b826d598e856f5e928871649e93756eaa9e7978b6a97e82c2b4828ccec08796d2c48ba0d6c88faadacc93b4ded097be88ddeeff6cd1ebff51c5e8ff36bae5ff1baee2ff00a3e0ff009ad5ff0091caff0088bfff007fb4ff0077aaff0070a3ff00699cff006295ff005b8eff005588ff005180ff004e78ff004a70ff004768ffffee00ffffe000ffffd200ffffc500ffffb700ffffaa00ffff9f00ffff9500ffff8b00ffff8100ffff4400fff23600ffe62800ffd91b00ffcd0d00ffc10000ffa80000ff8f0000ff760000ff5d0000ffffaaffffff9fffffff95ffffff8bffffff81ffffff77ffffff6cffffff62ffffff58ffffff4effffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff00ff00ff";
const NEVE = "cfffff00ceffff0ccdffff19ccffff26cbffff33cbffff3fcaffff4cc9ffff59c8ffff66c7ffff72c7ffff7fc6ffff8cc5ffff99c4ffffa5c3ffffb2c3ffffbfc2ffffccc1ffffd8c0ffffe5bffffff2bfffffffb8f8ffffb2f2ffffabebffffa5e5ffff9fdfffff98d8ffff92d2ffff8bcbffff85c5ffff7fbfffff78b8ffff72b2ffff6babffff65a5ffff5f9fffff5b9bffff5898ffff5595ffff5292ffff4f8fffff4b8bffff4888ffff4585ffff4282ffff3f7fffff3b7bffff3878ffff3575ffff3272ffff2f6fffff2b6bffff2868ffff2565ffff2262ffff1f5fffff1b5bffff1858ffff1555ffff1252ffff0f4fffff0c4bffff0948ffff0645ffff0242ffff003fffff003bffff0038ffff0035ffff0032ffff002fffff002bffff0028ffff0025ffff0022ffff001fffff001bffff0018ffff0015ffff0012ffff000fffff000cffff0009ffff0006ffff0002ffff0000ffff";
const D0 = -10, Z = 6, L = 512, N = 704, RAD = Math.PI / 180;                 // riquadri da 512 punti, ritaglio di 704 punti (circa 600 km)
export const LATO = N;
const Z2 = 4;                                                                   // sguardo da lontano, solo per la mappa a tutto schermo: 512 punti, circa 1.700 km
/* colore → intensità: 3 livelli per dBZ, a partire da −10 dBZ. La neve va in un canale a parte */
const TAV = new Map(); for (const [s, n] of [[PIOGGIA, 0], [NEVE, 256]]) for (let i = 0; i * 8 < s.length; i++) { const k = parseInt(s.substr(i * 8, 8), 16), v = Math.min(255, Math.max(0, (D0 + i + 10) * 3)); if ((k & 255) > 0 && !TAV.has(k)) TAV.set(k, v | n); }
export const dbz = (v) => v / 3 - 10, mmh = (v) => v < 45 ? 0 : Math.pow(Math.pow(10, dbz(v) / 10) / 200, 1 / 1.6);

const mx = (lon) => (lon + 180) / 360, my = (lat) => (1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2;
const ram = new Map(); let zona = "", giro = 0;
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
/* RainViewer è gratuito fino a 100 richieste al minuto: se si passa da una località all'altra in fretta, si aspetta e si riprova */
async function prendi(url, io) { for (let n = 0; ; n++) { const r = await fetch(url); if (r.ok) return r; if ((r.status !== 429 && r.status < 500) || n >= 5 || io !== giro) throw new Error("radar " + r.status); await dorme(r.status === 429 ? 12000 : 1500 * (n + 1)); if (io !== giro) throw new Error("superato"); } }
/* un istante: i riquadri che servono, decodificati e ritagliati intorno alla località. Due canali: pioggia e neve */
async function istante(url, A, io) {
  const N = A.n, out = new Uint8Array(N * N * 2);
  await Promise.all(A.pezzi.map(async ([dx, dy]) => {
    const r = await prendi(`${url}/${L}/${A.z}/${A.tx + dx}/${A.ty + dy}/2/0_1.png`, io);
    const { px } = await leggiPng(await r.arrayBuffer()), ox = dx * L - A.cx, oy = dy * L - A.cy; let ult = -1, val = 0;
    for (let y = Math.max(0, -oy); y < L && y + oy < N; y++) for (let x = Math.max(0, -ox); x < L && x + ox < N; x++) {
      const i = (y * L + x) * 4, a = px[i + 3]; if (!a) continue; const c = px[i] * 16777216 + px[i + 1] * 65536 + px[i + 2] * 256 + a; if (c !== ult) { ult = c; val = TAV.get(c) ?? 0; }
      const o = ((y + oy) * N + x + ox) * 2; if (val & 256) out[o + 1] = val & 255; else out[o] = val;
    }
  }));
  return out;
}
/* media a blocchi, per i conti sul movimento */
function piccola(rg, q, N) { const n = N / q, o = new Float32Array(n * n); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 2; o[((y / q) | 0) * n + ((x / q) | 0)] += Math.max(rg[i], rg[i + 1]); } for (let i = 0; i < o.length; i++) o[i] /= q * q * 255; return o; }

/* ---------- movimento ----------
   Per 7×7 punti della mappa si cerca di quanto bisogna spostare l'immagine di mezz'ora prima per ritrovare quella dopo. Si sommano gli errori
   di tutte le coppie: viene un campo solo, stabile, in punti ogni 10 minuti. */
export const NODI = 7;
export function movimento(F, passo = 3, N = LATO) {
  const n8 = N / 8, n4 = N / 4, a8 = F.map((f) => piccola(f, 8, N)), a4 = F.map((f) => piccola(f, 4, N)), out = new Float32Array(NODI * NODI * 2), peso = new Float32Array(NODI * NODI), R = 10, W = 11, lag = Math.min(passo, F.length - 1); if (lag < 1) return { u: out, peso: 0 };
  const cerca = (S, n, cx, cy, w, r, u0, v0) => {
    const k = 2 * r + 1, E = new Float64Array(k * k), V = new Float64Array(k * k); let en = 0;
    for (let t = 0; t + lag < S.length; t++) {
      const a = S[t], b = S[t + lag], pt = 1 + t / S.length;
      for (let y = Math.max(0, cy - w); y <= Math.min(n - 1, cy + w); y++) for (let x = Math.max(0, cx - w); x <= Math.min(n - 1, cx + w); x++) {
        const p = a[y * n + x], pp = p * p * pt; en += pp;
        for (let j = -r; j <= r; j++) { const yy = y + v0 + j; if (yy < 0 || yy >= n) continue; for (let i = -r; i <= r; i++) { const xx = x + u0 + i; if (xx < 0 || xx >= n) continue; const d = p - b[yy * n + xx], h = (j + r) * k + i + r; E[h] += d * d * pt; V[h] += pp; } }
      }
    }
    if (en < 1e-3) return null;
    /* vicino al bordo si confronta solo la parte che resta dentro: altrimenti "uscire dalla mappa" sembrerebbe sempre la mossa migliore */
    const G = E.map((e, h) => V[h] > en * 0.5 ? e / V[h] : 9), costo = n === n8 ? 0.0016 : 0.0004; let m = Infinity, bi = 0, bj = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const e = G[(j + r) * k + i + r] + costo * ((u0 + i) ** 2 + (v0 + j) ** 2); if (e < m) { m = e; bi = i; bj = j; } }
    const e = (i, j) => G[(j + r) * k + i + r], par = (a, b, c) => { const d = a - 2 * b + c; return d > 1e-6 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * d))) : 0; };
    return { u: u0 + bi + (Math.abs(bi) < r ? par(e(bi - 1, bj), e(bi, bj), e(bi + 1, bj)) : 0), v: v0 + bj + (Math.abs(bj) < r ? par(e(bi, bj - 1), e(bi, bj), e(bi, bj + 1)) : 0), en, ok: Math.max(0, 1 - e(bi, bj) / 2) };
  };
  for (let j = 0; j < NODI; j++) for (let i = 0; i < NODI; i++) {
    const c = (k, n) => Math.floor((k + 0.5) / NODI * n), g = cerca(a8, n8, c(i, n8), c(j, n8), W, R, 0, 0); if (!g) continue;
    const f = cerca(a4, n4, c(i, n4), c(j, n4), 16, 2, Math.round(g.u * 2), Math.round(g.v * 2)) || { u: g.u * 2, v: g.v * 2, en: g.en, ok: g.ok }, k = j * NODI + i; out[k * 2] = f.u * 4 / lag; out[k * 2 + 1] = f.v * 4 / lag; peso[k] = Math.min(1, g.en / 2) * g.ok * g.ok;
  }
  /* dove non piove il movimento non si vede: si prende dai vicini. Le misure che vanno per conto loro contano poco */
  const u = new Float32Array(out.length); let tot = 0, mu = 0, mv = 0; for (const w of peso) tot += w; if (tot < 0.02) return { u, peso: 0 };
  for (let giro = 0; giro < 5; giro++) { let s = 1e-6, a = 0, b = 0; for (let k = 0; k < peso.length; k++) { const w = peso[k] * (giro ? 1 / (1 + ((out[k * 2] - mu) ** 2 + (out[k * 2 + 1] - mv) ** 2) / 20) : 1); s += w; a += w * out[k * 2]; b += w * out[k * 2 + 1]; } mu = a / s; mv = b / s; }
  for (let j = 0; j < NODI; j++) for (let i = 0; i < NODI; i++) { let s = 0.22, a = mu * s, b = mv * s; for (let y = 0; y < NODI; y++) for (let x = 0; x < NODI; x++) { const h = y * NODI + x, w = peso[h] * Math.exp(-((x - i) ** 2 + (y - j) ** 2) / 2.6) / (1 + ((out[h * 2] - mu) ** 2 + (out[h * 2 + 1] - mv) ** 2) / 60); s += w; a += w * out[h * 2]; b += w * out[h * 2 + 1]; } u[(j * NODI + i) * 2] = a / s; u[(j * NODI + i) * 2 + 1] = b / s; }
  return { u, peso: tot };
}
const campo = (u, x, y) => { const g = (v) => Math.max(0, Math.min(NODI - 1.001, v / N * NODI - 0.5)), X = g(x), Y = g(y), i = X | 0, j = Y | 0, a = X - i, b = Y - j, q = (k, c) => u[k * 2 + c], r = (c) => (q(j * NODI + i, c) * (1 - a) + q(j * NODI + i + 1, c) * a) * (1 - b) + (q((j + 1) * NODI + i, c) * (1 - a) + q((j + 1) * NODI + i + 1, c) * a) * b; return [r(0), r(1)]; };

/* ---------- che cosa vuol dire per chi sta lì ---------- */
/* quanto piove (o nevica) su un punto, con la stessa sfumatura che si vede sulla mappa */
function qui(rg, x, y) {
  const X = Math.floor(x - .5), Y = Math.floor(y - .5), p = x - .5 - X, q = y - .5 - Y, w = (t) => [(1 - t) ** 3 / 6, (4 - 6 * t * t + 3 * t ** 3) / 6, (1 + 3 * t + 3 * t * t - 3 * t ** 3) / 6, t ** 3 / 6], wx = w(p), wy = w(q); let r = 0, g = 0;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const xx = X + i - 1, yy = Y + j - 1; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue; const k = (yy * N + xx) * 2, z = wx[i] * wy[j]; r += rg[k] * z; g += rg[k + 1] * z; } return [r, g];
}
/* la pioggia sopra casa, minuto per minuto: due ore vere e un'ora stimata facendo scorrere l'ultima immagine */
export function sopraCasa(T, F, u, hx, hy) {
  const o = [], fine = T[T.length - 1]; let x = hx, y = hy;
  for (let m = -120; m <= 60; m += 5) {
    const t = fine + m * 60; let v; if (t < T[0] - 30) { o.push([m, 0, 0]); continue; }
    if (m <= 0) { let i = 0; while (i < T.length - 2 && T[i + 1] <= t) i++; if (T.length < 2) v = qui(F[0], hx, hy); else { const h = (T[i + 1] - T[i]) / 600, f = Math.min(1, Math.max(0, (t - T[i]) / (T[i + 1] - T[i]))), [a, b] = campo(u, hx, hy), A = qui(F[i], hx - a * f * h, hy - b * f * h), B = qui(F[i + 1], hx + a * (1 - f) * h, hy + b * (1 - f) * h); v = [A[0] * (1 - f) + B[0] * f, A[1] * (1 - f) + B[1] * f]; } }
    else { const [a, b] = campo(u, x, y); x -= a / 2; y -= b / 2; v = qui(F[F.length - 1], x, y); }
    o.push([m, Math.round(v[0] + v[1]), v[1] > v[0] ? 1 : 0]);
  }
  return o;
}
export function racconta(rg, u, hx, hy, kmP) {
  const q = 4, n = N / q, cella = new Uint8Array(n * n), bianca = new Uint8Array(n * n), SOGLIA = 72;                        // 14 dBZ: circa 0,3 mm/h
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let c = 0, m = 0, ne = 0; for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { const k = ((y * q + j) * N + x * q + i) * 2, v = rg[k] + rg[k + 1]; if (v >= SOGLIA) { c++; m += v; if (rg[k + 1]) ne++; } } if (c >= 5) { cella[y * n + x] = m / c; bianca[y * n + x] = ne * 2 > c ? 1 : 0; } }
  const v = (x, y) => { let m = 0, b = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = Math.floor(x / q) + i, Y = Math.floor(y / q) + j; if (X >= 0 && Y >= 0 && X < n && Y < n && (i * j === 0) && cella[Y * n + X] > m) { m = cella[Y * n + X]; b = bianca[Y * n + X]; } } return [m, b]; };
  /* chiazze minuscole e isolate: spesso sono disturbi, non pioggia */
  const vera = (x, y) => { let c = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (cella[Math.max(0, Math.min(n - 1, y + j)) * n + Math.max(0, Math.min(n - 1, x + i))]) c++; return c >= 6; };
  let d = 1e9, dove = null, dn = 0, piena = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (!cella[y * n + x]) continue; piena++; const X = (x + .5) * q - hx, Y = (y + .5) * q - hy, k = Math.hypot(X, Y) * kmP; if (k < d && vera(x, y)) { d = k; dn = bianca[y * n + x]; dove = (Math.atan2(X, -Y) / RAD + 360) % 360; } }
  const [v0, b0] = v(hx, hy), r = { qui: v0, quiNeve: b0, km: dove == null ? null : Math.round(d), dove, neve: dn, arriva: null, passa: null, forte: v0, piena: piena / n / n };
  let x = hx, y = hy, asciutto = 0; for (let t = 5; t <= 90; t += 5) { const [a, b] = campo(u, x, y); x -= a / 2; y -= b / 2; const [w, z] = v(x, y); if (w) { if (r.arriva == null) { r.arriva = t; r.arrivaNeve = z; } r.forte = Math.max(r.forte, w); asciutto = 0; } else { asciutto++; if ((r.qui || r.arriva != null) && r.passa == null && asciutto >= 3) r.passa = t - 10; } }
  const [a, b] = campo(u, hx, hy); r.velocita = Math.round(Math.hypot(a, b) * kmP * 6); r.verso = (Math.atan2(a, -b) / RAD + 360) % 360; return r;
}

/* da lontano: un riquadro basta se la località ci sta abbastanza in mezzo, altrimenti se ne uniscono due */
const ram2 = new Map(); let zona2 = "";
const taglio = (v) => { const i = Math.floor(v); if (Math.abs(v - i - .5) < .2) return { t: i, c: 0, n: 1 }; const a = Math.floor(v - .5); return { t: a, c: Math.round((v - .5 - a) * L), n: 2 }; };
async function lontano({ id, lat, lon, host, past }) {
  const io = giro, a = taglio(mx(lon) * 2 ** Z2), b = taglio(my(lat) * 2 ** Z2), A = { z: Z2, n: L, tx: a.t, ty: b.t, cx: a.c, cy: b.c, pezzi: [] }, k = [a.t, a.c, b.t, b.c].join(); for (let y = 0; y < b.n; y++) for (let x = 0; x < a.n; x++) A.pezzi.push([x, y]);
  if (k !== zona2) { ram2.clear(); zona2 = k; } for (const t of [...ram2.keys()]) if (!past.some((p) => p.time === t)) ram2.delete(t);
  self.postMessage({ id, largo: true, area: { x0: (a.t + a.c / L) / 2 ** Z2, y0: (b.t + b.c / L) / 2 ** Z2, lato: 1 / 2 ** Z2 } });
  for (const p of past.slice().reverse()) { if (!ram2.has(p.time)) { try { const x = await istante(host + p.path, A, io); if (io !== giro) return; ram2.set(p.time, x); } catch { if (io !== giro) return; continue; } } const c = ram2.get(p.time).slice(); self.postMessage({ id, largo: true, t: p.time * 1000, rg: c }, [c.buffer]); }
  if (ram2.size > 1) self.postMessage({ id, largo: true, moto: movimento([...ram2.keys()].sort((x, y) => x - y).map((t) => ram2.get(t)), 3, L).u });
}

/* quote del terreno per la previsione dei prossimi giorni: metri divisi per 20, su riquadri interi. Non cambiano mai, quindi restano sul telefono */
const QUOTE = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/", Z3 = 7, L3 = 256;
async function riquadro(u) { let d = null; try { d = await caches.open("meteoale-quote-1"); const c = await d.match(u); if (c) return c.arrayBuffer(); } catch { d = null; } const r = await fetch(u); if (!r.ok) throw new Error("quote " + r.status); d?.put(u, r.clone()).catch(() => { }); return r.arrayBuffer(); }
async function quote({ per, x0, y0, lato }) {
  const n = 2 ** Z3, a = Math.floor(x0 * n), b = Math.max(0, Math.floor(y0 * n)), c = Math.floor((x0 + lato) * n), d = Math.min(n - 1, Math.floor((y0 + lato) * n)), w = (c - a + 1) * L3, h = (d - b + 1) * L3, out = new Uint8Array(w * h), p = []; for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) p.push([x, y]);
  try {
    await Promise.all(p.map(async ([x, y]) => {
      const { px, can } = await leggiPng(await riquadro(`${QUOTE}${Z3}/${(x + n) % n}/${y}.png`)), da = (y - b) * L3 * w + (x - a) * L3;
      for (let j = 0; j < L3; j++) for (let i = 0; i < L3; i++) { const k = (j * L3 + i) * can; out[da + j * w + i] = Math.max(0, Math.min(255, Math.round((px[k] * 256 + px[k + 1] - 32768) / 20))); }
    }));
    self.postMessage({ quote: out, per, w, h, x0: a / n, y0: b / n, lx: (c - a + 1) / n, ly: (d - b + 1) / n }, [out.buffer]);
  } catch (e) { self.postMessage({ quote: null, per, errore: String(e && e.message || e) }); }
}

self.onmessage = async (e) => {
  if (e.data.quote) return quote(e.data); if (e.data.largo) return lontano(e.data);
  const { id, lat, lon, host, past } = e.data, io = ++giro;
  try {
    const X = mx(lon) * 2 ** Z, Y = my(lat) * 2 ** Z, tx = Math.floor(X - 0.5), ty = Math.floor(Y - 0.5), px = (X - tx) * L, py = (Y - ty) * L, cx = Math.max(0, Math.min(2 * L - N, Math.round(px - N / 2))), cy = Math.max(0, Math.min(2 * L - N, Math.round(py - N / 2)));
    const A = { z: Z, n: N, tx, ty, cx, cy, pezzi: [[0, 0], [1, 0], [0, 1], [1, 1]] }, hx = px - cx, hy = py - cy, kmP = 40075 * Math.cos(lat * RAD) / 2 ** Z / L, k = tx + "," + ty + "," + cx + "," + cy; if (k !== zona) { ram.clear(); zona = k; }
    self.postMessage({ id, area: { x0: (tx + cx / L) / 2 ** Z, y0: (ty + cy / L) / 2 ** Z, lato: N / L / 2 ** Z, kmP } });
    /* il radar arriva fin qui? */
    fetch(`${host}/v2/coverage/0/${L}/${Z}/${Math.floor(X)}/${Math.floor(Y)}/0/0_0.png`).then((r) => r.arrayBuffer()).then(leggiPng).then((c) => { const i = Math.floor((Y % 1) * L) * L + Math.floor((X % 1) * L); if (c.px[i * 4 + 3] > 127) self.postMessage({ id, scoperto: true }); }).catch(() => { });
    for (const t of [...ram.keys()]) if (!past.some((p) => p.time === t)) ram.delete(t);
    /* prima l'immagine più recente, poi le altre a ritroso, tre alla volta */
    const coda = past.slice().reverse(), manda = (p) => { const c = ram.get(p.time).slice(); self.postMessage({ id, t: p.time * 1000, rg: c }, [c.buffer]); };
    const lavora = async () => { for (let p; (p = coda.shift());) { if (!ram.has(p.time)) { try { const x = await istante(host + p.path, A, io); if (io !== giro) return; ram.set(p.time, x); } catch { if (io !== giro) return; continue; } } manda(p); } };
    await lavoraUno(); await Promise.all([lavora(), lavora(), lavora()]);
    async function lavoraUno() { const p = coda.shift(); if (!p) return; if (!ram.has(p.time)) { const x = await istante(host + p.path, A, io); if (io !== giro) return; ram.set(p.time, x); } manda(p); self.postMessage({ id, info: racconta(ram.get(p.time), new Float32Array(NODI * NODI * 2), hx, hy, kmP), t: p.time * 1000, prova: true }); }
    const T = [...ram.keys()].sort((a, b) => a - b); if (!T.length) throw new Error("nessuna immagine");
    const F = T.map((t) => ram.get(t)), m = movimento(F); self.postMessage({ id, moto: m.u, peso: m.peso, info: racconta(F[F.length - 1], m.u, hx, hy, kmP), casa: sopraCasa(T, F, m.u, hx, hy), t: T[T.length - 1] * 1000 });
  } catch (err) { self.postMessage({ id, errore: String(err && err.message || err) }); }
};
