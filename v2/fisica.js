/* MeteoAle 2 · Fisica di casa
   Conti semplici ma veri: quando brina il parabrezza, quanto ci mettono i panni ad asciugare, fin dove scende la neve. */

export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const liscio = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const SIG = 5.670e-8;
/* pressione del vapore saturo (Pa): sull'acqua e, sotto zero, sul ghiaccio (Magnus) */
export const vapore = (t) => 611.2 * Math.exp(17.62 * t / (243.12 + t));
export const vaporeGh = (t) => t >= 0 ? vapore(t) : 611.2 * Math.exp(22.46 * t / (272.62 + t));
export const rugiada = (t, ur) => { const g = Math.log(clamp(ur, 1, 100) / 100) + 17.62 * t / (243.12 + t); return 243.12 * g / (17.62 - g); };

/* ---------- il parabrezza ----------
   Bilancio di calore del vetro, ogni 10 minuti. Di notte il vetro guarda il cielo e gli cede calore: con il sereno scende
   diversi gradi sotto l'aria (per questo brina anche con l'aria a +2). Nuvole e vento lo tengono vicino all'aria.
   Se il vetro è più freddo del punto di rugiada l'umidità ci si deposita: brina sotto zero, acqua sopra.
   ore: [{ t (ms), T, Td, basse, medie, alte (0-1), vento (km/h), sw (W/m²), pioggia (mm/h), neve (cm/h), sole (0-1: il sole arriva davvero qui) }]
   Restituisce per ogni passo temperatura del vetro, brina e ghiaccio (g/m²), acqua, neve (cm). */
export function parabrezza(ore, { dT = 0, dNubi = 0, kVento = 1 } = {}) {
  if (ore.length < 2) return [];
  const out = [], dt = 600, C = 10500, eps = 0.90, F = 0.70;                  // capacità del vetro (J/m²K), emissività, quota di cielo che vede
  let Tg = ore[0].T + dT, Tc = Tg + 1.5, brina = 0, duro = 0, acqua = 0, neve = 0, i = 0;
  const fine = ore[ore.length - 1].t;
  for (let t = ore[0].t; t <= fine; t += dt * 1000) {
    while (i < ore.length - 2 && ore[i + 1].t <= t) i++;
    const a = ore[i], b = ore[i + 1], u = clamp((t - a.t) / (b.t - a.t)), I = (k) => a[k] + (b[k] - a[k]) * u;
    const T = I("T") + dT, Td = Math.min(T, I("Td") + dT * 0.75), v = Math.max(0.25, I("vento") / 3.6 * 0.55 * kVento);
    const nb = (x) => clamp(x + dNubi * (0.3 + 0.7 * x)), copre = 1 - (1 - 0.97 * nb(I("basse"))) * (1 - 0.80 * nb(I("medie"))) * (1 - 0.32 * nb(I("alte")));
    const e0 = clamp(0.711 + 0.56 * Td / 100 + 0.73 * (Td / 100) ** 2, 0.55, 1), ec = e0 + (1 - e0) * copre;       // cielo sereno (Berdahl-Martin), poi le nuvole
    const Ta4 = SIG * (T + 273.15) ** 4, ea = vapore(Td), pioggia = b.pioggia, nevica = b.neve, sw = I("sw") * I("sole");
    /* mezzi passi da 2 minuti: il vetro è sottile e reagisce in fretta */
    for (let k = 0; k < 5; k++) {
      const h = 3.4 + 3.0 * v, Tg4 = SIG * (Tg + 273.15) ** 4, coperto = neve > 0.3;
      const lw = coperto ? 0 : eps * (F * (ec * Ta4 - Tg4) + (1 - F) * (Ta4 - Tg4));
      let q = lw + h * (T - Tg) + 2.4 * (Tc - Tg) + (coperto ? 0 : 0.28 * sw);
      /* umidità che si deposita (+) o se ne va (−) */
      const es = Tg < 0 ? vaporeGh(Tg) : vapore(Tg), L = Tg < 0 ? 2.834e6 : 2.501e6;
      let m = h * (L / 1005) * 0.622 / 97000 * (ea - es) / L * 1000 * 120;                                          // g/m² in 2 minuti
      if (coperto) m = 0;
      if (m < 0) m = -Math.min(-m, acqua + brina + duro);
      q += m / 120 / 1000 * L;
      if (m > 0) { if (Tg < 0) brina += m; else acqua += m; } else { let r = -m; const x = Math.min(r, acqua); acqua -= x; r -= x; const y = Math.min(r, brina); brina -= y; r -= y; duro = Math.max(0, duro - r); }
      if (pioggia > 0.05) acqua = Math.min(70, acqua + pioggia * 1000 / 3600 * 120 * 0.9);
      if (Tg < 0 && !coperto && (I("nebbia") || 0) > 0.4) brina += 4.5 * I("nebbia") / 30;                    // le goccioline della nebbia gelano dove toccano
      acqua = Math.min(acqua, 90); duro = Math.min(duro, 400);
      let nuova = Tg + q * 120 / C;
      if (nuova > 0 && brina + duro > 0) {                                      // il ghiaccio si scioglie: finché c'è, il vetro resta a zero
        const e = nuova * C / 334; const s = Math.min(e, brina + duro), sb = Math.min(s, brina); brina -= sb; duro -= s - sb; acqua = Math.min(90, acqua + s); nuova = Math.max(0, nuova - s * 334 / C);
      } else if (nuova < 0 && acqua > 0) { const e = Math.min(acqua, -nuova * C / 334 + 0.5); acqua -= e; duro += e; nuova = Math.min(0, nuova + e * 334 / C); }
      Tg = nuova; Tc += (T + 0.35 * (Tg - T) - Tc) * 120 / 5400 + 0.35 * sw * 120 / 60000;
    }
    if (nevica > 0.03 && T < 1.8) neve += nevica * dt / 3600; else if (T > 0.5) neve = Math.max(0, neve - (T - 0.5) * 0.12 * dt / 3600 - pioggia * 0.25 * dt / 3600);
    out.push({ t, T, vetro: Tg, brina, duro, acqua, neve, coperto: brina + duro * 1.3 + (neve > 0.2 ? 200 : 0) });
  }
  return out;
}
/* quanto si vede: 0 pulito, 1 bianco del tutto */
export const biancore = (p) => clamp(liscio(6, 60, p.brina) * 0.8 + liscio(60, 140, p.brina) * 0.2 + liscio(8, 60, p.duro) * 0.55);

/* Quanto è probabile trovare il vetro gelato a una certa ora: si rifà il conto con aria un po' più fredda o più calda,
   più o meno nuvole e vento, perché la previsione non è mai esatta. */
const CASI = [[0, 0, 1, 3], [-1.2, 0, 1, 2], [1.2, 0, 1, 2], [-2.2, -.15, .8, 1], [2.2, .15, 1.3, 1], [0, .4, 1, 1], [0, -.4, 1, 1], [-.8, 0, 1.6, 1], [.8, 0, .6, 1]];
export function rischioVetro(ore, quando, opz = {}) {
  let peso = 0, si = 0, spesso = 0, base = null, G = null, B = null;
  for (const [dT, dNubi, kVento, p] of CASI) {
    const s = parabrezza(ore, { dT: dT + (opz.dT || 0), dNubi, kVento }); if (!s.length) return null; if (!base) { base = s; G = new Float32Array(s.length); B = new Float32Array(s.length); }
    s.forEach((x, j) => { let m = x; for (let k = Math.max(0, j - 3); k <= Math.min(s.length - 1, j + 3); k++) if (s[k].coperto > m.coperto) m = s[k]; if (m.coperto > 10) { G[j] += p; B[j] += p * biancore(m); } });   // stessa mezz'ora di tolleranza usata per "prob"
    const f = s.filter((x) => x.t >= quando - 1800e3 && x.t <= quando + 1800e3), x = f.reduce((m, q) => q.coperto > (m?.coperto ?? -1) ? q : m, null); if (!x) return null;
    peso += p; if (x.coperto > 10) si += p; if (x.coperto > 60) spesso += p;
  }
  /* pg = quanto è probabile il ghiaccio in quel momento, pb = quanto è bianco il vetro quando c'è */
  base.forEach((x, j) => { x.pg = G[j] / peso; x.pb = G[j] ? B[j] / G[j] : 0; });
  return { serie: base, prob: si / peso, probSpesso: spesso / peso };
}

/* ---------- i panni ----------
   Quanta acqua evapora in un'ora da un panno steso (g/m²), con la formula di Penman: sole, aria secca e vento aiutano. */
export function asciuga({ T, ur, vento, sw }) {
  const u = Math.max(0.3, vento / 3.6 * 0.6), es = vapore(T) / 1000, dv = es * (1 - clamp(ur, 0, 100) / 100), D = 4098 * es / (237.3 + T) ** 2, g = 0.066, ra = 95 / Math.pow(u + 0.4, 0.6);
  return Math.max(0, (D * 0.35 * sw + 1206 * dv / ra) / (D + g) / 2.45e6 * 3600 * 1000 * 1.6 * 0.36);
}
export const ACQUA_PANNI = 450;                                               // g/m² dopo la centrifuga: conta la roba spessa (asciugamani, jeans, orli), l'ultima ad asciugare

/* ---------- la neve sui monti ----------
   Profilo di temperatura con la quota: paese, 925, 850, 700 hPa e poi −6,5 °C ogni 1000 m. nodi = [[quota, T], …] in ordine di quota */
export function tAQuota(nodi, z) {
  const n = nodi.length; if (z <= nodi[0][0]) return nodi[0][1] + (nodi[0][0] - z) * 0.0045;
  for (let i = 1; i < n; i++) if (z <= nodi[i][0]) { const [a, ta] = nodi[i - 1], [b, tb] = nodi[i]; return ta + (tb - ta) * (z - a) / Math.max(1, b - a); }
  return nodi[n - 1][1] - (z - nodi[n - 1][0]) * 0.0065;
}
export const PASSO_NEVE = 50, FASCE = 90;                                     // fasce di 50 m, dal mare a 4450 m
/* swe0: acqua contenuta nella neve (mm) per fascia, adesso. nodi(i), mm(i), sw(i) per ogni ora futura. Restituisce la quota neve ora per ora. */
export function evolviNeve(swe0, ore, z0) {
  const s = Float32Array.from(swe0), quota = [], paese = [], iz = clamp(Math.round(z0 / PASSO_NEVE), 0, FASCE - 1);
  for (const o of ore) {
    for (let k = 0; k < FASCE; k++) {
      const z = k * PASSO_NEVE, t = tAQuota(o.nodi, z);
      if (o.mm > 0.03) s[k] += o.mm * (1 + clamp((z - z0) / 1000, -0.2, 1.2) * 0.35) * liscio(1.7, 0.3, t);
      if (t > 0 && s[k] > 0) s[k] = Math.max(0, s[k] - (t * (2.6 + 3.2 * clamp(o.sw / 700)) + (t > 0 ? o.mm * 0.0125 * t * 24 : 0)) / 24);
    }
    quota.push(quotaNeve(s)); paese.push(s[iz]);
  }
  return { quota, paese };
}
export function quotaNeve(s) {                                                // la quota più bassa sopra la quale c'è neve dappertutto (almeno ~3 cm)
  let k = FASCE - 1; if (s[k] < 8) return null;
  while (k > 0 && s[k - 1] >= 8) k--;
  if (k === 0) return 0;
  const a = s[k - 1], b = s[k]; return (k - 1 + clamp((8 - a) / Math.max(0.01, b - a))) * PASSO_NEVE;
}
/* punti misurati dal modello: [[quota, neve in metri], …] → acqua per fascia */
export function neveDaPunti(punti, casa) {
  const p = punti.filter((x) => x[1] != null && x[0] != null).sort((a, b) => a[0] - b[0]), s = new Float32Array(FASCE); if (!p.length) return s;
  /* se a casa non c'è neve, la neve comincia più in alto di casa, anche quando i versanti qui sopra ne hanno tanta */
  if (casa && casa[1] < 0.01 && p[0][0] > casa[0] + 60 && p[0][1] - (p[0][0] - casa[0]) * 0.0006 > 0.02) p.unshift([casa[0] + 40, 0]);
  /* salendo la neve non diminuisce (il modello a volte salta): media mobile crescente */
  let m = 0; const q = p.map(([z, h]) => [z, h]); for (let i = 0; i < q.length; i++) { const v = i ? Math.max(m * 0.8, q[i][1]) : q[i][1]; m = Math.max(m, v); q[i][1] = v; }
  for (let k = 0; k < FASCE; k++) {
    const z = k * PASSO_NEVE; let h;
    if (z <= q[0][0]) h = Math.max(0, q[0][1] - (q[0][0] - z) * 0.0006);
    else if (z >= q[q.length - 1][0]) h = q[q.length - 1][1] + (q[q.length - 1][1] > 0.02 ? (z - q[q.length - 1][0]) * 0.0003 : 0);
    else { let i = 1; while (q[i][0] < z) i++; const [a, x] = q[i - 1], [b, y] = q[i]; h = x + (y - x) * (z - a) / Math.max(1, b - a); }
    s[k] = h * 100 * 2.6;                                                     // 1 cm di neve assestata ≈ 2,6 mm d'acqua
  }
  return s;
}
/* temperatura percepita non serve: arriva già da Open-Meteo. Direzioni del vento a parole. */
export const VENTI = ["nord", "nord-est", "est", "sud-est", "sud", "sud-ovest", "ovest", "nord-ovest"];
export const daDove = (g) => VENTI[Math.round(((g % 360) + 360) % 360 / 45) % 8];
