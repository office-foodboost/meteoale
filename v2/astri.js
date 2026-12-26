/* MeteoAle 2 · Astri
   Dove sono sole, luna, pianeti e stelle in un certo momento, visti da un punto della Terra.
   Formule a bassa precisione dell'Astronomical Almanac: errore di pochi decimi di grado, più che sufficiente per disegnarli. */

const RAD = Math.PI / 180, DEG = 180 / Math.PI;
const mod = (x, n) => ((x % n) + n) % n;
const giorni = (ms) => ms / 86400000 - 10957.5;            // giorni da J2000 (1 gennaio 2000, 12 UT)
const siderale = (ms, lon) => mod(280.46062 + 360.98564737 * giorni(ms) + lon, 360);

function orizzontali(ra, dec, ms, lat, lon) {
  const H = (siderale(ms, lon) - ra) * RAD, f = lat * RAD, d = dec * RAD;
  const alt = Math.asin(Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H) * Math.cos(d), Math.sin(d) * Math.cos(f) - Math.cos(d) * Math.cos(H) * Math.sin(f));
  return { alt: alt * DEG, az: mod(az * DEG, 360), H: H * DEG };
}
function eclittiche(l, b, n) {                             // longitudine e latitudine eclittica → ascensione retta e declinazione
  const eps = (23.439 - 4e-7 * n) * RAD, L = l * RAD, B = b * RAD;
  return {
    ra: mod(Math.atan2(Math.sin(L) * Math.cos(eps) - Math.tan(B) * Math.sin(eps), Math.cos(L)) * DEG, 360),
    dec: Math.asin(Math.sin(B) * Math.cos(eps) + Math.cos(B) * Math.sin(eps) * Math.sin(L)) * DEG
  };
}
/* l'aria solleva un po' gli astri bassi sull'orizzonte */
export const rifrazione = (alt) => alt < -1 ? 0 : 1.02 / 60 / Math.tan((alt + 10.3 / (alt + 5.11)) * RAD);

function soleEcl(n) {
  const g = (357.529 + 0.98560028 * n) * RAD, q = 280.459 + 0.98564736 * n;
  return { l: q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g), r: 1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g) };
}
export function sole(ms, lat, lon) {
  const n = giorni(ms), s = soleEcl(n), e = eclittiche(s.l, 0, n), o = orizzontali(e.ra, e.dec, ms, lat, lon);
  o.alt += rifrazione(o.alt); o.ra = e.ra; o.dec = e.dec; o.ecl = mod(s.l, 360);
  return o;
}
export function luna(ms, lat, lon) {
  const n = giorni(ms), T = n / 36525, S = (a, b) => Math.sin((a + b * T) * RAD), C = (a, b) => Math.cos((a + b * T) * RAD);
  const l = 218.32 + 481267.881 * T + 6.29 * S(135, 477198.87) - 1.27 * S(259.3, -413335.36) + 0.66 * S(235.7, 890534.22)
    + 0.21 * S(269.9, 954397.74) - 0.19 * S(357.5, 35999.05) - 0.11 * S(186.5, 966404.03);
  const b = 5.13 * S(93.3, 483202.02) + 0.28 * S(228.2, 960400.89) - 0.28 * S(318.3, 6003.15) - 0.17 * S(217.6, -407332.21);
  const p = 0.9508 + 0.0518 * C(135, 477198.87) + 0.0095 * C(259.3, -413335.36) + 0.0078 * C(235.7, 890534.22) + 0.0028 * C(269.9, 954397.74);
  const e = eclittiche(l, b, n), o = orizzontali(e.ra, e.dec, ms, lat, lon);
  o.alt -= p * Math.cos(o.alt * RAD);                      // si guarda dalla superficie, non dal centro della Terra
  o.alt += rifrazione(o.alt);
  const s = soleEcl(n), fase = mod(l - s.l, 360);          // 0 nuova, 90 primo quarto, 180 piena, 270 ultimo quarto
  const elong = Math.acos(Math.cos(b * RAD) * Math.cos((l - s.l) * RAD));
  o.fase = fase; o.luce = (1 - Math.cos(elong)) / 2; o.ra = e.ra; o.dec = e.dec;
  /* da che parte è illuminata, rispetto alla verticale: angolo verso il sole visto da qui */
  const so = sole(ms, lat, lon), dA = (so.az - o.az) * RAD, a1 = o.alt * RAD, a2 = so.alt * RAD;
  o.versoSole = Math.atan2(Math.sin(dA) * Math.cos(a2), Math.sin(a2) * Math.cos(a1) - Math.cos(a2) * Math.sin(a1) * Math.cos(dA)) * DEG;
  return o;
}
const FASI = ["Luna nuova", "Luna crescente", "Primo quarto", "Luna crescente", "Luna piena", "Luna calante", "Ultimo quarto", "Luna calante"];
export function nomeFase(fase) {
  for (const [c, i] of [[0, 0], [90, 2], [180, 4], [270, 6], [360, 0]]) if (Math.abs(fase - c) < 6.5) return FASI[i];
  return fase < 180 ? "Luna crescente" : "Luna calante";
}

/* ---------- pianeti luminosi (elementi orbitali approssimati JPL, validi 1800-2050) ---------- */
const PIANETI = {
  Venere: [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255, 0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418, -4.4],
  Terra: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0, 0],
  Marte: [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343, 0.2],
  Giove: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106, -2.4],
  Saturno: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794, 0.7]
};
function eliocentrica(k, T) {
  const p = PIANETI[k], a = p[0] + p[6] * T, e = p[1] + p[7] * T, i = (p[2] + p[8] * T) * RAD, L = p[3] + p[9] * T, w = p[4] + p[10] * T, O = p[5] + p[11] * T;
  const M = (mod(L - w + 180, 360) - 180) * RAD, om = (w - O) * RAD, Om = O * RAD;
  let E = M; for (let j = 0; j < 7; j++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const co = Math.cos(om), so = Math.sin(om), cO = Math.cos(Om), sO = Math.sin(Om), ci = Math.cos(i), si = Math.sin(i);
  return [(co * cO - so * sO * ci) * x + (-so * cO - co * sO * ci) * y, (co * sO + so * cO * ci) * x + (-so * sO + co * cO * ci) * y, so * si * x + co * si * y];
}
export function pianeti(ms, lat, lon) {
  const n = giorni(ms), T = n / 36525, t = eliocentrica("Terra", T), out = [];
  for (const k of ["Venere", "Giove", "Marte", "Saturno"]) {
    const p = eliocentrica(k, T), x = p[0] - t[0], y = p[1] - t[1], z = p[2] - t[2];
    const e = eclittiche(Math.atan2(y, x) * DEG, Math.atan2(z, Math.hypot(x, y)) * DEG, n), o = orizzontali(e.ra, e.dec, ms, lat, lon);
    const dT = Math.hypot(x, y, z), dS = Math.hypot(p[0], p[1], p[2]);
    /* luminosità: quella tipica corretta per la distanza di adesso */
    const m = k === "Venere" ? -4.4 + 5 * Math.log10(dT * dS / 0.5) * 0.35 : k === "Marte" ? -1.52 + 5 * Math.log10(dT * dS) : k === "Giove" ? -9.4 + 5 * Math.log10(dT * dS) : -8.88 + 5 * Math.log10(dT * dS);
    out.push({ nome: k, az: o.az, alt: o.alt, mag: m });
  }
  return out;
}

/* ---------- stelle più luminose: ascensione retta (ore), declinazione (gradi), magnitudine; coordinate J2000 ---------- */
export const STELLE = [
  11.062,61.75,1.79, 11.031,56.38,2.37, 11.897,53.69,2.44, 12.257,57.03,3.31, 12.900,55.96,1.77, 13.399,54.93,2.27, 13.792,49.31,1.86, 8.504,60.72,3.36, 8.987,48.04,3.14, 10.372,41.50,3.05, 11.308,33.09,3.48,
  2.530,89.26,1.98, 14.845,74.16,2.08, 15.346,71.83,3.05, 17.537,86.59,4.36, 16.766,82.04,4.23, 15.734,77.79,4.32, 16.292,75.76,4.95,
  0.153,59.15,2.27, 0.675,56.54,2.23, 0.945,60.72,2.47, 1.430,60.24,2.68, 1.907,63.67,3.37, 21.310,62.59,2.51, 21.478,70.56,3.23, 23.656,77.63,3.21,
  17.943,51.49,2.23, 17.507,52.30,2.79, 14.073,64.38,3.65, 16.400,61.51,2.74, 17.146,65.71,3.17, 19.209,67.66,3.07, 15.415,58.97,3.29,
  20.690,45.28,1.25, 20.370,40.26,2.23, 20.770,33.97,2.48, 19.750,45.13,2.87, 19.512,27.96,3.05, 18.616,38.78,0.03, 18.835,33.36,3.52, 18.982,32.69,3.25, 19.846,8.87,0.77, 19.771,10.61,2.72, 19.922,6.41,3.71,
  14.261,19.18,-0.05, 14.750,27.07,2.37, 13.911,18.40,2.68, 14.535,38.31,3.03, 15.032,40.39,3.49, 15.578,26.71,2.22,
  16.504,21.49,2.78, 16.688,31.60,2.81, 17.251,36.81,3.16, 16.715,38.92,3.48, 17.005,30.93,3.92, 17.244,14.39,3.35, 17.582,12.56,2.08, 17.173,-15.72,2.43, 16.619,-10.57,2.54, 16.239,-3.69,2.75,
  16.490,-26.43,1.06, 17.560,-37.10,1.62, 16.006,-22.62,2.29, 16.091,-19.81,2.56, 15.981,-26.11,2.89, 16.598,-28.22,2.82, 16.836,-34.29,2.29, 17.622,-43.00,1.86,
  18.403,-34.38,1.79, 18.921,-26.30,2.05, 19.043,-29.88,2.60, 18.350,-29.83,2.70, 18.466,-25.42,2.82, 18.761,-26.99,3.17, 19.116,-27.67,3.32, 18.097,-30.42,2.98,
  13.420,-11.16,0.98, 12.694,-1.45,2.74, 13.036,10.96,2.85, 10.139,11.97,1.36, 11.818,14.57,2.14, 10.333,19.84,2.01, 11.235,20.52,2.56, 11.237,15.43,3.33, 9.764,23.77,2.97, 10.122,16.76,3.48, 10.278,23.42,3.43,
  7.755,28.03,1.16, 7.577,31.89,1.58, 6.629,16.40,1.93, 6.732,25.13,3.06, 6.383,22.51,2.87, 6.248,22.51,3.31, 7.335,21.98,3.50, 7.655,5.22,0.40, 7.453,8.29,2.89,
  6.752,-16.72,-1.46, 6.977,-28.97,1.50, 7.140,-26.39,1.83, 6.378,-17.96,1.98, 7.402,-29.30,2.45,
  5.242,-8.20,0.18, 5.919,7.41,0.45, 5.419,6.35,1.64, 5.604,-1.20,1.69, 5.679,-1.94,1.74, 5.533,-0.30,2.23, 5.796,-9.67,2.07, 5.586,9.93,3.39,
  4.599,16.51,0.87, 5.438,28.61,1.65, 3.791,24.11,2.87, 3.819,24.05,3.62, 3.748,24.11,3.70, 3.763,24.37,3.87, 3.772,23.95,4.17, 5.627,21.14,2.97, 4.478,15.87,3.40, 4.330,15.63,3.65, 4.477,19.18,3.53, 4.382,17.54,3.77,
  5.278,46.00,0.08, 5.992,44.95,1.90, 5.995,37.21,2.65, 4.950,33.17,2.69, 5.033,43.82,3.03, 3.405,49.86,1.79, 3.136,40.96,2.12, 3.902,31.88,2.85, 3.964,40.01,2.89, 3.080,53.51,2.93, 3.715,47.79,3.01,
  0.140,29.09,2.06, 1.162,35.62,2.05, 2.065,42.33,2.10, 0.655,30.86,3.27, 23.079,15.21,2.49, 23.063,28.08,2.42, 0.220,15.18,2.83, 21.736,9.88,2.39, 22.717,30.22,2.94, 22.691,10.83,3.40,
  2.120,23.46,2.00, 1.911,20.81,2.64, 0.727,-17.99,2.02, 3.038,4.09,2.53, 22.961,-29.62,1.16, 9.460,-8.66,1.98, 12.263,-17.54,2.59, 12.573,-23.40,2.65, 12.498,-16.52,2.95, 12.169,-22.62,3.00,
  15.283,-9.38,2.61, 14.848,-16.04,2.75, 12.934,38.32,2.89, 21.784,-16.13,2.85, 20.350,-14.78,3.05, 21.526,-5.57,2.90, 22.096,-0.32,2.95, 2.159,34.99,3.00, 1.885,29.58,3.42, 5.546,-17.82,2.58, 5.471,-20.76,2.84, 5.661,-34.07,2.65, 8.060,-40.00,2.21
];
/* posizione di tutte le stelle sopra l'orizzonte: [az, alt, mag, …] */
export function stelle(ms, lat, lon) {
  const out = [];
  for (let i = 0; i < STELLE.length; i += 3) {
    const o = orizzontali(STELLE[i] * 15, STELLE[i + 1], ms, lat, lon);
    if (o.alt > -1) out.push(o.az, o.alt, STELLE[i + 2]);
  }
  return out;
}

/* ---------- il sole e i monti ----------
   orizzonte(az) = altezza in gradi del profilo dei monti in quella direzione.
   Restituisce quando il sole spunta e sparisce dietro i monti in un giorno, e quando farebbe alba e tramonto in pianura. */
export function giornataDiSole(ms0, lat, lon, orizzonte) {
  const r = { alba: null, tramonto: null, spunta: null, sparisce: null, minuti: 0, tratti: [] };
  let prima = null, primaM = null, inizio = null;
  const RAGGIO = 0.27;
  for (let m = 0; m <= 1440; m += 2) {
    const t = ms0 + m * 60000, s = sole(t, lat, lon), su = s.alt + RAGGIO > 0, sm = su && (!orizzonte || s.alt + RAGGIO > orizzonte(s.az));
    if (prima !== null) {
      if (su && !prima) r.alba = r.alba ?? t;
      if (!su && prima) r.tramonto = t;
      if (sm && !primaM) { inizio = t; r.spunta = r.spunta ?? t; }
      if (!sm && primaM) { r.sparisce = t; if (inizio) r.tratti.push([inizio, t]); inizio = null; }
    }
    if (sm) r.minuti += 2;
    prima = su; primaM = sm;
  }
  return r;
}
/* durata del giorno in secondi (orizzonte piatto), dalla declinazione del sole a mezzogiorno: precisa al secondo o due, serve a dire di quanto si allungano le giornate */
export function durataGiorno(ms, lat, lon) {
  const d = sole(ms, lat, lon).dec * RAD, f = lat * RAD, c = (Math.sin(-0.833 * RAD) - Math.sin(f) * Math.sin(d)) / (Math.cos(f) * Math.cos(d));
  return c <= -1 ? 86400 : c >= 1 ? 0 : Math.acos(c) * DEG / 7.5 * 3600;
}
/* quando la luna sorge e tramonta (orizzonte piatto) nelle 24 ore da ms0 */
export function giornataDiLuna(ms0, lat, lon) {
  const r = { sorge: null, tramonta: null }; let p = null;
  for (let m = 0; m <= 1440; m += 4) {
    const t = ms0 + m * 60000, a = luna(t, lat, lon).alt + 0.26 > 0;
    if (p !== null && a && !p) r.sorge = r.sorge ?? t;
    if (p !== null && !a && p) r.tramonta = r.tramonta ?? t;
    p = a;
  }
  return r;
}
