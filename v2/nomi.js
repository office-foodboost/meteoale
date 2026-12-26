/* MeteoAle 2 · Nomi
   Legge dalla mappa libera (OpenStreetMap, servita da OpenFreeMap) i nomi delle cime e dei paesi intorno alla località
   e tiene le cime che da lì si vedono davvero stagliate contro il cielo. */
import { mercX, mercY, verso, calo, punto } from "./orizzonte.js";
const RAD = Math.PI / 180, innocuo = (s) => String(s || "").replace(/[<>&"]/g, " ").trim();      // i nomi li può scrivere chiunque e finiscono nella pagina

/* ---------- lettore minimo di riquadri vettoriali (formato Mapbox Vector Tile) ---------- */
class Pbf {
  constructor(b) { this.b = b; this.p = 0; this.dv = new DataView(b.buffer, b.byteOffset, b.byteLength); }
  vi() { let r = 0, s = 1, x; do { x = this.b[this.p++]; r += (x & 127) * s; s *= 128; } while (x > 127); return r; }
  zz() { const n = this.vi(); return n % 2 ? -(n + 1) / 2 : n / 2; }
  str(n) { const s = new TextDecoder().decode(this.b.subarray(this.p, this.p + n)); this.p += n; return s; }
  salta(w) { if (w === 0) this.vi(); else if (w === 2) { const n = this.vi(); this.p += n; } else this.p += w === 5 ? 4 : 8; }
}
function livello(b) {
  const r = new Pbf(b), L = { nome: "", k: [], v: [], f: [], ext: 4096 };
  while (r.p < b.length) {
    const k = r.vi(), f = k >> 3, w = k & 7;
    if (f === 1) L.nome = r.str(r.vi());
    else if (f === 2) { const n = r.vi(); L.f.push(b.subarray(r.p, r.p + n)); r.p += n; }
    else if (f === 3) L.k.push(r.str(r.vi()));
    else if (f === 4) {
      const e = r.vi() + r.p; let v = null;
      while (r.p < e) { const q = r.vi(), g = q >> 3; if (g === 1) v = r.str(r.vi()); else if (g === 2) { v = r.dv.getFloat32(r.p, true); r.p += 4; } else if (g === 3) { v = r.dv.getFloat64(r.p, true); r.p += 8; } else if (g === 4 || g === 5) v = r.vi(); else if (g === 6) v = r.zz(); else if (g === 7) v = !!r.vi(); else r.salta(q & 7); }
      L.v.push(v);
    } else if (f === 5) L.ext = r.vi(); else r.salta(w);
  }
  return L;
}
function punti(buf, vuoi) {
  const r = new Pbf(buf), out = {}; for (const v of vuoi) out[v] = [];
  while (r.p < buf.length) {
    const k = r.vi(); if (k >> 3 !== 3) { r.salta(k & 7); continue; }
    const n = r.vi(), L = livello(buf.subarray(r.p, r.p + n)); r.p += n; if (!out[L.nome]) continue;
    for (const b of L.f) {
      const q = new Pbf(b), p = {}; let g = null;
      while (q.p < b.length) { const kk = q.vi(), f = kk >> 3; if (f === 2) { const e = q.vi() + q.p; while (q.p < e) { const a = q.vi(), c = q.vi(); p[L.k[a]] = L.v[c]; } } else if (f === 4) { const e = q.vi() + q.p; q.vi(); g = [q.zz() / L.ext, q.zz() / L.ext]; q.p = e; } else q.salta(kk & 7); }
      if (g) out[L.nome].push({ p, g });
    }
  }
  return out;
}

export async function nomi(P, { schema = "https://tiles.openfreemap.org/planet", prendi = fetch } = {}) {
  const { lat, lon, occhio } = P, T = (await (await prendi(schema)).json()).tiles[0];
  const C = P.colonne, colonna = (az) => ((Math.floor(az / 360 * C) % C) + C) % C;
  const letti = new Set(), cime = new Map(), paesi = new Map();
  async function leggi(z, x, y) {
    const n = 2 ** z, k = z + "/" + x + "/" + y; if (letti.has(k) || y < 0 || y >= n) return; letti.add(k);
    const r = await prendi(T.replace("{z}", z).replace("{x}", ((x % n) + n) % n).replace("{y}", y)); if (!r.ok) return;
    const o = punti(new Uint8Array(await r.arrayBuffer()), ["mountain_peak", "place"]);
    const dove = (g) => { const X = (x + g[0]) / n, Y = (y + g[1]) / n; return [Math.atan(Math.sinh(Math.PI * (1 - 2 * Y))) / RAD, X * 360 - 180]; };
    for (const { p, g } of o.mountain_peak) {
      const nome = innocuo(p["name:it"] || p.name); if (!nome || !(p.ele > 0) || p.class === "saddle" || g[0] < 0 || g[0] > 1 || g[1] < 0 || g[1] > 1) continue;
      const [la, lo] = dove(g), id = nome + Math.round(la * 50) + "," + Math.round(lo * 50); if (!cime.has(id)) cime.set(id, { nome: nome.split(/ [-/–] /)[0].trim(), quota: Math.round(p.ele), lat: la, lon: lo, rank: p.rank || 5 });
    }
    for (const { p, g } of o.place) {
      if (!/^(city|town|village|hamlet)$/.test(p.class) || g[0] < 0 || g[0] > 1 || g[1] < 0 || g[1] > 1) continue;
      const [la, lo] = dove(g), nome = innocuo(p["name:it"] || p.name); paesi.set(nome + Math.round(la * 100), { nome, cl: p.class, lat: la, lon: lo });
    }
  }
  const giro = (z) => { const n = 2 ** z, cx = Math.floor(mercX(lon) * n), cy = Math.floor(mercY(lat) * n), l = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) l.push(leggi(z, cx + dx, cy + dy)); return Promise.allSettled(l); };
  await giro(10);
  /* dalla pianura si vedono monti lontani: si leggono solo i riquadri dove l'orizzonte è fatto da montagne lontane */
  const lontani = {}; for (let c = 0; c < C; c += 12) { const d = P.dOrizzonte[c], q = occhio + Math.tan(P.orizzonte[c] * RAD) * d + calo(d); if (d > 38000 && q > 900) { const p = punto(lat, lon, (c + .5) / C * 360, d), n = 2 ** 8, k = Math.floor(mercX(p.lon) * n) + "/" + Math.floor(mercY(p.lat) * n); lontani[k] = (lontani[k] || 0) + 1; } }
  await Promise.allSettled(Object.entries(lontani).sort((a, b) => b[1] - a[1]).slice(0, 3).filter((x) => x[1] > 6).map(([k]) => leggi(8, ...k.split("/").map(Number))));

  /* cime: tengo quelle che formano il profilo contro il cielo */
  const viste = [];
  for (const c of cime.values()) {
    const v = verso(lat, lon, c.lat, c.lon); if (v.d < 900 || v.d > 158000) continue;
    const e = Math.atan((c.quota - occhio - calo(v.d)) / v.d) / RAD, largo = Math.max(2, Math.round(0.45 / 360 * C)), c0 = colonna(v.az);
    /* vetta del profilo vicino a quella direzione: il modello del terreno la può spostare di poco */
    let eM = -90, cM = c0; for (let k = -largo; k <= largo; k++) { const i = (c0 + k + C) % C; if (P.orizzonte[i] > eM) { eM = P.orizzonte[i]; cM = i; } }
    const toll = Math.max(0.12, 90 / v.d / RAD); if (e < eM - toll * 1.6 || Math.abs(P.dOrizzonte[cM] - v.d) > Math.max(900, v.d * 0.16)) continue;
    let basso = 90; const q = Math.round(4 / 360 * C); for (let k = -q; k <= q; k += 4) basso = Math.min(basso, P.orizzonte[(cM + k + C) % C]);
    viste.push({ nome: c.nome, quota: c.quota, lat: +c.lat.toFixed(4), lon: +c.lon.toFixed(4), d: Math.round(v.d), az: +((cM + .5) / C * 360).toFixed(2), e: +eM.toFixed(3), merito: +(eM * 0.55 / Math.max(1, P.alto / 10) + c.quota / 900 + (eM - basso) * 0.8 / Math.max(1, P.alto / 10) + (6 - c.rank) * 0.35).toFixed(2) });
  }
  viste.sort((a, b) => b.merito - a.merito);
  const buone = []; for (const v of viste) { if (buone.some((b) => Math.abs(((v.az - b.az + 540) % 360) - 180) < 0.9)) continue; buone.push(v); if (buone.length >= 60) break; }

  /* paesi: posizione in metri rispetto a qui, grandezza a seconda di che cosa sono */
  const G = { city: [2300, .95, 5], town: [1000, .85, 3], village: [400, .72, 1.5], hamlet: [190, .60, .6] };
  const pv = [...paesi.values()].map((p) => { const v = verso(lat, lon, p.lat, p.lon), g = G[p.cl]; return { nome: p.nome, x: Math.round(Math.sin(v.az * RAD) * v.d), y: Math.round(Math.cos(v.az * RAD) * v.d), raggio: g[0], densita: g[1], d: v.d, voto: g[2] / (3 + v.d / 1000) }; }).filter((p) => p.d < 32000);
  pv.sort((a, b) => b.voto - a.voto);
  return { cime: buone, paesi: pv.slice(0, 24) };
}
