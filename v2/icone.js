/* MeteoAle 2 · Icone del tempo
   Campiture piatte, come il resto della scena. Una sola definizione, usata sia nella pagina (SVG) sia sul nastro (tela). */
const raggi = () => { let s = ""; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, c = Math.cos(a), q = Math.sin(a), r1 = 9.6, r2 = 13, l = 1.05; s += `M${(16 + c * r1 - q * l).toFixed(2)} ${(16 + q * r1 + c * l).toFixed(2)}L${(16 + c * r2 - q * l * .55).toFixed(2)} ${(16 + q * r2 + c * l * .55).toFixed(2)}L${(16 + c * r2 + q * l * .55).toFixed(2)} ${(16 + q * r2 - c * l * .55).toFixed(2)}L${(16 + c * r1 + q * l).toFixed(2)} ${(16 + q * r1 - c * l).toFixed(2)}Z`; } return s; };
const cerchio = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const NUBE = (x = 0, y = 0, k = 1) => { const p = (a, b) => `${(x + a * k).toFixed(2)} ${(y + b * k).toFixed(2)}`, r = (v) => (v * k).toFixed(2); return `M${p(9, 25)}A${r(5.6)} ${r(5.6)} 0 0 1 ${p(8.6, 13.8)}A${r(7.6)} ${r(7.6)} 0 0 1 ${p(23.1, 12.2)}A${r(6.5)} ${r(6.5)} 0 0 1 ${p(23.6, 25)}Z`; };
const LUNA = (x = 0, y = 0, k = 1) => { const p = (a, b) => `${(x + a * k).toFixed(2)} ${(y + b * k).toFixed(2)}`, r = (v) => (v * k).toFixed(2); return `M${p(19.5, 6.6)}A${r(10)} ${r(10)} 0 1 0 ${p(26, 20.6)}A${r(8.4)} ${r(8.4)} 0 0 1 ${p(19.5, 6.6)}Z`; };
const sbarra = (x, y, l, h = 2) => `M${x} ${y - h / 2}h${l}a${h / 2} ${h / 2} 0 0 1 0 ${h}h${-l}a${h / 2} ${h / 2} 0 0 1 0 ${-h}Z`;
const goccia = (x, y, l = 5) => `M${x} ${y}l1.7 .5l${(-l * .32).toFixed(2)} ${l}l-1.7 -.5Z`;
const soleP = (x, y, r) => cerchio(x, y, r);
const G = {
  sereno: { g: [["sole", cerchio(16, 16, 7)], ["sole", raggi()]], n: [["luna", LUNA(-1, .5, 1)]] },
  poco: { g: [["sole", soleP(20.5, 12.5, 7.2)], ["nube", NUBE(-1.5, 5.5, .86)]], n: [["luna", LUNA(6.5, -2, .82)], ["nube", NUBE(-1.5, 5.5, .86)]] },
  nuvoloso: { g: [["sole", soleP(22, 11, 5.6)], ["nube2", NUBE(6.5, 1.5, .78)], ["nube", NUBE(-2, 3.5, .94)]], n: [["luna", LUNA(9.5, -2.5, .7)], ["nube2", NUBE(6.5, 1.5, .78)], ["nube", NUBE(-2, 3.5, .94)]] },
  coperto: [["nube2", NUBE(6, -1.5, .82)], ["nube", NUBE(-1.5, 2.5, .98)]],
  velato: { g: [["sole", soleP(16, 13, 7.4)], ["nube", sbarra(5, 20.5, 22, 2.4)], ["nube", sbarra(9, 25, 15, 2.4)]], n: [["luna", LUNA(-1, -2.5, .9)], ["nube", sbarra(5, 20.5, 22, 2.4)], ["nube", sbarra(9, 25, 15, 2.4)]] },
  foschia: [["nube", NUBE(1, -4.5, .94)], ["nube2", sbarra(5, 23, 19, 2.2)], ["nube2", sbarra(10, 27.4, 16, 2.2)]],
  nebbia: [["nube", sbarra(8, 8.5, 16, 2.6)], ["nube2", sbarra(4, 13.6, 22, 2.6)], ["nube", sbarra(7, 18.7, 20, 2.6)], ["nube2", sbarra(5, 23.8, 17, 2.6)]],
  brina: [["nube", sbarra(8, 7.5, 16, 2.6)], ["nube2", sbarra(4, 12.6, 22, 2.6)], ["nube", sbarra(7, 17.7, 20, 2.6)], ["ghiaccio", cerchio(10, 24.6, 1.7) + cerchio(16.5, 26, 1.7) + cerchio(23, 24.6, 1.7)]],
  pioviggine: [["nube", NUBE(0, -3.5, .98)], ["goccia", goccia(12, 23.6, 4) + goccia(20, 23.6, 4)]],
  pioggia: [["nube", NUBE(0, -4.5, .98)], ["goccia", goccia(9.6, 22.4, 6.2) + goccia(16, 22.4, 6.2) + goccia(22.4, 22.4, 6.2)]],
  rovesci: { g: [["sole", soleP(22.5, 9.5, 5.6)], ["nube", NUBE(-1, -2.5, .94)], ["goccia", goccia(9.6, 23, 6) + goccia(17.6, 23, 6)]], n: [["luna", LUNA(9.5, -3.5, .68)], ["nube", NUBE(-1, -2.5, .94)], ["goccia", goccia(9.6, 23, 6) + goccia(17.6, 23, 6)]] },
  forte: [["nube2", NUBE(0, -5.5, 1)], ["goccia", goccia(8, 21, 8) + goccia(13.4, 21, 8) + goccia(18.8, 21, 8) + goccia(24.2, 21, 8)]],
  temporale: [["nube2", NUBE(0, -5, 1)], ["lampo", "M17.4 16.5L11.6 24.2H15.6L13.6 30.4L21.2 21.6H16.8L19.6 16.5Z"]],
  neve: [["nube", NUBE(0, -4.5, .98)], ["neve", cerchio(9.6, 24, 1.8) + cerchio(16, 27.4, 1.8) + cerchio(22.4, 24, 1.8)]],
  nevefitta: [["nube", NUBE(0, -5.5, 1)], ["neve", cerchio(8.4, 22.6, 1.8) + cerchio(14, 26.6, 1.8) + cerchio(19.4, 22.6, 1.8) + cerchio(24.6, 26.6, 1.8) + cerchio(8.8, 29.4, 1.6) + cerchio(19.2, 29.6, 1.6)]],
  acquaneve: [["nube", NUBE(0, -4.5, .98)], ["goccia", goccia(10, 22.4, 6)], ["neve", cerchio(17, 26.5, 1.8)], ["goccia", goccia(23, 22.4, 6)]],
  gelicidio: [["nube", NUBE(0, -4.5, .98)], ["goccia", goccia(10, 22, 5) + goccia(18, 22, 5)], ["ghiaccio", sbarra(6, 29.4, 20, 1.8)]],
  incerto: [["nube", NUBE(0, -3, .98)], ["goccia", "M12.4 18.6a3.7 3.7 0 1 1 5.4 3.3c-.9 .5-1.1 .9-1.1 1.9v.5h-2v-.7c0-1.7 .6-2.5 1.8-3.2a1.75 1.75 0 1 0-2.1-1.8z" + cerchio(15.7, 26.8, 1.25)]]
};
export const COLORI = {
  cielo: { sole: "#FFD257", luna: "#F5ECCB", nube: "#FFFFFF", nube2: "#CFDAE6", goccia: "#8CC8FF", neve: "#FFFFFF", ghiaccio: "#CDEBFF", lampo: "#FFD257" },
  sopraChiaro: { sole: "#F2A81D", luna: "#7C6A34", nube: "#FFFFFF", nube2: "#8FA3BA", goccia: "#1C70D6", neve: "#FFFFFF", ghiaccio: "#3C9BD6", lampo: "#F2A81D" },
  chiaro: { sole: "#EFA921", luna: "#B9A56B", nube: "#9DB0C6", nube2: "#7489A3", goccia: "#2E86E8", neve: "#6FA3DA", ghiaccio: "#5FB3E6", lampo: "#EFA921" },
  scuro: { sole: "#FFCB47", luna: "#EADFB6", nube: "#D5E0EC", nube2: "#93A6BF", goccia: "#5DB0FF", neve: "#F2F8FF", ghiaccio: "#A9DEFF", lampo: "#FFCB47" }
};
const forma = (tipo, notte) => { const f = G[tipo] || G.coperto; return Array.isArray(f) ? f : notte ? f.n : f.g; };
/* nella pagina: i colori vengono dal tema, con le variabili CSS */
export const svg = (tipo, notte = false, classe = "") => `<svg class="ico ${classe}" viewBox="0 0 32 32" aria-hidden="true">${forma(tipo, notte).map(([k, d]) => `<path class="i-${k}" d="${d}"/>`).join("")}</svg>`;
/* sulla tela */
const cache = {};
export function dipingi(c, tipo, notte, x, y, lato, colori = COLORI.cielo) {
  const k = tipo + (notte ? "n" : ""), f = cache[k] ||= forma(tipo, notte).map(([q, d]) => [q, new Path2D(d)]);
  c.save(); c.translate(x - lato / 2, y - lato / 2); c.scale(lato / 32, lato / 32); for (const [q, p] of f) { c.fillStyle = colori[q]; c.fill(p); } c.restore();
}
