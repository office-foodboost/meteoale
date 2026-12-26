/* MeteoAle 2 · Luce
   Dai numeri del meteo ai colori della scena: cielo, sole, ombra, foschia. Le tinte sono scelte a mano, come in un manifesto
   delle Dolomiti anni '30: campiture nette, ombre blu-viola, roccia crema che al tramonto diventa rosa (l'enrosadira). */

export const lin = (h) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
export const mixv = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const liscio = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const css = (c, a) => { const v = c.map((x) => Math.round(255 * Math.pow(clamp(x), 1 / 2.2))); return a == null ? `rgb(${v})` : `rgba(${v},${a})`; };
export const luminanza = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/* altezza del sole → zenit, metà cielo, orizzonte lontano dal sole, orizzonte dalla parte del sole, colore del sole (con forza), luce d'ambiente */
const ORE = [
  [-90, "#050B1C", "#0A1732", "#12213F", "#12213F", "#FFFFFF", 0.00, "#3A5890", 0.070],
  [-16, "#060E22", "#0C1A38", "#152646", "#1B2B4C", "#FFFFFF", 0.00, "#3A5890", 0.074],
  [-10, "#0B1A3B", "#1A2F5B", "#2C426F", "#5A567A", "#FFFFFF", 0.00, "#4A669A", 0.13],
  [-6,  "#14294F", "#35497C", "#575F90", "#C07A66", "#FFFFFF", 0.00, "#6F80B4", 0.22],
  [-3,  "#1D3A6A", "#5A6A9C", "#9484A4", "#EE9257", "#FF6A5A", 0.22, "#8C92C0", 0.33],
  [-1,  "#254777", "#7480AE", "#C296AC", "#F7A35C", "#FF6F55", 0.80, "#9AA0CC", 0.40],
  [1,   "#2A5184", "#8090BA", "#D4A6A8", "#FBB764", "#FF8458", 1.25, "#A3ADD4", 0.45],
  [4,   "#2D5C94", "#83A0C6", "#D8BDB4", "#FBD08A", "#FFA868", 1.55, "#A9BBDC", 0.50],
  [9,   "#2E66A3", "#79A6CD", "#D0D2CC", "#F2E0B8", "#FFCB92", 1.75, "#AEC6E4", 0.55],
  [20,  "#2D6CB0", "#6CA4D3", "#C2DAE6", "#DDE7E4", "#FFE6C2", 1.90, "#AFCBEA", 0.58],
  [90,  "#2A69B2", "#619FD4", "#BAD8E8", "#CFE4EC", "#FFF2DC", 2.00, "#B1CEEC", 0.60]
].map((r) => [r[0], lin(r[1]), lin(r[2]), lin(r[3]), lin(r[4]), lin(r[5]).map((x) => x * r[6]), lin(r[7]).map((x) => x * r[8])]);

function aOra(el) {
  let i = 0; while (i < ORE.length - 2 && ORE[i + 1][0] < el) i++;
  const a = ORE[i], b = ORE[i + 1], t = clamp((el - a[0]) / (b[0] - a[0]));
  return [1, 2, 3, 4, 5, 6].map((k) => mixv(a[k], b[k], t));
}
/* cielo coperto: stesso schema, senza sole */
const GRIGI = [
  [-90, "#0A1222", "#121C2E", 0.075], [-12, "#0C1628", "#17233A", 0.085], [-6, "#22304A", "#3C4A64", 0.17], [-2, "#46566F", "#76849A", 0.33],
  [3, "#73859A", "#A3AFBC", 0.55], [10, "#91A2B3", "#BEC8D1", 0.80], [90, "#9BACBC", "#C8D1D9", 0.90]
].map((r) => [r[0], lin(r[1]), lin(r[2]), r[3]]);
function grigio(el) {
  let i = 0; while (i < GRIGI.length - 2 && GRIGI[i + 1][0] < el) i++;
  const a = GRIGI[i], b = GRIGI[i + 1], t = clamp((el - a[0]) / (b[0] - a[0]));
  return [mixv(a[1], b[1], t), mixv(a[2], b[2], t), a[3] + (b[3] - a[3]) * t];
}

/* s: { solEl, solAz, lunEl, lunAz, lunLuce, basse, medie, alte (0-1), pioggia (mm/h), neve (cm/h), nebbia (0-1), visibilita (m), temporale } */
export function luce(s) {
  const [zen, mez, anti, verso, sole, amb] = aOra(s.solEl);
  const [gz0, go0, ga0] = grigio(s.solEl), notte = liscio(-5, -11, s.solEl);
  /* con la luna alta anche le nuvole e la nebbia si schiariscono, d'argento; senza luna la notte coperta è blu profondo */
  const chiarore = notte * liscio(-1, 14, s.lunEl) * s.lunLuce, ga = ga0 + 0.055 * chiarore, gz = mixv(gz0, lin("#1B2A4A"), chiarore * 0.75), go = mixv(go0, lin("#33466E"), chiarore * 0.75), tinta = (c) => mixv(c, [0.40, 0.56, 0.90], notte * 0.9);
  const cop = clamp(1 - (1 - s.basse) * (1 - s.medie * 0.85) * (1 - s.alte * 0.28));
  const g = Math.pow(cop, 1.5);
  const bagna = liscio(0.02, 0.9, s.pioggia) * 0.40 + clamp(s.pioggia / 8) * 0.18 + (s.temporale ? 0.14 : 0), bianco = liscio(0.02, 0.6, s.neve) * 0.55;
  const scuro = 1 - bagna, chiaro = (c) => mixv(c.map((x) => x * scuro), [0.52, 0.58, 0.64].map((x) => x * ga * 1.08), bianco);
  const gz2 = chiaro(gz), go2 = chiaro(go);
  const r = {};
  r.zen = mixv(zen, gz2, g); r.mez = mixv(mez, mixv(gz2, go2, 0.45), g); r.anti = mixv(anti, go2, g * 0.94); r.verso = mixv(verso, go2, g * 0.85);
  /* quanto sole arriva a terra attraverso le nuvole */
  const sparse = liscio(0.86, 0.62, s.basse);              // nuvole sparse: il sole passa a chiazze invece di spegnersi ovunque
  r.chiazze = s.basse * sparse * (1 - s.nebbia);
  r.passa = clamp(1 - s.basse * (0.95 - 0.70 * sparse)) * clamp(1 - s.medie * 0.72) * clamp(1 - s.alte * 0.30) * (1 - s.nebbia * 0.97);
  r.sole = sole.map((x) => x * r.passa);
  /* di notte la luna fa la parte del sole: fredda e debole */
  const lunaSu = liscio(-1, 8, s.lunEl) * s.lunLuce * notte * clamp(1 - s.basse * 0.9) * clamp(1 - s.medie * 0.6) * (1 - s.nebbia);
  r.notte = notte; r.daLuna = lunaSu > 0.02 && notte > 0.3;
  const lunaCol = lin("#BFD2FF").map((x) => x * 0.34 * lunaSu);
  r.luce = r.daLuna ? lunaCol : r.sole;
  r.luceAz = r.daLuna ? s.lunAz : s.solAz; r.luceEl = r.daLuna ? s.lunEl : s.solEl;
  const ambG = tinta(mixv([1, 1, 1], lin("#C9D6E6"), 0.6)).map((x) => x * ga * 0.62);
  r.amb = mixv(amb, ambG, g).map((x, i) => x * (1 - bagna * 0.6) + lunaCol[i] * 0.22);
  if (lunaSu > 0) { const k = lunaSu * 0.05; r.zen = mixv(r.zen, lin("#27457F"), k * 3); r.mez = mixv(r.mez, lin("#3B5C99"), k * 3); r.anti = mixv(r.anti, lin("#4A69A0"), k * 3); r.verso = mixv(r.verso, lin("#4A69A0"), k * 3); }
  /* foschia: di giorno chiara, la sera prende il colore dell'orizzonte */
  r.neb = mixv(mixv(r.anti, r.mez, 0.25), mixv(go2, tinta([0.66, 0.70, 0.74]).map((x) => x * ga), 0.7), clamp(s.nebbia * 0.95 + g * 0.3));
  /* nuvole: faccia al sole e pancia */
  const caldo = liscio(-5, -1, s.solEl) * liscio(9, 2, s.solEl);
  const nl = mixv(tinta([0.93, 0.95, 0.98]).map((x) => x * (0.10 + ga * 1.05)), lin("#FFB08A"), caldo * 0.75);
  r.nuvL = mixv(nl, go2.map((x) => x * 1.12), g * 0.8);
  r.nuvO = mixv(mixv(gz, go, 0.45), gz2, 0.6);
  r.nuvAlte = mixv(tinta([0.92, 0.95, 1]).map((x) => x * (0.09 + ga * 1.0)), lin("#FF9A78"), caldo * 0.85);
  r.cop = cop; r.grigio = g; r.giorno = liscio(-7, 3, s.solEl);
  /* colore del testo sopra il cielo: scuro solo se lì in alto è davvero chiaro (nebbia, neve, coperto di giorno) */
  const su = mixv(r.zen, r.neb, s.nebbia * 0.97); r.testoScuro = luminanza(su) > 0.255;
  /* la neve: l'occhio si abitua e la vede bianca anche quando la luce è poca (cielo coperto), non grigia. Di notte resta com'è. */
  const alto = Math.sin(Math.max(0, r.luceEl) * Math.PI / 180), sullaNeve = luminanza(r.amb) + luminanza(r.luce) * liscio(-0.02, 0.2, alto) * (0.42 + 0.58 * Math.min(1, alto * 1.15));
  r.neveK = 1 + (clamp(1.42 / (0.9 * sullaNeve), 1, 2.15) - 1) * liscio(-7, 3, s.solEl);
  r.rosa = liscio(-2.2, -0.6, s.solEl) * liscio(7, 2, s.solEl) * r.passa;
  return r;
}
