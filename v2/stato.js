/* MeteoAle 2 · Stato condiviso e memoria del telefono.
   Località, nome e benvenuto usano le stesse chiavi della prima versione: nello stesso browser si ritrova tutto.
   Sull'iPhone no: l'icona sulla Home ha una memoria separata da Safari (bug WebKit 181849), quindi lì il paese si sceglie di nuovo. */
import { biancore } from "./fisica.js";
export const leggi = (k, d, testo) => { try { const x = localStorage.getItem(k); return x == null ? d : testo ? x : JSON.parse(x) ?? d; } catch { return d; } };
export const scrivi = (k, v) => { try { localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v)); } catch { } };
export const $ = (s, r = document) => r.querySelector(s);
export const el = Object.fromEntries(["scena", "monti", "istante", "cime", "detto", "quando", "numeri", "gradi", "lato", "frase", "torna", "vista", "avviso", "nastro", "pagina", "foglio"].map((k) => [k, document.getElementById(k)]));
export const chiave = (l) => l.lat.toFixed(2) + "," + l.lon.toFixed(2);
const buone = (a) => Array.isArray(a) ? a.filter((x) => x && isFinite(x.lat) && isFinite(x.lon) && x.nome).map((x) => ({ ...x, lat: +x.lat, lon: +x.lon })) : [];
export const S = { luoghi: buone(leggi("meteo.luoghi", [])), i: +leggi("meteo.attivo", 0) || 0, imp: { partenza: 7.5, tema: "auto", grande: false, fermo: false, ...leggi("meteo.v2.imp", {}) }, t: null, M: null, P: null, G: null, biancore };
S.i = Math.min(Math.max(0, S.i), Math.max(0, S.luoghi.length - 1));
/* avvisi in fondo alla scena: ognuno toglie solo il suo, e quello sui dati vince su quello sui monti */
const avvisi = {};
export function avvisa(chi, t, ms = 0) {
  clearTimeout(avvisi[chi]?.k); if (t) avvisi[chi] = { t, k: ms ? setTimeout(() => avvisa(chi, ""), ms) : 0 }; else delete avvisi[chi];
  const x = avvisi.dati || avvisi.monti; el.avviso.textContent = x ? x.t : ""; el.avviso.hidden = !x;
}
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.S = S;
