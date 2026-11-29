import type { RefItem } from '../src/core/types';
/** Forma compacta de um item reconhecido: "cf88 a5 iXXXII", "self a18 p1 iI", "acur p1". */
export function fmtItem(it: RefItem): string {
  const p: string[] = [];
  const l = it.law;
  if (l) p.push(l.self ? 'self' : l.unknown ? '?' : l.id ? l.id + (l.ns ? '/' + l.ns : '') : (l.kind ?? 'lei') + l.num);
  if (it.art) p.push('a' + it.art);
  if (it.par) p.push('p' + it.par);
  if (it.inc) p.push('i' + it.inc);
  if (it.al) p.push('al' + it.al);
  return p.join(' ');
}
