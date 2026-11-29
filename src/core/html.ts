/**
 * Conversão do HTML do Planalto em texto linha a linha.
 * Funciona com o DOMParser do navegador ou com o do linkedom (Node).
 */

/** Decodifica bytes de uma página do Planalto (quase sempre windows-1252; às vezes UTF-8). */
export function decodePage(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  // BOM: algumas páginas do Planalto (ex.: Lei Maria da Penha) estão em UTF-16.
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.slice(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.slice(2));
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder('utf-8').decode(bytes.slice(3));
  const head = new TextDecoder('latin1').decode(bytes.slice(0, 4096));
  const cs = /charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1]?.toLowerCase();
  if (cs === 'utf-8' || cs === 'utf8') {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      /* cai para windows-1252 */
    }
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/**
 * Limpa defeitos comuns do HTML do Planalto antes de montar o DOM.
 * Ex.: a página da CF tem `</body></html>` no meio do texto (o navegador ignora; parsers simples param ali).
 */
export function preparePlanaltoHtml(html: string): string {
  let seenBody = false;
  if (!/<body\b/i.test(html)) html = '<html><body>' + html + '</body></html>';
  return html
    .replace(/<\/(?:body|html)\s*>/gi, ' ')
    .replace(/<body\b[^>]*>/gi, (m) => (seenBody ? ' ' : ((seenBody = true), m)))
    .replace(/<!--[\s\S]*?-->/g, ' ');
}

type DocLike = { body: Element | null; documentElement: Element; querySelectorAll(s: string): ArrayLike<Element> };

const BLOCK = /^(P|DIV|H[1-6]|LI|TR|TABLE|BLOCKQUOTE|CENTER|UL|OL|SECTION|ARTICLE|HEADER|FOOTER|DD|DT|TD|TH)$/;

/**
 * Remove o texto tachado (revogado) e devolve o texto com uma linha por bloco.
 * `<strike>`, `<s>`, `<del>` e qualquer elemento com `text-decoration: line-through`.
 */
export function htmlToText(doc: DocLike): string {
  const kill = (sel: string, test?: (e: Element) => boolean) => {
    const list = Array.from(doc.querySelectorAll(sel));
    for (const e of list) if (!test || test(e)) e.parentNode?.removeChild(e);
  };
  kill('script,style,strike,s,del,title,meta,link');
  kill('[style]', (e) => /line-through/i.test(e.getAttribute('style') || ''));
  const out: string[] = [];
  const walk = (n: Node) => {
    for (const c of Array.from(n.childNodes)) {
      if (c.nodeType === 3) out.push((c.nodeValue || '').replace(/\s+/g, ' '));
      else if (c.nodeType === 1) {
        const tag = (c as Element).tagName.toUpperCase();
        if (tag === 'BR') {
          out.push('\n');
          continue;
        }
        const b = BLOCK.test(tag);
        if (b) out.push('\n');
        walk(c);
        if (b) out.push('\n');
      }
    }
  };
  // O documento inteiro, não só o body: há páginas com o <body> no meio do conteúdo.
  walk(doc.documentElement as unknown as Node);
  return out
    .join('')
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}
