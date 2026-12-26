/* MeteoAle 2 · Senza internet
   Tiene sul telefono tutti i file dell'app, così si apre subito anche senza rete. Ogni versione sta in un deposito suo e si cambia tutta
   insieme: la pagina usa sempre file della stessa versione. La versione nuova si scarica in silenzio e parte quando l'app non è in uso. */
const VERSIONE = "15-202612261626";
const DEPOSITO = "meteoale2-" + VERSIONE, LIBRERIE = "meteoale2-librerie";
const FILE = ["./", "stile.css", "app.js", "stato.js", "dati.js", "fisica.js", "astri.js", "luce.js", "rumore.js", "parole.js", "grafici.js", "icone.js", "nastro.js", "fogli.js", "panorama.js", "primopiano.js", "orizzonte.js", "orizzonte-worker.js", "nomi.js", "radar.js", "radar-giorni.js", "radar-worker.js", "manifest.webmanifest", "icona-180.png", "icona-192.png", "icona-512.png"];

self.addEventListener("install", (e) => {
  /* "reload" salta la memoria del browser: GitHub fa tenere i file dieci minuti e potrebbero essere quelli vecchi */
  e.waitUntil(caches.open(DEPOSITO).then((c) => Promise.all(FILE.map(async (f) => { const r = await fetch(new Request(f, { cache: "reload" })); if (!r.ok) throw new Error(f + " " + r.status); await c.put(f, r); }))));
});
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith("meteoale2-") && x !== DEPOSITO && x !== LIBRERIE).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener("message", (e) => { if (e.data === "avanti") self.skipWaiting(); });

self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url); if (r.method !== "GET") return;
  if (u.origin === location.origin) {
    if (!u.href.startsWith(self.registration.scope)) return; const pagina = r.mode === "navigate", nome = pagina ? "./" : u.origin + u.pathname;
    e.respondWith(caches.open(DEPOSITO).then((c) => c.match(nome)).then((x) => x || fetch(r)).catch(() => fetch(r))); return;
  }
  /* la libreria della mappa ha il numero di versione nell'indirizzo: una volta scaricata non cambia più */
  if (u.hostname === "cdn.jsdelivr.net") e.respondWith(caches.open(LIBRERIE).then(async (c) => { const x = await c.match(r.url); if (x) return x; const n = await fetch(r); if (n.ok && n.type === "cors") { for (const k of await c.keys()) if (k.url !== r.url) c.delete(k); c.put(r.url, n.clone()); } return n; }).catch(() => fetch(r)));
});
