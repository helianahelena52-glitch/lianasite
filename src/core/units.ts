/**
 * "Achata" a lei estruturada em dispositivos (linhas da tabela `units`):
 * caput, parágrafos, incisos, alíneas e itens, cada um com id estável, rótulo, ordem e pai.
 */
import { unitId } from './ids';
import { artDisplay, parDisplay } from './text';
import type { Alinea, Artigo, Inciso, ParsedLaw } from './types';

export type UnitKind = 'art' | 'par' | 'inc' | 'al' | 'item';

export interface Unit {
  id: string;
  lawId: string;
  artKey: string;
  kind: UnitKind;
  /** Rótulo curto como aparece no texto ("Art. 18", "§ 1º", "I", "a)", "1."). */
  label: string;
  /** Rótulo completo para citação ("CDC, art. 18, § 1º, I"). */
  cite: string;
  text: string;
  notes: string[];
  /** Ordem global na lei (para paginação e "continuar de onde parou"). */
  ord: number;
  parentId: string | null;
  /** Par/inc a que pertence (para o contexto das remissões). */
  par: string | null;
  inc: string | null;
  /** Índices em law.items dos títulos/capítulos acima. */
  path: number[];
  revoked: boolean;
}

export function citeLabel(short: string, artKey: string, par?: string | null, inc?: string | null, al?: string | null, item?: string | null): string {
  const adct = /^ADCT-/.test(artKey);
  let s = short + (adct ? ', ADCT' : '') + ', art. ' + artDisplay(adct ? artKey.slice(5) : artKey);
  if (par) s += ', ' + parDisplay(par);
  if (inc) s += ', ' + inc;
  if (al) s += ', ' + al + ')';
  if (item) s += ', item ' + item;
  return s;
}

export function flattenLaw(law: ParsedLaw): Unit[] {
  const out: Unit[] = [];
  let ord = 0;
  const dead = (t: string) => /^\(?\s*(revogad|vetad|suprimid)/i.test(t);
  for (const x of law.items) {
    if (x.t !== 'a') continue;
    const a = x as Artigo;
    const path = a.path ?? [];
    const base = { lawId: law.id, artKey: a.key, path };
    const artId = unitId({ law: law.id, art: a.key });
    out.push({ ...base, id: artId, kind: 'art', label: a.label, cite: citeLabel(law.short, a.key), text: a.text, notes: a.notes, ord: ord++, parentId: null, par: null, inc: null, revoked: !!a.revoked || dead(a.text) });

    const alineas = (list: Alinea[] | undefined, parent: string, par: string | null, inc: string | null) => {
      for (const al of list ?? []) {
        const id = unitId({ law: law.id, art: a.key, par, inc, al: al.n });
        out.push({ ...base, id, kind: 'al', label: al.n + ')', cite: citeLabel(law.short, a.key, par, inc, al.n), text: al.text, notes: al.notes, ord: ord++, parentId: parent, par, inc, revoked: dead(al.text) });
        for (const it of al.items ?? [])
          out.push({ ...base, id: id + ':n' + it.n, kind: 'item', label: it.n + '.', cite: citeLabel(law.short, a.key, par, inc, al.n, it.n), text: it.text, notes: it.notes, ord: ord++, parentId: id, par, inc, revoked: dead(it.text) });
      }
    };
    const incisos = (list: Inciso[], parent: string, par: string | null) => {
      for (const i of list) {
        const id = unitId({ law: law.id, art: a.key, par, inc: i.n });
        out.push({ ...base, id, kind: 'inc', label: i.n, cite: citeLabel(law.short, a.key, par, i.n), text: i.text, notes: i.notes, ord: ord++, parentId: parent, par, inc: i.n, revoked: dead(i.text) });
        alineas(i.al, id, par, i.n);
      }
    };
    incisos(a.inc, artId, null);
    alineas(a.al, artId, null, null);
    for (const p of a.par) {
      const id = unitId({ law: law.id, art: a.key, par: p.n });
      out.push({ ...base, id, kind: 'par', label: p.label, cite: citeLabel(law.short, a.key, p.n), text: p.text, notes: p.notes, ord: ord++, parentId: artId, par: p.n, inc: null, revoked: dead(p.text) });
      incisos(p.inc, id, p.n);
      alineas(p.al, id, p.n, null);
    }
  }
  return out;
}
