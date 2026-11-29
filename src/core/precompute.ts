/**
 * Pré-cálculo das remissões de uma lei (feito na coleta e gravado no banco),
 * para que a leitura seja instantânea.
 */
import { recognizer, type Recognizer } from './refs';
import { resolve, type LawRepo } from './resolve';
import type { IndexedLaw, RefContext, RefLawSpec } from './types';
import { flattenLaw, type Unit } from './units';

export interface RefRow {
  /** Dispositivo que cita. */
  src: string;
  /** Posição do trecho no texto (sem notas) do dispositivo citante. */
  start: number;
  end: number;
  snippet: string;
  /** Dispositivo citado (null quando não resolveu). */
  dst: string | null;
  dstLaw: string | null;
  label: string;
  /** Motivo quando não resolveu (law-not-in-collection, art-not-found…). */
  reason: string | null;
}

/**
 * Lei declarada no caput, que vale para os incisos/alíneas:
 * "São considerados hediondos os seguintes crimes, todos tipificados no Decreto-Lei nº 2.848… - Código Penal…:"
 */
export function declaredLaw(caput: string, selfId: string, rec: Recognizer = recognizer()): RefLawSpec | undefined {
  if (!/:\s*$/.test(caput)) return undefined;
  const m = rec.lawMentions(caput).filter((s) => !s.self && s.id !== selfId);
  if (!m.length) return undefined;
  // Ao citar número e nome ("Decreto-Lei nº 2.848… - Código Penal") vale o primeiro; ambos apontam para a mesma lei.
  return /(tipificad|previst|definid|descrit|elencad|enumerad|constantes?)\w*\s+n[ao]s?\s/i.test(caput) ? m[0] : undefined;
}

export function computeLawRefs(law: IndexedLaw, repo: LawRepo, units: Unit[] = flattenLaw(law), rec: Recognizer = recognizer()): RefRow[] {
  const rows: RefRow[] = [];
  const declared = new Map<string, RefLawSpec | undefined>();
  for (const a of law.arts) declared.set(a.key, declaredLaw(a.text, law.id, rec));
  for (const u of units) {
    if (!u.text) continue;
    const art = law.artMap[u.artKey];
    const ctx: RefContext = { law: law.id, art: u.artKey, ns: art?.ns, par: u.par, inc: u.inc, defaultLaw: u.kind === 'art' ? undefined : declared.get(u.artKey) };
    for (const sp of rec.scan(u.text)) {
      const snippet = u.text.slice(sp.start, sp.end);
      for (const it of sp.items) {
        const t = resolve(it, ctx, repo);
        rows.push({
          src: u.id, start: sp.start, end: sp.end, snippet,
          dst: t.ok ? t.unitId : null,
          dstLaw: t.ok ? t.lawId : t.lawId ?? null,
          label: t.label,
          reason: t.ok ? null : t.reason,
        });
      }
    }
  }
  return rows;
}
