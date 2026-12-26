/* MeteoAle 2 · Disegni della pagina
   L'auto con il ghiaccio che troverai, la notte del vetro, la pioggia ogni quarto d'ora, i monti con zero gradi e neve, il giro del sole. */
import { luce, css, lin, mixv, clamp, liscio } from "./luce.js";
import { tAQuota, biancore } from "./fisica.js";
import { disegna as primoPiano, AUTO } from "./primopiano.js";
import * as A from "./astri.js";
import { gradi, migliaia, alle, alleMin, orologio } from "./parole.js";
import { n1 } from "./rumore.js";
const ORA = 3600e3, T_COL = [[-40, "#821692"], [-30, "#8257DB"], [-20, "#208CEC"], [-10, "#20C4E8"], [0, "#23DDDD"], [10, "#C2FF28"], [20, "#FFF028"], [25, "#FFC228"], [30, "#FC8014"], [35, "#E8361E"], [40, "#9E0B26"]].map(([t, h]) => [t, [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))]);
export function coloreT(t) { let i = 0; while (i < T_COL.length - 2 && T_COL[i + 1][0] < t) i++; const [a, x] = T_COL[i], [b, y] = T_COL[i + 1], u = clamp((t - a) / (b - a)); return `rgb(${x.map((v, j) => Math.round(v + (y[j] - v) * u))})`; }

export function tavolozza() { const s = getComputedStyle(document.documentElement), v = (k) => s.getPropertyValue(k).trim(); return { carta: v("--carta"), carta2: v("--carta2"), inchiostro: v("--inchiostro"), inchiostro2: v("--inchiostro2"), linea: v("--linea"), oro: v("--oro"), pioggia: v("--pioggia"), neve: v("--neve"), titoli: v("--titoli"), testi: v("--testi"), scuro: document.documentElement.dataset.tema === "scuro", rem: parseFloat(s.fontSize) || 17 }; }
function tela(cv, H) {
  const W = Math.round(cv.getBoundingClientRect().width) || cv.parentElement.clientWidth, D = Math.min(devicePixelRatio || 1, 3); cv.width = Math.round(W * D); cv.height = Math.round(H * D); cv.style.height = H + "px";
  const c = cv.getContext("2d"); c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, W, H); c.lineJoin = c.lineCap = "round"; return [c, W];
}
/* testo con un bordo del colore di fondo: resta leggibile anche sopra le linee */
function scrivi(c, t, x, y, col, fondo, l = 4) { if (fondo) { c.lineWidth = l; c.strokeStyle = fondo; c.lineJoin = "round"; c.strokeText(t, x, y); } c.fillStyle = col; c.fillText(t, x, y); }

/* luce di una certa ora, per disegnare fuori dalla scena principale */
export function lucePer(M, ms, cielo) { const l = M.luogo, st = M.statoA(ms), so = A.sole(ms, l.lat, l.lon), lu = A.luna(ms, l.lat, l.lon); return { st, so, lu, L: luce({ ...st.scena, ...cielo, solEl: so.alt, solAz: so.az, lunEl: lu.alt, lunAz: lu.az, lunLuce: lu.luce }) }; }

/* ---------- l'auto da vicino, com'è a una certa ora ----------
   chiara = un'illustrazione, non una fotografia: luce pulita del primo mattino, così il ghiaccio si vede bene anche se fuori c'è nebbia.
   Altrimenti la luce è quella vera; di notte ci pensa quella di casa, che arriva da sinistra. */
export function auto(cv, M, ms, az, forza = {}, chiara = false) {
  const W = Math.round(cv.getBoundingClientRect().width) || 390, H = Math.round(W * 196 / 390), D = Math.min(devicePixelRatio || 1, 3); cv.width = W * D; cv.height = H * D; const c = cv.getContext("2d"), w = cv.width, h = cv.height, P = M.P, dove = az ?? (P ? P.bella : 0);
  let { st, so, L } = lucePer(M, ms), sole = so.alt > M.orizz(so.az) ? 1 : 0, da = L.luceAz - dove, su = L.luceEl, neb = st.scena.nebbia;
  if (chiara) { L = luce({ ...st.scena, basse: .1, medie: .1, alte: .3, nebbia: 0, pioggia: 0, neve: 0, temporale: false, solEl: 7, solAz: 120, lunEl: -30, lunAz: 0, lunLuce: 0 }); L = { ...L, luce: lin("#FFE6C6").map((x) => x * 1.85), amb: lin("#B4CBEA").map((x) => x * .62) }; sole = 1; da = 216; su = 20; neb = 0; }
  /* di notte: un lampione appena caldo e le ombre blu, così la neve resta neve */
  else if (L.giorno < .9) { const buio = 1 - L.giorno, lamp = lin("#FFDDB0").map((x) => x * .44 * buio), blu = lin("#7C9FDE").map((x) => x * .27 * buio), k = L.daLuna || sole ? 1 - buio * .8 : 0; L = { ...L, luce: L.luce.map((x, i) => x * k + lamp[i]), amb: L.amb.map((x, i) => x + blu[i]), daLuna: true }; if (buio > .3) { da = 218; su = 22; } }
  const g = c.createLinearGradient(0, 0, 0, h * .72); g.addColorStop(0, css(mixv(L.zen, L.mez, .45))); g.addColorStop(.55, css(L.mez)); g.addColorStop(1, css(mixv(L.anti, L.verso, .4))); c.fillStyle = g; c.fillRect(0, 0, w, h);
  /* il profilo vero dei monti, in controluce, sfocato dalla distanza */
  if (P && neb < .6) { const campo = 30, k = h * .42 / Math.max(6, P.alto), col = chiara ? lin("#8FA9CC") : mixv(L.neb, mixv(L.amb, L.luce, .25).map((x) => x * .55), .45); c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 3) c.lineTo(x, h * .60 - M.orizz(dove + (x / w - .5) * campo) * k); c.lineTo(w, h); c.closePath(); c.fillStyle = css(col); c.fill(); }
  primoPiano(cv, 390, D, L, { relSole: da, luceEl: su, soleQui: sole, monte: M.quota > 220 && M.luogo.lat > 42.5, abeti: (M.quota > 220 && M.luogo.lat > 42.5) || M.luogo.lat > 48.5, ...st.casa, ...forza }, AUTO);
  c.setTransform(1, 0, 0, 1, 0, 0); if (neb > .3) { c.fillStyle = css(L.neb, neb * .42); c.fillRect(0, 0, w, h); }
}

/* ---------- la notte del vetro: aria, vetro e quando si forma il ghiaccio ---------- */
export function notteVetro(cv, M, m, ms, C) {
  const H = 214, [c, W] = tela(cv, H), S = m.serie.filter((p) => p.t >= m.quando - 14.5 * ORA && p.t <= m.quando + 5 * ORA), sx = 8, dx = W - 8, su = 30, giu = H - 30, t0 = S[0].t, t1 = S[S.length - 1].t;
  const v = S.flatMap((p) => [p.T, p.vetro]), a = Math.min(...v, 0) - 1.2, b = Math.max(...v, 1.5) + 1.2, X = (t) => sx + (t - t0) / (t1 - t0) * (dx - sx), Y = (t) => giu - (t - a) / (b - a) * (giu - su), ghi = C.scuro ? "#1D4468" : "#CFE8F8", blu = C.scuro ? "#8FD0FF" : "#1C6FC4";
  /* quando c'è ghiaccio: più la fascia è piena, più è probabile */
  c.fillStyle = ghi; for (let x = sx; x < dx; x++) { const i = (x + .5 - sx) / (dx - sx) * (S.length - 1), j = Math.floor(i), p = S[j].pg + ((S[j + 1] || S[j]).pg - S[j].pg) * (i - j); if (p < .12) continue; c.globalAlpha = clamp(p * 1.05); c.fillRect(x, su - 8, 1, giu - su + 8); } c.globalAlpha = 1;
  let k = null; const banda = (p, q) => { c.beginPath(); for (let x = X(p); x < X(q) - 1; x += 8) { c.moveTo(x, su - 8); c.lineTo(x + 4, su + 1); c.lineTo(Math.min(x + 8, X(q)), su - 8); } c.fillStyle = C.scuro ? "#A9DEFF" : "#7FBCE6"; c.fill(); c.font = `600 ${C.rem * .78}px ${C.testi}`; c.textBaseline = "alphabetic"; const t = m.tipo === "neve" ? "neve o ghiaccio sul vetro" : "ghiaccio sul vetro", w = c.measureText(t).width / 2 + 2; c.textAlign = "center"; c.fillStyle = C.scuro ? "#BFE6FF" : "#1F5C8C"; c.fillText(t, clamp((X(p) + X(q)) / 2, w, W - w), su - 14); };
  S.forEach((p) => { const g = p.pg >= .5; if (g && k == null) k = p.t; if (!g && k != null) { banda(k, p.t); k = null; } }); if (k != null) banda(k, t1);
  /* zero gradi */
  c.strokeStyle = C.inchiostro2; c.globalAlpha = .6; c.lineWidth = 1; c.setLineDash([2, 4]); c.beginPath(); c.moveTo(sx, Y(0)); c.lineTo(dx, Y(0)); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
  const riga = (f, col, l) => { c.beginPath(); S.forEach((p, i) => i ? c.lineTo(X(p.t), Y(f(p))) : c.moveTo(X(p.t), Y(f(p)))); c.strokeStyle = col; c.lineWidth = l; c.stroke(); };
  riga((p) => p.T, C.inchiostro2, 2); riga((p) => p.vetro, blu, 3.4);
  /* nomi delle due linee: nel primo posto dove non toccano le linee, lo zero, le ore e il cursore */
  const q = S.reduce((z, y) => Math.abs(y.t - ms) < Math.abs(z.t - ms) ? y : z), x = X(q.t), alto = C.rem * .62, P = (px) => S[clamp(Math.round((px - sx) / (dx - sx) * (S.length - 1)), 0, S.length - 1)], aria = (p) => p.T, vetro = (p) => p.vetro, presi = [];
  const tratto = (f, x0, w) => { let a = 1e9, b = -1e9; for (let i = x0 - 4; i <= x0 + w + 4; i += 2) { const y = Y(f(P(i))); a = Math.min(a, y); b = Math.max(b, y); } return [a, b]; };
  c.font = `600 ${C.rem * .84}px ${C.testi}`; c.textAlign = "left"; c.textBaseline = "alphabetic";
  for (const [nome, f, altra, col] of [["aria", aria, vetro, C.inchiostro2], ["vetro", vetro, aria, blu]]) {
    const w = c.measureText(nome).width; let fatto = false;
    for (let x0 = sx + 14; x0 < dx - w - 24 && !fatto; x0 += 5) {
      if (x > x0 - 12 && x < x0 + w + 12) continue; const m = P(x0 + w / 2), [a, b] = tratto(f, x0, w), [a2, b2] = tratto(altra, x0, w), prima = Y(f(m)) <= Y(altra(m));
      for (const sopra of [prima, !prima]) {
        const y = sopra ? a - 7 : b + 8 + alto, y0 = y - alto; if (y0 < su + 5 || y > giu + 3 || (a2 < y + 4 && b2 > y0 - 4) || (Y(0) > y0 - 3 && Y(0) < y + 3) || presi.some((r) => x0 < r[1] + 6 && x0 + w > r[0] - 6 && y > r[2] - 4 && y0 < r[3] + 4)) continue;
        scrivi(c, nome, x0, y, col, m.pg >= .3 ? ghi : C.carta); presi.push([x0, x0 + w, y0, y]); fatto = true; break;
      }
    }
  }
  c.textAlign = "right"; c.fillStyle = C.inchiostro2; c.font = `500 ${C.rem * .78}px ${C.testi}`; scrivi(c, "0°", dx, Y(0) - 5, C.inchiostro2, null);
  /* ore */
  c.textAlign = "center"; for (let t = Math.ceil(t0 / ORA) * ORA; t <= t1; t += ORA) { const h = M.F.a(t).h; if (h % 3) continue; c.fillText(h, clamp(X(t), 10, W - 10), H - 9); }
  /* cursore */
  c.strokeStyle = "#C9B27C"; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x, su - 8); c.lineTo(x, giu + 4); c.stroke();
  for (const [f, col, s] of [[q.T, C.inchiostro2, -1], [q.vetro, blu, 1]]) { c.beginPath(); c.arc(x, Y(f), 5.5, 0, 7); c.fillStyle = col; c.fill(); c.lineWidth = 2; c.strokeStyle = C.carta; c.stroke(); }
  return { punto: q, tempo: (px) => clamp(t0 + (px - sx) / (dx - sx) * (t1 - t0), t0, t1) };
}

/* ---------- pioggia nelle prossime ore ---------- */
export function pioggia(cv, M, C) {
  const H = 116, [c, L] = tela(cv, H), Q = M.quarti; c.font = `500 ${C.rem * .76}px ${C.testi}`; c.textBaseline = "middle";
  const W = L - Math.ceil(c.measureText("moderata").width) - 9, giu = H - 24, su = 8, l = W / Q.length, Y = (x) => giu - clamp(Math.sqrt(x / 12)) * (giu - su);      // a destra resta lo spazio per i nomi
  for (const [x, n] of [[1, "debole"], [4, "moderata"], [10, "forte"]]) { c.strokeStyle = C.linea; c.lineWidth = 1; c.beginPath(); c.moveTo(0, Y(x)); c.lineTo(W, Y(x)); c.stroke(); c.textAlign = "left"; c.fillStyle = C.inchiostro2; c.fillText(n, W + 8, Y(x)); }
  Q.forEach((q, i) => { if (q.mmh < .1) return; const y = Y(q.mmh); c.fillStyle = q.nv > 0 ? C.neve : C.pioggia; c.beginPath(); c.moveTo(i * l + 1, giu); c.lineTo(i * l + 1, y + 3); c.quadraticCurveTo(i * l + 1, y, i * l + 4, y); c.lineTo((i + 1) * l - 4, y); c.quadraticCurveTo((i + 1) * l - 1, y, (i + 1) * l - 1, y + 3); c.lineTo((i + 1) * l - 1, giu); c.fill(); });
  c.fillStyle = C.inchiostro2; c.fillRect(0, giu, W, 1); c.textAlign = "left"; let libero = 0; Q.forEach((q, i) => { const d = M.F.a(q.a), t = i === 0 ? "adesso" : String(d.h), x = i * l + (i ? 1 : 0); if ((d.mi && i) || x < libero) return; c.fillText(t, x, H - 10); libero = x + c.measureText(t).width + C.rem * .45; });
}

/* ---------- i monti in metri: zero gradi, neve al suolo, temperatura a ogni quota ----------
   Qui l'altezza sul disegno è la quota vera, non quella che si vede. Per ogni direzione si prende il punto più alto dentro tre fasce
   di distanza, più i monti lontani presi dall'orizzonte: vengono quattro quinte, come in un teatro. Colori sempre di giorno: è un disegno da leggere. */
function quinte(P, az, campo, W) {
  const L = P.latoGriglia, R = P.mezzoGriglia, g = P.griglia, cella = 2 * R / L, RAD = Math.PI / 180, out = [];
  const q = (x, y) => { const u = clamp((x + R) / cella - .5, 0, L - 1.001), v = clamp((y + R) / cella - .5, 0, L - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * L + i; return ((g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + L] * (1 - a) + g[k + L + 1] * a) * b) / 10 - 100; };
  const lon = new Float32Array(W + 1).fill(NaN); let c = 0; for (let x = 0; x <= W; x++) { const a = az + (x / W - .5) * campo, i = Math.floor((((a % 360) + 360) % 360) / 360 * P.colonne) % P.colonne, d = P.dOrizzonte[i]; if (d > R * .985) { lon[x] = P.occhio + Math.tan(P.orizzonte[i] * RAD) * d + d * d * 6.83e-8; c++; } }
  if (c > W * .12) { let u = -1; for (let x = 0; x <= W + 1; x++) if (x > W || lon[x] === lon[x]) { const v0 = u < 0 ? lon[x] : lon[u], v1 = x > W ? lon[u] : lon[x]; for (let k = u + 1; k < x && k <= W; k++) lon[k] = v0 + (v1 - v0) * (k - u) / (x - u); u = x; } out.push(lon); }
  for (const [d1, d0] of [[R * .985, 17000], [17000, 7000], [7000, 1800]]) { const z = new Float32Array(W + 1); for (let x = 0; x <= W; x++) { const a = (az + (x / W - .5) * campo) * RAD, s = Math.sin(a), k = Math.cos(a); let m = -99; for (let d = d0; d < d1; d += Math.max(70, d * .011)) { const v = q(s * d, k * d); if (v > m) m = v; } z[x] = m; } out.push(z); }
  /* le quinte lontane si ammorbidiscono: così stirate in altezza sembrerebbero aghi */
  return out.map((Z, i) => { let a = Z; for (const r of [[], [5, 4], [4, 3], [2], [1]][Math.max(1, 5 - (out.length - i))]) { const b = new Float32Array(a.length); for (let x = 0; x < a.length; x++) { let s = 0, n = 0; for (let j = -r; j <= r; j++) { const v = a[x + j]; if (v !== undefined) { s += v; n++; } } b[x] = s / n; } a = b; } return a; });
}
export function monti(cv, M, az, ms, C) {
  const H = 312, [c, W] = tela(cv, H), P = M.P, st = M.statoA(ms), campo = clamp(62 * Math.pow(W / 390, .5), 56, 110), S = quinte(P, az, campo, W), mx = Math.max(...S.map((z) => Math.max(...z))), z0 = M.quota, z1 = Math.max(mx + (mx - z0) * .20 + 120, z0 + 700), giu = H - 40, su = 10, Y = (z) => giu - (z - z0) / (z1 - z0) * (giu - su), nodi = st.a.nodi.map((q) => q.slice()); nodi[0][1] = st.T;
  const est = st.scena.estate, h2 = (h) => lin(h), aria = lin("#B9D3E6"), qn = st.quotaNeve, inchiostro = "#14233A", alone = "rgba(240,246,251,.86)", velo = [.62, .42, .24, .06].slice(4 - S.length);
  const g = c.createLinearGradient(0, 0, 0, giu); g.addColorStop(0, C.scuro ? "#5B93C8" : "#6FA8DA"); g.addColorStop(1, "#D5E5EC"); c.fillStyle = g; c.fillRect(0, 0, W, H);
  const roc = h2("#AFA294"), bo = h2(est > .5 ? "#3D6A4A" : "#4F6459"), pr = h2(est > .5 ? "#86A65E" : "#95946B"), nev = h2("#FBFCFE");
  S.forEach((Z, n) => {
    const v = velo[n], T = (x) => css(mixv(x, aria, v)); c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x++) c.lineTo(x, Y(Z[x])); c.lineTo(W, H); c.closePath(); c.save(); c.clip();
    const zt = Math.max(...Z), yt = Y(zt), gb = c.createLinearGradient(0, yt, 0, Y(z0)), k = (z) => clamp((Y(z) - yt) / Math.max(1, Y(z0) - yt)); gb.addColorStop(0, T(zt > P.bosco + 60 ? roc : bo)); gb.addColorStop(k(P.bosco + 90), T(zt > P.bosco + 60 ? roc : bo)); gb.addColorStop(k(P.bosco - 90), T(bo)); gb.addColorStop(k(z0 + 260), T(bo)); gb.addColorStop(1, T(pr)); c.fillStyle = gb; c.fillRect(0, yt - 1, W, H);
    if (qn != null && qn < zt) { c.beginPath(); c.moveTo(0, 0); for (let x = 0; x <= W; x += 2) c.lineTo(x, Y(qn + (n1(x / 26 + n * 7, 3.3) - .5) * 130 + (n1(x / 8, 9.1 + n) - .5) * 70)); c.lineTo(W, 0); c.closePath(); c.fillStyle = T(nev); c.fill(); }
    /* ogni cima ha un fianco al sole e uno in ombra, divisi da uno spigolo: è così che i manifesti facevano i monti */
    for (let x = 1; x < W; x++) { if (!(Z[x] >= Z[x - 1] && Z[x] > Z[x + 1])) continue; let b = x, f = x; while (b < W && (Z[b + 1] <= Z[b] + 6 || Z[Math.min(W, b + 3)] < Z[b])) { b++; if (Z[b] < Z[f]) f = b; } const y0 = Y(Z[x]), y1 = Y(Z[f]), q = y1 - y0; if (q > 7) { const om = c.createLinearGradient(0, y0, 0, qn != null && Z[x] > qn + 60 ? Math.min(y1 + q * .35, Y(qn) + 5) : y1 + q * .35), al = .32 * (1 - v); for (const [k, a] of [[0, 1], [.6, .85], [1, 0]]) om.addColorStop(k, `rgba(44,76,130,${(al * a).toFixed(3)})`); c.fillStyle = om; c.beginPath(); c.moveTo(x, y0 - 1); for (let j = x; j <= f; j++) c.lineTo(j, Y(Z[j]) - 1); c.lineTo(f, y1 + q * .35); c.lineTo(x + (f - x) * .52, y1 + q * .75); c.lineTo(x + (f - x) * .30, y0 + q * .95); c.lineTo(x + (f - x) * .34, y0 + q * .62); c.lineTo(x + (f - x) * .10, y0 + q * .34); c.closePath(); c.fill(); } x = Math.max(x, f); }
    c.restore();
  });
  c.textBaseline = "alphabetic"; const etichetta = (t, x, y, a = "left", p = 600) => { c.font = `${p} ${C.rem * .82}px ${C.testi}`; c.textAlign = a; scrivi(c, t, x, y, inchiostro, alone, 4.5); };
  /* scala delle quote, a destra, con quanti gradi ci sono */
  const passo = z1 - z0 > 2300 ? 1000 : 500, zero = st.zero != null && st.zero > z0 + 60 && st.zero < z1 - 60 ? st.zero : null, yn = qn != null && qn < mx - 60 && qn > z0 + 60 ? Y(qn) : null;
  for (let z = Math.ceil((z0 + 150) / passo) * passo; z < z1 - 90; z += passo) { const y = Y(z); c.fillStyle = inchiostro; c.globalAlpha = .5; c.fillRect(W - 8, y - .5, 8, 1); c.globalAlpha = 1; if (zero != null && Math.abs(Y(zero) - y) < 17) continue; etichetta(`${migliaia(z)} m   ${gradi(tAQuota(nodi, z))}`, W - 13, y + 4.5, "right", 500); }
  /* zero gradi e neve */
  if (zero != null) { const y = Y(zero), riga = (s, l) => { c.strokeStyle = s; c.lineWidth = l; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }; c.lineCap = "butt"; c.setLineDash([8, 6]); riga(alone, 4.4); riga(inchiostro, 1.7); c.setLineDash([]); etichetta(`Zero gradi a ${migliaia(Math.round(zero / 50) * 50)} m`, 14, y - 8); }
  if (yn != null && M.neveMisurata) { const vicino = zero != null && Math.abs(Y(zero) - yn) < 30; etichetta(`Neve sopra i ${migliaia(Math.round(qn / 50) * 50)} m`, 14, vicino ? (Y(zero) < yn ? Y(zero) + 21 : Y(zero) - 27) : yn - 7); }
  /* cime */
  const pos = []; for (const k of (P.cime || [])) { const d = ((k.az - az + 540) % 360) - 180, x = W / 2 + d / campo * W, y = Y(k.quota); if (x < 44 || x > W - 44 || pos.length >= Math.max(3, Math.floor(W / 118)) || pos.some((q) => Math.abs(q - x) < 90)) continue; const yy = Math.max(26, y - 24); if (x > W - 128 && Math.abs(((yy - 6 - su) / (giu - su)) % 1) < .001) continue; pos.push(x);
    c.fillStyle = inchiostro; c.globalAlpha = .7; c.fillRect(x - .5, yy + 17, 1, Math.max(0, y - yy - 18)); c.globalAlpha = 1; etichetta(breve(k.nome), x, yy, "center"); etichetta(gradi(tAQuota(nodi, k.quota)), x + 1, yy + 14, "center", 500); }
  /* il prato di casa: da qui si parte a contare */
  const bianco = st.sd > 1; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 4) c.lineTo(x, giu + 4 * Math.sin(x / 61 + 1) - 1); c.lineTo(W, H); c.closePath(); c.fillStyle = bianco ? "#EEF3F8" : est > .5 ? "#6E9150" : "#7C7F55"; c.fill();
  const xc = 15, yc = giu + 8; c.fillStyle = "#F3EDE0"; c.fillRect(xc + 2, yc + 8, 17, 12); c.fillStyle = "#6B3B2A"; c.beginPath(); c.moveTo(xc - 1, yc + 9); c.lineTo(xc + 10.5, yc - 1); c.lineTo(xc + 22, yc + 9); c.closePath(); c.fill(); c.fillStyle = "#FFC44D"; c.fillRect(xc + 8, yc + 11, 5, 6); c.fillStyle = bianco ? inchiostro : "#fff"; c.font = `600 ${C.rem * .86}px ${C.testi}`; c.textAlign = "left"; c.fillText(`Qui, ${migliaia(M.quota)} m`, xc + 31, yc + 17); c.textAlign = "right"; c.fillText(gradi(st.T), W - 13, yc + 17);
}
export const breve = (n) => { n = n.replace(/^(monte|mont|m\.)\s+/i, "M. ").replace(/\b(del|della|dei|di|de|dal|al)\b/gi, (x) => x.toLowerCase()); return n[0].toUpperCase() + n.slice(1); };

/* ---------- il giro del sole di oggi contro il profilo vero dei monti ---------- */
export function giroSole(cv, M, ms, C, segna = true) {
  const H = 232, [c, W] = tela(cv, H), l = M.luogo, F = M.F, t0 = F.quando(ms, 0, 0), p = []; for (let t = t0; t <= t0 + 24 * ORA; t += 5 * 60e3) { const s = A.sole(t, l.lat, l.lon); p.push({ t, az: s.az, alt: s.alt, vede: s.alt > Math.max(-.3, M.orizz(s.az)) }); }
  const su0 = p.filter((q) => q.alt > -1), sud = l.lat >= 0; if (su0.length < 4) return null; const norm = (a) => sud ? a : ((a + 180) % 360) - 180;
  let a0 = Math.min(...su0.map((q) => norm(q.az))) - 12, a1 = Math.max(...su0.map((q) => norm(q.az))) + 12; const mxs = Math.max(...su0.map((q) => q.alt)); let mxo = 0; for (let a = a0; a <= a1; a += .5) mxo = Math.max(mxo, M.orizz(a));
  const e1 = Math.max(mxs * 1.16 + 3, mxo + 5), e0 = -e1 * .07, giu = H - 22, su = 20, X = (a) => (norm(a) - a0) / (a1 - a0) * W, Y = (e) => giu - (e - e0) / (e1 - e0) * (giu - su), { L, so } = lucePer(M, ms, { basse: 0, medie: 0, alte: .1, nebbia: 0, pioggia: 0, neve: 0 });      // il percorso si disegna sempre a cielo pulito
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, css(mixv(L.zen, L.mez, .3))); g.addColorStop(.75, css(mixv(L.mez, L.anti, .55))); g.addColorStop(1, css(L.anti)); c.fillStyle = g; c.fillRect(0, 0, W, H);
  const chiaro = L.testoScuro || (0.2126 * L.mez[0] + .7152 * L.mez[1] + .0722 * L.mez[2]) > .34, su1 = chiaro ? "#14233A" : "#fff", alone = chiaro ? "rgba(238,244,250,.7)" : "rgba(10,20,40,.55)", giallo = chiaro ? "#F0A000" : "#FFD257";
  const tratto = (f, col, w, dash) => { c.beginPath(); let k = false; for (const q of p) { if (!f(q)) { k = false; continue; } const x = X(q.az), y = Y(q.alt); if (k && Math.abs(x - k) < W * .3) c.lineTo(x, y); else c.moveTo(x, y); k = x; } c.setLineDash(dash || []); c.strokeStyle = col; c.lineWidth = w; c.stroke(); c.setLineDash([]); };
  tratto((q) => q.alt > e0 && q.vede, giallo, 4);
  /* monti: due piani di colore, come nella scena */
  c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 1) c.lineTo(x, Y(M.orizz(a0 + x / W * (a1 - a0)))); c.lineTo(W, H); c.closePath(); c.fillStyle = css(mixv(L.zen, L.mez, .3).map((x) => x * .46)); c.fill();
  c.globalAlpha = .9; tratto((q) => q.alt > e0 && !q.vede, giallo, 1.6, [1, 6]); c.globalAlpha = 1;
  /* ore lungo il percorso */
  c.font = `600 ${C.rem * .8}px ${C.testi}`; c.textAlign = "center"; c.textBaseline = "alphabetic"; const giorno = su0.length / 12 > 11 ? 3 : 2;
  for (let h = 0; h < 24; h += 1) { const t = F.quando(ms, 0, h), s = A.sole(t, l.lat, l.lon); if (s.alt < .5) continue; const x = X(s.az), y = Y(s.alt); c.beginPath(); c.arc(x, y, h % giorno ? 2 : 3.6, 0, 7); c.fillStyle = s.alt > M.orizz(s.az) ? (chiaro ? "#fff" : "#fff") : "rgba(255,255,255,.6)"; c.fill(); if (h % giorno === 0) { c.strokeStyle = giallo; c.lineWidth = 1.5; c.stroke(); if (x > 14 && x < W - 14) scrivi(c, h, x, y - (segna && so.alt > e0 && Math.hypot(X(so.az) - x, Y(so.alt) - y) < 17 ? 17 : 10), s.alt > M.orizz(s.az) + 2 ? su1 : "#fff", s.alt > M.orizz(s.az) + 2 ? alone : "rgba(10,20,40,.5)", 3); } }
  if (segna && so.alt > e0) { const x = X(so.az), y = Y(so.alt); c.beginPath(); c.arc(x, y, 10, 0, 7); c.fillStyle = so.alt > M.orizz(so.az) ? "#FFD257" : "rgba(255,210,87,.35)"; c.fill(); c.lineWidth = 2.5; c.strokeStyle = "#fff"; c.stroke(); }
  c.fillStyle = "rgba(255,255,255,.86)"; c.font = `500 ${C.rem * .8}px ${C.testi}`; for (const [a, n] of [[90, "est"], [135, "sud-est"], [180, "sud"], [225, "sud-ovest"], [270, "ovest"], [45, "nord-est"], [315, "nord-ovest"], [0, "nord"]]) { const x = X(a); if (x > 24 && x < W - 24) c.fillText(n, x, H - 7); }
  return true;
}

/* ---------- la luna di stasera ---------- */
export function luna(cv, fase, scuro) {
  const D = Math.min(devicePixelRatio || 1, 3), l = cv.clientWidth || 60; cv.width = cv.height = l * D; const c = cv.getContext("2d"); c.scale(D, D); const r = l / 2 - 1, k = Math.cos(fase * Math.PI / 180), cresce = fase < 180;
  c.translate(l / 2, l / 2); c.beginPath(); c.arc(0, 0, r, 0, 7); c.fillStyle = scuro ? "#2C3D60" : "#8494AB"; c.fill(); c.save(); c.clip(); if (!cresce) c.scale(-1, 1);
  c.beginPath(); c.arc(0, 0, r + .5, -Math.PI / 2, Math.PI / 2); c.ellipse(0, 0, Math.abs(k) * (r + .5), r + .5, 0, Math.PI / 2, -Math.PI / 2, k > 0); c.closePath(); c.fillStyle = "#F7EFD2"; c.fill(); c.clip(); if (!cresce) c.scale(-1, 1);
  c.fillStyle = "rgba(150,140,110,.28)"; for (const [x, y, q] of [[-.32, -.3, .26], [.08, -.42, .2], [.3, -.12, .2], [-.42, .12, .3], [-.1, .02, .16], [.28, .3, .14], [-.2, .42, .16]]) { c.beginPath(); c.ellipse(x * r, y * r, q * r, q * r * .82, .4, 0, 7); c.fill(); } c.restore();
}
