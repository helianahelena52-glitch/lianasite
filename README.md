# Vade Mecum Vivo

Legislação brasileira com **as remissões abertas ao lado**. Quando o texto diz "conforme o inciso I do § 1º deste artigo" ou "nos termos do art. 373, § 1º, do CPC", o dispositivo citado aparece na margem (ou logo abaixo, no celular), sem você precisar voltar páginas ou trocar de lei. Além disso: checklist de leitura, flashcards com repetição espaçada e questões geradas da letra da lei.

> **Status:** etapa 1 de 6 concluída (parser e motor de remissões com testes), com as 41 leis do catálogo já coletadas em `data/laws/`. Veja [o plano](#plano-de-etapas).

## Como rodar

Requisitos: Node 20+.

```bash
npm install
npm test              # suíte do parser e do motor de remissões
npm run typecheck
```

## Coletar leis

O coletor baixa a página oficial de cada lei no Planalto, decodifica windows-1252, **descarta o texto tachado** (`<strike>`, `<s>`, `<del>`, `text-decoration: line-through`), roda o parser e grava o resultado em `data/laws/<id>.json`.

```bash
npm run collect                     # todas as leis do catálogo
npm run collect -- cdc cf88         # só algumas
npm run collect -- --offline cdc    # reprocessa o HTML já baixado (data/raw/)
```

> Atrás de um proxy HTTP (ambientes corporativos, sandboxes), o `fetch` do Node só usa o proxy com `NODE_USE_ENV_PROXY=1 npm run collect` (Node ≥ 22.21).

Defeitos do HTML oficial que o coletor já trata: `</body></html>` no meio da página (CF), `<body>` depois do conteúdo e codificação UTF-16 (Lei Maria da Penha), lei que é anexo do decreto que a aprova (CLT — `annexBody: true` no catálogo), rótulos que sobram de texto tachado, artigos inteiramente tachados (viram marcador "Revogado"), inciso sem travessão e "§ 1º - O…" confundido com "§ 1º-O".

### Acrescentar uma lei

Inclua uma entrada em [`src/core/catalog.ts`](src/core/catalog.ts):

```ts
{ id: 'lsa', short: 'LSA', title: 'Lei das Sociedades por Ações (Lei nº 6.404/1976)', kind: 'lei', number: '6404', year: 1976,
  url: 'https://www.planalto.gov.br/ccivil_03/leis/l6404consol.htm', aliases: ['Lei das Sociedades por Ações', 'LSA'] },
```

e rode `npm run collect -- lsa`. A partir daí, qualquer lei que cite "Lei nº 6.404" ou "Lei das Sociedades por Ações" passa a ter a remissão resolvida.

## Arquitetura (até aqui)

```
src/core/            lógica pura, roda no navegador e no Node
  types.ts           tipos (lei, artigo, parágrafo, inciso, alínea, remissão)
  text.ts            normalização, notas de alteração, numerais romanos
  ids.ts             ids estáveis de dispositivo (cdc:art18:p1:iI)
  html.ts            HTML do Planalto → texto (remove tachado)
  parser.ts          texto → estrutura (Parte/Livro/Título/Capítulo/Seção → artigo → § → inciso → alínea)
  catalog.ts         acervo: id, número, URL oficial e nomes/siglas pelos quais cada lei é citada
  refs.ts            motor de remissões — reconhecimento
  resolve.ts         motor de remissões — resolução (liga ao dispositivo ou explica por que não deu)
src/collect/         coleta (Node): download + conversão
scripts/collect.ts   CLI de coleta
scripts/dev/         ferramentas de diagnóstico (relatório de remissões, sanidade estrutural…)
data/laws/           leis coletadas (JSON)
tests/               Vitest
```

### Ids estáveis

Cada dispositivo tem um id que só depende da sua numeração, então o progresso (lido, grifos, flashcards) sobrevive a mudanças de redação:

| id | dispositivo |
|---|---|
| `cdc:art18` | CDC, art. 18 (caput) |
| `cdc:art18:p1:iI` | CDC, art. 18, § 1º, I |
| `cdc:art2:pu` | CDC, art. 2º, parágrafo único |
| `cf88:art7:iXXIX:aa` | CF, art. 7º, XXIX, a |
| `cf88:adct:art10` | CF, ADCT, art. 10 |
| `cpc:art1015` | CPC, art. 1.015 |

### O que o motor de remissões reconhece

- `art.`, `arts.`, `artigo(s)`, `§`, `§§`, `parágrafo(s)`, `parágrafo único`, `caput`, `inciso(s)`, `alínea(s)` (com ou sem aspas)
- relativas: `deste artigo`, `artigo anterior/antecedente/seguinte`, `parágrafo anterior`, `do referido/mesmo artigo`
- as duas ordens: `inciso I do § 1º do art. 18` e `art. 18, § 1º, I`
- listas e intervalos: `incisos II e III`, `§§ 1º e 2º`, `arts. 1º a 5º`, `incisos I a IV`, `arts. 39, § 4º, 57, § 7º, 150, II, 153, III, e 153, § 2º, I`
- números com ponto (`art. 1.015`), com letra (`art. 54-A`, `§ 2º-B`) e ordinais `º`, `°` e `o`
- a lei citada: `desta Lei`, `deste Código`, `da Constituição Federal`, `do ADCT`, `de suas Disposições Transitórias`, siglas (CDC, CPC, CC, CP, CPP, CLT, CTN, ECA, LINDB…), nomes (`Código de Defesa do Consumidor`, `Lei Maria da Penha`…) e `Lei nº 8.078, de 11 de setembro de 1990` (liga pelo número e espécie: Lei, Lei Complementar, Decreto-Lei…)
- alíneas direto no caput ou no parágrafo, sem inciso (CLT, art. 482)
- não confunde prazos com artigos (`art. 10, 15 dias`) nem a "Constituição de 1967" com a de 1988

Regras de resolução:

- inciso sem parágrafo indicado: procura no caput, depois no parágrafo em que o texto está, depois nos demais
- alínea sem inciso indicado: procura no inciso em que o texto está, depois nos demais
- dentro do ADCT, `art. 233` sem lei indicada cai no corpo permanente da CF quando o ADCT não tem esse artigo
- parágrafo único que uma emenda renumerou para § 1º é ligado ao § 1º
- lei fora do acervo, ou dispositivo inexistente: o alvo volta com `ok: false`, rótulo e explicação (vira link pontilhado no leitor)

## Testes

`npm test` roda:

- **116 frases reais** de CDC, CF, CPC, CC, CP, CPP, ECA, LIA e Lei 9.099, cada uma com os dispositivos que devem ser reconhecidos e o id resolvido nas leis coletadas (`tests/refs.cases.ts`, conferidas manualmente)
- formas específicas de citação, leis citadas e frases que **não** devem gerar remissão
- regras de resolução (ordem de busca do inciso, artigo anterior, ADCT, lei fora do acervo…)
- parser: estrutura, notas, versões antigas repetidas, texto citado entre aspas, tachado, HTML malformado do Planalto, ADCT, decodificação
- integração com as leis reais coletadas (CDC arts. 1–119, CF arts. 1–250 + ADCT, CPC arts. 1–1.072 sem buracos)

São 226 testes no total.

Para medir a qualidade em todas as leis coletadas:

```bash
npm run refs:report
```

Resultado atual nas 41 leis: **97,5%** das 9.144 remissões para leis do acervo resolvem (outras 328 apontam para leis ainda fora do catálogo e viram link pontilhado). O que sobra é, em boa parte, texto que cita redação antiga (ex.: "art. 155, I, "a"" da versão anterior da CF) e dois padrões a tratar na etapa 2:

- lei declarada no caput valendo para os incisos (Lei 8.072, art. 1º: "todos tipificados no … Código Penal: I - homicídio (art. 121)")
- "o disposto no art. 16 e as regras do art. 77 da Constituição" (o primeiro artigo fica sem lei; registrado como limitação conhecida no teste)

## Plano de etapas

1. ✅ **Parser e motor de remissões com testes**
2. Coleta completa e banco: todas as leis do catálogo, metadados do LexML, remissões pré-calculadas, histórico de alterações por artigo, coleta semanal (GitHub Actions), jurisprudência (súmulas STF/STJ/TST, teses)
3. Leitor (Next.js, páginas estáticas, sumário, busca, remissões na margem e em pop-up)
4. Checklist de leitura (progresso, meta diária, sequência de dias)
5. Flashcards (FSRS/SM-2) e questões (Cebraspe, múltipla escolha, simulados)
6. Contas e sincronização (Supabase), PWA offline

## Fonte e licença do conteúdo

Leis federais são de domínio público (Lei nº 9.610/1998, art. 8º, IV). O texto vem das páginas oficiais do Planalto (`planalto.gov.br/ccivil_03`), cujo link é guardado e exibido em cada lei. Confira sempre a fonte oficial.
