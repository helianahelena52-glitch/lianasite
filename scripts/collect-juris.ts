/**
 * Jurisprudência.
 *
 *   npm run juris -- stf                       # coleta súmulas e súmulas vinculantes do STF
 *   npm run juris -- stj VerbetesSTJ.pdf       # todas as súmulas do STJ, do PDF oficial (precisa do pdftotext)
 *   npm run juris -- import arquivo.txt [STJ]  # importa enunciados colados (um por linha)
 *
 * Formato de importação (o mesmo do protótipo):
 *   Súmula 297 do STJ: O Código de Defesa do Consumidor é aplicável às instituições financeiras. [cdc 3 §2]
 *   Súmula Vinculante 11: Só é lícito o uso de algemas em casos de resistência… [cf88 5 LXI]
 *   OJ 394 da SDI-1 do TST: …        Tema 1046 RG: …        Tema Repetitivo 1061: …
 *
 * STJ e TST bloqueiam acesso automatizado (HTTP 403 / desafio JavaScript); use a importação.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fetchBytes } from '../src/collect/planalto';
import { parsePasted, precedentId, type Court, type Precedent } from '../src/juris/precedents';
import { cleanStfText, parseStfDetail, parseStfList, STF_BASE } from '../src/juris/stf';
import { parseStjVerbetes } from '../src/juris/stj';

const [cmd, ...rest] = process.argv.slice(2);
const read = (f: string): Precedent[] => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : []);
const write = (f: string, list: Precedent[]) => writeFileSync(f, JSON.stringify(list.sort((a, b) => a.id.localeCompare(b.id, 'pt', { numeric: true })), null, 1));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function merge(old: Precedent[], incoming: Precedent[]): Precedent[] {
  const byId = new Map(old.map((p) => [p.id, p]));
  for (const p of incoming) {
    const o = byId.get(p.id);
    byId.set(p.id, o ? { ...o, ...p, source: o.source ?? p.source, text: p.text || o.text, refs: [...o.refs, ...p.refs.filter((r) => !o.refs.some((x) => x.unit === r.unit))] } : p);
  }
  return [...byId.values()];
}

if (cmd === 'stf') {
  const file = 'data/precedents/stf.json';
  const have = read(file);
  const out: Precedent[] = [];
  let blocked = false;
  for (const [base, kind] of [[30, 'sumula'], [26, 'sv']] as const) {
    let list;
    try {
      list = parseStfList(new TextDecoder().decode(await fetchBytes(`${STF_BASE}sumariosumulas.asp?base=${base}`, 1)));
    } catch (e) {
      console.error(`✗ lista base=${base}: ${(e as Error).message}`);
      blocked = true;
      continue;
    }
    console.log(`lista ${kind}: ${list.length} enunciados`);
    for (const it of list) {
      const id = precedentId('STF', kind, it.number);
      const old = have.find((p) => p.id === id);
      const p: Precedent = { id, court: 'STF', kind, number: it.number, text: old?.text ?? '', status: it.status, source: it.url, refs: old?.refs ?? [] };
      if (!p.text && !blocked) {
        try {
          const d = parseStfDetail(new TextDecoder().decode(await fetchBytes(it.url, 1)), it.number);
          if (d.text) p.text = d.text;
          if (d.status) p.status = d.status;
          await sleep(3000);
        } catch (e) {
          console.error(`✗ ${id}: ${(e as Error).message} — parando para não piorar o bloqueio`);
          blocked = true;
        }
      }
      // Limpa também o que veio de coletas anteriores; a situação já conhecida não volta para "vigente".
      const clean = cleanStfText(p.text);
      p.text = clean.text;
      if (clean.status) p.status = clean.status;
      else if (p.status === 'vigente' && old && old.status !== 'vigente') p.status = old.status;
      out.push(p);
    }
  }
  // merge() mantém o texto antigo quando o novo está vazio: por isso a limpeza também tira o que ficou sem enunciado.
  const empty = new Set(out.filter((p) => !p.text).map((p) => p.id));
  const merged = merge(have, out).filter((p) => p.text && !empty.has(p.id));
  write(file, merged);
  console.log(`${merged.length} enunciados do STF com texto em ${file}${blocked ? ' (coleta interrompida por bloqueio do servidor)' : ''}`);
  if (blocked) process.exitCode = 2;
} else if (cmd === 'stj') {
  const [src] = rest;
  if (!src) throw new Error('uso: npm run juris -- stj VerbetesSTJ.pdf');
  const text = src.toLowerCase().endsWith('.pdf') ? execFileSync('pdftotext', ['-raw', src, '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }) : readFileSync(src, 'utf8');
  const incoming = parseStjVerbetes(text);
  if (!incoming.length) throw new Error('nenhuma súmula reconhecida no arquivo');
  const have = new Set(incoming.map((p) => p.number));
  const missing = Array.from({ length: Math.max(...have) }, (_, i) => i + 1).filter((n) => !have.has(n));
  const file = 'data/precedents/stj.json';
  write(file, merge(read(file), incoming));
  console.log(`${incoming.length} súmulas do STJ em ${file} (${incoming.filter((p) => p.status !== 'vigente').length} canceladas ou revogadas)`);
  if (missing.length) console.log(`atenção: faltam os números ${missing.join(', ')}`);
} else if (cmd === 'import') {
  const [src, court] = rest;
  if (!src) throw new Error('uso: npm run juris -- import arquivo.txt [STF|STJ|TST]');
  const incoming = parsePasted(readFileSync(src, 'utf8'), (court as Court) || 'STJ');
  const file = 'data/precedents/manual.json';
  write(file, merge(read(file), incoming.map((p) => ({ ...p, source: p.source ?? 'importação manual' }))));
  console.log(`${incoming.length} enunciado(s) importado(s) para ${file}`);
} else {
  console.log('uso: npm run juris -- stf | stj arquivo.pdf | import arquivo.txt [tribunal]');
  process.exitCode = 1;
}
