import { DatabaseSync } from 'node:sqlite';
import { search } from '../../src/db/search';
const db = new DatabaseSync('data/vademecum.sqlite');
for (const q of ['inversao do onus da prova', '"repetição do indébito"', 'trinta dias lei:cdc', 'instituicoes financeiras tipo:sumula', 'justa causa improbidade lei:clt'])
  console.log(q, '→', search(db, q, 3).map(h => h.label + ' | ' + h.snippet.slice(0, 70)));
console.log(db.prepare("select snippet,label,reason from refs where src='cdc:art18:p4'").all());
