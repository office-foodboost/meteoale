/* MeteoAle 2 · Regia
   Tiene insieme panorama, dati, nastro del tempo e pagina. Il tempo scelto è uno solo: "adesso", oppure l'ora fermata sotto il cursore del nastro. */
import { Panorama } from "./panorama.js";
import { disegna as primoPiano } from "./primopiano.js";
import * as D from "./dati.js";
import * as A from "./astri.js";
import * as T from "./parole.js";
import * as G from "./grafici.js";
import { Nastro } from "./nastro.js";
import { svg } from "./icone.js";
import { clamp, liscio, luminanza, css, mixv, luce } from "./luce.js";
import { tAQuota, daDove } from "./fisica.js";
import { leggi, scrivi, S, $, el, chiave, avvisa } from "./stato.js";
import { luoghi, impostazioni, benvenuto, vetro, vetta, informazioni, chiudiFoglio } from "./fogli.js";

const LOCALE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), Q = new URLSearchParams(location.search), ORA = 3600e3;
/* solo per le prove sul computer: ?ora=2026-01-20T08:00 finge un altro momento */
const scarto = LOCALE && Q.get("ora") ? Date.parse(Q.get("ora")) - Date.now() : 0;
const adesso = () => Date.now() + scarto; S.adesso = adesso;
const calmo = () => S.imp.fermo || matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ================= la scena ================= */
let pan = null, tela2 = document.createElement("canvas"), pezzi = null, visibile = true, sporco = true, primaVolta = true;
try { pan = new Panorama(el.monti); } catch (e) { console.warn("Panorama non disponibile:", e.message); document.documentElement.dataset.senza3d = "1"; }
S.pan = pan;
const luogo = () => S.luoghi[S.i], momento = () => S.t ?? adesso();
/* prima di sapere il paese, o finché non arrivano i dati: un cielo qualunque, ma della stagione giusta */
const QUI = { a: (ms) => { const d = new Date(ms); return { anno: d.getFullYear(), mese: d.getMonth(), g: d.getDate() }; } };
const vuoto = (ms, l) => ({ basse: .12, medie: 0, alte: .15, pioggia: 0, neve: 0, nebbia: 0, nebbiaVis: 500, vento: 6, ventoDir: 300, neveQuota: l.lat > 36 ? [1300, 1300, 1600, 2000, 2400, null, null, null, null, 2900, 2300, 1600][QUI.a(ms).mese] : null, neveFresca: 0, ...D.stagione(QUI, ms, 900, l.lat), foschia: 70000, baseNuvole: 2500, umido: 0, fumo: .6 });

/* I monti stanno sotto le parole: l'altezza che resta dipende da quante righe ha la frase di adesso.
   Se ne contano almeno due, così scorrendo il nastro l'inquadratura non balla. */
const mira = document.createRange();
function riquadro(H = el.scena.clientHeight) { const s = el.scena.getBoundingClientRect(); mira.selectNodeContents(el.frase); const b = mira.getBoundingClientRect(), n = el.lato.getBoundingClientRect(), a = el.detto.offsetTop; if (pan) pan.testo = { x0: el.detto.offsetLeft, x1: Math.max(b.right, el.numeri.hidden ? 0 : n.right) - s.left, y0: H - (b.bottom - s.top), y1: H - a }; const w = parseFloat(getComputedStyle(el.detto).maxWidth), W = s.width, x = el.detto.offsetLeft + w * .5, g = $("#ingranaggio").getBoundingClientRect(); if (pan) pan.libero = w < W * .62 ? [x, x + W * .5, g.left + g.width / 2 - s.left, H - (g.top + g.height / 2 - s.top)] : null; }
let righe = 2; const riga = () => parseFloat(getComputedStyle(el.frase).lineHeight) || 32, contaRighe = () => Math.max(2, Math.round(el.frase.offsetHeight / riga()));
/* schermo largo e basso: lo decide index.html, la disposizione è in stile.css */
const coricato = () => document.documentElement.classList.contains("coricato");
/* da coricato la data sta accanto al nome del paese: serve sapere quanto è lungo */
const accanto = () => el.scena.style.setProperty("--nome", $("#luogo").offsetWidth + "px");
function misura() {
  const W = el.scena.clientWidth, H = el.scena.clientHeight; if (!W || !H) return; accanto();
  if (pan) {
    const no = el.numeri.hidden && !S.vetrina; if (no) { el.numeri.hidden = false; if (!el.gradi.textContent) el.gradi.textContent = "0"; } if (S.t == null) righe = contaRighe();
    let giu = S.vetrina ? H * .4 : el.detto.offsetTop + el.frase.offsetTop + righe * riga() + 6; pan.steso = coricato(); if (pan.steso && !S.vetrina) giu = Math.max(giu, el.detto.offsetTop + el.numeri.offsetTop + el.numeri.offsetHeight); if (no) el.numeri.hidden = true; riquadro(H);
    if (pan.steso) { pan.baseCss = clamp(H * .24, 62, 118); pan.monteCss = Math.max(70, H - pan.baseCss - giu); }
    else { pan.baseCss = clamp(H * .27, 118, 190) * (W > 620 ? 1.12 : 1); pan.monteCss = clamp(Math.min(H * .33, H - pan.baseCss - giu), 90, 270); }
    pan.misura(W, H, Math.min(devicePixelRatio || 1, S.dprMax || 3));
    /* girando il telefono cambia quanto si vede: chi non ha spostato la vista ritrova la cima più bella al suo posto */
    if (S.P && !trascina.g && !trascina.v && luogo() && leggi("meteo.vista", {})[chiave(luogo())] == null) pan.guarda(bella());
  }
  S.nastro?.misura(); sporco = true; casa(true); cime();
}
function scena() {
  const ms = momento(), l = luogo() || S.vetrina || VETRINA, s = S.M ? S.M.statoA(ms) : null, so = A.sole(ms, l.lat, l.lon), lu = A.luna(ms, l.lat, l.lon); S.s = s; S.so = so;
  if (pan) {
    pan.imposta({ ...(s ? s.scena : vuoto(ms, l)), solEl: so.alt, solAz: so.az, lunEl: lu.alt, lunAz: lu.az, lunLuce: lu.luce, lunAng: lu.versoSole, stelle: so.alt < -4 ? A.stelle(ms, l.lat, l.lon) : null, bosco: S.P ? S.P.bosco : A.limite });
    const L = pan.L, scuro = L.testoScuro; el.scena.style.setProperty("--su", scuro ? "#14233A" : "#fff"); el.scena.style.setProperty("--alone", scuro ? "rgba(238, 244, 250, .85)" : "rgba(10, 22, 44, .6)");
    const l2 = luminanza(L.mez.map((x, i) => x * .55 + L.anti[i] * .45)); el.cime.style.color = l2 > .27 ? "#14233A" : "#fff"; el.cime.style.textShadow = l2 > .27 ? "0 0 5px rgba(238,244,250,.75)" : "0 1px 4px rgba(8,16,34,.6)";
  } else ripiego({ ...(s ? s.scena : vuoto(ms, l)), solEl: so.alt, solAz: so.az, lunEl: lu.alt, lunAz: lu.az, lunLuce: lu.luce });
  casa(); cime(); sporco = true;
}
/* senza WebGL2 i monti non si possono disegnare: restano il cielo del momento, la casa e l'auto. Tutto il resto funziona */
function ripiego(s) { const L = S.L = luce(s); el.scena.style.background = `linear-gradient(${css(L.zen)}, ${css(L.mez)} 64%, ${css(mixv(L.anti, L.verso, .5))} 82%)`; el.scena.style.setProperty("--su", L.testoScuro ? "#14233A" : "#fff"); }

/* casa, auto e prato: si ridipingono al massimo dieci volte al secondo */
let tCasa = 0, kCasa = 0;
function casa(subito) {
  const L = pan ? pan.L : S.L, W = pan ? pan.W : el.scena.clientWidth, az = pan ? pan.az : 180; if (!L || !W) return; clearTimeout(kCasa); const ora = performance.now(); if (!subito && ora - tCasa < 95) { kCasa = setTimeout(() => casa(true), 100); return; } tCasa = ora;
  const so = S.so || { alt: 10, az: 180 }, M = S.M, oh = M ? M.orizz(so.az) : 0, c = S.s ? S.s.casa : { neveSuolo: 0, brina: 0, brinaPrato: 0, panni: false, pioggia: 0, vento: 5, ora: new Date(momento()).getHours(), ...D.stagione(QUI, momento(), 900, (luogo() || VETRINA).lat) };
  pezzi = primoPiano(tela2, W, pan ? pan.dpr : Math.min(devicePixelRatio || 1, 3), L, { ...c, scena: coricato() ? el.scena.clientHeight : 0, relSole: L.luceAz - az, luceEl: L.luceEl, soleQui: so.alt > oh ? 1 : 0, monte: M ? M.quota > 220 && M.luogo.lat > 42.5 : true, abeti: M ? (M.quota > 220 && M.luogo.lat > 42.5) || M.luogo.lat > 48.5 : true });
  if (pan) pan.primoPiano(tela2, pezzi.alto, pezzi); else if (!tela2.isConnected) { tela2.style.cssText = "position:absolute;left:0;bottom:0;width:100%"; el.scena.prepend(tela2); } sporco = true;
}

/* la vista di partenza: sugli schermi larghi la cima più bella sta a destra, perché a sinistra ci sono le parole */
const bella = () => S.P.bella - (el.scena.clientWidth > el.scena.clientHeight * 1.2 ? pan.campo * (pan.steso ? .08 : .15) : 0);
const girata = () => !!(pan && S.P) && Math.abs(((pan.az - bella() + 540) % 360) - 180) >= 9;
/* in un angolo, piccolo, il ritorno che serve: prima quello all'ora di adesso, poi quello alla vista di partenza */
function angolo() { el.torna.hidden = S.t == null; el.vista.hidden = S.t != null || !girata(); }
/* da che parte si guarda si legge al posto della data, finché si gira e per un momento dopo */
function verso(t) { clearTimeout(trascina.k); if (S.verso === t) return; S.verso = t; if (S.M) detto(); else el.quando.textContent = t || ""; }
/* nomi delle cime che si vedono in questo momento */
const etichette = [], metro = document.createElement("canvas").getContext("2d");
/* mezza larghezza del nome sullo schermo: serve a non sovrapporli e a non tagliarli ai bordi */
const mezza = (k) => { const f = `600 ${(S.C ? S.C.rem : 16) * .8}px ${S.C ? S.C.testi : "sans-serif"}`; if (k.lf !== f) { metro.font = f; k.lf = f; k.lw = Math.max(34, metro.measureText(G.breve(k.nome)).width) / 2 + 5; } return k.lw; };
function cime() {
  const P = S.P; let i = 0;
  if (P && P.cime && pan && pan.L) {
    const s = pan.stato, basso = pan.steso, posto = basso ? 27 : 48, fondo = el.detto.offsetTop + el.detto.offsetHeight + (basso ? 0 : 6), lato = basso ? 1e4 : el.detto.offsetLeft + el.frase.offsetWidth, n = clamp(Math.round(pan.W / 118), 3, 9), presi = [];
    for (const k of P.cime) {
      if (presi.length >= n) break; const d = ((k.az - pan.az + 540) % 360) - 180; if (Math.abs(d) > pan.campo / 2) continue; const x = pan.x(k.az), y = pan.y(k.e); const m = mezza(k); if (x < m + 3 || x > pan.W - m - 3 || presi.some((p) => Math.abs(p[0] - x) < m + mezza(p[2]) + 6)) continue;
      const vista = Math.exp(-k.d / (s.foschia || 9e4)) * (s.nebbia > .3 ? Math.exp(-k.d / (s.nebbiaVis || 500) * s.nebbia) : 1) * (1 - liscio(-150, 250, k.quota - (s.baseNuvole || 9e3)) * liscio(.35, .7, s.basse)); if (vista < .12 || pan.H - y - posto < (x - m < lato ? fondo : 60)) continue;
      /* il nome sta in cielo: se di fianco c'è un pendio più alto che gli passerebbe dietro, si lascia perdere */
      if (S.M && [-1, -.6, .6, 1].some((q) => pan.y(S.M.orizz(k.az + q * m / pan.sx)) > y + 15)) continue;
      presi.push([x, y, k]);
    }
    for (const [x, y, k] of presi) {
      let e = etichette[i]; if (!e) { e = document.createElement("button"); e.type = "button"; e.className = "cima"; e.addEventListener("click", () => vetta(e.k)); el.cime.append(e); etichette.push(e); }
      if (e.k !== k) { e.k = k; e.innerHTML = `${G.breve(k.nome)}<small>${T.migliaia(k.quota)}</small>`; e.setAttribute("aria-label", `${k.nome}, ${k.quota} metri`); }
      e.style.transform = `translate(calc(${x.toFixed(1)}px - 50%), ${(-y - 2).toFixed(1)}px)`; e.classList.add("si"); e.classList.toggle("alta", y + 24 > pan.hy + (pan.H - pan.hy) * .48); e.hidden = false; i++;
    }
  }
  for (; i < etichette.length; i++) { etichette[i].classList.remove("si"); etichette[i].hidden = true; }
}

/* ---- ciclo di disegno: 30 al secondo bastano, 60 quando cade qualcosa o si muove la vista ---- */
let ult = 0, lenti = 0, conta = 0, prima = 0;
function giro(t) {
  requestAnimationFrame(giro); if (!pan || !visibile || document.hidden || !pan.stato) return; const s = pan.stato, svelto = trascina.g || trascina.v || s.pioggia > .03 || s.neve > .02 || S.inMoto; if (calmo() && !sporco) return;
  if (!svelto && !sporco && t - ult < 31) return; const dt = t - prima; prima = t; ult = t; sporco = false; pan.disegna(calmo() ? 4e5 : t);
  /* se il telefono fatica si abbassa la definizione, una volta o due */
  if (svelto && dt < 200) { conta++; if (dt > 27) lenti++; if (conta >= 50) { if (lenti > 28 && (S.dprMax || 3) > 1.3) { S.dprMax = Math.max(1.25, Math.min(devicePixelRatio, S.dprMax || 3) * .75); misura(); } conta = lenti = 0; } }
  if (primaVolta) { primaVolta = false; el.monti.classList.add("vivo"); setTimeout(() => { el.istante.hidden = true; }, 950); }
  if (S.fotografa && S.P && S.M && S.t == null) { S.fotografa = false; istante(); }
}
/* un fotogramma piccolo, da mostrare subito alla prossima apertura */
function istante() { try { const c = document.createElement("canvas"), k = 1.1; c.width = pan.W * k; c.height = pan.H * k; c.getContext("2d").drawImage(el.monti, 0, 0, c.width, c.height); scrivi("meteo.v2.istante", { k: chiave(luogo()), r: +(pan.W / pan.H).toFixed(2), d: c.toDataURL("image/jpeg", .74) }); } catch { } }
function mostraIstante() { const x = leggi("meteo.v2.istante", null), r = el.scena.clientWidth / el.scena.clientHeight; if (x && luogo() && x.k === chiave(luogo()) && Math.abs(x.r - r) < .06) { el.istante.src = x.d; el.istante.hidden = false; } }

/* ---- girare la vista col dito ---- */
const trascina = { g: null, v: 0 };
el.scena.addEventListener("pointerdown", (e) => { if (e.button || e.target.closest("header, #torna, #vista")) return; trascina.v = 0; trascina.p = { x: e.clientX, y: e.clientY, az: pan ? pan.az : 0, t: e.timeStamp, id: e.pointerId, u: [[e.timeStamp, e.clientX]] }; });
el.scena.addEventListener("pointermove", (e) => {
  const p = trascina.p; if (!p || e.pointerId !== p.id || !pan) return; const dx = e.clientX - p.x, dy = e.clientY - p.y;
  if (!trascina.g) { if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(dy) * 1.15) return; trascina.g = true; el.scena.setPointerCapture(e.pointerId); el.scena.classList.add("presa"); }
  p.u.push([e.timeStamp, e.clientX]); if (p.u.length > 6) p.u.shift(); gira(p.az - dx / pan.sx);
});
const molla = (e) => { const p = trascina.p; trascina.p = null; el.scena.classList.remove("presa"); if (!p) return; if (!trascina.g) { if (e.type === "pointerup" && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8) tocco(e); return; } trascina.g = false; const [t0, x0] = p.u[0], dt = Math.max(16, e.timeStamp - t0); trascina.v = e.type === "pointerup" && !calmo() ? clamp(-(e.clientX - x0) / dt / pan.sx, -.14, .14) : 0; let t1 = performance.now(); const f = (t) => { if (!trascina.v) return fine(); gira(pan.az + trascina.v * (t - t1)); trascina.v *= Math.exp(-(t - t1) / 320); t1 = t; if (Math.abs(trascina.v) < .0016) { trascina.v = 0; return fine(); } requestAnimationFrame(f); }; requestAnimationFrame(f); };
el.scena.addEventListener("pointerup", molla); el.scena.addEventListener("pointercancel", molla);
function gira(az) { pan.guarda(az); casa(); cime(); sporco = true; angolo(); verso("Guardi a " + daDove(pan.az)); }
const ricorda = (az) => { const v = leggi("meteo.vista", {}); if (az == null) delete v[chiave(luogo())]; else v[chiave(luogo())] = Math.round(az * 10) / 10; scrivi("meteo.vista", v); };
function fine() { casa(true); ricorda(girata() ? pan.az : null); clearTimeout(trascina.k); trascina.k = setTimeout(() => verso(null), 2600); S.ridisegna?.(["montagna"]); }
el.vista.addEventListener("click", () => { const a = pan.az, d = ((bella() - a + 540) % 360) - 180, t0 = performance.now(); ricorda(null); verso(null); el.vista.hidden = true; const f = (t) => { const u = clamp((t - t0) / 800), e = 1 - Math.pow(1 - u, 3); trascina.v = 1e-9; pan.guarda(a + d * e); casa(); cime(); sporco = true; if (u < 1) requestAnimationFrame(f); else { trascina.v = 0; casa(true); angolo(); S.ridisegna?.(["montagna"]); } }; requestAnimationFrame(f); });
/* toccando l'auto si apre la notte del vetro */
function tocco(e) { if (!pezzi || !S.M) return; const r = el.scena.getBoundingClientRect(), x = e.clientX - r.left, y = r.bottom - e.clientY, a = pezzi.auto; if (x > a.x - 8 && x < a.x + a.w + 8 && y > a.y - 10 && y < a.y + a.h + 10 && S.M.mattine.length) vetro(); }

/* ================= testi della scena ================= */
const saluto = (h) => h < 5 ? "Buonanotte" : h < 12 ? "Buongiorno" : h < 18 ? "Buon pomeriggio" : "Buonasera";
/* il sole c'è ma sta dietro un monte: quale */
function dietro() { const so = S.so, M = S.M; if (!S.P || !so || so.alt < .8 || so.alt >= M.orizz(so.az)) return null; let m = null, v = 7; for (const k of S.P.cime || []) { const d = Math.abs(((k.az - so.az + 540) % 360) - 180); if (d < v) { v = d; m = k; } } return m ? G.breve(m.nome) : "i monti"; }
function detto() {
  const M = S.M, s = S.s; if (!M || !s) return; const ora = adesso(), ms = momento(), F = M.F, d = F.a(ms), g = M.giorni.find((x) => ms >= x.t0 && ms < x.t1);
  const nome = (leggi("meteo.nome", "", true) || "").trim(); let q;
  if (S.t == null) { const o = F.a(ora); q = nome ? `${saluto(o.h)}, ${nome}` : `${T.maiusc(T.SETT[o.sett])} ${o.g} ${T.MESI[o.mese]}`; }
  else { const r = F.a(Math.round(ms / 6e5) * 6e5), n = T.traGiorni(F, ora, ms); q = `${n === 0 ? "Oggi" : n === 1 ? "Domani" : n === -1 ? "Ieri" : T.maiusc(T.SETT[r.sett]) + " " + r.g}, ore ${r.h}${r.mi ? ":" + String(r.mi).padStart(2, "0") : ""}`; }
  const su = S.verso || q; if (el.quando.textContent !== su) el.quando.textContent = su;
  const t = Math.round(s.T), h = `${t < 0 ? "−" + -t : t}<i>°</i>`; if (el.gradi.dataset.t !== String(t)) { el.gradi.innerHTML = h; el.gradi.dataset.t = t; el.gradi.dataset.l = String(t).length; } el.numeri.hidden = false;
  const p = Math.round(s.per), l = [Math.abs(p - t) >= 2 ? `percepita ${T.gradi(p)}` : "", g ? `min ${T.gradi(g.min)}, max ${T.gradi(g.max)}` : ""].filter(Boolean).join("<br>"); if (el.lato.innerHTML !== l) el.lato.innerHTML = l;
  const f = T.lega(S.t == null ? (S.fraseOra0 ||= T.frase(M, nome).testo) : T.fraseOra(M, s, dietro())); if (el.frase.textContent !== f) { el.frase.textContent = f; if (S.t == null && pan && contaRighe() !== righe) misura(); else riquadro(); }
  el.nastro.setAttribute("aria-valuetext", `${q}: ${T.inGradi(t)}. ${f}`); el.nastro.setAttribute("aria-valuenow", Math.max(0, Math.round((ms - S.nastro.t0) / ORA)));
}

/* ================= la pagina ================= */
const finestra = (si) => `<svg class="finestra ${si === true ? "si" : si ? "forse" : ""}" viewBox="0 0 18 22" aria-hidden="true"><rect class="v" x="1.2" y="1.2" width="15.6" height="19.6" rx="1.2"/><path d="M9 1.5v19M1.5 9.6h15" fill="none" stroke="${si === true ? "#8A6410" : "currentColor"}" stroke-width="1.2" opacity="${si === true ? 1 : .45}"/></svg>`;
S.finestra = finestra;
const PARTI = {
  fare(M) {
    const c = T.consigli(M), al = M.allerte.lista.slice(0, 3), NL = ["", "gialla", "arancione", "rossa"]; S.consigli = c;
    const banda = al.map((a) => `<div class="allerta l${a.liv}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5L23 21.5H1zM10.9 9l.35 6.6h1.5L13.1 9zM12 17a1.25 1.25 0 1 0 0 2.5A1.25 1.25 0 0 0 12 17z"/></svg><p><b>Allerta ${NL[a.liv]} per ${T.nomeRischio(a.rischio)}, ${a.giorno ? "domani" : "oggi"}</b>Protezione Civile, zona ${M.allerte.zona}</p></div>`).join("");
    const riga = (x) => `<div class="consiglio">${finestra(x.si)}<span class="chi">${x.nome}</span><div class="testo"><b>${x.risposta}</b><span class="perche">${x.perche}</span>${x.dettaglio ? `<span class="altro">Guarda la notte del vetro</span>` : ""}</div></div>`;
    const p = c[0], quadro = p && p.id === "auto" && p.si === true;
    return `${banda}<ul class="consigli">${c.map((x, i) => `<li>${x.dettaglio ? `<button type="button" class="primo${quadro && i === 0 ? " illustrato" : ""}" data-fa="vetro">${quadro && i === 0 ? `<canvas class="quadro" role="img" aria-label="L'auto come la troverai"></canvas>` : ""}${riga(x)}</button>` : riga(x)}</li>`).join("")}</ul>`;
  },
  pioggia(M) {
    const im = T.imminente(M, adesso()), F = M.F, ora = adesso(), h = $("#t-pioggia"); if (!im) { h.textContent = "Pioggia"; return ""; } const che = im.neve ? "neve" : "pioggia", fine = M.quarti[M.quarti.length - 1].b;
    const nh = Math.round((fine - ora) / ORA); let tit = im.inizia == null ? `Niente ${che} ${nh > 1 ? `nelle prossime ${nh} ore` : "nella prossima ora"}` : im.piove ? (im.finisce ? `${im.neve ? "Nevica" : "Piove"} fino ${T.alleMin(F, im.finisce, "a")}` : im.neve ? "Nevica adesso" : "Piove adesso") : `${im.neve ? "Nevica" : "Piove"} ${T.alleMin(F, im.inizia, "da")}`;
    let nota = im.inizia == null ? T.prossimaPioggia(M, fine - ORA) : `Ogni barra è un quarto d'ora. Fonte: <span style="white-space:nowrap">${M.fonteQ}</span>.`;
    /* il radar vede quello che le previsioni non dicono: vale lui, e lo si scrive */
    const r = S.dalRadar; if (r && !im.piove && ora - r.fine < 25 * 60e3 && (r.qui || r.arriva != null)) { const n = r.qui ? r.quiNeve : r.arrivaNeve ?? r.neve; tit = r.qui ? (n ? "Nevica adesso" : "Piove adesso") : `${n ? "Neve" : "Pioggia"} in arrivo`; nota = `Lo dice il radar qui sotto. ${im.inizia == null ? "Le previsioni non la danno." : `Secondo le previsioni comincia più tardi, ${T.alleMin(F, im.inizia)}. ${nota}`}`; }
    h.textContent = tit; return `${im.inizia == null ? "" : `<canvas class="grafico" id="g-pioggia" role="img" aria-label="${tit}"></canvas>`}<p class="nota">${nota}</p>`;
  },
  giorni(M) {
    const g = M.giorni.slice(0, 10), a = Math.min(...g.map((x) => Math.min(x.min, x.sMin ? x.sMin[0] : 99))), b = Math.max(...g.map((x) => Math.max(x.max, x.sMax ? x.sMax[1] : -99))), P = (t) => ((t - a) / (b - a) * 100).toFixed(1);
    return `<ul class="giorni">${g.map((x) => { const r = T.giornata(M, x.g), grad = `linear-gradient(90deg, ${G.coloreT(x.min)}, ${G.coloreT(x.max)})`, l0 = x.sMin ? Math.min(x.sMin[0], x.min) : x.min, l1 = x.sMax ? Math.max(x.sMax[1], x.max) : x.max, ln = (p, q) => `left:${P(p)}%;right:${(100 - P(q)).toFixed(1)}%`;
      return `<li><button type="button" class="giorno${x.incerto ? " incerto" : ""}" data-g="${x.g}"><span><span class="g">${x.g === 0 ? "Oggi" : x.g === 1 ? "Domani" : T.maiusc(T.SETT[x.sett]) + " " + x.num}</span><span class="d">${r.testo}</span></span>${svg(r.icona)}<span class="t"><span>${T.gradi(x.min)}</span><span class="barra"><i class="f" style="${ln(l0, l1)};background:linear-gradient(90deg, ${G.coloreT(l0)}, ${G.coloreT(l1)})"></i><i style="${ln(x.min, x.max)};background:${grad}"></i></span><span>${T.gradi(x.max)}</span></span></button></li>`; }).join("")}</ul><p class="nota" style="margin-top:.9rem">${T.fiducia(M)} Tocca un giorno per vederlo sulla scena.</p>`;
  },
  montagna(M) {
    const P = S.P, sez = $("#montagna"); if (!P || !P.cime || !P.cime.length) { sez.hidden = true; return ""; } sez.hidden = false;
    const vicine = P.cime.filter((k) => k.quota > M.quota + 350).slice(0, 4), s = M.statoA(adesso());
    return `<canvas class="grafico largo" id="g-monti" role="img" aria-label="Il profilo dei monti con zero gradi e neve"></canvas><div style="margin-top:1rem">${T.frasiQuota(M).map((f) => `<p class="nota">${f}</p>`).join("")}</div><div style="margin-top:.9rem">${vicine.map((k, i) => { const v = S.inVetta(M, k, s); return `<button type="button" class="voce" data-cima="${P.cime.indexOf(k)}"><span><span class="n">${k.nome[0].toUpperCase() + k.nome.slice(1)}</span><small>${T.migliaia(k.quota)} m, ${v.cielo}, ${v.vento < 8 ? "poco vento" : `vento ${Math.round(v.vento)} km/h`}</small></span><span class="v">${T.gradi(v.T)}</span></button>`; }).join("")}</div>`;
  },
  astri(M) { return `<canvas class="grafico largo" id="g-sole" role="img" aria-label="Il percorso del sole sopra i monti"></canvas><div style="margin-top:1rem">${soleParole(M).map((x) => `<p class="nota">${x}</p>`).join("")}</div><div class="luna"><canvas id="g-luna"></canvas><div>${lunaParole(M)}</div></div>`; },
  aria(M) {
    const s = M.statoA(adesso()), a = M.aria, F = M.F, dopo = M.ore[Math.min(M.iAdesso + 6, M.ore.length - 1)], dp = dopo.pres - s.pres, oggi = M.giorni[0], uv = Math.max(...oggi.ore.map((o) => o.uv)), v = [];
    v.push(["Vento", `${Math.round(s.vento)} km/h`, `${T.ventoParole(s.vento)}${s.vento >= 4 ? " da " + daDove(s.dir) : ""}, raffiche fino a ${Math.round(s.raf)}`]);
    v.push(["Umidità", `${Math.round(s.ur)}%`, s.ur > 92 ? "aria satura" : s.ur > 70 ? "aria umida" : s.ur < 35 ? "aria molto secca" : "nella norma"]);
    v.push(["Pressione", `${Math.round(s.pres)} hPa`, Math.abs(dp) < 1.2 ? "stabile" : dp > 0 ? "in salita: il tempo migliora" : dp < -4 ? "in calo rapido: arriva il brutto" : "in calo"]);
    if (a && a.eaqi != null) v.push(["Qualità dell'aria", T.maiusc(T.ariaParole(a.eaqi)), `polveri sottili ${Math.round(a.pm25)} µg/m³`]);
    v.push(["Raggi UV", T.maiusc(T.uvParole(uv)), `indice massimo di oggi ${Math.round(uv)}`]);
    if (a && a.pollini.length) v.push(["Pollini", T.maiusc(T.POLLINE[a.pollini[0].liv]), a.pollini.slice(0, 3).map((p) => p.nome).join(", ")]);
    return `<dl class="valori">${v.map(([n, x, d]) => `<div><dt>${n}</dt><dd>${x}<small>${d}</small></dd></div>`).join("")}</dl>`;
  }
};
/* com'è in cima, a una certa ora */
S.inVetta = (M, k, s) => { const n = s.a.nodi.map((q) => q.slice()); n[0][1] = s.T; const z = k.quota, a = s.a, v = z < 1450 ? s.vento + (a.v850 - s.vento) * clamp((z - M.quota) / Math.max(200, 1450 - M.quota)) : a.v850 + (a.v700 - a.v850) * clamp((z - 1450) / 1550), c = s.scena, dentro = c.nebbia > .55 ? z < M.quota + 350 : (c.basse > .6 && z > c.baseNuvole + 60 && z < c.baseNuvole + 1500);
  return { T: tAQuota(n, z), vento: v, cielo: dentro ? "nelle nuvole" : a.mm > .1 ? (z > a.limite ? "nevica" : "piove") : c.nebbia > .55 || c.basse > .7 ? (z > c.baseNuvole + 1400 || c.nebbia > .55 ? "sopra le nuvole" : "coperto") : c.medie > .6 ? "coperto" : c.basse + c.medie > .35 ? "poco nuvoloso" : "sereno" }; };
const vicinoA = (az) => { let m = null, v = 6.5; for (const k of (S.P && S.P.cime) || []) { const d = Math.abs(((k.az - az + 540) % 360) - 180); if (d < v) { v = d; m = k; } } return m; };
/* finché oggi c'è ancora sole si parla di oggi, dopo si passa a domani */
function giornoSole(M) { const ora = adesso(), l = luogo(), x = A.giornataDiSole(M.F.quando(ora, 0, 0), l.lat, l.lon, M.orizz); return x && x.alba ? (ora > (x.sparisce || x.tramonto) - 5 * 60e3 ? 1 : 0) : 0; }
function soleParole(M) {
  const F = M.F, ora = adesso(), l = luogo(), g = giornoSole(M), t0 = F.quando(ora, g, 0), x = A.giornataDiSole(t0, l.lat, l.lon, M.orizz), f = [], q = g ? "Domani" : "Oggi"; if (!x || !x.alba) return ["In questi giorni il sole non segue il ritmo solito."];
  const monti = S.P && x.spunta && x.sparisce && (x.spunta - x.alba > 12 * 60e3 || x.tramonto - x.sparisce > 12 * 60e3), h = Math.floor(x.minuti / 60), m = Math.round(x.minuti % 60), dur = `${h} ${h === 1 ? "ora" : "ore"}${m >= 1 ? ` e ${m} minuti` : ""}`;
  if (monti) { const a = vicinoA(A.sole(x.spunta, l.lat, l.lon).az), b = vicinoA(A.sole(x.sparisce, l.lat, l.lon).az); f.push(`${q} il sole spunta ${T.alleMin(F, x.spunta)}${a ? ` da dietro ${G.breve(a.nome)}` : ""} e se ne va ${T.alleMin(F, x.sparisce)}${b ? ` dietro ${G.breve(b.nome)}` : ""}: ${dur} di sole, se il cielo è pulito.`); f.push(`Senza i monti: alba ${T.orologio(F, x.alba)}, tramonto ${T.orologio(F, x.tramonto)}.`); }
  else f.push(`${q} alba ${T.alleMin(F, x.alba, "a", 1)}, tramonto ${T.alleMin(F, x.tramonto, "a", 1)}: ${dur} di luce.`);
  /* quanto cambia la giornata */
  { const c = A.durataGiorno(t0 + 12 * ORA, l.lat, l.lon) - A.durataGiorno(t0 - 12 * ORA, l.lat, l.lon), n = Math.abs(c) < 50 ? `${Math.round(Math.abs(c))} secondi` : `${Math.round(Math.abs(c) / 60)} ${Math.round(Math.abs(c) / 60) === 1 ? "minuto" : "minuti"}`; if (Math.abs(c) >= 2) f.push(c > 0 ? `Le giornate si allungano: ${n} in più del giorno prima.` : `Le giornate si accorciano: ${n} in meno del giorno prima.`); }
  /* enrosadira: sole radente e orizzonte libero dalle nuvole */
  if (S.P && (S.P.cime || []).some((k) => k.quota > 1700 && k.d < 45000)) { const t = x.tramonto - 10 * 60e3, st = M.statoA(t); if (t > ora && st.scena.basse < .45 && st.scena.medie < .5 && st.scena.nebbia < .4) f.push(`${g ? "Domani sera" : "Stasera"} ${T.alleMin(F, t, "verso", 10)} i monti possono tingersi di rosa.`); }
  return f;
}
function lunaParole(M) {
  const F = M.F, ora = adesso(), l = luogo(), n = F.a(ora).h < 5 ? ora : Math.max(ora, F.quando(ora, 0, 22)), lu = A.luna(n, l.lat, l.lon), g = A.giornataDiLuna(ora, l.lat, l.lon), p = []; S.fase = lu.fase;
  const su = A.luna(ora, l.lat, l.lon).alt > 0, dopo = (t) => T.traGiorni(F, ora, t) === 1 ? " di domani" : ""; let r = "";
  if (su && g.tramonta) r = `È in cielo e tramonta ${T.alleMin(F, g.tramonta)}${dopo(g.tramonta)}.`; else if (!su && g.sorge) r = `Sorge ${T.alleMin(F, g.sorge)}${dopo(g.sorge)}.`;
  const st = M.statoA(n), limpido = st.scena.basse < .5 && st.scena.nebbia < .4 && st.scena.medie < .6; if (limpido && A.pianeti) { for (const x of A.pianeti(n, l.lat, l.lon)) if (x.alt > Math.max(6, M.orizz(x.az) + 1) && x.mag < 1.6) p.push(`${x.nome} a ${daDove(x.az)}`); }
  return `<p><b style="font:500 1.15rem/1.25 var(--titoli)">${A.nomeFase(lu.fase)}</b></p><p class="nota">${lu.luce < .015 ? "In queste notti non si vede." : `Illuminata ${T.alPercento(lu.luce * 100)}. ${r}`}</p>${p.length ? `<p class="nota" style="margin-top:.2rem">${n === ora ? "Adesso" : "Stasera alle 22"} si ${p.length > 1 ? "vedono" : "vede"} ${T.elenco(p.slice(0, 3))}.</p>` : ""}`;
}
/* disegni che vanno rifatti dopo l'HTML, al ridimensionamento e al cambio di tema */
const TELE = {
  fare() { const c = $("#fare .quadro"), m = S.M.mattine[0]; if (c && m) G.auto(c, S.M, m.quando, pan ? pan.az : null, m.tipo === "neve" ? { neveAuto: clamp(m.neve / 4), panni: false } : { brina: Math.max(.62, G2(m)), brinaPrato: 1, panni: false }, true); },
  pioggia() { const c = $("#g-pioggia"); if (c) G.pioggia(c, S.M, S.C); }, montagna() { const c = $("#g-monti"); if (c && S.P) G.monti(c, S.M, pan ? pan.az : S.P.bella, adesso(), S.C); },
  astri() { const c = $("#g-sole"), l = $("#g-luna"); if (c) { const g = giornoSole(S.M); G.giroSole(c, S.M, g ? S.M.F.quando(adesso(), 1, 12) : adesso(), S.C, !g); } if (l) G.luna(l, S.fase, S.C.scuro); }
};
const G2 = (m) => { const p = m.serie.reduce((a, b) => Math.abs(b.t - m.quando) < Math.abs(a.t - m.quando) ? b : a); return Math.max(S.biancore(p), .35 + .6 * p.pb); };
function pagina(quali) {
  const M = S.M; if (!M) return; for (const k of quali || Object.keys(PARTI)) { const c = $(`#${k} > .corpo`); try { const h = PARTI[k](M); if (S["h" + k] !== h) { c.innerHTML = T.lega(h); S["h" + k] = h; } } catch (e) { console.error(k, e); } }
  requestAnimationFrame(() => tele(quali)); piede();
}
function tele(quali) { if (S.M) for (const k of quali || Object.keys(TELE)) try { TELE[k]?.(); } catch (e) { console.error("tela", k, e); } }
S.ridisegna = tele;
function piede() {
  const M = S.M, F = M.F, v = Date.now() - M.t, a = M.allerte, st = a.stato === "ok" ? (a.lista.length ? "" : `Nessuna allerta della Protezione Civile per la zona${a.zona && a.zona !== "-" ? " " + a.zona : ""}.`) : a.stato === "fuori" ? "" : "Allerte ufficiali non disponibili in questo momento.";
  $("#piede").innerHTML = `<p>${st}</p><p style="margin-top:.5rem">Aggiornato ${v > 864e5 ? T.ilGiorno(F.a(M.t).g) + " " + T.MESI[F.a(M.t).mese] : T.alleMin(F, M.t + scarto, "a", 1)}${M.mis && M.mis.fonte === "ARPAV" ? `, temperatura misurata a ${M.mis.nome} (ARPAV)` : ""}.</p><p><button type="button" data-fa="info">Da dove vengono i dati</button></p>`;
}
el.pagina.addEventListener("click", (e) => {
  const b = e.target.closest("[data-fa], [data-g], [data-cima]"); if (!b) return;
  if (b.dataset.fa === "vetro") vetro(); else if (b.dataset.cima) vetta(S.P.cime[+b.dataset.cima]); else if (b.dataset.g) { const g = +b.dataset.g; scrollTo({ top: 0, behavior: calmo() ? "auto" : "smooth" }); S.nastro.vai(g ? S.M.F.quando(adesso(), g, 13) : adesso(), true); }
});
$("#piede").addEventListener("click", (e) => { if (e.target.closest("[data-fa=info]")) informazioni(); });

/* ================= tema ================= */
function tema() {
  const l = luogo(), alt = l ? A.sole(adesso(), l.lat, l.lon).alt : 20, t = S.imp.tema && S.imp.tema !== "auto" ? S.imp.tema : matchMedia("(prefers-color-scheme: dark)").matches || alt < -4 ? "scuro" : "chiaro", R = document.documentElement;
  const nuovo = R.dataset.tema !== t || !S.C; R.dataset.tema = t; window.grandezza(S.imp.grande);
  S.C = G.tavolozza(); S.nastro?.colori(S.C); S.nastro?.chiedi(); $("meta[name=theme-color]").content = S.C.carta; if (nuovo) S.radar?.tema(); return nuovo;
}

/* ================= dati e località ================= */
function modello(Gz) {
  if (!D.copre(Gz, adesso())) { el.frase.textContent = "La data del telefono non sembra giusta: controllala nelle impostazioni."; return; }      // dati appena scaricati che non coprono adesso: è l'orologio
  document.documentElement.classList.remove("attesa"); S.G = Gz; S.M = D.costruisci(Gz, luogo(), S.P, adesso(), { partenza: S.imp.partenza }); S.fraseOra0 = null; S.nastro.dati(S.M, S.C); if (S.t != null) S.nastro.vai(S.t, false, true); scena(); detto(); pagina(); S.radar?.nuovi(); S.fotografa = true;
}
S.rifai = () => { if (S.G) modello(S.G); };
let operaio = null, giroN = 0; const panorami = new Map();
function monti(l) {
  const k = chiave(l), pronto = panorami.get(k); if (pronto) { mettiMonti(pronto, l, true); return; } if (!pan) return; const max = pan.gl.getParameter(pan.gl.MAX_TEXTURE_SIZE), id = ++giroN; const lento = setTimeout(() => { if (giroN === id && !S.P && l !== S.vetrina) avvisa("monti", "Sto disegnando i tuoi monti"); }, 1400);
  operaio?.terminate(); operaio = new Worker(new URL("./orizzonte-worker.js", import.meta.url), { type: "module" });
  operaio.onmessage = (e) => { const x = e.data; if (x.id !== giroN) return; if (x.P) { clearTimeout(lento); avvisa("monti", ""); panorami.set(k, x.P); if (panorami.size > 2) panorami.delete(panorami.keys().next().value); mettiMonti(x.P, l); } else if (x.nomi && S.P) { S.P.cime = x.nomi.cime; S.P.paesi = x.nomi.paesi; pan.mettiPaesi(x.nomi.paesi); cime(); S.rifai(); neve(l, S.P); } else if (x.errore) { clearTimeout(lento); senzaMonti(l, x.errore); } };
  operaio.onerror = (e) => { clearTimeout(lento); senzaMonti(l, e.message); };
  operaio.postMessage({ id, lat: l.lat, lon: l.lon, colonne: max >= 8192 ? 6144 : 4096, base: LOCALE && Q.has("tile") ? location.origin + "/_tile/" : undefined });
}
/* le quote dei monti non sono arrivate: si riprova da soli, quando torna la rete o fra mezzo minuto */
let kM = 0; function senzaMonti(l, perche) { console.warn("monti:", perche); avvisa("monti", navigator.onLine && l !== S.vetrina ? "I monti non arrivano: riprovo da solo" : "", 8000); clearTimeout(kM); kM = setTimeout(ritenta, 30000); }
function ritenta() { const l = luogo() || S.vetrina; if (pan && l && !S.P && !document.hidden) monti(l); }
function mettiMonti(P, l, subito) {
  S.P = P; pan.dati(P, subito); pan.mettiPaesi(P.paesi || []); const v = leggi("meteo.vista", {})[chiave(l)]; misura(); pan.guarda(v ?? bella()); angolo(); casa(true); if (S.G) modello(S.G); else scena(); neve(l, P);
}
const neve = (l, P) => l !== S.vetrina && D.scaricaNeve(l, P, (g) => { if (l === luogo()) modello(g); }).catch(() => { });
function apri(i) {
  S.i = clamp(i, 0, S.luoghi.length - 1); scrivi("meteo.attivo", S.i); if (S.vetrina) { S.vetrina = null; document.documentElement.classList.remove("vuota"); misura(); } const l = luogo(); S.t = null; S.M = S.P = S.G = null; clearTimeout(trascina.k); S.verso = null; el.torna.hidden = el.vista.hidden = true; $("#luogo-n").textContent = l.nome; accanto(); document.title = l.nome + " · MeteoAle"; el.numeri.hidden = true; el.quando.textContent = ""; el.frase.textContent = ""; el.gradi.dataset.t = "";
  for (const k of Object.keys(PARTI)) { S["h" + k] = null; $(`#${k} > .corpo`).innerHTML = ""; } pan?.toglieDati(); tema(); scena(); const m = D.daMemoria(l); if (m && D.copre(m, adesso())) modello(m); else { document.documentElement.classList.add("attesa"); el.frase.textContent = "Guardo il cielo…"; } monti(l); aggiorna(); S.radar?.vai();
}
/* primo avvio: un manifesto a tutto schermo con i monti di Cortina, finché non si sceglie il paese */
const VETRINA = { nome: "Cortina d'Ampezzo", lat: 46.538, lon: 12.137 };
function presenta() { document.documentElement.classList.add("vuota"); S.vetrina = VETRINA; $("#luogo-n").textContent = "MeteoAle"; el.frase.textContent = "Il tempo che fa, davanti ai tuoi monti."; misura(); scena(); monti(VETRINA); }
$("#scegli").addEventListener("click", () => benvenuto());
let inCorso = null, prove = 0;
async function aggiorna(forza) {
  const l = luogo(); if (!l) return; if (inCorso && inCorso.l === l) return; const io = inCorso = { l };
  try { await D.scarica(l, (g) => { if (l === luogo()) modello(g); }, { forza }); prove = 0; if (l === luogo()) avvisa("dati", ""); }
  catch (e) {
    /* non è sempre colpa del telefono: se il servizio risponde con un errore lo si dice */
    console.warn("previsione:", e.message); const loro = /^[45]\d\d /.test(e.message);
    if (l === luogo()) { if (S.M) avvisa("dati", `${loro ? "Il servizio meteo non risponde" : "Senza rete"}: dati ${T.alleMin(S.M.F, S.M.t + scarto, "a", 1).replace(/^all[e'] ?/, (x) => x === "all'" ? "dell'" : "delle\u00a0")}`); else el.frase.textContent = loro ? "Il servizio meteo in questo momento non risponde: riprovo da solo." : "Non riesco a scaricare le previsioni. Controlla la connessione: riprovo da solo."; setTimeout(() => { if (inCorso === null) aggiorna(); }, Math.min(300e3, 20e3 * 2 ** prove++)); }
  }
  finally { if (inCorso === io) inCorso = null; }
}
S.apri = apri; S.aggiorna = aggiorna; S.tema = tema; S.detto = detto; S.misura = misura; S.pagina = pagina; S.luogo = luogo;

/* ================= avvio ================= */
S.nastro = new Nastro(el.nastro, { cambia(t, inMoto) { S.inMoto = inMoto; S.t = Math.abs(t - adesso()) < 9 * 60e3 ? null : t; clearTimeout(trascina.k); S.verso = null; angolo(); scena(); detto(); } });
el.torna.addEventListener("click", () => S.nastro.vai(adesso(), true));
$("#luogo").addEventListener("click", () => luoghi()); $("#ingranaggio").addEventListener("click", () => impostazioni());
new IntersectionObserver((v) => { visibile = v[v.length - 1].isIntersecting; }, { rootMargin: "40px" }).observe(el.scena);
addEventListener("resize", () => window.grandezza(S.imp.grande));
let kR = 0; new ResizeObserver(() => { misura(); clearTimeout(kR); kR = setTimeout(() => { S.C = G.tavolozza(); tele(); }, 160); }).observe(el.scena);
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => { if (tema()) tele(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) return; minuto(); aggiorna(); ritenta(); }); addEventListener("online", () => { aggiorna(); ritenta(); });
function minuto() { if (!S.M) return; if (tema()) tele(); if (S.t == null) { S.M.ora = adesso(); S.nastro.vai(adesso(), false, true); S.fraseOra0 = null; scena(); detto(); } if (S.G && Math.floor(adesso() / ORA) !== Math.floor(S.oraFatta / ORA)) { S.oraFatta = adesso(); S.rifai(); } }
S.oraFatta = adesso(); setInterval(() => { if (!document.hidden) minuto(); }, 60e3); setInterval(() => { if (!document.hidden) aggiorna(); }, 10 * 60e3);
/* la mappa del radar pesa: si carica solo quando sta per entrare nello schermo */
new IntersectionObserver((v, o) => { if (!v.some((x) => x.isIntersecting)) return; o.disconnect(); import("./radar.js").then((r) => { S.radar = r; r.avvia($("#radar")); }).catch((e) => console.warn("radar:", e.message)); }, { rootMargin: "700px" }).observe($("#radar"));
/* senza rete e aggiornamenti: la versione nuova si scarica in silenzio e parte quando l'app va in secondo piano, o subito se è appena stata aperta */
if ("serviceWorker" in navigator && (!LOCALE || Q.has("sw"))) navigator.serviceWorker.register("sw.js").then((r) => {
  const nata = performance.now(), cera = !!navigator.serviceWorker.controller; let ultimo = Date.now(), ricarico = false;
  const avanti = () => { if (r.waiting && cera && (document.hidden || performance.now() - nata < 5000)) r.waiting.postMessage("avanti"); };
  const guarda = (w) => w && w.addEventListener("statechange", () => { if (w.state === "installed") avanti(); }); guarda(r.installing); r.addEventListener("updatefound", () => guarda(r.installing)); avanti();
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (cera && !ricarico) { ricarico = true; location.reload(); } });
  document.addEventListener("visibilitychange", () => { if (document.hidden) avanti(); else if (Date.now() - ultimo > 1800e3) { ultimo = Date.now(); r.update().catch(() => { }); } });
}).catch(() => { });

requestAnimationFrame(giro); tema(); misura();
if (S.luoghi.length) { mostraIstante(); apri(S.i); } else presenta();
