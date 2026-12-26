/* MeteoAle 2 · Rumore
   La stessa tavola di numeri a caso usata dalla scheda grafica (panorama.js) e dal calcolo degli alberi (orizzonte.js):
   così gli alberi disegnati uno per uno stanno proprio dove il terreno è colorato a bosco. */
export const LATO = 256;
export function tavola() {
  const n = new Uint8Array(LATO * LATO * 4); let s = 1234567;
  for (let i = 0; i < n.length; i++) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; n[i] = s >> 16; }
  return n;
}
let T = null;
export function n1(x, y) {
  T = T || tavola();
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = i & 255, b = (i + 1) & 255, c = (j & 255) * 256, d = ((j + 1) & 255) * 256;
  return ((T[(c + a) * 4] * (1 - u) + T[(c + b) * 4] * u) * (1 - v) + (T[(d + a) * 4] * (1 - u) + T[(d + b) * 4] * u) * v) / 255;
}
