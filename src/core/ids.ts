/**
 * Ids estáveis de dispositivo.
 *
 *   cdc:art18            caput do art. 18 do CDC
 *   cdc:art18:p1         § 1º
 *   cdc:art18:p1:iI      inciso I do § 1º
 *   cdc:art6:iIII        inciso III do caput
 *   cf88:art5:iLXXVIII
 *   cf88:art7:iXXIX:aa   alínea a
 *   cdc:art2:pu          parágrafo único
 *   cf88:adct:art10      art. 10 do ADCT
 *   cpc:art1015          art. 1.015 (sem ponto)
 *   cc:art54-A           artigo com letra
 *
 * O id só depende da numeração do dispositivo, então sobrevive a mudanças de redação.
 */

export interface UnitPath {
  law: string;
  ns?: string;
  art: string;
  par?: string | null;
  inc?: string | null;
  al?: string | null;
}

/** Converte "ADCT-10" em { ns: "ADCT", art: "10" }. */
export function splitArtKey(key: string): { ns: string; art: string } {
  const m = /^([A-Z]+)-(\d.*)$/.exec(key);
  return m ? { ns: m[1], art: m[2] } : { ns: '', art: key };
}

export function unitId(p: UnitPath): string {
  let { ns = '', art } = p;
  if (!ns) ({ ns, art } = splitArtKey(art));
  let id = p.law + (ns ? ':' + ns.toLowerCase() : '') + ':art' + art.replace(/\./g, '');
  if (p.par) id += p.par === 'pu' ? ':pu' : ':p' + p.par;
  if (p.inc) id += ':i' + p.inc;
  if (p.al) id += ':a' + p.al;
  return id;
}

export function parseUnitId(id: string): UnitPath | null {
  const m = /^([a-z0-9_]+)(?::([a-z]+))?:art([0-9]+(?:-[A-Z]+)?(?:_\d+)?)(?::(pu|p[0-9]+(?:-[A-Z]+)?))?(?::i([IVXLCDM]+(?:-[A-Z]+)?))?(?::a([a-z]))?$/.exec(id);
  if (!m) return null;
  return {
    law: m[1],
    ns: m[2] ? m[2].toUpperCase() : '',
    art: m[3],
    par: m[4] ? (m[4] === 'pu' ? 'pu' : m[4].slice(1)) : null,
    inc: m[5] ?? null,
    al: m[6] ?? null,
  };
}

/** Chave do artigo dentro da lei ("ADCT-10" ou "18"). */
export const artKeyOf = (p: UnitPath): string => (p.ns ? p.ns + '-' : '') + p.art;

/** Id do artigo inteiro a partir de qualquer dispositivo. */
export function articleIdOf(id: string): string | null {
  const p = parseUnitId(id);
  return p ? unitId({ law: p.law, ns: p.ns, art: p.art }) : null;
}
