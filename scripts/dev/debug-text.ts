import { readFileSync } from 'node:fs';
import { DOMParser } from 'linkedom';
import { decodePage, htmlToText, preparePlanaltoHtml } from '../../src/core/html';
const html = decodePage(readFileSync(process.argv[2]));
console.log(htmlToText(new DOMParser().parseFromString(preparePlanaltoHtml(html), 'text/html') as any));
