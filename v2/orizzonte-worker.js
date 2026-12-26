/* MeteoAle 2 · calcolo del panorama in secondo piano, così la pagina resta fluida */
import { calcola, mercX, mercY } from "./orizzonte.js";
import { nomi } from "./nomi.js";
const QUOTE = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/";
const FORO = "meteoale-quote-1";                                             // le quote non cambiano: si scaricano una volta sola e restano sul telefono
async function prendi(u, prove = 3) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(u); if (r.ok) return r; if (r.status === 404 || i >= prove - 1) throw new Error(r.status + " " + u); }
    catch (e) { if (i >= prove - 1) throw e; }
    await new Promise((r) => setTimeout(r, 400 * (i + 1)));
  }
}
let deposito = null;
async function quote(u) {
  try { deposito ||= await caches.open(FORO); const c = await deposito.match(u); if (c) return c.arrayBuffer(); } catch { deposito = null; }
  const r = await prendi(u); if (deposito) deposito.put(u, r.clone()).catch(() => { }); return r.arrayBuffer();
}
/* i nomi delle cime intorno a una località: si tengono da parte, così ci sono anche senza rete. Dopo due mesi si riguardano */
async function nomiQui(P) {
  const k = new URL(`nomi-${P.lat.toFixed(3)},${P.lon.toFixed(3)}.json`, self.location.href).href; let v = null; try { deposito ||= await caches.open(FORO); const c = await deposito.match(k); if (c) v = await c.json(); } catch { }
  if (v && v.v === 1 && Date.now() - v.t < 60 * 864e5) return v.n;
  try { const n = await nomi(P); if (n.cime.length || n.paesi.length) deposito?.put(k, new Response(JSON.stringify({ v: 1, t: Date.now(), n }), { headers: { "content-type": "application/json" } })).catch(() => { }); return n; } catch (e) { if (v && v.n) return v.n; throw e; }
}
/* punti a quote diverse qui intorno: serve chiedere quanta neve c'è lassù */
function puntiNeve(P) {
  const { latoGriglia: L, mezzoGriglia: M, griglia: g, lat, lon, quota } = P, out = [], q = (i, j) => g[j * L + i] / 10 - 100, cella = 2 * M / L;
  let max = 0; for (let k = 0; k < g.length; k++) { const j = Math.floor(k / L), i = k % L; if (Math.hypot(i - L / 2, j - L / 2) * cella < 24000) max = Math.max(max, g[k] / 10 - 100); }
  if (max - quota < 350) return [];
  for (let z = Math.ceil((quota + 150) / 100) * 100; z <= Math.min(3300, max); z += max - quota > 1600 ? 300 : 200) {
    let m = null, v = 1e9;
    for (let j = 2; j < L - 2; j += 2) for (let i = 2; i < L - 2; i += 2) {
      const h = q(i, j); if (Math.abs(h - z) > 45) continue; const d = Math.hypot(i - L / 2, j - L / 2) * cella; if (d > 24000) continue;
      const p = (Math.abs(q(i + 1, j) - q(i - 1, j)) + Math.abs(q(i, j + 1) - q(i, j - 1))) / (2 * cella), w = d / 1000 + p * 14; if (w < v) { v = w; m = [i, j, h]; }
    }
    if (m) { const x = (m[0] + .5) * cella - M, y = (m[1] + .5) * cella - M; out.push({ lat: +(lat + y / 111320).toFixed(3), lon: +(lon + x / (111320 * Math.cos(lat * Math.PI / 180))).toFixed(3), q: Math.round(m[2]) }); }
    if (out.length >= 10) break;
  }
  return out;
}
self.onmessage = async (e) => {
  const { id, lat, lon, base = QUOTE, colonne = 6144 } = e.data;
  try {
    const P = await calcola(lat, lon, (z, x, y) => quote(base + z + "/" + x + "/" + y + ".png"), { colonne, avviso: (u) => self.postMessage({ id, avanza: u }) });
    P.puntiNeve = puntiNeve(P); P.cime = []; P.paesi = [];
    /* prima mando i monti, poi i nomi: se la mappa dei nomi non risponde i monti ci sono lo stesso */
    let n = null; const attesa = nomiQui(P).then((x) => { n = x; }, () => {});
    await Promise.race([attesa, new Promise((r) => setTimeout(r, 2500))]);
    if (n) { P.cime = n.cime; P.paesi = n.paesi; }
    self.postMessage({ id, P, completo: !!n }, [P.foglio.buffer, P.griglia.buffer, P.alberi.buffer]);
    if (!n) { await attesa; if (n) self.postMessage({ id, nomi: n }); }
  } catch (err) { self.postMessage({ id, errore: String(err && err.message || err) }); }
};
