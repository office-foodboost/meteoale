/* MeteoAle 2 · Il nastro del tempo
   Una pellicola lunga dieci giorni: ogni ora ha il colore del cielo che ci sarà. Si fa scorrere col dito e la scena sopra cambia ora.
   Lo scorrimento è quello vero del telefono (con l'inerzia giusta): qui si ridisegna solo il pezzo che si vede. */
import { luce, luminanza, clamp } from "./luce.js";
import { sole } from "./astri.js";
import { dipingi, COLORI } from "./icone.js";
import { SETT } from "./parole.js";
const ORA = 3600e3;
export const PXORA = 16, ALTO = 138, PIEDE = 26;
const s8 = (x) => Math.round(255 * Math.pow(clamp(x), 1 / 2.2));

export class Nastro {
  constructor(box, { cambia, tocco }) {
    this.box = box; this.cambia = cambia; box.innerHTML = `<canvas></canvas><div class="lungo"></div>`;
    this.tela = box.firstChild; this.lungo = box.lastChild; this.c = this.tela.getContext("2d"); this.fermo = true; this.libero = 0;
    box.addEventListener("scroll", () => { this.chiedi(); if (this.muto) return; const t = this.tempo(); this.cambia(t, true); clearTimeout(this.k); this.k = setTimeout(() => this.cambia(this.tempo(), false), 140); }, { passive: true });
    /* col mouse si trascina come col dito */
    let g = null; box.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" || e.button) return; g = { x: e.clientX, s: box.scrollLeft, m: 0 }; box.setPointerCapture(e.pointerId); });
    box.addEventListener("pointermove", (e) => { if (!g) return; const d = e.clientX - g.x; g.m = Math.max(g.m, Math.abs(d)); box.scrollLeft = g.s - d; });
    const fine = (e) => { if (!g) return; const m = g.m; g = null; if (m < 5) this.tocca(e); }; box.addEventListener("pointerup", fine); box.addEventListener("pointercancel", () => { g = null; });
    box.addEventListener("click", (e) => { if (e.pointerType !== "mouse") this.tocca(e); });
    box.addEventListener("keydown", (e) => { const p = { ArrowRight: 1, ArrowLeft: -1, PageDown: 24, PageUp: -24 }[e.key]; if (p) { e.preventDefault(); this.vai(this.tempo() + p * ORA, false); } else if (e.key === "Home" || e.key === "Escape") { e.preventDefault(); this.vai(this.M.ora, true); } });
    this.tocco = tocco;
  }
  tocca(e) { const r = this.box.getBoundingClientRect(), t = this.tempo() + (e.clientX - r.left - this.cx) / PXORA * ORA; this.tocco?.(); this.vai(t, true); }
  dati(M, colori) {
    /* tf = inizio della pellicola (si vede anche ieri, spento); t0 e t1 = da dove a dove può andare il cursore */
    this.M = M; this.tf = Math.max(M.ore[0].t, Math.floor(M.ora / ORA) * ORA - 27 * ORA); this.base = Math.round((this.tf - M.ore[0].t) / ORA); this.t1 = Math.min(M.fine, M.giorni[Math.min(9, M.giorni.length - 1)].t1 - ORA / 2); const n = this.n = Math.round((M.fine - this.tf) / ORA);
    this.colori(colori);
    /* la pellicola: due colonne di colore per ogni ora, sfumate in alto e in basso */
    const k = 3, w = n * k + 1, h = 8, q = document.createElement("canvas"); q.width = w; q.height = h; const x = q.getContext("2d"), im = x.createImageData(w, h); this.chiaro = [];
    for (let i = 0; i < w; i++) {
      const ms = this.tf + i / k * ORA, st = M.statoA(ms), so = sole(ms, M.luogo.lat, M.luogo.lon), L = luce({ ...st.scena, solEl: so.alt, solAz: so.az, lunEl: -30, lunAz: 0, lunLuce: 0 });
      const su = L.zen, giu = L.mez.map((v, j) => v * .55 + (L.anti[j] * .6 + L.verso[j] * .4) * .45), neb = st.scena.nebbia * .9; let lu = 0;
      for (let y = 0; y < h; y++) { const t = y / (h - 1); for (let j = 0; j < 3; j++) { let v = su[j] * (1 - t) + giu[j] * t; v = v * (1 - neb) + L.neb[j] * neb; im.data[(y * w + i) * 4 + j] = s8(v); if (y === 3) lu += [.2126, .7152, .0722][j] * v; } im.data[(y * w + i) * 4 + 3] = 255; }
      if (i % k === 0) this.chiaro.push(lu > .36);
    }
    x.putImageData(im, 0, 0); this.film = q; this.k3 = k;
    /* scala delle temperature su tutto il nastro */
    const T = M.ore.slice(this.base).map((o) => o.T); let a = Math.min(...T), b = Math.max(...T); const m = Math.max(14 - (b - a), 0) / 2; this.Ta = a - m; this.Tb = b + m;
    this.misura(); this.vai(this.scelto ?? M.ora, false, true);
  }
  colori(c) { if (c) this.col = c; }
  misura() {
    const W = this.box.clientWidth, D = Math.min(window.devicePixelRatio || 1, 3); if (!W || !this.M) return; const t = this.W ? this.tempo() : null;
    /* il cursore non sta a metà: a destra c'è più spazio, perché interessa quello che deve arrivare */
    this.W = W; this.D = D; this.cx = Math.round(Math.min(W * 0.36, 24 * PXORA)); this.t0 = Math.max(this.tf + this.cx / PXORA * ORA, Math.floor(this.M.ora / ORA) * ORA - 3 * ORA); this.tela.width = Math.round(W * D); this.tela.height = ALTO * D; this.tela.style.width = W + "px"; this.tela.style.height = ALTO + "px"; this.lungo.style.width = Math.round((this.t1 - this.t0) / ORA * PXORA + W) + "px"; this.box.setAttribute("aria-valuemin", 0); this.box.setAttribute("aria-valuemax", Math.round((this.t1 - this.t0) / ORA)); if (t != null) this.vai(t, false, true); this.chiedi();
  }
  tempo() { if (this.t0 == null) return this.M ? this.M.ora : 0; return clamp(this.t0 + this.box.scrollLeft / PXORA * ORA, this.t0, this.t1); }
  /* porta il cursore a un certo istante. zitto = senza avvisare (serve quando arrivano dati nuovi) */
  vai(ms, dolce, zitto) {
    if (!this.M || this.t0 == null) return; const x = (clamp(ms, this.t0, this.t1) - this.t0) / ORA * PXORA; this.scelto = ms;
    if (dolce && !matchMedia("(prefers-reduced-motion: reduce)").matches) { this.viaggio(x); return; }
    if (zitto) { this.muto = true; this.box.scrollLeft = x; requestAnimationFrame(() => requestAnimationFrame(() => { this.muto = false; })); } else this.box.scrollLeft = x; this.chiedi();
  }
  /* viaggio nel tempo: i giorni scorrono sotto gli occhi, con partenza e arrivo dolci */
  viaggio(x) {
    cancelAnimationFrame(this.v); const a = this.box.scrollLeft, d = x - a, dur = clamp(380 + Math.abs(d) * .85, 420, 2100), t0 = performance.now(); let ferma = false; const stop = () => { ferma = true; }; this.box.addEventListener("pointerdown", stop, { once: true }); this.box.addEventListener("wheel", stop, { once: true, passive: true });
    const g = (t) => { if (ferma) return; const u = clamp((t - t0) / dur), e = u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; this.box.scrollLeft = a + d * e; if (u < 1) this.v = requestAnimationFrame(g); }; this.v = requestAnimationFrame(g);
  }
  chiedi() { if (this.r) return; this.r = requestAnimationFrame(() => { this.r = 0; this.disegna(); }); }
  disegna() {
    const { c, W, D, M } = this; if (!M || !W) return; const S = this.box.scrollLeft, h = ALTO - PIEDE, cx = this.cx, X = (ms) => (ms - this.t0) / ORA * PXORA - S + cx, col = this.col, k = this.k3, f = clamp((col.rem || 17) / 17, 1, 1.2);
    c.setTransform(D, 0, 0, D, 0, 0); c.fillStyle = col.carta; c.fillRect(0, 0, W, ALTO);
    const xa = Math.max(0, X(this.tf)), xb = Math.min(W, X(M.fine)); c.save(); c.beginPath(); c.rect(xa, 0, xb - xa, h); c.clip();
    c.imageSmoothingEnabled = true; c.drawImage(this.film, .5, .5, this.film.width - 1, this.film.height - 1, X(this.tf), 0, this.n * PXORA, h);
    const px0 = X(this.tf), o0 = Math.max(0, Math.floor(-px0 / PXORA) - 4), o1 = Math.min(this.n, Math.ceil((W - px0) / PXORA) + 4), base = this.base, O = (i) => M.ore[base + i];
    const xn = X(M.ora), YT = (T) => 88 - (T - this.Ta) / (this.Tb - this.Ta) * 42;
    /* pioggia e neve: colonne dal basso, tanto più piene quanto più sono probabili */
    for (let i = o0; i < o1; i++) {
      const o = O(i); if (!o || (o.mm < .1 && o.prob < 45)) continue; const x = X(o.t), n = o.nv > .05, a = clamp(Math.sqrt(o.mm / 7)) * 58 + 3, p = clamp(.32 + o.prob / 100 * .68, .32, 1);
      if (n) { c.fillStyle = `rgba(255,255,255,${p * .92})`; const q = Math.max(5, a); for (let y = 0; y < q; y += 5.2) for (let j = 0; j < 3; j++) { const xx = x + 3 + j * 5 + ((y / 5.2) % 2) * 2.4; c.beginPath(); c.arc(xx, h - 3 - y, 1.5, 0, 7); c.fill(); } }
      else { c.fillStyle = `rgba(${this.chiaro[i] ? "28,112,214" : "110,184,255"},${p})`; c.fillRect(x + 1, h - a, PXORA - 2, a); }
    }
    /* mezzanotte */
    for (let i = o0; i < o1; i++) { const o = O(i); if (o && M.F.a(o.t).h === 0) { c.fillStyle = this.chiaro[i] ? "rgba(20,35,58,.4)" : "rgba(255,255,255,.4)"; c.fillRect(Math.round(X(o.t)), 0, 1, h); } }
    /* linea della temperatura */
    c.beginPath(); for (let i = Math.max(0, o0); i <= Math.min(this.n, o1); i++) { const o = O(i); if (!o) break; const x = X(o.t), y = YT(o.T); if (i === Math.max(0, o0)) c.moveTo(x, y); else { const p = O(i - 1), px = X(p.t), py = YT(p.T); c.bezierCurveTo(px + PXORA * .5, py, x - PXORA * .5, y, x, y); } }
    c.lineJoin = "round"; c.lineCap = "round"; c.strokeStyle = "rgba(12,24,46,.28)"; c.lineWidth = 5; c.stroke(); c.strokeStyle = "#fff"; c.lineWidth = 2.4; c.stroke();
    /* ogni tre ore: che tempo fa e quanti gradi */
    c.textAlign = "center"; c.textBaseline = "alphabetic";
    for (let i = o0; i < o1; i++) {
      const o = O(i); if (!o) continue; const l = M.F.a(o.t); if (l.h % 3) continue; const x = X(o.t), y = YT(o.T), sc = this.chiaro[i], notte = o.sole.alt < -1;
      /* sotto il cursore si fanno da parte: quell'ora è già scritta in grande lassù */
      const via = (z, da) => clamp((Math.abs(x - z) - da) / 9), q = via(cx, 9); if (q <= 0) continue; c.globalAlpha = q;
      dipingi(c, o.tipo, notte, x, 19, 25, sc ? COLORI.sopraChiaro : COLORI.cielo);
      c.globalAlpha = Math.min(q, via(xn, 5)); c.font = `500 ${15 * f}px ${col.titoli}`; c.fillStyle = sc ? "#14233A" : "#fff"; const r = Math.round(o.T); c.fillText((r < 0 ? "−" + -r : r) + "°", x + 1.5, y > 74 ? y - 8 : y + 5 + 14 * f); c.globalAlpha = 1;
    }
    /* il vetro dell'auto è gelato: riga di ghiaccio in alto */
    let a = null; const banda = (p, q) => { const x = X(p), x2 = X(q); c.fillStyle = "#D8F1FF"; c.fillRect(x, 0, x2 - x, 4); for (let z = x + 3; z < x2 - 2; z += 7) { c.beginPath(); c.moveTo(z - 3, 4); c.lineTo(z, 8.4); c.lineTo(z + 3, 4); c.fill(); } };
    for (let i = Math.max(0, o0 - 8); i <= o1 + 8 && i < this.n; i++) { const o = O(i), g = o && M.geloA(o.t).p >= 0.5; if (g && a == null) a = o.t; if (!g && a != null) { banda(a, o.t); a = null; } } if (a != null) banda(a, O(Math.min(this.n - 1, o1 + 8)).t);
    /* passato: più spento */
    if (xn > 0) { c.fillStyle = "rgba(12,24,46,.26)"; c.fillRect(0, 0, Math.min(W, xn), h); } c.restore();
    if (xn > -2 && xn < W + 2) { c.fillStyle = "#fff"; c.fillRect(xn - .75, 0, 1.5, h); }
    /* sotto la pellicola: il nome del giorno resta attaccato al bordo sinistro finché quel giorno è sullo schermo */
    c.textBaseline = "middle"; c.textAlign = "left"; c.font = `500 ${14.5 * f}px ${col.titoli}`; const presi = [];
    for (const g of [{ g: -1, t0: M.giorni[0].t0 - 24 * ORA, t1: M.giorni[0].t0 }, ...M.giorni]) {
      const x0 = Math.max(X(g.t0), 0), x1 = X(g.t1); if (x1 < 0 || X(g.t0) > W) continue; const nome = (g.g < 0 ? "ieri" : g.g === 0 ? "oggi" : g.g === 1 ? "domani" : SETT[g.sett] + " " + g.num), w = c.measureText(nome).width + 22, x = Math.min(x0, x1 - w); if (x1 < w * .7) continue;
      c.fillStyle = col.inchiostro; c.fillText(nome, x + (X(g.t0) > 0 ? 7 : 12), h + PIEDE / 2 + 1); presi.push([x, x + w]); if (X(g.t0) >= 0) { c.fillStyle = col.linea; c.fillRect(Math.round(X(g.t0)), h, 1, PIEDE); }
    }
    /* le ore, dove il nome del giorno lascia posto */
    c.font = `500 ${13 * f}px ${col.testi}`; c.fillStyle = col.inchiostro2; c.textAlign = "center";
    for (let i = o0; i < o1; i++) { const o = O(i); if (!o) continue; const l = M.F.a(o.t), x = X(o.t), m = 9 * f; if (l.h % 3 || !l.h || presi.some(([a, b]) => x + m > a && x - m < b)) continue; c.fillText(l.h, x, h + PIEDE / 2 + 1); }
    /* cursore */
    c.fillStyle = "#C9B27C"; c.fillRect(cx - 1.25, 0, 2.5, h); c.beginPath(); c.moveTo(cx - 8, 0); c.lineTo(cx + 8, 0); c.lineTo(cx, 9); c.fill();
  }
}
