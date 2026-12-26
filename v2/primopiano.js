/* MeteoAle 2 · Primo piano
   La casa, l'auto, il prato, gli abeti e i panni stesi davanti alle montagne. Non sono decorazione: rispondono al meteo.
   Il parabrezza brina quando brinerà davvero, la neve si posa se c'è, i panni sono fuori solo se asciugano,
   il fumo va dove va il vento, di notte resta accesa una finestra ("la casa veglia").
   Disegno su una tela 2D; i colori vengono dalla stessa luce dei monti (luce.js). */
import { css, mixv, clamp, liscio, lin } from "./luce.js";

const COSE = {                                                 // colori propri delle cose (riflettanza)
  erbaI: [.135, .140, .062], erbaE: [.105, .185, .050], erbaA: [.175, .165, .060], neve: [.90, .93, .97], sentiero: [.30, .26, .20],
  intonaco: [.74, .70, .62], intonacoP: [.72, .52, .30], pietra: [.33, .32, .30], legno: [.150, .082, .045], legnoC: [.25, .145, .080], tetto: [.110, .098, .098], coppo: [.40, .165, .095],
  scuro: [.055, .105, .080], porta: [.17, .085, .045], telaio: [.60, .56, .50], camino: [.42, .39, .35],
  abete: [.020, .052, .040], abeteC: [.034, .078, .055], tronco: [.085, .060, .045], cipresso: [.026, .060, .030],
  auto: [.55, .058, .040], autoC: [.68, .090, .060], gomma: [.016, .016, .018], plastica: [.050, .052, .056], cromo: [.55, .56, .58], faro: [.78, .80, .80],
  tela1: [.78, .77, .74], tela2: [.16, .30, .52], tela3: [.72, .28, .22], tela4: [.76, .62, .26]
};
const toni = (c) => c.map((x) => 1 - Math.exp(-x * 1.18));

export const ALTO = 172;                                       // altezza della tela in css px (a scala 1)

/* L = luce(), s = stato: { relSole (gradi: da che parte arriva la luce rispetto a dove guardo), luceEl, soleQui (0-1), neveSuolo (cm), brina (0-1), brinaPrato (0-1),
   panni (bool), pioggia, vento, ora (0-24), estate (0-1), monte (bool), neveAuto (0-1), scena (altezza della scena in css px, solo se è bassa) } */
/* zoom = { x, y, w } in unità del disegno: ingrandisce un particolare (per esempio l'auto) su una tela già preparata da chi chiama */
export const AUTO = { x: 172, y: 9, w: 152 };
export function disegna(tela, W, dpr, L, s, zoom) {
  /* con la scena bassa (telefono coricato) casa e auto sono più piccole, per lasciare posto ai monti */
  const k = s.scena ? clamp(Math.min(W / 390, s.scena / 330), 0.74, 1.42) : clamp(W / 390, 0.86, 1.42), H = ALTO * k, w = Math.round(W * dpr), h = Math.round(H * dpr);
  if (!zoom && (tela.width !== w || tela.height !== h)) { tela.width = w; tela.height = h; }
  const c = tela.getContext("2d"); c.setTransform(1, 0, 0, 1, 0, 0);
  if (zoom) { const q = tela.width / zoom.w; c.setTransform(q, 0, 0, -q, -zoom.x * q, tela.height + zoom.y * q); } else { c.clearRect(0, 0, w, h); c.setTransform(dpr * k, 0, 0, -dpr * k, 0, h); }
  const A = { ...COSE, neve: COSE.neve.map((x) => x * (L.neveK || 1)) };
  c.lineJoin = "round"; c.lineCap = "round";
  const LW = W / k;                                            // larghezza in unità del disegno
  /* ---- luce ---- */
  const r = s.relSole * Math.PI / 180, e = Math.max(0, s.luceEl) * Math.PI / 180, qui = L.daLuna ? 1 : s.soleQui;
  const E = { fronte: Math.max(0, -Math.cos(r)) * Math.cos(e), destra: Math.max(0, Math.sin(r)) * Math.cos(e), sinistra: Math.max(0, -Math.sin(r)) * Math.cos(e), sopra: Math.sin(e) };
  const luce = (alb, esp, amb = 1) => toni(alb.map((x, i) => x * (L.luce[i] * qui * esp + L.amb[i] * amb)));
  const col = (alb, esp, amb, a) => css(luce(alb, esp, amb), a);
  const falda = clamp(E.sopra * 0.80 + E.destra * 0.62), davanti = E.fronte * 0.95 + E.sopra * 0.12, fianco = E.destra * 0.95 + E.sopra * 0.10;
  const notte = L.notte, sera = clamp(liscio(0.55, 0.12, L.giorno) + (1 - s.soleQui) * L.grigio * 0.0);
  /* ---- aiuti ---- */
  const via = (p, chiudi = true) => { c.beginPath(); p.forEach((q, i) => i ? (q.length === 6 ? c.bezierCurveTo(...q) : q.length === 4 ? c.quadraticCurveTo(...q) : c.lineTo(...q)) : c.moveTo(...q)); if (chiudi) c.closePath(); };
  const pieno = (p, f) => { via(p); c.fillStyle = f; c.fill(); };
  const linea = (p, f, l) => { via(p, false); c.strokeStyle = f; c.lineWidth = l; c.stroke(); };
  const rr = (x, y, a, b, q, f) => { c.beginPath(); q = Math.min(q, a / 2, b / 2); c.moveTo(x + q, y); c.arcTo(x + a, y, x + a, y + b, q); c.arcTo(x + a, y + b, x, y + b, q); c.arcTo(x, y + b, x, y, q); c.arcTo(x, y, x + a, y, q); c.closePath(); if (f) { c.fillStyle = f; c.fill(); } };
  const caso = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

  const neve = clamp((s.neveSuolo - 0.4) / 2.5), alta = clamp(s.neveSuolo / 25), bagnato = 1 - clamp(s.pioggia / 1.5) * 0.28;
  let erba = mixv(mixv(A.erbaI, A.erbaE, s.estate), A.erbaA, s.autunno || 0).map((x) => x * bagnato);
  erba = mixv(erba, [.52, .55, .56], (1 - neve) * s.brinaPrato * 0.55);
  const terra = mixv(erba, A.neve, neve), espT = clamp(E.sopra * 0.92 + 0.10 * Math.max(E.destra, E.sinistra, E.fronte));

  /* ---- prato ---- */
  const suolo = (x) => 52 + 9 * Math.cos((x - 40) / 95) + 5 * Math.sin(x / 47 + 1) + (x > LW - 120 ? (x - LW + 120) * 0.06 : 0);
  const bordo = []; for (let x = -4; x <= LW + 6; x += 6) bordo.push([x, suolo(x)]);
  const gp = c.createLinearGradient(0, 66, 0, 0); gp.addColorStop(0, col(terra.map((x) => x * 1.06), espT)); gp.addColorStop(1, col(terra.map((x) => x * (neve > .5 ? .86 : .66)), espT * 0.92));
  pieno([[-4, -4], ...bordo, [LW + 6, -4]], gp);
  /* ciuffi e chiazze */
  c.lineWidth = 0.8;
  for (let i = 0; i < 150; i++) { const x = caso(i) * LW, y = caso(i + 500) * (suolo(x) - 5), g = caso(i + 900); if (neve > 0.6 && g > 0.22) continue;
    c.strokeStyle = col(neve > 0.6 ? [.30, .30, .26] : erba.map((v) => v * (0.62 + g * 0.9)), espT, 1, 0.75); const a = 1.6 + (60 - y) * 0.035; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (g - .5) * 2.4, y + a * 1.6); c.stroke(); }
  if (neve > 0.05 && neve < 0.95) for (let i = 0; i < 26; i++) { const x = caso(i + 40) * LW, y = caso(i + 70) * (suolo(x) - 8), a = 10 + caso(i) * 26; c.fillStyle = col(neve > .5 ? erba : A.neve, espT, 1, 0.55); c.beginPath(); c.ellipse(x, y, a, a * 0.16, 0, 0, 7); c.fill(); }

  /* ---- vialetto dalla casa al fondo ---- */
  const xc = 26, xa = Math.min(LW - 172, 218) + Math.max(0, (LW - 420) * 0.25);
  pieno([[xc + 78, 49], [xa - 6, 40, xa + 10, 38], [xa + 62, 37], [xa + 70, 26, xa + 40, -6], [xa - 52, -6], [xa - 20, 20, xa - 44, 34], [xc + 92, 43]], col(mixv(A.sentiero.map((x) => x * bagnato), A.neve.map((x) => x * .93), neve * 0.88), espT, 1));

  /* ---- alberi dietro ---- */
  const albero = (x, y, a, n, tono) => {
    if (!s.abeti) {                                            // in pianura e al mare: cipressi
      const g = c.createLinearGradient(x - a * .11, 0, x + a * .11, 0), sx = E.sinistra * .9 + E.fronte * .5, dx = E.destra * .9 + E.fronte * .5;
      g.addColorStop(0, col(A.cipresso.map((v) => v * tono * 1.5), sx + E.sopra * .3)); g.addColorStop(1, col(A.cipresso.map((v) => v * tono * 1.5), dx + E.sopra * .3));
      pieno([[x - a * .10, y + 4], [x - a * .17, y + a * .45, x, y + a], [x + a * .17, y + a * .45, x + a * .10, y + 4]], g);
      rr(x - 1.4, y - 2, 2.8, 8, 0.5, col(A.tronco, davanti)); return;
    }
    rr(x - a * .025, y - 2, a * .05, a * .16, 0.4, col(A.tronco, davanti));
    const strati = 7;
    for (let i = 0; i < strati; i++) {
      const u = i / strati, yy = y + a * (.10 + u * .80), l = a * .235 * (1 - u * .86) * (1 + (caso(n + i) - .5) * .16), al = a * .245 * (1 - u * .34);
      const p = [[x, yy + al]], q = [], m = 4;
      for (let j = 1; j <= m; j++) { const t = j / m; p.push([x + l * t * .92, yy + al * (1 - t) - (j % 2 ? 0 : a * .012)]); if (j < m) p.push([x + l * t * .80, yy + al * (1 - t) - a * .010]); }
      p.push([x + l * .55, yy - a * .020], [x, yy + a * .012], [x - l * .55, yy - a * .020]);
      for (let j = m; j >= 1; j--) { const t = j / m; p.push([x - l * t * .92, yy + al * (1 - t) - (j % 2 ? 0 : a * .012)]); if (j > 1) p.push([x - l * (t - .5 / m) * .80, yy + al * (1 - t + .5 / m) - a * .010]); }
      const g = c.createLinearGradient(x - l, 0, x + l, 0), b = mixv(A.abete, A.abeteC, u);
      g.addColorStop(0, col(b.map((v) => v * tono * 1.35), E.sinistra * 1.1 + E.fronte * .7 + E.sopra * .25)); g.addColorStop(.5, col(b.map((v) => v * tono), E.fronte * .8 + E.sopra * .25)); g.addColorStop(1, col(b.map((v) => v * tono * 1.35), E.destra * 1.1 + E.fronte * .7 + E.sopra * .25));
      pieno(p, g);
      const nv = Math.max(neve * clamp(s.neveSuolo / 6), s.neveAlberi || 0);
      if (nv > 0.05) { c.save(); c.clip(); c.globalAlpha = clamp(nv * 1.2); pieno([[x, yy + al + 1], [x + l * .98, yy + a * .006], [x + l * .52, yy + al * .30], [x + l * .16, yy + al * .18], [x - l * .20, yy + al * .34], [x - l * .60, yy + al * .20], [x - l * .98, yy + a * .006]], col(A.neve, clamp(E.sopra * .7 + E.fronte * .5 + .1))); c.restore(); }
    }
  };
  const xt = LW - 34;
  albero(xt - 47, suolo(xt - 47) - 1, 60, 3, .92); albero(xt + 22, suolo(xt + 22) - 2, 84, 11, .86); albero(xt - 14, suolo(xt - 14) - 5, 102, 7, 1);
  albero(-1, suolo(0) + 2, 74, 19, .84);
  if (LW > 470) { albero(xt - 92, suolo(xt - 92) - 3, 76, 23, .95); albero(LW * .5 + 20, suolo(LW * .5 + 20) - 1, 46, 31, .9); }

  /* ---- staccionata ---- */
  const legnoF = mixv(A.legnoC, [.30, .28, .25], .55), xs0 = xa + 74, pali = [];
  for (let x = xs0; x < LW + 12; x += 21) pali.push([x, suolo(x) - 15 + (x - xs0) * .03]);
  for (const dy of [5.6, 10.6]) linea(pali.map(([x, y]) => [x, y + dy]), col(legnoF, davanti), 1.7);
  for (const [x, y] of pali) { rr(x - 1.3, y - 2, 2.6, 16, .8, col(legnoF.map((v) => v * 1.12), davanti)); if (neve > .4) { c.beginPath(); c.ellipse(x, y + 14, 2.1, 1.3, 0, 0, 7); c.fillStyle = col(A.neve, espT); c.fill(); } }

  /* ---- casa ---- */
  c.save(); c.translate(xc, suolo(xc + 40) - 11);
  const LF = 58, HF = 41, LP = 40, ap = LF / 2;                 // fronte, gronda, fianco
  c.fillStyle = css(luce([.02, .025, .03], 0), 0.30); c.beginPath(); c.ellipse(LF * .85, 0.5, LF * .98, 5, 0, 0, 7); c.fill();
  const pareteB = s.monte ? A.intonaco : A.intonacoP, pareteA = s.monte ? A.legno : A.intonacoP;
  pieno([[LF, 0], [LF + LP, 3], [LF + LP, HF + 1], [LF, HF]], col(pareteB, fianco, .82));
  if (s.monte) pieno([[LF, 21], [LF + LP, 22.5], [LF + LP, HF + 1], [LF, HF]], col(pareteA, fianco, .82));
  pieno([[0, 0], [LF, 0], [LF, HF], [ap, HF + 25], [0, HF]], col(pareteB, davanti));
  if (s.monte) {
    pieno([[0, 21], [LF, 21], [LF, HF], [ap, HF + 25], [0, HF]], col(A.legno, davanti));
    for (let x = 4; x < LF; x += 4.2) linea([[x, 21], [x, HF + 25 * (1 - Math.abs(x - ap) / ap)]], col(A.legno.map((v) => v * .62), davanti, 1, .75), .5);
    pieno([[0, 0], [LF, 0], [LF, 5.5], [0, 5.5]], col(A.pietra, davanti)); pieno([[LF, 0], [LF + LP, 3], [LF + LP, 8], [LF, 5.5]], col(A.pietra, fianco, .8));
  }
  /* finestre: di sera si accendono, a notte fonda ne resta una */
  const buio = clamp(liscio(.93, .55, L.giorno) + L.grigio * .3 * liscio(1, .7, L.giorno)), tardi = s.ora >= 23.5 || s.ora < 5.8;
  const vetroSpento = mixv(luce([.10, .13, .17], davanti), L.anti, .25), calda = [1, .60, .20];
  const luci = [];
  const finestra = (x, y, a, b, chi, scuri = true, sul = 0) => {
    const accesa = buio * (tardi ? (chi === "veglia" ? 1 : 0) : chi === "spenta" ? 0 : 1), esp = sul ? fianco : davanti;
    if (scuri) for (const q of [-1, 1]) pieno([[x + (q < 0 ? -a * .52 : a), y - .4], [x + (q < 0 ? -.5 : a * 1.52 - .5), y - .4], [x + (q < 0 ? -.5 : a * 1.52 - .5), y + b + .4], [x + (q < 0 ? -a * .52 : a), y + b + .4]], col(A.scuro, esp));
    rr(x - .8, y - .8, a + 1.6, b + 1.6, .6, col(A.telaio, esp));
    rr(x, y, a, b, .3, css(mixv(vetroSpento, calda, accesa * .96)));
    linea([[x + a / 2, y], [x + a / 2, y + b]], col(A.telaio, esp), .7); linea([[x, y + b * .55], [x + a, y + b * .55]], col(A.telaio, esp), .6);
    if (neve > .3) rr(x - 1.6, y - 1.8, a + 3.2, 1.6, .8, col(A.neve, espT));
    if (accesa > .05) luci.push([x + a / 2, y + b / 2, accesa, a]);
  };
  finestra(7, 9, 7.5, 9, "sera"); finestra(43, 9, 7.5, 9, "sera");
  rr(24, 0, 10.5, 16.5, .8, col(A.porta, davanti)); rr(25.6, 9.5, 7.3, 5.2, .5, css(mixv(vetroSpento, calda, buio * (tardi ? .0 : .75)))); linea([[24, 0], [34.5, 0]], col(A.pietra, davanti), 1.6);
  finestra(11, 28, 7, 8.6, "veglia", false); finestra(40, 28, 7, 8.6, "spenta", false); finestra(26, 43.5, 6, 7, "spenta", false);
  finestra(LF + 12, 10.2, 6, 8.6, "sera", false, 1); finestra(LF + 26, 11, 6, 8.6, "spenta", false, 1);
  if (s.monte) {                                               // balcone con i gerani d'estate
    pieno([[-2.5, 19.2], [LF + 2.5, 19.2], [LF + 2.5, 21.4], [-2.5, 21.4]], col(A.legnoC, davanti)); linea([[-2.5, 27.6], [LF + 2.5, 27.6]], col(A.legnoC, davanti), 1.5);
    for (let x = -1.5; x < LF + 2.5; x += 3.1) linea([[x, 21], [x, 27.4]], col(A.legnoC, davanti), .8);
    c.fillStyle = css(luce([.02, .02, .025], 0), .28); c.fillRect(-1, 16.6, LF + 2, 2.6);
    if (s.estate > .35) for (let i = 0; i < 22; i++) { const x = caso(i + 5) * (LF + 1); c.fillStyle = col(i % 3 ? [.62, .05, .06] : [.05, .17, .05], davanti); c.beginPath(); c.arc(x, 28 + caso(i + 60) * 1.8, 1.25, 0, 7); c.fill(); }
    if (neve > .3) rr(-3, 27.8, LF + 6, 1.5, .8, col(A.neve, espT));
  }
  /* tetto */
  const te = s.monte ? A.tetto : A.coppo, sp = 1.6 + alta * 5.2 + neve * 1.6;
  const F = [[ap - .5, HF + 28], [LF + 7, HF - 5], [LF + LP + 6, HF - 3.4], [ap + LP - 1, HF + 28.6]];
  pieno(F, col(te, falda, .95));
  for (let i = 1; i < 6; i++) { const t = i / 6; linea([[F[0][0] + (F[1][0] - F[0][0]) * t, F[0][1] + (F[1][1] - F[0][1]) * t], [F[3][0] + (F[2][0] - F[3][0]) * t, F[3][1] + (F[2][1] - F[3][1]) * t]], col(te.map((v) => v * .68), falda, 1, .8), .5); }
  if (neve > .02) {
    c.globalAlpha = clamp(neve * 1.6);
    pieno([[ap - 1.5, HF + 27.4], [ap - 1, HF + 28 + sp], [ap + 2, HF + 29 + sp, ap + 4, HF + 28.6 + sp], [ap + LP - 2, HF + 28.6 + sp], [ap + LP + 1.4, HF + 28 + sp, ap + LP + 2, HF + 26.6 + sp * .7], [LF + LP + 7.4, HF - 3.2 + sp * .5], [LF + LP + 7.6, HF - 5.2, LF + LP + 5, HF - 5], [LF + 7.4, HF - 6.4], [LF + 5.6, HF - 5.4, LF + 5.4, HF - 3.2]], (() => { const g = c.createLinearGradient(0, HF + 30, 0, HF - 6); g.addColorStop(0, col(A.neve.map((v) => v * 1.12), falda + .10, 1.22)); g.addColorStop(1, col(A.neve.map((v) => v * .90), falda, .98)); return g; })());
    linea([[ap + LP + 1.6, HF + 27.2 + sp * .6], [LF + LP + 7.6, HF - 3.6 + sp * .4]], col(A.neve.map((v) => v * .52), falda * .5, .8, .75), .9);
    linea([[LF + 7.4, HF - 5.4], [LF + LP + 6, HF - 3.9]], col(A.neve.map((v) => v * .70), falda, .9), 1.1);
    c.globalAlpha = 1;
  }
  /* comignolo */
  const cx = ap + 27, cy = HF + 12; pieno([[cx, cy], [cx + 7, cy], [cx + 7, cy + 17], [cx, cy + 17]], col(A.camino, davanti)); pieno([[cx + 7, cy], [cx + 10, cy + 1], [cx + 10, cy + 17.4], [cx + 7, cy + 17]], col(A.camino, fianco, .8)); rr(cx - 1.2, cy + 16.6, 12.4, 2.2, .5, col(A.tetto, davanti));
  if (neve > .3) { rr(cx - 1, cy + 18.6, 12, 1.2 + alta * 2.5, 1, col(A.neve, espT)); }
  linea([[-6.5, HF - 6], [ap - .5, HF + 27.2]], col(neve > .4 ? A.neve : te.map((v) => v * 1.25), E.sinistra * .7 + davanti * .4 + E.sopra * .3), 2.6 + neve * (1 + alta * 1.6)); linea([[LF + 7, HF - 5.6], [ap - .5, HF + 27.2]], col(neve > .4 ? A.neve.map((v) => v * .92) : te.map((v) => v * 1.1), davanti), 2.2 + neve * .8);
  /* chiarore delle finestre */
  c.globalCompositeOperation = "lighter";
  for (const [x, y, a, m] of luci) { const g = c.createRadialGradient(x, y, 0, x, y, 17); g.addColorStop(0, `rgba(255,170,70,${.34 * a})`); g.addColorStop(.35, `rgba(255,150,60,${.12 * a})`); g.addColorStop(1, "rgba(255,140,50,0)"); c.fillStyle = g; c.fillRect(x - 17, y - 17, 34, 34); }
  if (luci.length) { const g = c.createRadialGradient(LF * .5, -4, 0, LF * .5, -4, 46); g.addColorStop(0, `rgba(255,160,70,${.16 * buio * (tardi ? .4 : 1)})`); g.addColorStop(1, "rgba(255,150,60,0)"); c.save(); c.scale(1, .32); c.fillStyle = g; c.fillRect(-30, -60, 130, 100); c.restore(); }
  c.globalCompositeOperation = "source-over";
  const camino = { x: (xc + cx + 5) * k, y: (suolo(xc + 40) - 11 + cy + 19) * k };
  c.restore();

  /* ---- panni stesi: solo se asciugano ---- */
  let panni = null;
  if (s.panni) {
    const x0 = xc + LF + LP - 1, y0 = suolo(xc + 40) + 13, x1 = xa - 17, y1 = suolo(x1) + 15;
    rr(x1 - 1.2, suolo(x1) - 14, 2.4, 31, .8, col(legnoF, davanti)); linea([[x1 - 5, y1 + 1], [x1 + 5, y1 + 1]], col(legnoF, davanti), 1.6);
    linea([[x0, y0], [(x0 + x1) / 2, Math.min(y0, y1) - 4, x1, y1]], col([.5, .5, .48], davanti), .7);
    const n = Math.max(3, Math.min(6, Math.floor((x1 - x0) / 13))), Y = (t) => (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (Math.min(y0, y1) - 4) + t * t * y1;
    for (let i = 0; i < n; i++) { const t = (i + .55) / n, x = x0 + (x1 - x0) * t, y = Y(t), q = [A.tela1, A.tela2, A.tela1, A.tela3, A.tela4, A.tela1][i % 6], f = col(q, davanti * .9 + E.sopra * .2);
      if (i % 3 === 0) pieno([[x - 4.6, y], [x + 4.6, y], [x + 4.4, y - 13], [x - 4.4, y - 13]], f);
      else if (i % 3 === 1) pieno([[x - 3.4, y], [x + 3.4, y], [x + 6, y - 4], [x + 4.4, y - 5.4], [x + 3.2, y - 4.2], [x + 3.2, y - 12], [x - 3.2, y - 12], [x - 3.2, y - 4.2], [x - 4.4, y - 5.4], [x - 6, y - 4]], f);
      else pieno([[x - 3, y], [x + 3, y], [x + 3.4, y - 13.5], [x + .7, y - 13.5], [x, y - 4], [x - .7, y - 13.5], [x - 3.4, y - 13.5]], f); }
    panni = [x0 * k, (Math.min(y0, y1) - 19) * k, x1 * k, (Math.max(y0, y1) + 1) * k];
  }

  /* ---- auto, vista di fronte: il parabrezza è la cosa che conta ---- */
  c.save(); c.translate(xa, 20); c.scale(1.06, 1.06);
  const V = 62, sa = clamp(Math.max(neve * alta * 2.2, s.neveAuto || 0));
  c.fillStyle = css(luce([.02, .025, .03], 0), .38); c.beginPath(); c.ellipse(V / 2, 1, V * .56, 3.6, 0, 0, 7); c.fill();
  for (const x of [4, V - 15]) rr(x, -1, 11, 14, 2.6, col(A.gomma, davanti));
  /* corpo */
  const gb = c.createLinearGradient(0, 27, 0, 5); gb.addColorStop(0, col(A.autoC, davanti * .8 + E.sopra * .5)); gb.addColorStop(.45, col(A.auto, davanti)); gb.addColorStop(1, col(A.auto.map((v) => v * .62), davanti));
  pieno([[1.5, 8], [0, 12, .6, 19], [1.6, 25.6, 6, 26.6], [V - 6, 26.6], [V - 1.6, 25.6, V - .6, 19], [V, 12, V - 1.5, 8], [V - 2.5, 5.4, V - 6, 5.4], [6, 5.4], [2.5, 5.4, 1.5, 8]], gb);
  /* abitacolo */
  pieno([[6, 26], [10.8, 44, 14.8, 46.6], [22, 48.6, V - 22, 48.6], [V - 14.8, 46.6], [V - 10.8, 44, V - 6, 26]], col(A.auto, davanti * .7 + E.sopra * .5));
  /* parabrezza */
  const PZ = [[9.6, 27], [13.4, 42.4], [14.2, 44.6, 17, 45], [V / 2, 46.4, V - 17, 45], [V - 14.2, 44.6, V - 13.4, 42.4], [V - 9.6, 27], [V / 2, 25.4, 9.6, 27]];
  const cie = mixv(L.zen, L.mez, .5), gv = c.createLinearGradient(0, 45, 0, 27); gv.addColorStop(0, css(mixv(luce([.03, .04, .05], .2), cie, .55))); gv.addColorStop(1, css(mixv(luce([.025, .03, .035], .2), cie, .22)));
  pieno(PZ, gv);
  c.save(); via(PZ); c.clip();
  c.fillStyle = css(luce([.03, .03, .035], .1), .85); rr(17, 26, 10, 11.5, 4, c.fillStyle); rr(V - 27, 26, 10, 11.5, 4, c.fillStyle);                        // sedili
  c.fillStyle = css(mixv(cie, [1, 1, 1], .4), .22); c.beginPath(); c.moveTo(20, 24); c.lineTo(31, 48); c.lineTo(38, 48); c.lineTo(27, 24); c.fill();            // riflesso
  const b = clamp(s.brina);
  if (b > .02) {                                               // brina: parte dai bordi e chiude verso il centro
    const cb = luce([.86, .92, .98], davanti * .8 + E.sopra * .2, 1.12), g = c.createRadialGradient(V / 2, 34, Math.max(.1, 26 * (1 - b * 1.25)), V / 2, 36, 28);
    const centro = clamp((b - .18) * 1.75) * .93; g.addColorStop(0, css(cb, centro)); g.addColorStop(clamp(.55 - b * .35), css(cb, Math.max(centro, clamp(b * 1.05) * .88))); g.addColorStop(1, css(cb, .55 + .43 * clamp(b * 1.4)));
    c.fillStyle = g; c.fillRect(0, 20, V, 30);
    /* cristalli a felce: chiari dove il vetro è scuro, azzurri dove è già bianco. Da vicino se ne disegnano di più e più fini */
    const chiari = css(luce([1, 1, 1], davanti, 1.35), .35 + .5 * b), scuri = css(luce([.52, .68, .86], davanti * .8, 1.1), .30 + .35 * b), tanti = (zoom ? 120 : 44) * (.3 + b);
    for (let i = 0; i < tanti; i++) { const x = 9 + caso(i + 3) * (V - 18), y = 26 + caso(i + 33) * 20, lon = Math.hypot((x - V / 2) / 24, (y - 36) / 11); if (lon < 1 - b * 1.3) continue; const a = caso(i + 77) * 6.28, l = (zoom ? 2 + caso(i + 91) * 3.4 : 4.2), r = l * .40;
      c.strokeStyle = b > .4 && i % 2 ? scuri : chiari; c.lineWidth = zoom ? .28 : .42; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); for (const q of [.3, .55, .8]) for (const z of [-1, 1]) { const px = x + Math.cos(a) * l * q, py = y + Math.sin(a) * l * q, k = r * (1.15 - q); c.moveTo(px, py); c.lineTo(px + Math.cos(a + z * .95) * k, py + Math.sin(a + z * .95) * k); } c.stroke(); }
  }
  c.restore();
  linea([[15, 27.6], [30, 31.4]], col(A.gomma, davanti), .9); linea([[34, 27.2], [49, 31]], col(A.gomma, davanti), .9);
  via(PZ); c.strokeStyle = col(A.plastica, davanti); c.lineWidth = .8; c.stroke();
  /* cofano, mascherina, fari, targa */
  linea([[7, 25.6], [V / 2, 27.4, V - 7, 25.6]], col(A.auto.map((v) => v * .5), davanti), .6);
  rr(17, 13.6, V - 34, 5.8, 1.6, col(A.plastica, davanti)); linea([[18.5, 16.5], [V - 18.5, 16.5]], col([.13, .13, .14], davanti), .6);
  for (const x of [4.6, V - 14.6]) { rr(x, 13.4, 10, 7.2, 2.4, col(A.cromo, davanti)); rr(x + 1, 14.3, 8, 5.4, 1.9, col(A.faro, davanti)); c.fillStyle = col([1, 1, 1], davanti, 1.2, .5); c.beginPath(); c.arc(x + 5, 17, 1.7, 0, 7); c.fill(); }
  rr(1.6, 5, V - 3.2, 6.6, 2.6, col(A.plastica, davanti)); rr(V / 2 - 7.5, 6.3, 15, 3.9, .6, col([.80, .80, .78], davanti)); rr(V / 2 - 7.5, 6.3, 1.8, 3.9, .3, col([.05, .12, .45], davanti)); linea([[V / 2 - 4, 8.2], [V / 2 + 5.5, 8.2]], col([.16, .16, .16], davanti), 1.0);
  for (const q of [-1, 1]) { c.beginPath(); c.ellipse(V / 2 + q * (V / 2 - 1.6), 29.6, 3.5, 2.7, 0, 0, 7); c.fillStyle = col(A.auto.map((v) => v * .85), davanti); c.fill(); }
  /* brina sul tetto e sul cofano */
  if (b > .2 && sa < .3) { const f = css(luce([.86, .92, .98], davanti * .5 + E.sopra * .6, 1.1), .75 * clamp(b * 1.2)); linea([[12.6, 45.6], [15, 47.8, 22, 48.2], [V - 22, 48.2], [V - 15, 47.8, V - 12.6, 45.6]], f, 1.1); linea([[5.4, 25.2], [V / 2, 26.9, V - 5.4, 25.2]], f, 1.3); }
  /* neve sull'auto */
  if (sa > .03) { c.globalAlpha = clamp(sa * 2.2); const q = 1.2 + sa * 5.5, nv = col(A.neve, clamp(E.sopra * .8 + davanti * .5));
    pieno([[12.6, 45], [15, 48.4 + q * .8, 22, 48.8 + q], [V - 22, 48.8 + q], [V - 15, 48.4 + q * .8, V - 12.6, 45], [V / 2, 47.4, 12.6, 45]], nv);
    pieno([[4, 24.4], [6, 26.4 + q * .7, 12, 26.8 + q * .8], [V - 12, 26.8 + q * .8], [V - 6, 26.4 + q * .7, V - 4, 24.4], [V / 2, 25.4, 4, 24.4]], nv);
    if (sa > .35) { via(PZ); c.save(); c.clip(); pieno([[8, 24], [V - 8, 24], [V - 8, 28 + (sa - .35) * 26], [V * .6, 30 + (sa - .35) * 29, 8, 28 + (sa - .35) * 27]], nv); c.restore(); }
    c.globalAlpha = 1; }
  c.restore();
  const auto = { x: xa * k, y: 20 * k, w: V * 1.06 * k, h: 50 * 1.06 * k };

  /* fili d'erba in primissimo piano */
  if (neve < .7) { c.lineWidth = 1.1; for (let i = 0; i < 64; i++) { const x = caso(i + 210) * LW, g = caso(i + 300), a = 5 + g * 7; if (x > xa - 40 && x < xa + 70) continue; c.strokeStyle = col(erba.map((v) => v * (.55 + g * .55)), espT); c.beginPath(); c.moveTo(x, -2); c.quadraticCurveTo(x + 1, a * .6, x + (caso(i + 400) - .5) * 6, a); c.stroke(); } }
  return { alto: H, camino, auto, panni, k };
}
