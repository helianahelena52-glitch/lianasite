/** Gera public/data a partir de data/ (roda antes do build do site). */
import { exportSite } from '../src/site/export';
const t0 = Date.now();
const s = exportSite('data', 'public/data');
console.log(`public/data: ${s.laws} leis, ${s.chunks} blocos, ${(s.bytes / 1e6).toFixed(1)} MB — ${Date.now() - t0} ms`);
