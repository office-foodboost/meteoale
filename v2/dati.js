/* MeteoAle 2 · Dati
   Scarica le previsioni (tutte fonti gratuite, senza chiavi), le corregge con le misure vere e le trasforma in un modello
   unico che risponde a una domanda sola: "com'è a quest'ora?". */
import { parabrezza, rischioVetro, biancore, asciuga, ACQUA_PANNI, tAQuota, evolviNeve, neveDaPunti, clamp, liscio } from "./fisica.js";
import { sole } from "./astri.js";

const ORARI = "temperature_2m,relative_humidity_2m,dew_point_2m,apparent_temperature,precipitation_probability,precipitation,snowfall,snow_depth,weather_code,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,freezing_level_height,shortwave_radiation,uv_index,surface_pressure,pressure_msl,temperature_925hPa,temperature_850hPa,temperature_700hPa,geopotential_height_925hPa,geopotential_height_850hPa,geopotential_height_700hPa,wind_speed_850hPa,wind_speed_700hPa,wind_direction_700hPa";
const ORA = 3600e3;
const num = (x) => typeof x === "number" && isFinite(x), innocuo = (s) => String(s ?? "").replace(/[<>&"]/g, " ").trim();      // i nomi che arrivano da fuori finiscono nella pagina

export async function json(u, ms = 12000, ancora = 1) {
  const c = new AbortController(), k = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(u, { signal: c.signal }); if (r.ok) return await r.json(); if (r.status < 500 || !ancora) throw new Error(r.status + " " + u.split("?")[0]); } finally { clearTimeout(k); }
  await new Promise((f) => setTimeout(f, 1200)); return json(u, ms, 0);          // il servizio ha avuto un singhiozzo: si riprova una volta
}

/* ---------- ora locale della località ---------- */
const FUSI = {};
export function fuso(tz) {
  if (FUSI[tz]) return FUSI[tz];
  let d; const o = { hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" };
  try { d = new Intl.DateTimeFormat("en-GB", { ...o, timeZone: tz }); } catch { d = new Intl.DateTimeFormat("en-GB", o); }
  const sc = new Map(), scarto = (ms) => {
    const k = Math.floor(ms / ORA); let v = sc.get(k);
    if (v == null) { const p = {}; for (const x of d.formatToParts(new Date(k * ORA))) p[x.type] = +x.value; v = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute) - k * ORA; sc.set(k, v); }
    return v;
  };
  const F = {
    scarto,
    a(ms) { const l = new Date(ms + scarto(ms)), h = l.getUTCHours(), mi = l.getUTCMinutes(); return { anno: l.getUTCFullYear(), mese: l.getUTCMonth(), g: l.getUTCDate(), h, mi, hd: h + mi / 60, sett: l.getUTCDay(), data: l.toISOString().slice(0, 10) }; },
    /* istante che corrisponde a una certa ora locale, a "giorni" di distanza dal giorno di ms */
    quando(ms, giorni, h) { const l = new Date(ms + scarto(ms)), u = Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate() + giorni, 0, Math.round(h * 60)); let r = u - scarto(ms); r = u - scarto(r); return r; }
  };
  return FUSI[tz] = F;
}

/* ---------- memoria sul telefono: si parte subito con gli ultimi dati, anche senza rete ---------- */
const CHIAVE = (l) => "meteo.v2.d." + l.lat.toFixed(2) + "," + l.lon.toFixed(2);
export function daMemoria(l) { try { const x = JSON.parse(localStorage.getItem(CHIAVE(l))); return x && x.f && x.f.hourly ? x : null; } catch { return null; } }
/* i dati in memoria servono ancora? Devono coprire adesso e almeno il prossimo giorno */
export const copre = (G, ora) => { const t = G.f.hourly.time; return t.length > 48 && t[0] * 1000 <= ora && t[t.length - 1] * 1000 > ora + 26 * 3600e3; };
/* i pezzi arrivano da strade diverse e in ordine sparso: si aggiungono sempre all'ultima versione, mai a una copia vecchia */
const VIVI = new Map(), attuale = (l) => VIVI.get(CHIAVE(l)) || daMemoria(l) || {};
function aggiungi(l, k, v) { const G = attuale(l), N = { ...G, [k]: v, tt: { ...(G.tt || {}), [k]: Date.now() } }; if (k === "f") N.t = Date.now(); VIVI.set(CHIAVE(l), N); inMemoria(l, N); return N; }
function inMemoria(l, G) {
  const s = JSON.stringify(G);
  try { localStorage.setItem(CHIAVE(l), s); }
  catch { try { for (const k of Object.keys(localStorage)) if (k.startsWith("meteo.v2.d.")) localStorage.removeItem(k); localStorage.setItem(CHIAVE(l), s); } catch { } }
}

/* ---------- scaricamento ---------- */
const FRESCO = 10 * 60e3;
const dove = (l) => `latitude=${l.lat.toFixed(3)}&longitude=${l.lon.toFixed(3)}`;

/* scarica tutto quello che manca o è vecchio. "nuovo(G)" viene chiamata ogni volta che arriva un pezzo: prima la previsione, poi il resto */
export async function scarica(l, nuovo, { forza = false, P = null } = {}) {
  let G = attuale(l); const ora = Date.now(), vecchio = (k, ms) => forza || !(ora - ((G.tt || {})[k] || 0) < ms);
  const metti = (k, v) => { G = aggiungi(l, k, v); if (G.f) nuovo(G, k); };
  const L = [];
  const pf = vecchio("f", FRESCO) ? json(`https://api.open-meteo.com/v1/forecast?${dove(l)}&timezone=auto&timeformat=unixtime&past_days=1&forecast_days=11&hourly=${ORARI}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,snowfall_sum,uv_index_max&minutely_15=precipitation,snowfall&forecast_minutely_15=18&past_minutely_15=2&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m`, 15000).then((f) => { if (!f.hourly || !f.hourly.time) throw new Error("previsione vuota"); metti("f", f); }) : Promise.resolve();
  L.push(pf);
  if (vecchio("s", 3 * ORA)) L.push(json(`https://ensemble-api.open-meteo.com/v1/ensemble?${dove(l)}&timezone=auto&timeformat=unixtime&forecast_days=11&models=ecmwf_ifs025_ensemble&daily=temperature_2m_max,temperature_2m_min,precipitation_sum`, 20000).then((e) => metti("s", stringi(e))));
  if (vecchio("a", ORA)) L.push(json(`https://air-quality-api.open-meteo.com/v1/air-quality?${dove(l)}&timezone=auto&timeformat=unixtime&forecast_days=3&hourly=european_aqi,pm10,pm2_5,nitrogen_dioxide,ozone,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen`).then((a) => metti("a", a.hourly)));
  if (l.lat > 45.5 && l.lat < 49.4 && l.lon > 8.1 && l.lon < 17.7 && vecchio("n", 5 * 60e3)) L.push(json(`https://dataset.api.hub.geosphere.at/v1/timeseries/forecast/nowcast-v1-15min-1km?lat_lon=${l.lat.toFixed(3)},${l.lon.toFixed(3)}&parameters=rr&output_format=geojson`).then((g) => {
    const d = g.features[0].properties.parameters.rr.data; metti("n", g.timestamps.map((t, i) => [Date.parse(t), d[i]]).filter((x) => num(x[1]))); }));
  if (l.lat > 44.6 && l.lat < 46.9 && l.lon > 10.4 && l.lon < 13.3) L.push(arpav().then((s) => { if (s.length) metti("v", s.filter((x) => km(l.lat, l.lon, x[1], x[2]) < 32)); }));
  if (vecchio("w", ORA)) L.push(allerte(l, G.w).then((w) => metti("w", w)));
  if (P) L.push(neveIntorno(l, P, G, vecchio).then((q) => q && metti("q", q)));
  for (const p of L) p.catch(() => { });
  await pf;                                                                    // se manca la previsione è un errore vero; il resto è un di più
  await Promise.allSettled(L);
  return G;
}
export async function scaricaNeve(l, P, nuovo) {
  const G = attuale(l), q = await neveIntorno(l, P, G, (k, ms) => !(Date.now() - ((G.tt || {})[k] || 0) < ms)); if (!q) return;
  const H = aggiungi(l, "q", q); if (H.f) nuovo(H, "q");
}
/* neve al suolo a quote diverse: sui versanti qui intorno, oppure (in pianura) sulle cime che si vedono in lontananza */
async function neveIntorno(l, P, G, vecchio) {
  let p = P.puntiNeve || []; if (G.q && !vecchio("q", 6 * ORA)) return null;
  if (!p.length && P.cime) { const c = P.cime.filter((x) => x.quota > 700).sort((a, b) => a.quota - b.quota), n = Math.min(9, c.length); p = Array.from({ length: n }, (_, i) => c[Math.round(i * (c.length - 1) / Math.max(1, n - 1))]); }
  if (p.length < 2) return null;
  const r = await json(`https://api.open-meteo.com/v1/forecast?latitude=${p.map((x) => x.lat.toFixed(3)).join(",")}&longitude=${p.map((x) => x.lon.toFixed(3)).join(",")}&current=snow_depth&timezone=GMT`);
  return (Array.isArray(r) ? r : [r]).map((x) => [Math.round(x.elevation), x.current && x.current.snow_depth]).filter((x) => num(x[1]));
}
const perc = (a, q) => { if (!a.length) return null; const i = (a.length - 1) * q, k = Math.floor(i); return a[k] + (a[Math.min(k + 1, a.length - 1)] - a[k]) * (i - k); };
function stringi(e) {                                                          // da 51 scenari a pochi numeri per giorno
  const d = e.daily, K = Object.keys(d), giorni = [];
  for (let g = 0; g < d.time.length; g++) {
    const v = (k) => K.filter((x) => x.startsWith(k)).map((x) => d[x][g]).filter(num).sort((a, b) => a - b), x = v("temperature_2m_max"), n = v("temperature_2m_min"), m = v("precipitation_sum"), T = (a) => [.1, .5, .9].map((q) => { const y = perc(a, q); return y == null ? null : +y.toFixed(1); });
    giorni.push({ t: d.time[g] * 1000, max: T(x), min: T(n), mm: T(m), bagnati: m.length ? +(m.filter((y) => y >= 1).length / m.length).toFixed(2) : null, molta: m.length ? +(m.filter((y) => y >= 10).length / m.length).toFixed(2) : null });
  }
  return giorni;
}
const RAD = Math.PI / 180;
export function km(a, b, c, e) { const x = Math.sin((c - a) * RAD / 2), y = Math.sin((e - b) * RAD / 2); return 12742 * Math.asin(Math.sqrt(x * x + Math.cos(a * RAD) * Math.cos(c * RAD) * y * y)); }

/* stazioni ARPAV del Veneto (temperatura dell'aria di adesso); stessa memoria usata dalla prima versione */
let arpavInCorso = null;
function arpav() {
  try { const c = JSON.parse(localStorage.getItem("meteo.arpav.v1")); if (c && c.s && Date.now() - c.t < FRESCO) return Promise.resolve(c.s); } catch { }
  return arpavInCorso ||= json("https://api.arpa.veneto.it/REST/v1/meteo_meteogrammi?orario=0&rete=MGRAMMI&coordcd=18", 7000).then((j) => {
    const s = (j.data || []).map((x) => [innocuo(x.nome_stazione), +x.latitudine, +x.longitudine, +x.quota, parseFloat(x.valore), x.dataora]).filter((x) => num(x[1]) && num(x[2]) && num(x[4]));
    try { localStorage.setItem("meteo.arpav.v1", JSON.stringify({ t: Date.now(), s })); } catch { } return s;
  }).catch(() => []).finally(() => { arpavInCorso = null; });
}

/* ---------- allerte ufficiali della Protezione Civile ----------
   Il bollettino è pubblico su GitHub. Si legge prima il testo (piccolissimo); la mappa delle zone, più pesante, si scarica una volta
   sola per località, per sapere in quale zona di allerta si trova. Se qualcosa non risponde si dice "non disponibile", mai "nessuna allerta". */
const DPC = "pcm-dpc/DPC-Bollettini-Criticita-Idrogeologica-Idraulica";
const LIV = { GIALLA: 1, ARANCIONE: 2, ROSSA: 3 };
export function leggiBollettino(testo) {                                       // [{ liv, rischio, zone: "Emilia Romagna: Pianura bolognese, …" }]
  const out = [], t = String(testo || "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&#39;|&rsquo;/g, "'").replace(/&amp;/g, "&");
  let k = null;
  for (const r of t.split("\n").map((x) => x.trim()).filter(Boolean)) {
    const m = r.match(/RISCHIO\s+(IDRAULICO|IDROGEOLOGICO|TEMPORALI|PER TEMPORALI|.+?)\s*\/\s*ALLERTA\s+(GIALLA|ARANCIONE|ROSSA)/i);
    if (m) { k = { liv: LIV[m[2].toUpperCase()], rischio: m[1].toLowerCase().replace("per ", ""), zone: [] }; out.push(k); } else if (/NESSUNA ALLERTA/i.test(r)) k = null; else if (k && r.includes(":")) k.zone.push(r);
  }
  return out;
}
const pulisci = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
export function zonaDi(topo, lat, lon) {
  const o = topo.objects[Object.keys(topo.objects)[0]], { scale: s, translate: t } = topo.transform, archi = topo.arcs.map((a) => { let x = 0, y = 0; return a.map((p) => { x += p[0]; y += p[1]; return [x * s[0] + t[0], y * s[1] + t[1]]; }); });
  const anello = (r) => r.flatMap((i) => i < 0 ? archi[~i].slice().reverse() : archi[i]);
  const dentro = (r) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) d = !d; } return d; };
  for (const g of o.geometries) for (const pol of g.type === "Polygon" ? [g.arcs] : g.type === "MultiPolygon" ? g.arcs : []) if (dentro(anello(pol[0])) && !pol.slice(1).some((b) => dentro(anello(b)))) return g.properties["Nome zona"];
  return null;
}
async function allerte(l, prima) {
  if (!(l.lat > 35 && l.lat < 47.2 && l.lon > 6.5 && l.lon < 18.7)) return { fuori: true };
  const c = (await json(`https://api.github.com/repos/${DPC}/commits?per_page=1`, 9000))[0];
  let w = prima && prima.sha === c.sha && !prima.manca ? prima : null;
  if (!w) {
    const d = await json(`https://api.github.com/repos/${DPC}/commits/${c.sha}`, 9000), b = (d.files.map((f) => f.filename.match(/(\d{8}_\d{4})/)).find(Boolean) || [])[1]; if (!b) throw new Error("bollettino");
    const j = await json(`https://raw.githubusercontent.com/${DPC}/master/files/${b}.json`, 9000);
    w = { sha: c.sha, nome: j.name, giorno: b.slice(0, 8), oggi: leggiBollettino(j.today && j.today.html_descrition), domani: leggiBollettino(j.tomorrow && j.tomorrow.html_descrition), mappa: j.today && j.today.topo_json };
  }
  let zona = prima && prima.zona; const quante = w.oggi.length + w.domani.length;
  if (!zona && quante && w.mappa) { try { zona = innocuo(zonaDi(await json(w.mappa, 25000), l.lat, l.lon)) || "-"; } catch { w.manca = true; } }
  return { ...w, zona: zona || null };
}
/* allerte che riguardano questa zona, per oggi e domani */
export function allerteQui(w, F, ora) {
  if (!w) return { stato: "attesa", lista: [] }; if (w.fuori) return { stato: "fuori", lista: [] };
  const giorni = (n) => F.a(F.quando(ora, n, 12)).data.replace(/-/g, ""), lista = [];
  if (w.giorno !== giorni(0) && w.giorno !== giorni(-1)) return { stato: "vecchio", lista: [], nome: w.nome };
  const base = w.giorno === giorni(0) ? 0 : -1, tutte = w.oggi.length + w.domani.length;
  if (tutte && !w.zona) return { stato: "attesa", lista: [], nome: w.nome };
  for (const [g, v] of [[base, w.oggi], [base + 1, w.domani]]) { if (g < 0) continue; for (const a of v) if (w.zona && w.zona !== "-" && a.zone.some((z) => (" " + pulisci(z) + " ").includes(" " + pulisci(w.zona) + " "))) lista.push({ giorno: g, liv: a.liv, rischio: a.rischio }); }
  lista.sort((a, b) => b.liv - a.liv || a.giorno - b.giorno);
  return { stato: "ok", lista, nome: w.nome, zona: w.zona, domaniNoto: base === 0 };
}

/* ================= il modello ================= */
const SECCHI = new Set([51, 53, 55, 56, 57, 77]);
/* quanta nebbia c'è, da 0 a 1 (oltre 0,55 si chiama nebbia). "Pioviggine" con zero millimetri: nelle valli con la nebbia il modello la segna spesso, ma non
   cade niente. Codice nebbia con aria satura = nebbia; con aria un po' meno umida sono nuvole basse e foschia */
export function nebbiaDa(cod, mm, ur, vis) {
  const c = SECCHI.has(cod) && mm < 0.1 ? (ur < 90 ? 3 : 45) : cod, b0 = ur >= 97 ? 0.62 : 0.42;
  return c === 45 || c === 48 ? b0 + (1 - b0) * liscio(6000, 800, vis) : liscio(3000, 600, vis) * 0.9 * (ur > 90 ? 1 : 0.4);
}
/* che tempo fa in una certa ora. Le nuvole basse contano più di quelle alte e sottili */
export function tipoDi(o) {
  const c = o.cod, mm = o.mm, piove = mm >= 0.1;
  if ((c === 95 || c === 96 || c === 99) && (piove || o.prob >= 35)) return "temporale";
  if (piove) {
    /* q = quanta parte di quello che cade è neve (0,7 cm di neve fresca = 1 mm d'acqua). Pochi fiocchi in mezzo alla pioggia non sono una nevicata */
    const q = o.nv / 0.7 / mm;
    if (o.nv > 0.05 && !(q < 0.15 && o.T > 1.5)) return (o.T > 0.7 && (mm - o.nv * 0.9 > 0.35 || q < 0.5)) || (o.T > 0 && q < 0.2) ? "acquaneve" : o.nv >= 2 ? "nevefitta" : "neve";
    if ((c === 56 || c === 57 || c === 66 || c === 67) && o.T < 0.3) return "gelicidio";
    if (c >= 80 && c <= 82) return mm >= 5 ? "forte" : "rovesci";
    return mm >= 6 ? "forte" : mm < 0.35 ? "pioviggine" : "pioggia";
  }
  if (o.neb > 0.55) return o.T < 0 ? "brina" : "nebbia"; if (o.neb > 0.3) return "foschia";
  const q = 1 - (1 - o.basse) * (1 - 0.8 * o.medie) * (1 - 0.38 * o.alte);
  if (o.alte > 0.55 && o.basse < 0.2 && o.medie < 0.3) return "velato";
  return q < 0.14 ? "sereno" : q < 0.38 ? "poco" : q < 0.72 ? "nuvoloso" : "coperto";
}
/* limite della neve che cade: quota a cui i fiocchi diventano pioggia (circa dove l'aria è a +1,2 °C) */
function limiteNeve(nodi) {
  if (nodi[0][1] <= 1.0) return nodi[0][0]; let z = nodi[0][0]; for (; z < 4500; z += 50) if (tAQuota(nodi, z) <= 1.2) return Math.round(z / 50) * 50; return z;
}
/* quando non si sa di più: quota neve media del mese sulle Alpi */
const NEVE_MESE = [1050, 1050, 1300, 1700, 2200, 2700, 3050, 3150, 2950, 2500, 1900, 1350];

export function costruisci(G, l, P, ora = Date.now(), opz = {}) {
  const f = G.f, h = f.hourly, n = h.time.length, tz = f.timezone || "Europe/Rome", F = fuso(tz), quota = num(f.elevation) ? f.elevation : P ? P.quota : 0;
  const v = (k, i, d = 0) => { const a = h[k]; if (!a) return d; for (let j = i; j >= Math.max(0, i - 6); j--) if (num(a[j])) return a[j]; for (let j = i; j < n; j++) if (num(a[j])) return a[j]; return d; };
  const orizz = P ? (az) => P.orizzonte[Math.floor((((az % 360) + 360) % 360) / 360 * P.colonne) % P.colonne] : () => 0;
  const ore = [];
  for (let i = 0; i < n; i++) {
    const j = Math.min(i + 1, n - 1), t = h.time[i] * 1000, T = v("temperature_2m", i, 10), ur = v("relative_humidity_2m", i, 70), nodi = [[quota, T]];
    for (const p of [925, 850, 700]) { const z = v(`geopotential_height_${p}hPa`, i, null), tp = v(`temperature_${p}hPa`, i, null); if (num(z) && num(tp) && z > nodi[nodi.length - 1][0] + 80) nodi.push([z, tp]); }
    ore.push({
      t, T, ur, Td: Math.min(T, v("dew_point_2m", i, T - 5)), per: v("apparent_temperature", i, T),
      /* pioggia, neve e sole di Open-Meteo si riferiscono all'ora prima: qui ogni ora contiene quello che succede da lei alla successiva */
      mm: v("precipitation", j), nv: v("snowfall", j), prob: v("precipitation_probability", j), sw: v("shortwave_radiation", j), cod: v("weather_code", j), codI: v("weather_code", i),
      pmm: v("precipitation", i), pnv: v("snowfall", i), swI: (v("shortwave_radiation", i) + v("shortwave_radiation", j)) / 2,
      basse: v("cloud_cover_low", i) / 100, medie: v("cloud_cover_mid", i) / 100, alte: v("cloud_cover_high", i) / 100, vis: v("visibility", i, 20000),
      vento: v("wind_speed_10m", i), raf: v("wind_gusts_10m", i), dir: v("wind_direction_10m", i), uv: v("uv_index", i), zero: v("freezing_level_height", i, null), pres: v("pressure_msl", i, 1013), sd: v("snow_depth", i) * 100,
      v850: v("wind_speed_850hPa", i), v700: v("wind_speed_700hPa", i), d700: v("wind_direction_700hPa", i), nodi, sole: sole(t, l.lat, l.lon)
    });
  }
  /* --- la temperatura misurata davvero corregge le ore vicine: in inverno nelle valli l'aria fredda ristagna e i modelli sono troppo caldi --- */
  let mis = null, vicine = [];
  if (G.v) {
    const min = (s) => { const p = String(s || "").match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/); if (!p) return NaN; const u = Date.UTC(+p[1], p[2] - 1, +p[3], +p[4], +p[5]); return u - fuso("Europe/Rome").scarto(u - ORA); };
    vicine = G.v.map((x) => ({ nome: x[0], quota: x[3], T: x[4], quando: min(x[5]), km: km(l.lat, l.lon, x[1], x[2]) })).filter((x) => ora - x.quando < 95 * 60e3 && ora - x.quando > -30 * 60e3);
    let voto = 1e9; for (const s of vicine) { if (s.km > 15 || Math.abs(s.quota - quota) > 150) continue; const w = s.km + Math.abs(s.quota - quota) / 50; if (w < voto) { voto = w; mis = { ...s, fonte: "ARPAV" }; } }
  }
  if (!mis && f.current && num(f.current.temperature_2m) && ora - f.current.time * 1000 < 40 * 60e3) mis = { T: f.current.temperature_2m, quando: f.current.time * 1000, fonte: "modello" };
  const grezza = (t) => { const x = clamp((t - ore[0].t) / ORA, 0, n - 1.001), i = Math.floor(x); return h.temperature_2m[i] + (h.temperature_2m[i + 1] - h.temperature_2m[i]) * (x - i); };
  if (mis) {
    const d = clamp(mis.T - grezza(mis.quando), -9, 9); mis.scarto = d;
    for (const o of ore) { const e = (o.t - mis.quando) / ORA; if (e < -3 || e > 30) continue; const k = e < 0 ? 1 + e / 3 : Math.exp(-e / 8); o.T += d * k; o.per += d * k; o.Td = Math.min(o.T, o.Td + d * k * 0.55); o.nodi[0][1] = o.T; }
  }
  /* --- nebbia, foschia, che tempo fa --- */
  const pm = G.a && G.a.pm2_5 ? (t) => { const i = Math.floor((t / 1000 - G.a.time[0]) / 3600); return num(G.a.pm2_5[i]) ? G.a.pm2_5[i] : 12; } : () => 12;
  for (let i = 0; i < n; i++) {
    const o = ore[i]; let c = o.cod;
    if (SECCHI.has(c) && o.mm < 0.1) c = o.ur < 90 ? 3 : 45; o.cod = c; o.neb = nebbiaDa(o.codI, o.pmm, o.ur, o.vis);
    o.tipo = tipoDi(o); o.limite = limiteNeve(o.nodi);
    const u = liscio(55, 98, o.ur); o.foschia = clamp(105000 * (1 - 0.74 * u) * (1 - 0.55 * liscio(18, 60, pm(o.t))), 9000, 120000); if (o.mm > 0.05) o.foschia = Math.min(o.foschia, 26000 / (1 + o.mm * 0.6 + o.nv * 2));
    let b = 0; for (let k = Math.max(0, i - 6); k < i; k++) b += ore[k].mm; o.umido = b > 0.5 ? liscio(84, 95, o.ur) : 0;
  }
  const iAdesso = clamp(Math.floor((ora - ore[0].t) / ORA), 0, n - 2);
  /* --- neve sui monti: da quanta ce n'è adesso, ora per ora --- */
  const mese = F.a(ora).mese; let neveQ;
  if (G.q && G.q.length > 1) {
    const e = evolviNeve(neveDaPunti(G.q, [quota, (ore[iAdesso].sd || 0) / 100]), ore.slice(iAdesso).map((o) => ({ nodi: o.nodi, mm: o.mm, sw: o.sw })), quota); neveQ = ore.map((_, i) => e.quota[Math.max(0, i - iAdesso)]);
  } else neveQ = ore.map(() => NEVE_MESE[mese]);
  let fresca = 0, fAlta = 0;
  for (let i = 0; i < n; i++) {
    const o = ore[i]; o.neveQ = neveQ[i]; if (o.sd > 1.5 && (o.neveQ == null || o.neveQ > quota)) o.neveQ = Math.max(0, quota - 20);
    fresca = Math.max(0, fresca * (o.T > 1.5 ? 0.86 : 0.985) - (o.vento > 25 ? 0.02 : 0)) + o.nv * 0.22; fresca = Math.min(1, fresca); o.fresca = fresca;       // neve sugli alberi qui
    const ta = tAQuota(o.nodi, quota + 900); fAlta = Math.min(1, fAlta * (ta > 1 ? 0.90 : 0.984) + (ta < 0.8 ? o.mm * 0.10 : 0)); o.frescaMonti = fAlta;                       // e sui boschi più in alto
  }
  /* --- il vetro dell'auto --- */
  const S = ore.map((o) => ({ t: o.t, T: o.T, Td: o.Td, basse: Math.max(o.basse, o.neb > 0.55 ? 0.97 : 0, o.pmm > 0.05 || o.mm > 0.05 ? 0.92 : 0), medie: o.medie, alte: o.alte, vento: o.vento, sw: o.swI, pioggia: o.pmm, neve: o.pnv, nebbia: o.neb, sole: o.sole.alt > orizz(o.sole.az) ? 1 : 0.18 }));
  const vetro = parabrezza(S.slice(0, Math.min(n, iAdesso + 76)));
  const vetroA = (ms) => { const i = (ms - vetro[0].t) / 600e3, k = clamp(Math.floor(i), 0, vetro.length - 1); return i > vetro.length ? null : vetro[k]; };
  /* le prossime mattine: si guarda l'ora in cui si prende la macchina */
  const partenza = opz.partenza ?? 7.5, mattine = [];
  /* neve sull'auto: tutta quella caduta dalla partenza del giorno prima, non solo quella della notte */
  const neveAuto = (q) => { const a = vetroA(Math.max(vetro[0].t, q - 24 * ORA)), b = q <= vetro[vetro.length - 1].t ? vetroA(q) : null; return a && b ? Math.max(0, b.neve - a.neve) : 0; };
  for (let g = 0; g < 6; g++) {
    const q = F.quando(ora, g, partenza); if (q < ora - 45 * 60e3) continue; const a = Math.max(0, Math.floor((F.quando(ora, g - 1, 15) - ore[0].t) / ORA)), b = Math.floor((F.quando(ora, g, 13) - ore[0].t) / ORA); if (b >= n) break;
    const r = rischioVetro(S.slice(a, b + 1), q); if (!r) continue;
    const x = r.serie.reduce((m, y) => Math.abs(y.t - q) < Math.abs(m.t - q) ? y : m), dopo = r.serie.filter((y) => y.t >= q), lib = dopo.find((y) => y.pg < 0.3), notte = r.serie.filter((y) => y.t <= q);
    const inizio = notte.find((y) => y.pg >= 0.5);
    const nv = Math.max(x.neve, neveAuto(q)); mattine.push({ g, quando: q, prob: nv > 0.4 ? Math.max(r.prob, 0.9) : r.prob, probSpesso: r.probSpesso, serie: r.serie, brina: x.brina, duro: x.duro, neve: nv, vetro: Math.min(...notte.map((y) => y.vetro)), aria: Math.min(...notte.map((y) => y.T)), libera: x.pg >= 0.5 && lib ? lib.t : null, inizia: inizio ? inizio.t : null, tipo: nv > 0.4 ? "neve" : x.duro > x.brina * 1.2 && x.duro > 15 ? "duro" : "brina" });
  }
  /* ghiaccio sul vetro a una certa ora: quanto è probabile e quanto è bianco */
  const geloA = (ms) => { for (const { serie: s } of mattine) if (ms >= s[0].t && ms <= s[s.length - 1].t) { const p = s[clamp(Math.round((ms - s[0].t) / 600e3), 0, s.length - 1)]; return { p: p.pg, b: p.pb, neve: p.neve }; } const v = vetroA(ms); return v ? { p: v.coperto > 10 ? 1 : 0, b: biancore(v), neve: v.neve } : { p: 0, b: 0, neve: 0 }; };
  /* --- pioggia nelle prossime ore, ogni quarto d'ora --- */
  let quarti = [], fonteQ = null;
  if (G.n && G.n.length > 3 && G.n[G.n.length - 1][0] > ora + 45 * 60e3) { quarti = G.n.map(([t, x]) => ({ a: t - 900e3, b: t, mmh: x * 4 })); fonteQ = "GeoSphere Austria"; }
  if (f.minutely_15 && f.minutely_15.time) { const m = f.minutely_15, da = quarti.length ? quarti[quarti.length - 1].b : 0; m.time.forEach((t, i) => { const b = t * 1000; if (b - 900e3 >= da - 1000 && num(m.precipitation[i])) quarti.push({ a: b - 900e3, b, mmh: m.precipitation[i] * 4, nv: m.snowfall ? m.snowfall[i] * 4 : 0 }); }); fonteQ ||= "Open-Meteo"; }
  quarti = quarti.filter((q) => q.b > ora && q.a < ora + 4 * ORA);

  /* --- i giorni --- */
  const giorni = [], sc = {}; (G.s || []).forEach((x) => { sc[F.a(x.t + 6 * ORA).data] = x; });
  const D = f.daily, dg = {}; if (D) D.time.forEach((t, i) => { dg[F.a(t * 1000 + 6 * ORA).data] = i; });
  for (let g = 0; g < 11; g++) {
    const t0 = F.quando(ora, g, 0), t1 = F.quando(ora, g + 1, 0), a = Math.round((t0 - ore[0].t) / ORA), b = Math.round((t1 - ore[0].t) / ORA); if (b > n) break;
    const o = ore.slice(a, b), da = F.a(t0 + 6 * ORA), i = dg[da.data], T = o.map((x) => x.T), s = sc[da.data];
    let min = Math.min(...T), max = Math.max(...T); if (i != null && D) { if (g > 0) { min = Math.min(min, D.temperature_2m_min[i] ?? min); max = Math.max(max, D.temperature_2m_max[i] ?? max); } }
    const x = { g, t0, t1, data: da.data, sett: da.sett, num: da.g, mese: da.mese, ore: o, min, max, mm: o.reduce((m, y) => m + y.mm, 0), nv: o.reduce((m, y) => m + y.nv, 0), prob: Math.max(...o.map((y) => y.prob)), uv: Math.max(...o.map((y) => y.uv)), raf: Math.max(...o.map((y) => y.raf)), vento: Math.max(...o.map((y) => y.vento)) };
    if (s) { const e = (q, base) => q[1] == null ? null : [base + Math.min(0, q[0] - q[1]), base + Math.max(0, q[2] - q[1])]; x.sMax = e(s.max, max); x.sMin = e(s.min, min); x.bagnati = s.bagnati; x.molta = s.molta; x.sMm = s.mm; }
    /* probabilità di pioggia: nei primi giorni quella dei modelli fini, poi sempre di più quella degli scenari */
    { const w = clamp((g - 1) / 4); x.p = x.bagnati == null ? x.prob : Math.round(x.prob * (1 - w) + x.bagnati * 100 * w); x.apertura = x.sMax ? x.sMax[1] - x.sMax[0] : null; x.incerto = g > 1 && ((x.apertura ?? 0) > 5.5 || (x.p > 25 && x.p < 65)); }
    giorni.push(x);
  }

  const M = { luogo: l, quota, tz, F, t: G.t, ora, ore, iAdesso, giorni, mis, vicine, vetro, vetroA, geloA, mattine, partenza, quarti, fonteQ, neveMisurata: !!(G.q && G.q.length > 1), puntiNeve: G.q || null, aria: aria(G.a, ora), allerte: allerteQui(G.w, F, ora), orizz, P, fine: ore[n - 1].t };
  M.panni = [0, 1].map((g) => panni(M, g));
  M.statoA = (ms) => statoA(M, ms);
  M.oraA = (ms) => ore[clamp(Math.floor((ms - ore[0].t) / ORA), 0, n - 1)];
  return M;
}

/* ---------- com'è a una certa ora: valori continui, per la scena e per i numeri ---------- */
export const stagione = (F, ms, quota, lat) => {
  if (Math.abs(lat) < 22) return { estate: 1, autunno: 0 };                      // ai tropici è sempre verde
  const d = F.a(ms), g = (Math.floor((Date.UTC(d.anno, d.mese, d.g) - Date.UTC(d.anno, 0, 1)) / 864e5) + (lat < 0 ? 182 : 0)) % 365, r = clamp(quota - 100, 0, 1600) / 32;
  return { estate: liscio(82 + r, 128 + r, g) * liscio(318 - r * 0.6, 278 - r * 0.6, g), autunno: liscio(268 - r * 0.5, 290 - r * 0.5, g) * liscio(326 - r * 0.4, 306 - r * 0.4, g) };
};
function statoA(M, ms) {
  const { ore, F } = M, n = ore.length, x = clamp((ms - ore[0].t) / ORA, 0, n - 1.001), i = Math.floor(x), u = x - i, a = ore[i], b = ore[i + 1], I = (k) => a[k] + (b[k] - a[k]) * u;
  /* pioggia e neve sono somme sull'ora: si raccordano da metà ora a metà ora */
  const y = clamp(x - 0.5, 0, n - 1.001), j = Math.floor(y), w = y - j, S = (k) => ore[j][k] + (ore[j + 1][k] - ore[j][k]) * w;
  let mm = S("mm"), nv = S("nv"); const tot = mm, q = M.quarti.find((q) => ms >= q.a && ms < q.b);
  if (q) { mm = q.mmh; nv = a.T < 1.2 && (a.nv > 0 || a.limite <= M.quota + 60) ? q.mmh * 0.95 : 0; }
  const T = I("T"), Td = I("Td"), ur = I("ur"), nevica = nv > 0.02, acqua = nevica ? Math.max(0, mm - nv * 0.8) * (T > 0.7 ? 1 : 0) : mm;
  let basse = I("basse"), medie = I("medie"); if (mm > 0.05) { basse = Math.max(basse, 0.55 + 0.35 * liscio(0.05, 0.8, mm)); medie = Math.max(medie, 0.5); }
  const nebbia = clamp(I("neb") * (mm > 0.3 ? 0.6 : 1)), vis = I("vis"), va = a.dir * RAD, vb = b.dir * RAD, dir = (Math.atan2(Math.sin(va) * (1 - u) + Math.sin(vb) * u, Math.cos(va) * (1 - u) + Math.cos(vb) * u) / RAD + 360) % 360;
  const d = F.a(ms), so = sole(ms, M.luogo.lat, M.luogo.lon), v = ms <= M.vetro[M.vetro.length - 1].t ? M.vetroA(ms) : null, gelo = M.geloA(ms), st = stagione(F, ms, M.quota, M.luogo.lat), sd = I("sd");
  const pn = M.panni.find((p) => p && p.ok && ms >= p.da && ms <= p.a + 0.4 * ORA);
  return {
    ms, i, T, Td, ur, per: I("per"), vento: I("vento"), raf: I("raf"), dir, uv: I("uv"), pres: I("pres"), prob: a.prob, mm: tot, tipo: q ? tipoDi({ ...a, mm: q.mmh / 4 > 0.02 ? Math.max(0.1, q.mmh) : 0, nv }) : a.tipo, a, zero: I("zero"), limite: I("limite"), quotaNeve: a.neveQ, sd, solEl: so.alt, solAz: so.az, vetro: v, gelo,
    scena: {
      basse: basse * (1 - 0.7 * liscio(0.5, 0.75, nebbia)), medie, alte: I("alte"), pioggia: acqua, neve: nv, nebbia, nebbiaVis: 320 + 1500 * liscio(200, 5000, vis), temporale: a.tipo === "temporale", vento: I("vento"), ventoDir: dir,
      neveQuota: a.neveQ == null || b.neveQ == null ? a.neveQ ?? b.neveQ : a.neveQ + (b.neveQ - a.neveQ) * u, neveFresca: I("frescaMonti"), estate: st.estate, autunno: st.autunno, foschia: I("foschia"), baseNuvole: M.quota + Math.max(mm > 0.1 ? 320 : 480, 125 * (T - Td)) + (basse < 0.6 ? 500 : 0), umido: I("umido"),
      fumo: liscio(13, 5, T) * (d.hd > 5.5 && d.hd < 23 ? 1 : 0.3)
    },
    casa: { neveSuolo: sd, brina: gelo.p >= 0.5 ? Math.max(v ? biancore(v) : 0, 0.3 + 0.6 * gelo.b) : v && gelo.p > 0.2 ? biancore(v) : 0, brinaPrato: v ? liscio(4, 60, v.brina) : liscio(1.5, -1.5, T) * liscio(80, 95, ur) * (1 - a.basse) * (so.alt < 3 ? 1 : 0), neveAuto: v ? liscio(0.2, 3.5, v.neve) : liscio(1, 6, sd) * (T < 0.5 ? 1 : 0), neveAlberi: sd > 0.5 || nevica ? I("fresca") : 0, panni: !!pn && so.alt > -2 && acqua < 0.05, pioggia: acqua, vento: I("vento"), ora: d.hd, estate: st.estate, autunno: st.autunno }
  };
}

/* ---------- i panni ---------- */
export function panni(M, g) {
  const { ore, F, ora } = M, inizio = Math.max(ora, F.quando(ora, g, 7.5)), lim = F.quando(ora, g, 23), buone = []; let perche = null;
  for (let h = 8; h <= 16; h++) {
    const t = Math.max(F.quando(ora, g, h), Math.min(inizio, F.quando(ora, g, h + 1) - 1)); if (t < inizio - 1000) continue;
    let w = ACQUA_PANNI, fine = null, no = null;
    for (let i = Math.floor((t - ore[0].t) / ORA); i < ore.length - 1 && w > 0; i++) {
      const o = ore[i]; if (o.mm > 0.1 || o.prob >= 50) { no = "pioggia"; break; } if (o.t > lim || o.sole.alt < -1) { no = "lento"; break; }
      const da = Math.max(t, o.t), q = (o.t + ORA - da) / ORA, e = asciuga({ T: o.T, ur: o.ur, vento: o.vento, sw: o.sw * (o.sole.alt > M.orizz(o.sole.az) ? 1 : 0.3) });
      if (e * q >= w) fine = da + w / e * ORA; w -= e * q;
    }
    if (!fine) { perche = perche || no; continue; }
    /* se subito dopo piove è un azzardo: la pioggia può arrivare prima del previsto */
    const r = Math.max(0, ...ore.filter((o) => o.t + ORA > fine && o.t < fine + 2.5 * ORA).map((o) => o.mm > 0.1 ? 1 : clamp((o.prob - 20) / 50))), k = (fine - t) / ORA;
    buone.push({ g, ok: true, da: t, a: fine, ore: k, rischio: r, voto: k + Math.max(0, h - 10) * 0.35 + r * 3 });
  }
  const m = buone.reduce((x, y) => !x || y.voto < x.voto - 0.01 ? y : x, null); if (m && m.rischio < 0.9) return m;
  if (inizio > F.quando(ora, g, 16)) return null;
  return { g, ok: false, perche: m ? "pioggia" : perche || "lento" };
}

/* ---------- aria e pollini ---------- */
const POLLINI = [["alder_pollen", "ontano", 10, 70], ["birch_pollen", "betulla", 10, 70], ["olive_pollen", "olivo", 10, 70], ["grass_pollen", "graminacee", 5, 30], ["mugwort_pollen", "artemisia", 5, 20], ["ragweed_pollen", "ambrosia", 5, 20]];
function aria(a, ora) {
  if (!a || !a.time) return null; const i = Math.floor((ora / 1000 - a.time[0]) / 3600), v = (k) => a[k] && num(a[k][i]) ? a[k][i] : null; if (i < 0 || i >= a.time.length) return null;
  const pol = POLLINI.map(([k, nome, m, al]) => { const s = (a[k] || []).slice(i, i + 24).filter(num), x = s.length ? Math.max(...s) : 0; return { nome, val: x, liv: x < 1 ? 0 : x < m ? 1 : x < al ? 2 : 3 }; }).filter((p) => p.liv > 0).sort((x, y) => y.liv - x.liv || y.val - x.val);
  const q = v("european_aqi"), d = (a.european_aqi || []).slice(i, i + 24).filter(num);
  return { eaqi: q, max: d.length ? Math.max(...d) : q, pm25: v("pm2_5"), pm10: v("pm10"), o3: v("ozone"), no2: v("nitrogen_dioxide"), pollini: pol };
}
