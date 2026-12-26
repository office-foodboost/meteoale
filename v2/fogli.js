/* MeteoAle 2 · Fogli che salgono dal basso: località, impostazioni, notte del vetro, meteo in vetta, fonti */
import { S, $, el, leggi, scrivi, chiave } from "./stato.js";
import * as T from "./parole.js";
import * as G from "./grafici.js";
import { json } from "./dati.js";
import { daDove, clamp } from "./fisica.js";
import { svg } from "./icone.js";
import { tipoDi } from "./dati.js";
const ORA = 3600e3, dl = el.foglio, corpo = $(".corpo", dl), sic = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
let alChiudere = null;
export function apriFoglio(titolo, html, fatto, chiudi) {
  $("h2", dl).textContent = titolo; corpo.innerHTML = T.lega(html); corpo.scrollTop = 0; alChiudere = chiudi || null; if (!dl.open) dl.showModal(); document.documentElement.style.overflow = "hidden"; fatto?.(corpo);
}
export const chiudiFoglio = () => dl.open && dl.close();
dl.addEventListener("close", () => { if (dl.open) return; document.documentElement.style.overflow = ""; corpo.innerHTML = ""; const f = alChiudere; alChiudere = null; f?.(); });
$(".chiudi", dl).addEventListener("click", chiudiFoglio); dl.addEventListener("click", (e) => { if (e.target === dl) chiudiFoglio(); });
/* si chiude anche tirandolo giù dalla testata */
{ const t = $(".testa", dl); let y0 = null; t.style.touchAction = "none"; t.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; y0 = e.clientY; t.setPointerCapture(e.pointerId); }); t.addEventListener("pointermove", (e) => { if (y0 != null) dl.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; }); const f = (e) => { if (y0 == null) return; const d = e.clientY - y0; y0 = null; dl.style.transform = ""; if (d > 90) chiudiFoglio(); }; t.addEventListener("pointerup", f); t.addEventListener("pointercancel", f); }

/* ================= località ================= */
async function cerca(q) {
  const j = await json(`https://geocoding-api.open-meteo.com/v1/search?count=8&language=it&name=${encodeURIComponent(q)}`, 9000);
  const corto = (x) => (x || "").replace(/^(comune|provincia|città metropolitana|libero consorzio comunale)( autonoma)? (di |del |della |dei |delle |dell'|d')/i, "");      // "Provincia di Belluno" → "Belluno"
  return (j.results || []).filter((r) => !/^(AIR|RST|HTL)/.test(r.feature_code || "")).map((r) => ({ nome: r.name, lat: +r.latitude.toFixed(4), lon: +r.longitude.toFixed(4), dove: [corto(r.admin3), corto(r.admin2), r.admin1, r.country_code === "IT" ? "" : r.country].filter((x, i, a) => x && x !== r.name && a.indexOf(x) === i).join(", "), quota: r.elevation }));
}
const CAMPI = `<input class="campo" id="cerca" type="search" placeholder="Cerca un paese o una città" autocomplete="off" autocapitalize="words" spellcheck="false" aria-label="Cerca una località"><div id="esiti" role="status"></div><button type="button" class="voce" id="qui"><span><span class="n">Dove sono adesso</span><small>Usa la posizione del telefono</small></span></button>`;
function ricerca(c, scelto) {
  const i = $("#cerca", c), e = $("#esiti", c); let k = 0, n = 0, R = [];
  i.addEventListener("input", () => { clearTimeout(k); const q = i.value.trim(), m = ++n; if (q.length < 2) { e.innerHTML = ""; return; } k = setTimeout(async () => { try { R = await cerca(q); if (m !== n) return; e.innerHTML = R.length ? R.map((r, j) => `<button type="button" class="voce" data-j="${j}"><span><span class="n">${sic(r.nome)}</span><small>${sic(r.dove)}${r.quota != null ? `, ${Math.round(r.quota)} m` : ""}</small></span></button>`).join("") : `<p class="nota" style="padding:.9rem 0">Nessun posto con questo nome. Prova con il comune più vicino.</p>`; } catch { if (m === n) e.innerHTML = `<p class="nota" style="padding:.9rem 0">La ricerca non risponde. Controlla la connessione.</p>`; } }, 260); });
  e.addEventListener("click", (x) => { const b = x.target.closest("[data-j]"); if (b) { const r = R[+b.dataset.j]; scelto({ nome: r.nome, lat: r.lat, lon: r.lon }); } });
  $("#qui", c).addEventListener("click", () => { const s = $("#qui small", c); if (!navigator.geolocation) { s.textContent = "Questo telefono non dà la posizione: cerca il paese qui sopra."; return; } s.textContent = "Cerco dove sei…";
    navigator.geolocation.getCurrentPosition(async (p) => { const lat = +p.coords.latitude.toFixed(3), lon = +p.coords.longitude.toFixed(3); let nome = "Qui"; try { const j = await json(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=it`, 7000); nome = j.locality || j.city || nome; } catch { } scelto({ nome, lat, lon }); }, (x) => { s.textContent = x.code === 1 ? "Permesso negato. Puoi cercare il paese qui sopra." : "Posizione non trovata. Puoi cercare il paese qui sopra."; }, { timeout: 12000, maximumAge: 6e5 }); });
}
function aggiungi(l) { const k = chiave(l); let i = S.luoghi.findIndex((x) => chiave(x) === k); if (i < 0) { S.luoghi.push(l); i = S.luoghi.length - 1; scrivi("meteo.luoghi", S.luoghi); } scrivi("meteo.benvenuto", "1"); return i; }

export function luoghi() {
  const riga = (l, i) => `<div class="voce" style="padding:0"><button type="button" data-i="${i}" style="flex:1;min-height:3.4rem;display:flex;align-items:center;gap:.8rem">${S.finestra(i === S.i)}<span class="n">${sic(l.nome)}</span></button><span class="v" data-t="${i}"></span><button type="button" data-via="${i}" aria-label="Togli ${sic(l.nome)}" style="width:2.75rem;height:2.75rem;display:grid;place-items:center;opacity:.6"><svg viewBox="0 0 24 24" width="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
  let tolta = null;
  const lista = (c) => { $("#lista", c).innerHTML = S.luoghi.map(riga).join("") + (tolta ? `<p class="voce"><span>Tolta ${sic(tolta.l.nome)}</span><button type="button" data-rimetti style="color:var(--oro);font-weight:600;min-height:2.75rem">Rimettila</button></p>` : ""); gradiOra(c); };
  const gradiOra = async (c) => { if (!S.luoghi.length) return; try { const L = S.luoghi, j = await json(`https://api.open-meteo.com/v1/forecast?latitude=${L.map((l) => l.lat.toFixed(3)).join(",")}&longitude=${L.map((l) => l.lon.toFixed(3)).join(",")}&current=temperature_2m&timezone=auto`, 8000); (Array.isArray(j) ? j : [j]).forEach((x, i) => { const e = $(`[data-t="${i}"]`, c); if (e) e.textContent = T.gradi(i === S.i && S.M && S.t == null ? S.s.T : x.current.temperature_2m); }); } catch { } };
  apriFoglio("Le tue località", `<div id="lista"></div><h3>Aggiungi</h3>${CAMPI}`, (c) => {
    lista(c); ricerca(c, (l) => { const i = aggiungi(l); chiudiFoglio(); S.apri(i); });
    $("#lista", c).addEventListener("click", (e) => { const v = e.target.closest("[data-via]"), b = e.target.closest("[data-i]");
      if (e.target.closest("[data-rimetti]")) { S.luoghi.splice(tolta.i, 0, tolta.l); if (tolta.i <= S.i) S.i++; tolta = null; salva(c); }
      else if (v) { if (S.luoghi.length < 2) { $("#cerca", c).focus(); return; } const i = +v.dataset.via, era = i === S.i; tolta = { i, l: S.luoghi.splice(i, 1)[0] }; if (i < S.i) S.i--; salva(c); if (era) S.apri(Math.min(i, S.luoghi.length - 1)); }
      else if (b) { const i = +b.dataset.i; chiudiFoglio(); if (i !== S.i) S.apri(i); } });
  });
  const salva = (c) => { scrivi("meteo.luoghi", S.luoghi); scrivi("meteo.attivo", S.i); lista(c); };
}
export function benvenuto() {
  apriFoglio("Da dove guardi il cielo?", `<p class="nota" style="margin-bottom:.9rem">Scegli il tuo paese: vedrai i monti che hai davvero intorno, con il tempo che fa.</p>${CAMPI}<h3>Come ti chiami?</h3><input class="campo" id="nome" type="text" placeholder="Facoltativo" autocomplete="given-name" maxlength="24">`, (c) => { $("#nome", c).addEventListener("input", (e) => scrivi("meteo.nome", e.target.value.trim())); ricerca(c, (l) => { const i = aggiungi(l); chiudiFoglio(); S.apri(i); }); });
}

/* ================= impostazioni ================= */
const oraT = (h) => Math.floor(h) + ":" + String(Math.round((h % 1) * 60)).padStart(2, "0");
const passo = (id) => `<span class="passo" id="${id}"><button type="button" aria-label="Prima">−</button><output></output><button type="button" aria-label="Dopo">+</button></span>`;
function passoPartenza(c, fatto) { const p = $("#partenza", c), o = $("output", p), m = () => { o.textContent = oraT(S.imp.partenza); }; m(); p.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; S.imp.partenza = clamp(S.imp.partenza + (b === p.firstChild ? -.5 : .5), 4, 12); m(); salvaImp(); fatto?.(); }); }
const salvaImp = () => scrivi("meteo.v2.imp", S.imp);
export function impostazioni() {
  const leva = (id, si, n, d) => `<div class="voce"><label for="${id}" style="flex:1"><span class="n">${n}</span>${d ? `<small>${d}</small>` : ""}</label><button type="button" class="leva" id="${id}" role="switch" aria-checked="${!!si}" aria-label="${n}"></button></div>`;
  let kP = 0;
  apriFoglio("Impostazioni", `<div class="voce" style="display:block;padding-bottom:1rem"><label class="n" for="nome" style="display:block;margin-bottom:.5rem">Il tuo nome</label><input class="campo" id="nome" type="text" autocomplete="given-name" maxlength="24" placeholder="Facoltativo"></div>
    <div class="voce a-capo"><span><span class="n">Quando prendi la macchina</span><small>Serve a dirti se troverai il vetro gelato</small></span>${passo("partenza")}</div>
    ${leva("grande", S.imp.grande, "Testo grande")}
    <div class="voce a-capo"><span class="n">Aspetto</span><span class="scelte" id="tema">${[["auto", "Come il cielo"], ["chiaro", "Chiaro"], ["scuro", "Scuro"]].map(([k, n]) => `<button type="button" data-k="${k}" aria-pressed="${(S.imp.tema || "auto") === k}">${n}</button>`).join("")}</span></div>
    ${leva("fermo", !S.imp.fermo, "Scena animata", "Spegnila per consumare meno batteria")}
    <button type="button" class="voce" id="fonti"><span class="n">Da dove vengono i dati</span></button>
    <a class="voce" href="../" style="text-decoration:none;color:inherit"><span><span class="n">Apri la versione precedente</span><small>La prima MeteoAle, ancora al suo posto</small></span></a>`, (c) => {
    const n = $("#nome", c); n.value = leggi("meteo.nome", "", true) || ""; n.addEventListener("input", () => { scrivi("meteo.nome", n.value.trim()); S.fraseOra0 = null; S.detto(); });
    passoPartenza(c, () => { clearTimeout(kP); kP = setTimeout(() => S.rifai(), 250); });
    $("#grande", c).addEventListener("click", (e) => { const v = S.imp.grande = !S.imp.grande; e.currentTarget.setAttribute("aria-checked", v); salvaImp(); S.tema(); S.misura(); S.ridisegna(); });
    $("#fermo", c).addEventListener("click", (e) => { const v = S.imp.fermo = !S.imp.fermo; e.currentTarget.setAttribute("aria-checked", !v); salvaImp(); });
    $("#tema", c).addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; S.imp.tema = b.dataset.k; salvaImp(); c.querySelectorAll("#tema button").forEach((x) => x.setAttribute("aria-pressed", x === b)); S.tema(); S.ridisegna(); });
    $("#fonti", c).addEventListener("click", informazioni);
  });
}
export function informazioni() {
  const r = (a, b) => `<div class="voce" style="display:block"><span class="n">${a}</span><small>${b}</small></div>`;
  apriFoglio("Da dove vengono i dati", r("Previsioni", `<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>, che riunisce i modelli dei servizi meteo nazionali, e 51 scenari del centro europeo ECMWF per capire quanto fidarsi (CC BY 4.0).`) + r("Pioggia dei prossimi minuti", `<a href="https://data.hub.geosphere.at/" target="_blank" rel="noopener">GeoSphere Austria</a> dove arriva (CC BY 4.0), altrimenti Open-Meteo.`) + r("Radar", `<a href="https://www.rainviewer.com/" target="_blank" rel="noopener">RainViewer</a>, dai radar meteorologici europei. La mappa dei prossimi 4 giorni non è un radar: è la previsione di Open-Meteo, un punto ogni 35 km circa.`) + r("Temperatura misurata", `Stazioni <a href="https://www.arpa.veneto.it/" target="_blank" rel="noopener">ARPAV</a>, solo in Veneto e dintorni.`) + r("Allerte", `Bollettini del <a href="https://github.com/pcm-dpc/DPC-Bollettini-Criticita-Idrogeologica-Idraulica" target="_blank" rel="noopener">Dipartimento della Protezione Civile</a>. Per decidere guarda sempre gli avvisi ufficiali della tua Regione.`) + r("Aria e pollini", `Copernicus Atmosphere Monitoring Service, tramite Open-Meteo.`) + r("I monti", `Quote del terreno Copernicus EU-DEM e SRTM (Terrain Tiles su AWS), nomi da <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> con OpenFreeMap. Le case, gli alberi e i colori sono disegnati.`) + r("Vetro dell'auto, panni e neve", `Sono stime calcolate qui sul telefono a partire dalle previsioni: aiutano a decidere, non sono una misura.`) + `<p class="nota" style="margin-top:1rem">La posizione serve solo a chiedere le previsioni. Nome e località restano su questo telefono.</p>`);
}

/* ================= la notte del vetro ================= */
export function vetro() {
  const M = S.M; if (!M || !M.mattine.length) return; let m = M.mattine[0], ms = m.quando;
  const testo = () => { const v = S.consigli.find((x) => x.id === "auto"); return m === S.M.mattine[0] && v ? `<b style="display:block;font:500 1.3rem/1.25 var(--titoli)">${v.risposta}</b><p class="nota" style="margin-top:.25rem">${v.perche}</p>` : `<b style="display:block;font:500 1.3rem/1.25 var(--titoli)">${m.prob >= .55 ? "Da coprire" : m.prob >= .25 ? "Può brinare" : "Niente ghiaccio"}</b><p class="nota" style="margin-top:.25rem">${T.maiusc(T.giornoDi(S.M.F, S.adesso(), m.quando))} alle ${T.orologio(S.M.F, m.quando)}: vetro a ${T.gradi(m.vetro)}, aria a ${T.gradi(m.aria)}, probabilità di ghiaccio ${Math.round(m.prob * 10)} su 10.</p>`; };
  apriFoglio("La notte del vetro", `<div class="v-notte"><div><canvas class="largo" id="v-auto" role="img" aria-label="Il parabrezza all'ora scelta"></canvas><p id="v-ora"></p></div><div><canvas class="grafico" id="v-graf" style="touch-action:pan-y;cursor:ew-resize" role="img" aria-label="Temperatura dell'aria e del vetro durante la notte"></canvas><p class="nota" style="margin-bottom:1.1rem">Fai scorrere il dito sul grafico per vedere il vetro ora per ora.</p></div></div><div id="v-testo"></div><div class="mattine" id="v-matt"></div><div class="voce a-capo" style="margin-top:1.1rem;border-top:1px solid var(--linea)"><span class="n">Quando prendi la macchina</span>${passo("partenza")}</div><p class="nota" style="margin-top:.6rem">Di notte, col cielo sereno, il vetro si raffredda più dell'aria: per questo può gelare anche con due o tre gradi sopra lo zero.</p>`, (c) => {
    const g = $("#v-graf", c); let R = null;
    const disegna = () => { R = G.notteVetro(g, S.M, m, ms, S.C); const p = R.punto, F = S.M.F; $("#v-ora", c).innerHTML = `Ore ${T.orologio(F, p.t)}, ${p.neve > .4 ? `${Math.max(1, Math.round(p.neve))} cm di neve` : p.pg >= .85 ? (p.pb > .75 ? "ghiaccio spesso" : "velo di ghiaccio") : p.pg >= .5 ? "ghiaccio probabile" : p.pg >= .25 ? "ghiaccio possibile" : p.acqua > 8 ? "vetro bagnato" : "vetro pulito"}<small>Vetro ${T.gradi(p.vetro)}, aria ${T.gradi(p.T)}</small>`; G.auto($("#v-auto", c), S.M, p.t, S.pan ? S.pan.az : null, { brina: p.pg >= .5 ? Math.max(S.biancore(p), .35 + .6 * p.pb) : p.pg > .2 ? S.biancore(p) : 0, neveAuto: clamp(p.neve / 3.5), panni: false }); };
    const mattine = () => { $("#v-testo", c).innerHTML = T.lega(testo()); $("#v-matt", c).innerHTML = S.M.mattine.slice(0, 5).map((x, i) => `<button type="button" data-m="${i}" style="text-align:center;padding:.6rem 0;${x === m ? "box-shadow:inset 0 -3px 0 var(--oro-f)" : ""}">${S.finestra(x.prob >= .55 ? true : x.prob >= .25 ? "forse" : false)}${x.g === 0 ? "oggi" : x.g === 1 ? "domani" : T.SETT[S.M.F.a(x.quando).sett].slice(0, 3)}<small>${Math.round(x.prob * 10)} su 10</small></button>`).join(""); };
    mattine(); new ResizeObserver(() => { if (g.isConnected) disegna(); }).observe(g); let su = false; const muovi = (e) => { ms = R.tempo(e.clientX - g.getBoundingClientRect().left); disegna(); };
    g.addEventListener("pointerdown", (e) => { su = true; g.setPointerCapture(e.pointerId); muovi(e); }); g.addEventListener("pointermove", (e) => { if (su) muovi(e); }); for (const k of ["pointerup", "pointercancel"]) g.addEventListener(k, () => { su = false; });
    $("#v-matt", c).addEventListener("click", (e) => { const b = e.target.closest("[data-m]"); if (!b) return; m = S.M.mattine[+b.dataset.m]; ms = m.quando; mattine(); disegna(); });
    passoPartenza(c, () => { const q = m.g; S.rifai(); m = S.M.mattine.find((x) => x.g === q) || S.M.mattine[0]; ms = m.quando; mattine(); disegna(); });
  });
}

/* ================= meteo in vetta ================= */
export function vetta(k) {
  const M = S.M, F = M && M.F; if (!M) return; const righe = [], ora = S.adesso(); let ult = null;
  for (let g = 0; g < 5; g++) for (const h of [8, 13, 17]) { const t = F.quando(ora, g, h); if (t < ora - ORA || t > M.fine - ORA) continue; const s = M.statoA(t), v = S.inVetta(M, k, s), gg = T.giornoDi(F, ora, t), a = s.a; const tipo = tipoDi({ ...a, T: v.T, nv: a.mm > .1 && k.quota > a.limite ? a.mm : 0, neb: v.cielo === "nelle nuvole" ? .8 : 0 });
    righe.push(`<tr>${gg !== ult ? `<th scope="row">${T.maiusc(gg)}</th>` : "<td></td>"}<td>${h}</td><td>${svg(v.cielo === "sopra le nuvole" ? "sereno" : tipo)}</td><td class="v">${T.gradi(v.T)}</td><td>${Math.round(v.vento)}</td></tr>`); ult = gg; }
  const s = S.s, v = S.inVetta(M, k, s), qn = s.quotaNeve, km = k.d / 1000;
  apriFoglio(k.nome[0].toUpperCase() + k.nome.slice(1), `<p class="nota">${T.migliaia(k.quota)} metri, a ${km < 10 ? T.numero(km, 1) : Math.round(km)} km in linea d'aria verso ${daDove(k.az)}.</p><p style="margin:.8rem 0 .3rem;font:500 1.25rem/1.35 var(--titoli)">${T.gradi(v.T)}, ${v.cielo}, ${v.vento < 8 ? "poco vento" : `vento a ${Math.round(v.vento)} km/h`}.</p><p class="nota">${qn == null ? "" : k.quota > qn + 100 ? `In cima c'è neve al suolo: comincia intorno ai ${T.migliaia(Math.round(qn / 50) * 50)} m.` : "In cima non c'è neve al suolo."}</p><table class="vetta"><thead><tr><th></th><th>Ore</th><th></th><th>In cima</th><th>Vento in km/h</th></tr></thead><tbody>${righe.join("")}</tbody></table><p class="nota" style="margin-top:1rem">Valori calcolati per la quota della cima. Per andare in montagna guarda sempre il bollettino ufficiale, e quello valanghe se c'è neve.</p>`);
}
