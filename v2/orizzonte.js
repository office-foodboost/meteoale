/* MeteoAle 2 · Orizzonte
   Calcola che cosa si vede davvero guardandosi intorno da una località: per ogni direzione segue il terreno vero
   (quote Copernicus EU-DEM / Mapzen Terrain Tiles) fino a 160 km e tiene solo quello che non è coperto da un monte più vicino.
   Il risultato è un "foglio" direzione × altezza con distanza, quota e pendenza di ogni punto visibile: poi lo colora panorama.js.
   Gira in un Web Worker (orizzonte-worker.js). Nessuna dipendenza: anche il lettore PNG è qui dentro. */

import { n1 } from "./rumore.js";

export const R_TERRA = 6371008.8;
const RIFRAZIONE = 0.13;               // l'aria piega un po' la luce: i monti lontani si vedono leggermente più alti
const RAD = Math.PI / 180;
export const VERSIONE_DATI = 8;        // cambia quando cambia il formato: i panorami salvati si ricalcolano

/* ---------- decompressione "deflate" scritta a mano: serve agli iPhone con iOS prima del 16.4 ---------- */
const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORD = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
function albero(l) {                                          // lunghezze dei codici → tabella di Huffman
  const n = new Uint16Array(16), o = new Uint16Array(16), s = new Uint16Array(l.length); for (const x of l) n[x]++; n[0] = 0;
  for (let i = 1; i < 16; i++) o[i] = o[i - 1] + n[i - 1]; for (let i = 0; i < l.length; i++) if (l[i]) s[o[l[i]]++] = i; return { n, s };
}
export function sgonfia(b, quanti) {
  const out = new Uint8Array(quanti); let p = 2, bit = 0, nb = 0, w = 0;               // i primi 2 byte sono l'intestazione zlib
  const bits = (n) => { while (nb < n) { bit |= b[p++] << nb; nb += 8; } const v = bit & ((1 << n) - 1); bit >>>= n; nb -= n; return v; };
  const leggi = (t) => { let c = 0, f = 0, i = 0; for (let l = 1; l < 16; l++) { c |= bits(1); const k = t.n[l]; if (c - k < f) return t.s[i + (c - f)]; i += k; f = (f + k) << 1; c <<= 1; } throw new Error("codice"); };
  let fissoL, fissoD;
  for (;;) {
    const ultimo = bits(1), tipo = bits(2); let L, D;
    if (tipo === 0) { bit = nb = 0; const n = b[p] | b[p + 1] << 8; p += 4; out.set(b.subarray(p, p + n), w); p += n; w += n; if (ultimo) break; continue; }
    if (tipo === 1) { L = fissoL ||= albero([...Array(144).fill(8), ...Array(112).fill(9), ...Array(24).fill(7), ...Array(8).fill(8)]); D = fissoD ||= albero(Array(30).fill(5)); }
    else {
      const hl = bits(5) + 257, hd = bits(5) + 1, hc = bits(4) + 4, c = new Uint8Array(19); for (let i = 0; i < hc; i++) c[ORD[i]] = bits(3);
      const t = albero(c), l = new Uint8Array(hl + hd); for (let i = 0; i < hl + hd;) { const s = leggi(t); if (s < 16) l[i++] = s; else { const v = s === 16 ? l[i - 1] : 0; let r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); while (r--) l[i++] = v; } }
      L = albero(l.subarray(0, hl)); D = albero(l.subarray(hl));
    }
    for (;;) { const s = leggi(L); if (s < 256) out[w++] = s; else if (s === 256) break; else { const n = LB[s - 257] + bits(LX[s - 257]), k = leggi(D), d = DB[k] + bits(DX[k]); for (let i = 0; i < n; i++, w++) out[w] = out[w - d]; } }
    if (ultimo) break;
  }
  return out;
}

/* ---------- PNG a 8 bit (RGB o RGBA) → byte ----------
   Si decodifica a mano, senza passare da un canvas: Safari può alterare apposta i pixel riletti da un canvas
   (protezione anti-tracciamento) e un'alterazione minima qui diventerebbe una guglia alta 256 metri. */
export async function leggiPng(buf) {
  const b = new Uint8Array(buf), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint32(0) !== 0x89504e47) throw new Error("non è un PNG");
  let p = 8, w = 0, h = 0, tipo = 0, bit = 8; const pezzi = [];
  while (p < b.length) {
    const n = dv.getUint32(p), t = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]), d = p + 8;
    if (t === "IHDR") { w = dv.getUint32(d); h = dv.getUint32(d + 4); bit = b[d + 8]; tipo = b[d + 9]; if (b[d + 12]) throw new Error("PNG interlacciato"); }
    else if (t === "IDAT") pezzi.push(b.subarray(d, d + n));
    else if (t === "IEND") break;
    p = d + n + 4;
  }
  const can = tipo === 2 ? 3 : tipo === 6 ? 4 : 0;
  if (!can || bit !== 8) throw new Error("PNG di tipo non previsto");
  let g;
  if (typeof DecompressionStream !== "undefined") g = new Uint8Array(await new Response(new Blob(pezzi).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
  else { let n = 0; for (const x of pezzi) n += x.length; const z = new Uint8Array(n); n = 0; for (const x of pezzi) { z.set(x, n); n += x.length; } g = sgonfia(z, (w * can + 1) * h); }
  const riga = w * can, out = new Uint8Array(riga * h);
  for (let y = 0, s = 0; y < h; y++) {
    const f = g[s++], o = y * riga, su = o - riga;
    for (let i = 0; i < riga; i++) {
      const a = i >= can ? out[o + i - can] : 0, c = y ? out[su + i] : 0;
      let v = g[s++];
      if (f === 1) v += a;
      else if (f === 2) v += c;
      else if (f === 3) v += (a + c) >> 1;
      else if (f === 4) {
        const d = i >= can && y ? out[su + i - can] : 0, q = a + c - d;
        const pa = Math.abs(q - a), pb = Math.abs(q - c), pc = Math.abs(q - d);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? c : d;
      }
      out[o + i] = v;
    }
  }
  return { w, h, can, px: out };
}

/* ---------- mosaico di riquadri di quota a uno zoom ---------- */
export class Livello {
  constructor(z, x0, y0, nx, ny) {
    this.z = z; this.x0 = x0; this.y0 = y0; this.nx = nx; this.ny = ny;
    this.w = nx * 256; this.h = ny * 256;
    this.q = new Float32Array(this.w * this.h).fill(NaN);
    this.scala = 256 * 2 ** z;                       // pixel nel mondo intero
  }
  metti(x, y, img) {
    const ox = (x - this.x0) * 256, oy = (y - this.y0) * 256, { px, can } = img;
    for (let j = 0; j < 256; j++) {
      let o = (oy + j) * this.w + ox, s = j * 256 * can;
      for (let i = 0; i < 256; i++, o++, s += can) this.q[o] = px[s] * 256 + px[s + 1] + px[s + 2] / 256 - 32768;
    }
  }
  /* in qualche grande città (Sydney, New York) le quote comprendono i grattacieli: tolgo ciò che spunta stretto da un terreno dolce.
     Le guglie vere restano, perché intorno a loro il terreno non è mai dolce. */
  pulisci(R, severo) {
    const { w, h, q } = this, k = R * w; let n = 0;
    /* punti sbagliati nei dati: una spina più ripida di 60 gradi da tutte le parti non esiste */
    const r3 = [-3, 3, -3 * w, 3 * w, -2 * w - 2, -2 * w + 2, 2 * w - 2, 2 * w + 2], su = this.res * 6;
    for (let y = 3; y < h - 3; y++) for (let x = 3, o = y * w + 3; x < w - 3; x++, o++) { const a = q[o] - su; if (a > q[o - 3] && a > q[o + 3] && r3.every((d) => a > q[o + d])) q[o] = r3.map((d) => q[o + d]).sort((a, b) => a - b)[4]; }
    if (!R) return 0;
    for (let y = R; y < h - R && n < 4; y++) for (let x = R, o = y * w + R; x < w - R; x++, o++) { const a = q[o] - 25; if (a > q[o - R] && a > q[o + R] && a > q[o - k] && a > q[o + k] && Math.abs(q[o - R] - q[o + R]) < 40 && Math.abs(q[o - k] - q[o + k]) < 40) n++; }
    if (n < 4) return 0;
    const estremo = (s, v) => { const a = new Float32Array(w * h), b = new Float32Array(w * h);
      for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o++) { let m = Infinity; for (let i = Math.max(-R, -x), f = Math.min(R, w - 1 - x); i <= f; i++) { const z = s[o + i] * v; if (z < m) m = z; } a[o] = m; }
      for (let y = 0, o = 0; y < h; y++) for (let x = 0, c = Math.max(-R, -y), f = Math.min(R, h - 1 - y); x < w; x++, o++) { let m = Infinity; for (let i = c; i <= f; i++) { const z = a[o + i * w]; if (z < m) m = z; } b[o] = m * v; } return b; };
    const base = estremo(q, 1), alto = estremo(base, -1), basso = estremo(base, 1); let tolti = 0;
    for (let o = 0; o < q.length; o++) { const d = q[o] - alto[o], r = alto[o] - basso[o]; if ((d > 15 && r < 45) || (severo ? (d > 50 && r < 90) || (d > 120 && r < 180) : d > 150 && r < 100)) { q[o] = alto[o]; tolti++; } }
    return tolti;
  }
  /* quota (m) in un punto dato in coordinate Mercatore 0..1; NaN fuori dal mosaico */
  quota(mx, my) {
    const fx = mx * this.scala - this.x0 * 256 - 0.5, fy = my * this.scala - this.y0 * 256 - 0.5;
    const x = Math.floor(fx), y = Math.floor(fy);
    if (x < 0 || y < 0 || x >= this.w - 1 || y >= this.h - 1) return NaN;
    const o = y * this.w + x, q = this.q, u = fx - x, v = fy - y;
    return (q[o] * (1 - u) + q[o + 1] * u) * (1 - v) + (q[o + this.w] * (1 - u) + q[o + this.w + 1] * u) * v;
  }
}

export const mercX = (lon) => (lon + 180) / 360;
export const mercY = (lat) => 0.5 - Math.atanh(Math.sin(lat * RAD)) / (2 * Math.PI);
export const metriPixel = (z, lat) => 2 * Math.PI * R_TERRA * Math.cos(lat * RAD) / (256 * 2 ** z);
/* abbassamento dovuto alla curvatura della Terra, corretto per la rifrazione */
export const calo = (d) => d * d * (1 - RIFRAZIONE) / (2 * R_TERRA);

/* punto a distanza d (m) in direzione az (gradi da nord) */
export function punto(lat, lon, az, d) {
  const f = lat * RAD, dd = d / R_TERRA, a = az * RAD;
  const s = Math.sin(f) * Math.cos(dd) + Math.cos(f) * Math.sin(dd) * Math.cos(a);
  return { lat: Math.asin(s) / RAD, lon: lon + Math.atan2(Math.sin(a) * Math.sin(dd) * Math.cos(f), Math.cos(dd) - Math.sin(f) * s) / RAD };
}
/* distanza (m) e direzione (gradi) da A a B */
export function verso(lat, lon, lat2, lon2) {
  const f = lat * RAD, g = lat2 * RAD, dl = (lon2 - lon) * RAD;
  const a = Math.sin((g - f) / 2) ** 2 + Math.cos(f) * Math.cos(g) * Math.sin(dl / 2) ** 2;
  const az = Math.atan2(Math.sin(dl) * Math.cos(g), Math.cos(f) * Math.sin(g) - Math.sin(f) * Math.cos(g) * Math.cos(dl)) / RAD;
  return { d: 2 * R_TERRA * Math.asin(Math.sqrt(a)), az: (az + 360) % 360 };
}

/* ---------- quali riquadri servono ---------- */
const LIVELLI = [
  { z: 12, raggio: 6500 },      // ~26 m: i primi chilometri
  { z: 11, raggio: 18000 },     // ~53 m
  { z: 10, raggio: 45000 },     // ~106 m
  { z: 8, raggio: 160000 }      // ~425 m: i monti lontani
];
function finestra(z, lat, lon, raggio) {
  const n = 2 ** z, dx = raggio / (metriPixel(z, lat) * 256);
  const cx = mercX(lon) * n, cy = mercY(lat) * n;
  const x0 = Math.floor(cx - dx), x1 = Math.floor(cx + dx), y0 = Math.max(0, Math.floor(cy - dx)), y1 = Math.min(n - 1, Math.floor(cy + dx));
  return { z, x0, y0, nx: x1 - x0 + 1, ny: y1 - y0 + 1 };
}

/* Quote della località: carica i livelli dal più largo al più fitto. I riquadri fitti si scaricano solo
   se da qui se ne può vedere almeno un pezzo (lo dice il calcolo fatto con i riquadri più larghi). */
export class Terreno {
  constructor(lat, lon, scarica) { this.lat = lat; this.lon = lon; this.scarica = scarica; this.livelli = []; this.scaricati = 0; this.saltati = 0; }
  async carica(conf, serve) {
    const f = finestra(conf.z, this.lat, this.lon, conf.raggio), n = 2 ** f.z;
    const L = new Livello(f.z, f.x0, f.y0, f.nx, f.ny);
    L.raggio = conf.raggio; L.res = metriPixel(f.z, this.lat);
    const lavori = [];
    for (let y = f.y0; y < f.y0 + f.ny; y++) for (let x = f.x0; x < f.x0 + f.nx; x++) {
      if (serve && !serve(f.z, x, y)) { this.saltati++; continue; }
      this.scaricati++;
      lavori.push(this.scarica(f.z, ((x % n) + n) % n, y).then(leggiPng).then((img) => L.metti(x, y, img)));
    }
    const esiti = await Promise.allSettled(lavori);
    const persi = esiti.filter((e) => e.status === "rejected");
    if (lavori.length && persi.length > lavori.length / 2) throw persi[0].reason;
    L.tolti = L.pulisci(f.z >= 12 ? 4 : f.z === 11 ? 3 : 0, f.z >= 12);
    this.livelli.push(L);
    this.livelli.sort((a, b) => b.z - a.z);
    return L;
  }
  /* quota nel livello più fitto disponibile, a partire da "da" (0 = il più fitto) */
  quota(mx, my, da = 0) {
    for (let i = da; i < this.livelli.length; i++) { const q = this.livelli[i].quota(mx, my); if (q === q) return q; }
    return NaN;
  }
}

/* distanze a cui guardare il terreno: fitte vicino, larghe lontano */
function passi(livelli, dMin, dMax, colAng) {
  const d = [], l = [];
  for (let x = dMin; x < dMax;) {
    let i = livelli.findIndex((L) => x < L.raggio); if (i < 0) i = livelli.length - 1;
    d.push(x); l.push(i);
    x += Math.max(livelli[i].res * 0.55, x * colAng * 0.6);
  }
  return { d: Float64Array.from(d), l: Uint8Array.from(l) };
}

/* ---------- il giro d'orizzonte ----------
   colonne = direzioni (0 = nord, in senso orario). occhio = quota da cui si guarda.
   Se righe > 0 riempie anche il foglio: per riga e colonna distanza, quota, normale. */
export function guarda(T, { colonne, occhio, dMin = 180, dMax = 160000, righe = 0, eMin = 0, eMax = 0, avanza }) {
  const { lat, lon, livelli } = T, f = lat * RAD, sf = Math.sin(f), cf = Math.cos(f);
  const colAng = 2 * Math.PI / colonne, P = passi(livelli, dMin, dMax, colAng), n = P.d.length;
  const sd = new Float64Array(n), cd = new Float64Array(n), giu = new Float64Array(n);
  for (let k = 0; k < n; k++) { const a = P.d[k] / R_TERRA; sd[k] = Math.sin(a); cd[k] = Math.cos(a); giu[k] = calo(P.d[k]); }
  const orizzonte = new Float32Array(colonne), dOrizzonte = new Float32Array(colonne), minimo = new Float32Array(colonne);
  const foglio = righe ? new Uint16Array(colonne * righe * 4) : null;
  const passoE = righe ? (eMax - eMin) / righe : 0;
  const lx = mercX(lon), inv2pi = 1 / (2 * Math.PI);

  const norm = [0, 0, 1];
  function normale(mx, my, da) {
    const L = livelli[da], h = 1 / L.scala, m = L.res;
    const a = T.quota(mx - h, my, da), b = T.quota(mx + h, my, da), c = T.quota(mx, my - h, da), e = T.quota(mx, my + h, da);
    const gx = (b - a) / (2 * m), gy = (c - e) / (2 * m);          // est, nord
    if (gx !== gx || gy !== gy) { norm[0] = 0; norm[1] = 0; norm[2] = 1; return; }
    const k = 1 / Math.sqrt(gx * gx + gy * gy + 1);
    norm[0] = -gx * k; norm[1] = -gy * k; norm[2] = k;
  }

  for (let c = 0; c < colonne; c++) {
    const az = (c + 0.5) * colAng, sa = Math.sin(az), ca = Math.cos(az);
    let max = -1e9, dMaxV = dMin, riga = 0, primo = true, minE = 1e9;
    let eP = 0, dP = dMin, qP = 0, npx = 0, npy = 0, haN = false;
    for (let k = 0; k < n; k++) {
      const s2 = sf * cd[k] + cf * sd[k] * ca;
      const mx = lx + Math.atan2(sa * sd[k] * cf, cd[k] - sf * s2) * inv2pi;
      const my = 0.5 - Math.atanh(s2) * inv2pi;
      let q = T.quota(mx, my, P.l[k]);
      if (q !== q) { if (k > 8) break; q = occhio - 10; }
      if (q < 0) q = 0;
      const d = P.d[k], e = Math.atan((q - occhio - giu[k]) / d) / RAD;
      if (e > max) {
        if (e < minE) minE = e;
        if (foglio) {
          normale(mx, my, P.l[k]);
          const nx = norm[0], ny = norm[1];
          if (!haN) { npx = nx; npy = ny; haN = true; }
          /* righe che questo tratto di terreno riempie: dalla vecchia linea d'orizzonte a qui */
          const e0 = primo ? eMin : max, r1 = Math.min(righe, Math.ceil((e - eMin) / passoE - 0.5));
          for (; riga < r1; riga++) {
            const er = eMin + (riga + 0.5) * passoE;
            let u = primo ? 1 : (er - eP) / (e - eP || 1e-9);
            u = u < 0 ? 0 : u > 1 ? 1 : u;
            const dr = dP + (d - dP) * u, qr = qP + (q - qP) * u;
            const o = (riga * colonne + c) * 4;
            foglio[o] = codD(primo ? d : dr);
            foglio[o + 1] = Math.max(0, Math.min(65535, ((primo ? q : qr) + 100) * 10));
            foglio[o + 2] = 32768 + 32767 * (npx + (nx - npx) * u);
            foglio[o + 3] = 32768 + 32767 * (npy + (ny - npy) * u);
          }
          npx = nx; npy = ny;
        }
        max = e; dMaxV = d; primo = false;
      } else if (foglio) { haN = false; }
      eP = e; dP = d; qP = q;
      /* oltre una certa distanza neanche una vetta di 4900 m potrebbe più spuntare */
      if ((k & 31) === 0 && d > 20000 && Math.atan((4900 - occhio - giu[k]) / d) / RAD < max) break;
    }
    orizzonte[c] = max; dOrizzonte[c] = dMaxV; minimo[c] = minE;
    if (avanza && (c & 255) === 0) avanza(c / colonne);
  }
  return { orizzonte, dOrizzonte, minimo, foglio };
}
/* distanza su 16 bit in scala logaritmica: da 100 m a 200 km con passo dello 0,012% */
const LOG0 = Math.log(100), LOG1 = Math.log(200000);
function codD(d) { return Math.max(1, Math.min(65535, (Math.log(d) - LOG0) / (LOG1 - LOG0) * 65535)); }
export const decD = (v) => Math.exp(LOG0 + v / 65535 * (LOG1 - LOG0));

/* Terreno ricampionato su una griglia piana centrata qui: serve alla scheda grafica per le ombre dei monti sui monti */
export function griglia(T, lato, mezzo) {
  const out = new Uint16Array(lato * lato), cl = Math.cos(T.lat * RAD), g = 1 / (2 * Math.PI * R_TERRA);
  const mx0 = mercX(T.lon), my0 = mercY(T.lat);
  for (let j = 0; j < lato; j++) for (let i = 0; i < lato; i++) {
    const x = ((i + 0.5) / lato * 2 - 1) * mezzo, y = ((j + 0.5) / lato * 2 - 1) * mezzo;   // est, nord (m)
    const la = y / R_TERRA;
    const my = my0 - (la + Math.tan(T.lat * RAD) * la * la / 2) / cl / (2 * Math.PI);
    const mx = mx0 + x * g / (cl * (1 - Math.tan(T.lat * RAD) * la));
    const d = Math.max(Math.abs(x), Math.abs(y));
    let da = T.livelli.findIndex((L) => d < L.raggio); if (da < 0) da = T.livelli.length - 1;
    const q = T.quota(mx, my, da);
    out[j * lato + i] = q === q ? Math.max(0, Math.min(65535, (q + 100) * 10)) : 1000;
  }
  return out;
}

/* ---------- da dove conviene guardare ----------
   Voto di ogni direzione: quanto sono alti e quanto "da cartolina" sono i monti in un quadro largo "campo" gradi. */
export function direzioneBella(orizzonte, dOrizzonte, occhio, campo = 62) {
  const n = orizzonte.length, meta = Math.round(campo / 360 * n / 2), voto = new Float32Array(n);
  for (let c = 0; c < n; c++) {
    const e = Math.max(0, orizzonte[c]), d = dOrizzonte[c], q = occhio + Math.tan(e * RAD) * d + calo(d);
    /* le cime alte e un po' lontane valgono più di una collina addosso alla casa */
    voto[c] = Math.pow(e, 0.8) * (0.35 + Math.min(1.6, Math.max(0, q - occhio) / 1500)) * (d < 2500 ? 0.45 : d < 5000 ? 0.8 : 1);
  }
  let meglio = 0, top = -1;
  for (let c = 0; c < n; c += Math.max(1, Math.round(n / 720))) {
    let s = 0, w = 0, mn = 1e9, mx = -1e9;
    for (let k = -meta; k <= meta; k += Math.max(1, Math.round(n / 1440))) {
      const i = (c + k + n) % n, p = 0.35 + 0.65 * Math.cos(k / meta * Math.PI / 2);
      s += voto[i] * p; w += p; mn = Math.min(mn, orizzonte[i]); mx = Math.max(mx, orizzonte[i]);
    }
    s = s / w + (mx - mn) * 0.02;                       // un profilo mosso è più bello di un muro piatto
    if (s > top) { top = s; meglio = c; }
  }
  return { az: (meglio + 0.5) / n * 360, voto: top };
}

/* limite del bosco (m): scende andando verso nord. ~2350 in Sicilia, ~2000 sulle Alpi, ~1000 in Scandinavia */
export const limiteBosco = (lat) => Math.max(0, Math.min(3300, 3300 - Math.max(0, Math.abs(lat) - 28) * 74));

/* ---------- alberi ----------
   Sparsi tra 850 m e 7 km dove il terreno è bosco o ai margini dei prati; si tengono solo quelli che si vedono da qui.
   Per ognuno: direzione, altezza, grandezza (gradi), specie | est, nord, quota, distanza. */
export function alberi(T, occhio, limiteBosco, quanti = 14000) {
  const { lat, lon } = T, out = [], sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let s = 4242; const caso = () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return (s >> 8) / 0x7fffff; };
  const q = (x, y) => { const d = Math.hypot(x, y), p = punto(lat, lon, Math.atan2(x, y) / RAD, d); let da = T.livelli.findIndex((L) => d < L.raggio); return T.quota(mercX(p.lon), mercY(p.lat), da < 0 ? 0 : da); };
  for (let i = 0; i < quanti; i++) {
    const az = caso() * 360, d = 850 * Math.pow(7000 / 850, Math.pow(caso(), 0.72)), x = Math.sin(az * RAD) * d, y = Math.cos(az * RAD) * d, r1 = caso(), r2 = caso(), r3 = caso();
    const h = q(x, y); if (!(h > 1)) continue;
    const m = 24, gx = (q(x + m, y) - q(x - m, y)) / (2 * m), gy = (q(x, y + m) - q(x, y - m)) / (2 * m), nz = 1 / Math.sqrt(1 + gx * gx + gy * gy), rip = 1 - nz;
    const g1 = n1(x / 900, y / 900) - .5, g2 = n1(x / 310 + 9, y / 310 + 9) - .5, g3 = n1(x / 105 + 31, y / 105 + 31) - .5;
    const fondo = sm(occhio + 470, occhio + 130, h + g1 * 220), piano = sm(.055, .012, rip) * fondo;
    const vb = g1 * .55 + g2 * .75 + g3 * .6 + sm(.010, .10, rip) * .60 - .17 - piano * .42 + (1 - fondo) * .22;
    const lim = limiteBosco + g1 * 240 + g2 * 170 + gy * nz * 120; if (h > lim || rip > .45) continue;
    /* sulle pareti di roccia niente alberi: stessa regola che usa il disegno (panorama.js) per colorarle di grigio */
    const roccia = sm(.30, .46, rip + g3 * .09) * sm(limiteBosco - 1050, limiteBosco - 350, h + g2 * 300) + sm(lim + 60, lim + 420, h + g3 * 80) * sm(.10, .26, rip + g2 * .2); if (roccia > .12 + r3 * .3) continue;
    /* nel bosco fitti, sui prati pochi e a gruppetti, a filari lungo i margini */
    const siepe = Math.abs(n1(x / 210 + 77, y / 210 + 5) - .5) < .028 ? .55 : 0, p = vb > 0 ? .85 : vb > -.10 ? .42 : Math.max(siepe, .055);
    if (r1 > p) continue;
    const e = Math.atan((h - occhio - calo(d)) / d) / RAD;
    let visto = true; for (let k = d * .96; k > 200; k *= .955) { const u = k / d, hh = q(x * u, y * u); if (Math.atan((hh - occhio - calo(k)) / k) / RAD > e + .10) { visto = false; break; } }
    if (!visto) continue;
    const conifera = r2 < sm(occhio * .0 + 550, 1250, h + g2 * 500) * .9 + .12, alto = conifera ? 15 + r3 * 13 : 9 + r3 * 9;
    out.push([az, e, Math.atan(alto / d) / RAD, (conifera ? 0 : 1) + r3 * .98, x, y, h, d]);
  }
  out.sort((a, b) => b[7] - a[7]);
  return Float32Array.from(out.flat());
}

/* ---------- tutto insieme ---------- */
export async function calcola(lat, lon, scarica, { colonne = 6144, righe = 512, altezzaOcchio = 35, avviso = () => {} } = {}) {
  const T = new Terreno(lat, lon, scarica), t0 = Date.now();
  avviso(0.05);
  await T.carica(LIVELLI[3]);
  avviso(0.3);
  /* primo giro grossolano: serve a sapere quali riquadri fitti si vedono da qui */
  const occ0 = T.quota(mercX(lon), mercY(lat)), G = 720;
  const primo = guarda(T, { colonne: G, occhio: (occ0 > 0 ? occ0 : 0) + 40, dMin: 400 });
  const visibile = (z, x, y) => {
    const n = 2 ** z, r = metriPixel(z, lat) * 256 * 0.75;
    const cx = (x + 0.5) / n, cy = (y + 0.5) / n;
    const v = verso(lat, lon, Math.atan(Math.sinh(Math.PI * (1 - 2 * cy))) / RAD, cx * 360 - 180);
    if (v.d < r * 1.3) return true;
    /* quota massima nel riquadro, dal livello largo, più un margine perché il livello largo smussa le cime */
    const L = T.livelli[T.livelli.length - 1]; let q = -1e9;
    for (let j = 0; j <= 12; j++) for (let i = 0; i <= 12; i++) { const a = L.quota((x + i / 12) / n, (y + j / 12) / n); if (a > q) q = a; }
    q += 220;
    const vicino = Math.max(500, v.d - r), e = Math.atan((q - occ0 - 40 - calo(vicino)) / vicino) / RAD;
    const largo = Math.min(180, Math.atan2(r, v.d) / RAD), c0 = Math.floor((v.az - largo) / 360 * G), c1 = Math.ceil((v.az + largo) / 360 * G);
    for (let c = c0; c <= c1; c++) {
      const i = ((c % G) + G) % G;
      /* si vede se spunta sopra l'orizzonte grossolano (con margine) o se sta davanti all'orizzonte */
      if (e > primo.orizzonte[i] - 0.8 || vicino < primo.dOrizzonte[i]) return true;
    }
    return false;
  };
  await Promise.all([T.carica(LIVELLI[2], visibile), T.carica(LIVELLI[1], visibile), T.carica(LIVELLI[0], visibile)]);
  avviso(0.7);
  const q0 = Math.max(0, T.quota(mercX(lon), mercY(lat))), occhio = q0 + altezzaOcchio;
  const t1 = Date.now();
  const giro = guarda(T, { colonne: 1440, occhio });
  let alto = -90, basso = 90;
  for (let c = 0; c < 1440; c++) { alto = Math.max(alto, giro.orizzonte[c]); basso = Math.min(basso, giro.minimo[c]); }
  const eMax = alto + Math.max(0.15, alto * 0.02), eMin = Math.max(-9, Math.min(-0.25, basso));
  const pieno = guarda(T, { colonne, occhio, righe, eMin, eMax, avanza: (u) => avviso(0.72 + 0.25 * u) });
  const bella = direzioneBella(pieno.orizzonte, pieno.dOrizzonte, occhio);
  const mezzo = 40000, lato = 768, gr = griglia(T, lato, mezzo);
  const bosco = limiteBosco(lat), al = alberi(T, occhio, bosco);
  avviso(1);
  return {
    v: VERSIONE_DATI, lat, lon, quota: q0, occhio, colonne, righe, eMin, eMax, alto,
    foglio: pieno.foglio, orizzonte: pieno.orizzonte, dOrizzonte: pieno.dOrizzonte,
    griglia: gr, latoGriglia: lato, mezzoGriglia: mezzo, bella: bella.az, bosco, alberi: al,
    info: { tolti: T.livelli[0].tolti, riquadri: T.scaricati, saltati: T.saltati, msRete: t1 - t0, msConto: Date.now() - t1 }
  };
}
