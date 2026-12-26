/* MeteoAle 2 · Parole
   Dai numeri alle frasi. Regola: prima la risposta, poi il perché. Mai una certezza che i dati non danno. */
import { daDove, clamp } from "./fisica.js";
const ORA = 3600e3;

export const NOMI = { sereno: "Sereno", poco: "Poche nuvole", nuvoloso: "Nuvoloso", velato: "Cielo velato", coperto: "Coperto", foschia: "Foschia", nebbia: "Nebbia", brina: "Nebbia gelata", pioviggine: "Pioviggine", pioggia: "Pioggia", rovesci: "Rovesci", forte: "Pioggia forte", temporale: "Temporale", neve: "Neve", nevefitta: "Neve fitta", acquaneve: "Acqua e neve", gelicidio: "Pioggia che gela" };
export const BAGNATO = new Set(["pioviggine", "pioggia", "rovesci", "forte", "temporale", "neve", "nevefitta", "acquaneve", "gelicidio"]);
export const NEVICA = new Set(["neve", "nevefitta", "acquaneve"]);
export const SETT = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
export const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
export const maiusc = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;
const ariaVetro = (a, v, scende) => Math.round(a) === Math.round(v) ? `aria e vetro ${scende ? "scendono" : "sono"} a ${gradi(v)}` : `l'aria ${scende ? "scende" : "è"} a ${gradi(a)}, il vetro a ${gradi(v)}`;
export const gradi = (t) => { const r = Math.round(t); return (r < 0 ? "−" + -r : r === 0 ? "0" : r) + "°"; };
export const numero = (x, d = 0) => { const s = Math.abs(x).toFixed(d).replace(".", ","); return (x < 0 && +Math.abs(x).toFixed(d) > 0 ? "−" : "") + s; };
export const inGradi = (t) => { const r = Math.round(t); return `${numero(r)} ${Math.abs(r) === 1 ? "grado" : "gradi"}`; };
export const alPercento = (x) => { const n = Math.round(x); return (n === 0 ? "allo " : n === 1 || n === 8 || n === 11 || (n >= 80 && n < 90) ? "all'" : "al ") + n + "%"; };
/* "175 km", "9 su 10" e "nord-est" non si spezzano a fine riga (si tocca solo il testo, non i tag) */
export const lega = (h) => h.replace(/(^|>)[^<]+/g, (x) => x.replace(/(\d) (km\/h|km|cm|mm|m|hPa|µg|min|minut[oi]|second[oi]|or[ae]|giorn[oi]|metri|gradi)(?![\wàèéìòù])/g, "$1\u00a0$2").replace(/(\d) su (?=\d)/g, "$1\u00a0su\u00a0").replace(/\b(nord|sud)-(est|ovest)/g, "$1\u2060-\u2060$2"));
/* "il 7", ma "l'8", "l'11" e "il primo" */
export const ilGiorno = (g) => g === 1 ? "il primo" : g === 8 || g === 11 ? "l'" + g : "il " + g;
export const migliaia = (x) => String(Math.round(x)).replace(/\B(?=(\d{3})+$)/g, ".");
export const elenco = (a) => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " e " + a[a.length - 1];

/* ore in italiano: "alle 15", "all'1", "a mezzogiorno" */
const PREP = { a: ["alle ", "all'", "a "], da: ["dalle ", "dall'", "da "], fino: ["fino alle ", "fino all'", "fino a "], verso: ["verso le ", "verso l'", "verso "], tra: ["le ", "l'", ""] };
export function alle(h, p = "a") { h = ((Math.round(h) % 24) + 24) % 24; const [n, u, x] = PREP[p]; return h === 0 ? x + "mezzanotte" : h === 12 ? x + "mezzogiorno" : h === 1 ? u + "1" : n + h; }
export function alleMin(F, ms, p = "a", passo = 5) { const d = F.a(Math.round(ms / (passo * 60e3)) * passo * 60e3); if (!d.mi) return alle(d.h, p); const [n, u] = PREP[p]; return (d.h === 1 ? u : n) + d.h + ":" + String(d.mi).padStart(2, "0"); }
export const orologio = (F, ms) => { const d = F.a(ms + 30e3); return d.h + ":" + String(d.mi).padStart(2, "0"); };
/* quanti giorni di calendario mancano */
export const traGiorni = (F, da, a) => { const x = F.a(da), y = F.a(a); return Math.round((Date.UTC(y.anno, y.mese, y.g) - Date.UTC(x.anno, x.mese, x.g)) / 864e5); };
export function giornoDi(F, ora, ms) { const g = traGiorni(F, ora, ms); return g === -1 ? "ieri" : g === 0 ? "oggi" : g === 1 ? "domani" : SETT[F.a(ms).sett] + (g > 6 ? " " + F.a(ms).g : ""); }
/* "stasera", "stanotte", "domattina", "domani pomeriggio", "venerdì sera" */
export function momento(F, ora, ms) {
  /* la notte si chiama col nome della sera: "venerdì notte" è quella tra venerdì e sabato */
  const h = F.a(ms).h, notte = h < 5, x = notte ? ms - 5 * ORA : ms, g = traGiorni(F, notte && F.a(ora).h < 5 ? ora - 5 * ORA : ora, x), d = F.a(x);
  if (g <= 0 && (notte || h >= 23)) return "stanotte";
  const parte = notte ? "notte" : h < 12 ? "mattina" : h < 18 ? "pomeriggio" : "sera";
  if (g === 0) return { mattina: "stamattina", pomeriggio: "oggi pomeriggio", sera: "stasera" }[parte];
  if (g === 1) return { notte: "domani notte", mattina: "domattina", pomeriggio: "domani pomeriggio", sera: "domani sera" }[parte];
  return SETT[d.sett] + (g > 6 ? " " + d.g + (notte ? ", di notte" : ", " + parte) : " " + parte);
}
export function quando(F, ora, ms, p = "a") {                                   // "alle 15", "alle 3 di notte", "alle 7 di domattina", "alle 9 di venerdì"
  const g = traGiorni(F, ora, ms), d = F.a(ms + 29 * 60e3), h = alle(d.h, p), sera = F.a(ora).h;
  if (d.h === 0 && g <= 1) return h; if (d.h < 5 && (g === 1 || (g === 0 && sera >= 5))) return h + " di notte";
  if (g === 0) return h; if (g === 1) return h + (d.h < 12 ? " di domattina" : " di domani"); return h + " di " + SETT[F.a(ms).sett] + (g > 6 ? " " + F.a(ms).g : "");
}
/* la prossima pioggia: precisa se è vicina, vaga se è lontana */
export function prossimaPioggia(M, dopo) {
  const { F, ora } = M, o = M.ore.find((x) => x.t > dopo && piove(x)); if (!o) return "E non se ne vede per i prossimi dieci giorni."; const g = traGiorni(F, ora, o.t), inizio = M.ore.filter((x) => x.t >= o.t && x.t < o.t + 3 * ORA), che = inizio.reduce((a, x) => a + x.nv, 0) > 0.35 * inizio.reduce((a, x) => a + x.mm, 0) ? "neve" : "pioggia";
  if (g <= 1) return `La prima ${che} arriva ${momento(F, ora, o.t)}, ${alle(F.a(o.t).h, "verso")}.`; if (g <= 4) return `La prima ${che} è prevista per ${momento(F, ora, o.t)}.`;
  return `Di ${che} se ne riparla ${SETT[F.a(o.t).sett]} ${F.a(o.t).g}, ma è ancora lontano.`;
}

/* ---------- tratti di tempo: periodi in cui piove, nevica, c'è nebbia ---------- */
export function tratti(ore, vale, buco = 1) {
  const out = []; let c = null, v = 0;
  ore.forEach((o) => { if (vale(o)) { if (c && v <= buco) { c.a = o.t + ORA; c.ore.push(o); } else { c = { da: o.t, a: o.t + ORA, ore: [o] }; out.push(c); } v = 0; } else v++; });
  return out.map((x) => ({ ...x, mm: x.ore.reduce((s, o) => s + o.mm, 0), nv: x.ore.reduce((s, o) => s + o.nv, 0), prob: Math.max(...x.ore.map((o) => o.prob)), max: Math.max(...x.ore.map((o) => o.mm)) }));
}
export const piove = (o) => (o.mm >= 0.2 && o.prob >= 35) || (o.mm >= 0.1 && o.prob >= 60) || o.mm >= 0.8;

/* pioggia nei prossimi minuti, dai quarti d'ora: { ora: bool, inizia, finisce, neve } */
export function imminente(M, ora) {
  const q = M.quarti; if (q.length < 3) return null; const bag = (x) => x.mmh >= 0.25, s = M.statoA(ora), neve = s.T < 1.2 && (s.a.nv > 0 || s.limite <= M.quota + 60);
  const i = q.findIndex(bag); if (i < 0) return { piove: false, neve }; const max = Math.max(...q.map((x) => x.mmh));
  let f = -1; for (let k = i + 1; k < q.length; k++) if (!bag(q[k]) && !(q[k + 1] && bag(q[k + 1]))) { f = k; break; }
  return { piove: i === 0, inizia: q[i].a, finisce: f > 0 ? q[f].a : null, neve, max, fine: q[q.length - 1].b };
}
const minuti = (x) => { const m = Math.max(5, Math.round(x / 300e3) * 5); return m < 25 ? m + " minuti" : m <= 35 ? "mezz'ora" : m < 55 ? m + " minuti" : m < 75 ? "un'ora" : m < 100 ? "un'ora e mezza" : "due ore"; };

/* ---------- la frase principale: la cosa più importante delle prossime ore ---------- */
export function frase(M, nome) {
  const { F, ora } = M, d = F.a(ora), chi = nome ? nome + ", " : "", dopo = M.ore.filter((o) => o.t > ora - ORA && o.t < ora + 20 * ORA), s = M.statoA(ora);
  const R = (testo, tipo, azione) => ({ testo: maiusc(testo), tipo, azione: !!azione });
  const al = M.allerte.lista.filter((a) => a.liv >= 2 && (a.giorno === 0 || (a.giorno === 1 && d.h >= 16)))[0];
  if (al) return R(`Allerta ${al.liv === 3 ? "rossa" : "arancione"} per ${rischio(al.rischio)}${al.giorno ? ", domani" : ", oggi"}.`, "allerta", true);

  const im = imminente(M, ora), bagnati = tratti(M.ore.filter((o) => o.t > ora - ORA), piove).filter((x) => x.da < ora + 20 * ORA), ora0 = bagnati.find((x) => x.da <= ora && x.a > ora);
  const cosa = (x) => x.nv > 0.3 ? "nevica" : x.ore.some((o) => o.tipo === "temporale") ? "ci sono temporali" : "piove";
  if (im && im.piove) {
    const c = im.neve ? "Nevica" : im.max > 6 ? "Piove forte" : "Piove", cc = ora0 && ora0.nv >= 1 ? `: altri ${Math.round(ora0.nv)} cm in arrivo` : "";
    if (im.finisce) return R(`${c} ancora per ${minuti(im.finisce - ora)}, poi smette.`, im.neve ? "neve" : "pioggia");
    return R(ora0 && ora0.a < ora + 18 * ORA ? `${c} fino ${quando(F, ora, ora0.a, "a").replace(/^all/, "all")}${cc}.` : `${c}${cc || ", e non smette tanto presto"}.`, im.neve ? "neve" : "pioggia");
  }
  if (im && im.inizia && im.inizia - ora < 80 * 60e3) return R(`${chi}tra ${minuti(im.inizia - ora)} ${im.neve ? "nevica" : im.max > 8 ? "piove forte" : "piove"}.`, im.neve ? "neve" : "pioggia", true);

  const nevica = bagnati.find((x) => x.nv >= 1.5); if (nevica) return R(`Nevica ${dal(F, ora, nevica.da)}: circa ${Math.round(nevica.nv)} cm ${entro(F, ora, nevica.a)}.`, "neve");
  const mat = M.mattine[0], sera = d.h >= 15 && mat && mat.g === 1, mattino = mat && mat.g === 0 && d.h < 11;
  if (mat && (sera || mattino) && mat.prob >= 0.55) {
    if (mat.tipo === "neve") return R(`${chi}${mattino ? "c'è" : "domattina trovi"} neve sull'auto: circa ${Math.max(1, Math.round(mat.neve))} cm.`, "neve", true);
    if (sera || d.h < 4) return R(`${chi}copri il vetro dell'auto: ${d.h < 4 ? "si ghiaccia prima di mattina" : "stanotte gela"}.`, "gelo", true);
    if (ora < mat.quando + 45 * 60e3) return R(chi ? `${chi}vetro gelato: parti cinque minuti prima.` : "Vetro dell'auto gelato: parti cinque minuti prima.", "gelo", true);
  }
  const temp = bagnati.find((x) => x.ore.some((o) => o.tipo === "temporale")); if (temp) return R(`Temporali ${intervallo(F, ora, temp)}.`, "temporale", true);
  if (bagnati.length) { const b = bagnati[0], x = b.nv > 0.3 ? "nevica" : b.max >= 6 ? "piove forte" : b.mm < 1 ? "qualche goccia" : "piove"; return R(`${x === "qualche goccia" ? "" : chi}${x} ${intervallo(F, ora, b)}.`, b.nv > 0.3 ? "neve" : "pioggia", b.mm >= 1); }
  const raf = dopo.filter((o) => o.raf >= 60); if (raf.length) return R(`Vento forte ${intervallo(F, ora, { da: raf[0].t, a: raf[raf.length - 1].t + ORA })}, raffiche a ${Math.round(Math.max(...raf.map((o) => o.raf)) / 5) * 5} all'ora.`, "vento", true);
  const caldo = dopo.reduce((m, o) => o.per > m.per ? o : m, dopo[0]); if (caldo.per >= 34) return R(`Gran caldo: ${alle(F.a(caldo.t).h)} si sentono ${Math.round(caldo.per)} gradi.`, "caldo", true);
  return R(calmo(M, s, dopo), "calmo");
}
const rischio = (r) => /temporal/.test(r) ? "temporali" : /idraulic/.test(r) ? "piene dei fiumi" : /idrogeo/.test(r) ? "frane e allagamenti" : r;
export { rischio as nomeRischio };
/* "dalle 15", "da stanotte", "da domattina" */
function dal(F, ora, ms) { if (ms <= ora) return "ancora"; const m = momento(F, ora, ms), g = traGiorni(F, ora, ms); return g === 0 && F.a(ms).h < 23 ? alle(F.a(ms).h, "da") : "da " + m; }
function entro(F, ora, ms) { const d = F.a(ms), g = traGiorni(F, ora, ms); return g === 0 ? "entro " + alle(d.h, "tra") : d.h <= 9 && g === 1 ? "entro domattina" : "entro " + momento(F, ora, ms); }
export function intervallo(F, ora, x) {
  const a = Math.max(ora, x.da), g = traGiorni(F, ora, a), ha = F.a(a), hb = F.a(x.a), lungo = (x.a - a) / ORA, g2 = traGiorni(F, ora, x.a - 1);
  if (x.da <= ora) return "fino " + quando(F, ora, x.a).replace(/^a /, "a ");
  if (lungo > 13) return "da " + momento(F, ora, a) + (g2 > g ? " a " + momento(F, ora, x.a - 1) : " in poi");
  const quale = g === 0 ? (ha.h >= 23 || ha.h < 5 ? "stanotte, " : "") : ha.h < 5 ? "stanotte, " : ha.h < 12 ? "domattina, " : "domani, ";
  /* comincia di notte e finisce a giorno fatto: "dalle 23 alle 9 di domattina" */
  if (lungo > 1.01 && quale === "stanotte, " && hb.h > 5) return `${alle(ha.h, "da")} ${alle(hb.h, "a")}${g2 > 0 ? (hb.h <= 12 ? " di domattina" : " di domani") : ""}`;
  return lungo <= 1.01 ? (quale ? quale.replace(", ", " ") : "") + alle(ha.h, "verso") : (quale ? quale.replace(", ", " ") : "") + alle(ha.h, "da") + " " + alle(hb.h, "a");
}
/* due periodi di fila, senza dire "domattina… e domattina…" */
export function periodi(F, ora, t) {
  const [a, b] = t.slice(0, 2).map((x) => intervallo(F, ora, x)); if (!b) return a;
  const g = /^(stanotte|domattina|domani) /.exec(b), gia = g && (g[1] === "stanotte" ? /notte/ : new RegExp(g[1])).test(a); return `${a} e ${gia ? (a.startsWith("fino") ? "di nuovo " : "") + b.slice(g[0].length) : b}`;
}
/* niente di urgente: com'è adesso e quando cambia */
const GRUPPO = { sereno: "s", poco: "s", velato: "s", nuvoloso: "n", coperto: "n", foschia: "f", nebbia: "f", brina: "f" };
function calmo(M, s, dopo) {
  const { F, ora } = M, notte = s.solEl < -4, g0 = GRUPPO[s.tipo] || "n", testo = { s: notte ? (s.tipo === "sereno" ? "Notte serena" : s.tipo === "velato" ? "Cielo velato" : "Notte quasi serena") : s.solEl <= M.orizz(s.solAz) ? (s.tipo === "sereno" ? "Cielo sereno" : s.tipo === "velato" ? "Cielo velato" : "Qualche nuvola") : s.tipo === "sereno" ? "C'è il sole" : s.tipo === "velato" ? "Sole velato" : "Sole e qualche nuvola", n: s.tipo === "coperto" ? "Cielo coperto" : "Nuvole e qualche schiarita", f: s.tipo === "foschia" ? "Foschia e nuvole basse" : s.tipo === "brina" ? "Nebbia gelata" : "Nebbia" }[g0];
  /* primo cambiamento che dura almeno tre ore */
  let k = -1; for (let i = 1; i < dopo.length - 2; i++) if ([0, 1, 2].every((j) => (GRUPPO[dopo[i + j].tipo] || "p") !== g0 && (GRUPPO[dopo[i + j].tipo] || "p") === (GRUPPO[dopo[i].tipo] || "p"))) { k = i; break; }
  const freddo = s.per <= -6 ? ", aria gelida" : "";
  if (k < 0) { const d = F.a(ora); return testo + freddo + (g0 === "s" && notte ? ", domani ancora sole." : d.h < 15 ? " fino a sera." : g0 === "f" ? " anche domattina." : g0 === "n" ? " anche domani." : ", e continua così."); }
  const o = dopo[k], so = o.sole.alt < -3, n = GRUPPO[o.tipo] || "p", poi = { s: so ? "si apre il cielo" : "esce il sole", n: g0 === "f" ? "si alza la nebbia" : "arrivano le nuvole", f: "scende la nebbia", p: "qualche goccia" }[n];
  const t = quando(F, ora, o.t); return g0 === "f" && n !== "p" ? `${testo} fino ${t}, poi ${n === "s" ? poi : "nuvole"}${freddo}.` : `${testo}${freddo}, ${t} ${poi}.`;
}

/* ---------- viaggiando nel tempo: una frase breve per quell'ora ---------- */
export function fraseOra(M, s, dietro) {
  const n = NOMI[s.tipo], x = [], per = Math.round(s.per);
  if (BAGNATO.has(s.tipo)) { const p = s.a.prob; x.push(s.scena.neve > 0.02 ? `${numero(s.a.nv, 1)} cm in un'ora` : p < 45 ? "ma non è sicuro" : s.a.mm >= 1 ? `${Math.round(s.a.mm)} mm in un'ora` : ""); }
  if (s.raf >= 45) x.push(`raffiche a ${Math.round(s.raf / 5) * 5} da ${daDove(s.dir)}`); else if (s.vento >= 18) x.push(`vento da ${daDove(s.dir)}`);
  if (s.gelo.p >= 0.5 && !BAGNATO.has(s.tipo)) x.push(s.gelo.neve > 0.4 ? "neve sull'auto" : s.gelo.p >= 0.85 ? "vetro dell'auto gelato" : "vetro dell'auto forse gelato");
  else if (dietro && !BAGNATO.has(s.tipo) && s.a.basse < 0.6) x.push(`il sole è dietro ${dietro}`);
  else if (!x.length) { if (per <= -8) x.push("freddo intenso"); else if (per >= 33) x.push("molto caldo"); else if (s.solEl > 5 && s.tipo === "sereno" && per >= 14 && per <= 27) x.push("si sta bene fuori"); }
  return n + (x.filter(Boolean).length ? ", " + x.filter(Boolean).slice(0, 2).join(", ") : "") + ".";
}

/* ---------- i giorni ---------- */
const cielo = (o) => 1 - (1 - o.basse) * (1 - 0.8 * o.medie) * (1 - 0.35 * o.alte), media = (a, f) => a.length ? a.reduce((s, x) => s + f(x), 0) / a.length : 0;
export function parti(M, g) {
  const x = M.giorni[g]; return [0, 6, 12, 18].map((h) => {
    const o = x.ore.filter((y) => { const k = M.F.a(y.t).h; return k >= h && k < h + 6; }), mm = o.reduce((s, y) => s + y.mm, 0), nv = o.reduce((s, y) => s + y.nv, 0), prob = Math.max(0, ...o.map((y) => y.prob)), asc = mm - nv;
    const c = media(o, cielo); return { h, ore: o, mm, nv, prob, bagnato: (mm >= 0.4 && prob >= 35) || mm >= 1.2, tuono: o.some((y) => y.tipo === "temporale"), neb: o.filter((y) => y.neb > 0.55).length, cielo: c < 0.2 ? 0 : c < 0.45 ? 1 : c < 0.75 ? 2 : 3, asc };
  });
}
const DOVE = { "0": "prima dell'alba", "01": "fino al mattino", "1": "al mattino", "2": "nel pomeriggio", "3": "in serata", "12": "fino a sera", "012": "fino al pomeriggio", "23": "dal pomeriggio", "123": "tutto il giorno", "0123": "tutto il giorno" };
const durante = (h) => h < 5 ? "prima dell'alba" : h < 8 ? "al mattino presto" : h < 11 ? "al mattino" : h < 14 ? "a metà giornata" : h < 17 ? "nel pomeriggio" : h < 19.5 ? "verso sera" : "in serata";
export function giornata(M, g) {
  const x = M.giorni[g], ora = M.F.a(M.ora).h; let p = parti(M, g); if (g === 0) p = p.map((q) => q.h + 6 <= ora ? { ...q, bagnato: false, passato: true } : q);
  const b = p.filter((q) => q.bagnato), k = b.map((q) => q.h / 6).join(""), mm = b.reduce((s, q) => s + q.mm, 0), nv = b.reduce((s, q) => s + q.nv, 0);
  const vivi = p.filter((q) => !q.passato && q.h > 0), m = p[1].passato ? p[2] : p[1], po = p[2].passato ? p[3] : p[2];
  if (b.length) {
    const tt = tratti(b.flatMap((q) => q.ore), (o) => (o.mm >= 0.1 && o.prob >= 35) || o.mm >= 0.8, 2), corto = tt.length === 1 && tt[0].ore.length <= 5 ? M.F.a((tt[0].da + tt[0].a) / 2) : null;
    const quando = corto ? durante(corto.h + corto.mi / 60) : DOVE[k] || "a tratti", forse = x.p < 50 && g > 1, tuono = b.some((q) => q.tuono);
    /* prima neve e poi pioggia, o il contrario */
    const bianche = b.map((q) => q.nv > q.mm * 0.35), n0 = bianche.indexOf(true), peso = (si) => b.reduce((a, q, i) => a + (bianche[i] === si ? q.mm : 0), 0); if (n0 >= 0 && peso(true) >= 0.7 && peso(false) >= 1) { const dove = (q) => DOVE[String(q.h / 6)]; return bianche[0] ? { testo: `Neve ${dove(b[0])}, poi pioggia`, icona: nv >= 2 ? "neve" : "pioggia" } : { testo: `Pioggia, poi neve ${dove(b[n0])}`, icona: "neve" }; }
    if (nv >= 0.7 && nv > mm * 0.35) return { testo: (forse ? "Forse neve " : "Neve ") + quando + (nv >= 1.5 ? `, circa ${Math.round(nv)} cm` : ""), icona: "neve" };
    const lim = Math.min(...b.flatMap((q) => q.ore.filter((o) => o.mm > 0.1).map((o) => o.limite))), neve = lim < 2000 && lim > M.quota + 120 && M.P && M.P.cime && M.P.cime.some((c) => c.quota > lim + 100) ? `, neve sopra i ${migliaia(Math.round(lim / 100) * 100)} m` : "";
    const cosa = tuono ? "Temporali " : mm < 1.2 ? "Qualche goccia " : mm > 25 ? "Molta pioggia " : "Pioggia ";
    return { testo: (forse ? "Forse " + cosa.toLowerCase() : cosa) + quando + neve, icona: tuono ? "temporale" : mm < 1.2 ? "pioviggine" : mm > 25 ? "forte" : "pioggia" };
  }
  if (g > 1 && x.p >= 40) return { testo: "Tempo incerto, possibile pioggia", icona: "incerto" };
  if (m.neb >= 2 && po.neb >= 3) return { testo: "Nebbia", icona: "nebbia" };
  if (m.neb >= 2) return { testo: "Nebbia al mattino, poi " + (po.cielo <= 1 ? "sole" : "nuvole"), icona: po.cielo <= 1 ? "poco" : "nebbia" };
  const c1 = m.cielo, c2 = po.cielo, serale = p[2].passato; if (serale) return { testo: ["Sera serena", "Sera quasi serena", "Sera nuvolosa", "Sera coperta"][p[3].cielo], icona: ["sereno", "poco", "nuvoloso", "coperto"][p[3].cielo] };
  if (!c1 && !c2) return { testo: "Sole", icona: "sereno" }; if (c1 <= 1 && c2 <= 1) return { testo: "Sole e qualche nuvola", icona: "poco" };
  if (c1 <= 1) return { testo: "Sole al mattino, poi nuvole", icona: "nuvoloso" }; if (c2 <= 1) return { testo: "Nuvole al mattino, poi sole", icona: "poco" };
  return c1 === 3 && c2 === 3 ? { testo: "Coperto", icona: "coperto" } : { testo: "Nuvole e schiarite", icona: "nuvoloso" };
}
/* fin dove ci si può fidare */
export function fiducia(M) {
  const g = M.giorni, i = g.findIndex((x) => x.incerto); if (g.every((x) => x.apertura == null)) return "";
  if (i < 0) return "I modelli sono d'accordo su tutti i giorni."; const da = i <= 1 ? "domani" : SETT[g[i].sett];
  const p = g.slice(i).some((x) => x.p > 25 && x.p < 65); return `Previsione solida fino a ${i === 2 ? "domani" : SETT[g[i - 1].sett]}. Da ${da} i modelli non sono d'accordo${p ? " sulla pioggia" : " sulle temperature"}.`;
}

/* ---------- che cosa fare ---------- */
export function consigli(M) {
  const { F, ora } = M, d = F.a(ora), out = [], prox = (h) => M.ore.filter((o) => o.t > ora - ORA && o.t < ora + h * ORA), s = M.statoA(ora);
  const oggi = M.giorni[0], doma = M.giorni[1];

  /* Macchina */
  const m = M.mattine[0];
  if (m) {
    const h = orologio(F, m.quando), g = m.g === 0 ? "Stamattina" : m.g === 1 ? "Domattina" : maiusc(SETT[F.a(m.quando).sett]) + " mattina", adesso = m.g === 0 && m.quando - ora < 5 * ORA, v = Math.round(m.vetro), lib = m.libera ? ` Il vetro si libera da solo ${alleMin(F, m.libera, "verso", 10)}.` : "";
    const altre = M.mattine.slice(1, 5).filter((x) => x.prob >= 0.55).map((x) => x.g === 1 ? "domani" : SETT[F.a(x.quando).sett]), poi = altre.length ? ` Da coprire ${m.prob >= 0.55 ? "anche " : ""}${elenco(altre)}.` : "";
    let r, perche, si = false;
    if (m.tipo === "neve" && m.prob >= 0.5) { r = adesso ? "Togli la neve" : "Copri il vetro, nevica"; const cm = Math.max(1, Math.round(m.neve)); perche = adesso ? `Alle ${h} ci sono circa ${cm} cm di neve sull'auto.` : cm >= 3 ? `Se l'auto resta ferma, ${g.toLowerCase()} alle ${h} ha sopra circa ${cm} cm di neve.` : `${g} alle ${h} ci sono circa ${cm} cm di neve sull'auto.`; si = true; }
    else if (m.prob >= 0.55) {
      const che = m.tipo === "duro" ? "ghiaccio duro" : m.probSpesso >= 0.5 ? "brina spessa" : "un velo di brina", ora0 = s.gelo.p >= 0.5, certo = m.prob >= 0.85;
      r = adesso ? (ora0 ? "Vetro gelato, parti prima" : "Copri il vetro adesso") : m.g === 0 ? "Copri il vetro adesso" : "Copri il vetro stasera"; si = true;
      perche = adesso && ora0 && m.quando - ora < ORA ? `Sul vetro c'è ${che}: ${ariaVetro(s.T, s.vetro ? s.vetro.vetro : s.T)}.${lib}` : `${g} alle ${h} ${certo ? "trovi" : "è probabile"} ${che}${certo ? "" : ` (${Math.round(m.prob * 10)} su 10)`}: ${ariaVetro(m.aria, m.vetro, true)}.${lib}`;
    }
    else if (m.prob >= 0.25) { r = "Coprilo, per sicurezza"; perche = `${g} può brinare: probabilità ${Math.round(m.prob * 10)} su 10.`; si = "forse"; }
    else { r = "Niente ghiaccio"; perche = m.vetro > 0.4 ? `${g} il vetro resta sopra zero (${gradi(m.vetro)}).` : `${g} il vetro va sotto zero ma l'aria è troppo asciutta per la brina.`; }
    /* fuori stagione, se non c'è niente da dire, non si occupa spazio */
    if (si || m.aria < 7) out.push({ id: "auto", nome: "Macchina", risposta: r, perche: perche + poi, si, dato: m, dettaglio: true });
  }
  /* Ombrello */
  {
    /* dopo le 20 conta domani, più quello che cade adesso o fra poco (non quello che cade mentre si dorme) */
    const dom = d.h >= 20, sveglio = (x) => { const h = F.a(x.t).h; return h >= 6 && h < 22 && x.t >= doma.t0; }, presto = (x) => x.da < ora + 2.5 * ORA;
    const o = dom ? M.ore.filter((x) => x.t > ora - ORA && x.t < doma.t0 + 22 * ORA) : oggi.ore.filter((x) => x.t > ora - ORA), vale = (x) => !dom || presto(x) || x.ore.some(sveglio), t = tratti(o, piove).filter(vale), solo = dom && t.length && !t.some((x) => x.ore.some(sveglio)), neve = t.some((x) => x.nv > 0.3), forse = tratti(o, (x) => x.prob >= 30 && x.mm > 0.05).filter(vale), quale = dom ? "Domani" : "Oggi";
    if (t.length) { const mm = t.reduce((a, x) => a + x.mm, 0); out.push({ id: "ombrello", nome: neve ? "Neve" : "Ombrello", risposta: neve ? "Scarponi e guanti" : solo ? "Solo stasera" : mm < 1 ? "Basta il cappuccio" : "Prendilo", perche: `${neve ? "Nevica" : mm < 1 ? "Qualche goccia" : "Piove"} ${periodi(F, ora, t)}${neve ? `, circa ${Math.max(1, Math.round(t.reduce((a, x) => a + x.nv, 0)))} cm` : solo ? ", domani no" : mm >= 1 ? `, ${Math.round(mm)} mm in tutto` : ""}.`, si: mm >= 1 }); }
    else if (forse.length) out.push({ id: "ombrello", nome: "Ombrello", risposta: "Tienilo in macchina", perche: `Può scappare qualche goccia ${intervallo(F, ora, forse[0])}, probabilità ${Math.max(...forse[0].ore.map((x) => x.prob))}%.`, si: "forse" });
    else out.push({ id: "ombrello", nome: "Ombrello", risposta: "Lascialo a casa", perche: `${quale} non piove.`, si: false });
  }
  /* Panni */
  {
    const p = M.panni.find(Boolean); if (p) { const q = p.g ? "Domani" : "Oggi";
      if (p.ok) out.push({ id: "panni", nome: "Panni", risposta: p.g ? "Domani stendi fuori" : "Stendi fuori", perche: `${p.da <= ora + 20 * 60e3 ? "Se stendi adesso" : `Stesi ${alle(F.a(p.da + 29 * 60e3).h)}`}, asciutti ${alle(F.a(p.a + 29 * 60e3).h, "verso")}${M.giorni[p.g].ore.some((o) => o.t > p.a && F.a(o.t).h < 22 && piove(o)) ? ", prima che piova" : ""}.`, si: false, buono: true });
      else out.push({ id: "panni", nome: "Panni", risposta: "Meglio in casa", perche: p.perche === "pioggia" ? `${q} rischiano di bagnarsi.` : `${q} fuori non si asciugano in giornata: ${media(M.giorni[p.g].ore.filter((o) => o.sole.alt > 5), (o) => o.T) < 9 ? "fa troppo freddo" : "aria troppo umida"}.`, si: false }); }
  }
  /* Fuori */
  { const f = fuori(M); if (f) out.push({ id: "fuori", nome: "Aria aperta", ...f }); }
  /* Strade: acqua e gelo insieme, oppure neve */
  {
    const p = prox(18); let bag = 0, gh = []; M.ore.filter((o) => o.t > ora - 14 * ORA && o.t < ora + 18 * ORA).forEach((o) => { bag = Math.max(0, bag * (o.sole.alt > 5 && o.vento > 4 ? 0.72 : 0.93)) + o.mm; if (o.t > ora - ORA && ((o.T < 0.4 && bag > 0.25) || (o.T < -0.8 && o.neb > 0.55))) gh.push(o); });
    const nv = p.reduce((a, o) => a + o.nv, 0);
    if (nv >= 2) out.push({ id: "strade", nome: "Strade", risposta: "Neve sulle strade", perche: `Circa ${Math.round(nv)} cm nelle prossime ore: gomme invernali o catene.`, si: true });
    else if (gh.length >= 2) out.push({ id: "strade", nome: "Strade", risposta: "Possibile ghiaccio", perche: `Attenzione ${intervallo(F, ora, { da: gh[0].t, a: gh[gh.length - 1].t + ORA })}, soprattutto su ponti e curve in ombra.`, si: true });
    else { const nb = tratti(p.slice(0, 15), (o) => o.neb > 0.7 && o.vis < 1500); if (nb.length && nb[0].ore.length >= 2) out.push({ id: "strade", nome: "Strade", risposta: "Nebbia fitta", perche: `Si vede poco ${intervallo(F, ora, nb[0])}.`, si: true }); }
  }
  /* Piante */
  {
    const mese = (d.mese + (M.luogo.lat < 0 ? 6 : 0)) % 12, min = Math.min(...prox(16).map((o) => o.T)), pioggia = M.ore.filter((o) => o.t > ora - 24 * ORA && o.t < ora + 36 * ORA).reduce((a, o) => a + o.mm, 0);
    if (((mese >= 2 && mese <= 4) || mese === 9 || mese === 10) && min < 2.5) out.push({ id: "piante", nome: "Piante", risposta: "Coprile stanotte", perche: `Si scende a ${gradi(min)}: i fiori sul balcone soffrono.`, si: true });
    else if (mese >= 4 && mese <= 8 && pioggia < 2 && Math.max(oggi.max, doma ? doma.max : 0) >= 25) { const pr = M.ore.find((o) => o.t > ora && piove(o)), gp = pr ? traGiorni(F, ora, pr.t) : 99, vera = M.giorni.find((g) => g.g > 0 && g.mm >= 3 && g.p >= 50); out.push({ id: "piante", nome: "Piante", risposta: d.h < 16 ? "Annaffia stasera" : "Annaffia", perche: !pr ? "Non è prevista pioggia nei prossimi giorni." : vera && gp >= vera.g ? `Non piove fino a ${vera.g === 1 ? "domani" : SETT[vera.sett]}.` : `La poca pioggia di ${momento(F, ora, pr.t)} non basta.`, si: true }); }
  }
  /* Sole forte */
  { const o = (d.h < 17 ? oggi : doma).ore.filter((x) => x.uv >= 3 && x.t > ora - ORA); if (o.length) { const mx = Math.max(...o.map((x) => x.uv)); out.push({ id: "crema", nome: "Sole", risposta: mx >= 6 ? "Crema e cappello" : "Crema, se stai fuori", perche: `${d.h < 17 ? "Raggi" : "Domani raggi"} forti ${d.h < 17 && o[0].t <= ora ? "" : alle(F.a(o[0].t).h, "da") + " "}${alle(F.a(o[o.length - 1].t + ORA).h, d.h < 17 && o[0].t <= ora ? "fino" : "a")} (indice ${Math.round(mx)}).`, si: mx >= 6 ? true : "forse" }); } }
  /* Finestre, quando fa caldo */
  if (oggi.max >= 29) { const p = prox(24), fr = p.filter((o) => o.T < 23); if (fr.length > 2) out.push({ id: "finestre", nome: "Finestre", risposta: "Apri la sera, chiudi al mattino", perche: `Fuori si sta sotto i 23 gradi ${intervallo(F, ora, { da: fr[0].t, a: fr[fr.length - 1].t + ORA })}.`, si: "forse" }); }
  /* Aria che si respira */
  const a = M.aria; if (a && a.eaqi >= 60) out.push({ id: "aria", nome: "Aria", risposta: a.eaqi >= 80 ? "Molto inquinata" : "Inquinata", perche: `${a.pm25 >= 25 ? `Polveri sottili a ${Math.round(a.pm25)} µg/m³` : "Smog alto"}: meglio non correre all'aperto.`, si: "forse" });
  const peso = (x) => (x.id === "auto" && x.si ? -1 : 0) + (x.si === true ? 0 : x.si === "forse" ? 1 : 2); return out.map((x, i) => [x, i]).sort((p, q) => peso(p[0]) - peso(q[0]) || p[1] - q[1]).map((x) => x[0]);
}
/* le ore migliori per stare fuori */
function fuori(M) {
  const { F, ora } = M, d = F.a(ora), g = d.h >= 17 ? 1 : 0, x = M.giorni[g]; if (!x) return null;
  const voto = (o) => { const h = F.a(o.t).h; if (o.t < ora - ORA || h < 7 || h > 21 || o.sole.alt < -3) return -1; const t = o.per, a = t < 4 ? 0.25 + (t + 12) / 16 * 0.45 : t < 16 ? 0.7 + (t - 4) / 12 * 0.3 : t < 26 ? 1 : t < 31 ? 1 - (t - 26) / 5 * 0.5 : 0.3 - (t - 31) * 0.05; const sole = o.sole.alt > M.orizz(o.sole.az) ? 1 - cielo(o) : 0; return clamp(a + (t < 22 ? sole * 0.25 : 0)) * (o.mm > 0.1 ? 0.25 : 1) * (1 - clamp((o.prob - 30) / 70) * 0.7) * (1 - clamp((o.raf - 25) / 50) * 0.6) * (o.neb > 0.55 ? 0.75 : 1); };
  const v = x.ore.map(voto), mx = Math.max(...v); if (mx < 0) return null; const c = v.indexOf(mx); let a = c, b = c; while (a > 0 && v[a - 1] >= mx * 0.88 && v[a - 1] > 0 && b - a < 6) a--; while (b < v.length - 1 && v[b + 1] >= mx * 0.88 && b - a < 6) b++;
  const o = x.ore.slice(a, b + 1), T = Math.round(media(o, (y) => y.T)), per = media(o, (y) => y.per), cl = media(o, cielo), quale = g ? "Domani " : "", ore = `${alle(F.a(x.ore[a].t).h, "da")} ${alle(F.a(x.ore[b].t + ORA).h)}`;
  const com = o.some((y) => y.mm > 0.1) ? "con un po' di pioggia" : o.filter((y) => y.neb > 0.55).length > o.length / 2 ? "con la nebbia" : cl < 0.35 ? "con il sole" : cl < 0.7 ? "tra le nuvole" : "con il cielo coperto";
  if (mx < 0.33) {
    const q = g ? "Domani" : "Oggi", acqua = o.some((y) => y.mm > 0.1), raf = Math.max(...o.map((y) => y.raf));
    if (!acqua && per > 29) return { risposta: "Meglio restare al fresco", perche: `${q} fa troppo caldo. Il momento migliore è ${ore}, con ${numero(T)} gradi.`, si: false };
    return { risposta: "Meglio restare in casa", perche: `${q} ${acqua ? (o.some((y) => y.nv > 0.05) ? "nevica quasi sempre" : "piove quasi sempre") : per < -4 ? `si gela: si sentono ${numero(Math.round(per))} gradi` : raf > 45 ? `c'è troppo vento, raffiche a ${Math.round(raf)} km/h` : o.filter((y) => y.neb > 0.55).length > o.length / 2 ? "c'è nebbia fitta" : "il tempo è brutto"}.`, si: false };
  }
  const cifre = (h, p) => h === 1 ? (p ? "dall'1" : "all'1") : `${p ? "dalle" : "alle"} ${h}`; return { risposta: maiusc(`${quale}${cifre(F.a(x.ore[a].t).h, 1)} ${cifre(F.a(x.ore[b].t + ORA).h || 24)}`), perche: `Le ore migliori: ${inGradi(T)}${Math.abs(per - T) >= 3 ? ` (se ne ${Math.abs(Math.round(per)) === 1 ? "sente" : "sentono"} ${numero(Math.round(per))})` : ""}, ${com}.`, si: false, buono: mx > 0.7, da: x.ore[a].t, a: x.ore[b].t + ORA };
}

/* ---------- in quota ---------- */
export function quota(M) {
  const { F, ora } = M, s = M.statoA(ora), r = {}, z = s.zero; r.zero = z; r.neve = s.quotaNeve;
  const v = M.vicine.filter((x) => x.km < 32 && x.quota > 0).sort((a, b) => a.quota - b.quota), qui = M.mis && M.mis.fonte === "ARPAV" ? M.mis.T : s.T;
  const su = v.filter((x) => x.quota > M.quota + 350 && x.quota < 2200), caldo = su.reduce((m, x) => !m || x.T > m.T ? x : m, null); if (caldo && caldo.T > qui + 1.5) r.inversione = { qui, su: caldo };
  r.stazioni = v; return r;
}
/* solo quello che il disegno non dice già: aria fredda in basso, sole sopra la nebbia, neve nuova in arrivo */
export function frasiQuota(M) {
  const { F, ora } = M, q = quota(M), f = [], s = M.statoA(ora), a = s.a;
  if (q.inversione) f.push(`Aria fredda ferma in basso: a ${migliaia(q.inversione.su.quota)} m (${q.inversione.su.nome}) ci sono ${gradi(q.inversione.su.T)}, qui ${gradi(q.inversione.qui)}.`);
  else { const su = a.nodi.slice(1).filter((n) => n[0] > M.quota + 250 && n[0] < 2300).reduce((m, n) => !m || n[1] > m[1] ? n : m, null); if (su && su[1] > s.T + 2.5) f.push(`Aria fredda ferma in basso: verso i ${migliaia(Math.round(su[0] / 100) * 100)} m ci sono ${gradi(su[1])}, qui ${gradi(s.T)}.`); }
  const bassa = (o) => (o.neb > 0.55 || o.basse > 0.8) && o.medie < 0.35 && o.alte < 0.7 && o.mm < 0.1, sole = M.ore.filter((o) => o.t > ora - ORA && o.t < ora + 20 * ORA && o.sole.alt > 8), sopra = sole.filter(bassa);
  if (sopra.length >= 3 && sopra.length > sole.length * 0.5) f.push(`${traGiorni(F, ora, sopra[0].t) ? "Domani" : "Oggi"} qui resta grigio, ma in alto è probabile il sole: le nuvole stanno solo in basso.`);
  if (q.zero != null && q.zero <= M.quota + 50) f.push("Si è sotto zero a tutte le quote.");
  if (M.puntiNeve && M.puntiNeve.length && q.neve == null) f.push("Niente neve al suolo sui monti qui intorno.");
  const n = M.giorni.slice(0, 5).map((g) => g.ore.filter((o) => o.mm > 0.2 && o.limite < 3200)).flat(); if (n.length) { const l = Math.min(...n.map((o) => o.limite)), o = n.find((x) => x.limite === l); if (l > M.quota + 100) f.push(`Nuova neve sopra i ${migliaia(Math.round(l / 100) * 100)} m ${momento(F, ora, o.t)}.`); }
  return f;
}
const EAQI = [[20, "buona"], [40, "discreta"], [60, "mediocre"], [80, "scadente"], [100, "molto scadente"], [1e9, "pessima"]];
export const ariaParole = (x) => x == null ? "" : EAQI.find((e) => x <= e[0])[1];
export const uvParole = (x) => x < 3 ? "bassi" : x < 6 ? "moderati" : x < 8 ? "alti" : x < 11 ? "molto alti" : "estremi";
export const POLLINE = ["assenti", "pochi", "abbastanza", "tanti"];
export const ventoParole = (v) => v < 4 ? "calma" : v < 12 ? "brezza leggera" : v < 24 ? "brezza" : v < 39 ? "vento moderato" : v < 60 ? "vento forte" : "burrasca";
