# Vade Mecum Vivo

Legislação brasileira com **as remissões abertas ao lado**. Quando o texto diz "conforme o inciso I do § 1º deste artigo" ou "nos termos do art. 373, § 1º, do CPC", o dispositivo citado aparece na margem (ou logo abaixo, no celular), sem você precisar voltar páginas ou trocar de lei. Além disso: checklist de leitura, flashcards com repetição espaçada e questões geradas da letra da lei.

> **Status:** etapas 1 a 6 implementadas: parser e motor de remissões; coleta, banco, histórico e jurisprudência; leitor (Next.js, páginas estáticas); checklist; flashcards e questões; armazenamento no IndexedDB, backup, PWA offline e sincronização com o Supabase (pronta; falta ligar com as chaves do projeto). Veja [o plano](#plano-de-etapas).

## Como rodar

Requisitos: Node 22.13+ (o banco usa o SQLite embutido no Node, `node:sqlite`).

```bash
npm install
npm run dev           # site em http://localhost:3000 (gera public/data antes)
npm test              # testes unitários (parser, remissões, coleta, banco, busca, jurisprudência, dados do site, contraste)
npm run lint
npm run typecheck
npm run build         # gera public/data e o site estático em out/
npm run test:e2e      # testes no navegador (Playwright) sobre out/
npm run db:build      # monta data/vademecum.sqlite a partir de data/
```

## Publicar (Vercel)

O site é 100% estático (`output: 'export'`): cada lei vira uma página gerada no build, e o texto completo fica em blocos JSON em `public/data/` (gerados de `data/` por `npm run site:data`, que roda antes do `next build`).

1. Envie o repositório para o GitHub.
2. Em vercel.com → *Add New Project* → importe o repositório. O Vercel detecta Next.js; o comando de build é `npm run build` (que também gera o service worker do PWA).
3. Node 22.13 ou mais novo (definido em `package.json` → `engines`).
4. Opcional — contas e sincronização: em *Settings → Environment Variables*, defina as variáveis da seção [Contas e sincronização](#contas-e-sincronização-supabase). Sem elas o site funciona normalmente, só que sem login.

As variáveis disponíveis estão em [`.env.example`](.env.example). O endereço usado no `sitemap.xml` é detectado na Vercel (ou definido em `NEXT_PUBLIC_SITE_URL`), e `NEXT_PUBLIC_CONTACT_EMAIL` mostra um contato na [política de privacidade](app/privacidade/page.tsx) — revise o texto dela antes de publicar.

A cada coleta semanal que altera `data/`, o Vercel publica de novo automaticamente.

## Contas e sincronização (Supabase)

Sem conta, tudo funciona no navegador (IndexedDB), com backup em arquivo em **Conta e backup**. Com conta, o progresso (lidos, anotações, grifos, favoritos, flashcards, respostas, questões próprias, preferências) sincroniza entre aparelhos.

Como funciona: cada item do progresso é um registro na tabela `user_records`; entre aparelhos vence a alteração mais recente de cada item (o banco recusa gravar uma versão mais antiga por cima de uma mais nova). As mudanças feitas offline ficam numa fila e sobem quando a conexão volta. Na primeira entrada numa conta, o que está na conta é baixado e o que só existe no aparelho é enviado. Cada pessoa só enxerga os próprios registros (Row Level Security).

Em **Conta e backup**, a pessoa pode excluir a própria conta e os registros guardados no servidor (função `delete_own_account` do esquema; quem já tinha rodado o SQL precisa rodá-lo de novo).

Para ligar:

1. Crie um projeto gratuito em supabase.com (região São Paulo).
2. No **SQL Editor**, cole e rode [`supabase/schema.sql`](supabase/schema.sql).
3. Em **Authentication → URL Configuration**, coloque o endereço do site em *Site URL* (ex.: `https://seu-site.vercel.app`) e acrescente `https://seu-site.vercel.app/conta/` e `http://localhost:3000/conta/` em *Redirect URLs*.
4. Defina no Vercel (e num arquivo `.env.local` para rodar localmente):
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...   (ou a "anon public key")
   ```
   Essas duas são públicas por natureza. **Nunca** use a *service_role* / *secret key* no site.
5. Opcional — entrar por código além do link: em **Authentication → Emails → Magic Link**, inclua `{{ .Token }}` no texto do e-mail.
6. Opcional — Google: crie um cliente OAuth no Google Cloud (tipo "Aplicativo da Web", com a URL de callback que o Supabase mostra em **Authentication → Providers → Google**), cole o Client ID e o Secret lá e defina `NEXT_PUBLIC_SUPABASE_GOOGLE=1`.

## Aplicativo (PWA) e uso offline

O site é instalável no celular e no computador ("Adicionar à tela inicial" / "Instalar app"). O service worker guarda o app (cerca de 2 MB) na primeira visita; cada lei aberta fica guardada para leitura offline, e em **Conta e backup → Leis para ler offline** dá para baixar leis inteiras — texto, remissões, busca, flashcards e questões funcionam sem internet. Os textos são renovados em segundo plano quando há conexão.

## Leitor

- **Remissões:** cada dispositivo citado aparece na margem direita (no celular, logo abaixo do artigo) e num pop-up ao passar o mouse, tocar ou apertar Enter; "Ir ao texto" leva ao dispositivo, inclusive em outra lei. Remissão não resolvida fica pontilhada, com a explicação. Em artigos longos a margem acompanha a leitura.
- **Jurisprudência** ligada ao artigo aparece na margem, abaixo das remissões (canceladas/superadas riscadas).
- **Sumário** (Parte/Livro/Título/Capítulo/Seção) com a contagem de lidos por seção; **ir para o artigo** (`18`, `1.015`, `54-A`, `ADCT 10`); **busca dentro da lei** (acentos ignorados, "aspas" para frase exata).
- **Carregamento progressivo:** a página traz o sumário e o primeiro bloco; o resto vem em blocos de ~140 dispositivos conforme a leitura avança (ou ao pular para um artigo), nos dois sentidos.
- **Leitura confortável:** fonte serifada, tamanho ajustável, tema claro/escuro (ou do sistema), modo foco.
- **Estudo:** marcar como lido (com progresso na lei e nas seções, "marcar lei inteira", "continuar de onde parou"), grifos em 4 cores (selecione o texto), anotações por dispositivo, favoritos e "mais cobrado". Fica no navegador (IndexedDB), com backup em arquivo e sincronização opcional.
- **Checklist** (`/estudo`, "Meu estudo"): artigos lidos hoje × meta diária (ajustável), sequência de dias batendo a meta e o recorde, total lido no acervo, progresso por lei (por seção, no sumário de cada lei), "continuar de onde parou", lidos recentemente e o painel do que foi lido por semana (esta semana por dia, com a linha da meta, e as últimas 12 semanas; cada coluna com dica no mouse e no teclado, e a versão em tabela). Artigos marcados com "marcar lei inteira" contam no progresso, mas não na meta do dia nem na sequência — são leituras feitas antes.
- **Flashcards** (`/flashcards`): repetição espaçada com FSRS 4.5 (parâmetros padrão, retenção de 90%). Cartões de lacuna (prazo, número, palavra-chave ou sujeito), frente/verso (dispositivo → texto) e súmula (número ↔ enunciado). Escopo: lei, título/capítulo/seção, só lidos, só favoritos e mais cobrados, só errados. Limite de cartões novos por dia, prévia do intervalo em cada botão, atalhos de teclado (espaço, 1–4), editar ou suspender cartões, criar cartões próprios.
- **Questões** (`/questoes`): certo/errado no estilo Cebraspe (troca de prazo, de palavra-chave, de sujeito ou negação), complete a lacuna, "qual é o dispositivo?", "qual súmula?" e ligação súmula ↔ dispositivo. A correção mostra o texto legal com o trecho em destaque. Simulados cronometrados (corrigidos no fim), estatísticas por lei e por tipo, caderno de erros (o que você errou até acertar) e banco de questões próprias com banca, ano e cargo.
- **Discursiva com o Claude (opcional):** o modelo `claude-sonnet-5-5` escreve uma questão discursiva sobre um dispositivo e corrige a resposta (nota, acertos, faltas e resposta-modelo), com o texto legal sempre ao lado. Como o site é estático, cada pessoa usa a própria chave da API, que fica só no navegador (fora do backup) e é enviada direto para a Anthropic; se um classificador de segurança recusar o pedido, a API refaz o pedido num modelo de reserva (`fallbacks: "default"`).
- **Histórico:** artigos alterados desde que entraram no acervo ganham o botão "Histórico", com o diff por palavras.
- **Busca global** (`/busca`): leis, súmulas e anotações, com filtros por lei e por tipo.
- **Acessibilidade:** navegação por teclado ("pular para o conteúdo", Esc fecha o pop-up), contraste AA testado nos dois temas, alvos de toque de 44 px em telas de toque, sem rolagem horizontal no celular.

## Coletar leis

O coletor baixa a página oficial de cada lei no Planalto, decodifica windows-1252, **descarta o texto tachado** (`<strike>`, `<s>`, `<del>`, `text-decoration: line-through`), roda o parser e grava o resultado em `data/laws/<id>.json`.

```bash
npm run collect                     # todas as leis do catálogo
npm run collect -- cdc cf88         # só algumas
npm run collect -- --offline cdc    # reprocessa o HTML já baixado (data/raw/)
```

> Atrás de um proxy HTTP (ambientes corporativos, sandboxes), o `fetch` do Node só usa o proxy com `NODE_USE_ENV_PROXY=1 npm run collect` (Node ≥ 22.21).

Além da lei estruturada, a coleta grava:

- `data/history/<id>.json` — o que mudou em cada dispositivo (incluído, alterado, removido) desde a coleta anterior, comparando pelo id estável. Só compara coletas feitas com a mesma versão do parser (`PARSER_VERSION`), para uma melhoria do parser nunca aparecer como "a lei mudou".
- `data/manifest.json` — resumo do acervo: link oficial, URN LexML, data da lei, ementa, número de artigos, quando foi verificada (`collectedAt`) e quando o texto mudou pela última vez (`updatedAt`, o "atualizado em …" do site).

Os metadados (número, data, ementa) saem do cabeçalho da própria página do Planalto; a URN LexML é montada a partir deles. A API do LexML exige um desafio anti-robô em JavaScript e não é usada na coleta automática.

Defeitos do HTML oficial que o coletor já trata: `</body></html>` no meio da página (CF), `<body>` depois do conteúdo e codificação UTF-16 (Lei Maria da Penha), lei que é anexo do decreto que a aprova (CLT — `annexBody: true` no catálogo), rótulos que sobram de texto tachado, artigos inteiramente tachados (viram marcador "Revogado"), inciso sem travessão, "§ 1º - O…" confundido com "§ 1º-O", "§ 6º B" no lugar de "§ 6º-B", número de artigo sem ponto de milhar ("Art. 1337.") ou partido no HTML ("Art. 1.33 7."), e caput tachado com os parágrafos não tachados (CLT, art. 188: o artigo é recriado com o aviso "caput tachado na fonte oficial; confira no Planalto").

### Coleta semanal

[`.github/workflows/coleta.yml`](.github/workflows/coleta.yml) roda toda segunda-feira (e sob demanda): coleta as leis, tenta a jurisprudência do STF, roda os testes, monta o banco e, se tudo passar, grava os dados atualizados no repositório.

### Acrescentar uma lei

Inclua uma entrada em [`src/core/catalog.ts`](src/core/catalog.ts):

```ts
{ id: 'lsa', short: 'LSA', title: 'Lei das Sociedades por Ações (Lei nº 6.404/1976)', kind: 'lei', number: '6404', year: 1976,
  url: 'https://www.planalto.gov.br/ccivil_03/leis/l6404consol.htm', aliases: ['Lei das Sociedades por Ações', 'LSA'] },
```

e rode `npm run collect -- lsa`. A partir daí, qualquer lei que cite "Lei nº 6.404" ou "Lei das Sociedades por Ações" passa a ter a remissão resolvida.

## Jurisprudência

Enunciados ficam em `data/precedents/*.json` (súmulas, súmulas vinculantes, OJs do TST, temas de repercussão geral e repetitivos), com a situação (vigente, cancelada, superada, revisada). Cada enunciado é ligado aos artigos de três formas:

- **automática:** o motor de remissões lê o enunciado ("art. 5º, LV, da CF") e liga ao dispositivo;
- **curadoria:** o sufixo `[cdc 3 §2]` na importação ou o arquivo `data/precedents/links.json` (`{"stj-sumula-297": ["cdc:art3:p2"]}`);
- **fonte:** a "referência legislativa" da página do tribunal, quando disponível.

```bash
npm run juris -- stf                         # súmulas e vinculantes do STF
npm run juris -- stj VerbetesSTJ.pdf         # todas as súmulas do STJ (PDF oficial)
npm run juris -- import enunciados.txt STJ   # um por linha, como no protótipo
```

Formato de importação:

```
Súmula 297 do STJ: O Código de Defesa do Consumidor é aplicável às instituições financeiras. [cdc 3 §2]
Súmula Vinculante 25: É ilícita a prisão civil de depositário infiel, qualquer que seja a modalidade do depósito.
OJ 394 da SDI-1 do TST: …
Tema 1046 RG: …
Tema Repetitivo 1061: …
Súmula 4/STF: … (cancelada)
```

**STJ:** o site bloqueia acesso automatizado. Baixe pelo navegador o [PDF oficial dos enunciados](https://scon.stj.jus.br/docs_internet/jurisprudencia/tematica/download/SU/Verbetes/VerbetesSTJ.pdf) e rode `npm run juris -- stj VerbetesSTJ.pdf` (precisa do `pdftotext`, do pacote poppler-utils). O PDF já marca as súmulas canceladas e revogadas. Para atualizar, baixe de novo e repita.

**STF:** `npm run juris -- stf` baixa as súmulas e as vinculantes que ainda não estão em `data/precedents/stf.json` (a primeira vez leva cerca de 40 minutos). A situação é a marcada pelo portal; confira lá antes de citar.

**Limitação atual:** o TST também bloqueia acesso automatizado e ainda não há conversor para os arquivos dele; o STF bloqueia o IP depois de muitas requisições. O coletor do STF espera 3 s entre páginas e para no primeiro bloqueio.

## Banco

`npm run db:build` gera `data/vademecum.sqlite` ([esquema](src/db/schema.sql)):

| tabela | conteúdo |
|---|---|
| `laws` | leis, link oficial, URN, datas de verificação e de atualização |
| `headings` | sumário (Parte/Livro/Título/Capítulo/Seção) |
| `units` | dispositivos: id estável, rótulo, citação, texto, notas, ordem, pai, caminho no sumário |
| `refs` | remissões pré-calculadas: origem, posição do trecho, destino (ou motivo de não resolver) |
| `unit_history` | histórico de alterações por dispositivo |
| `precedents`, `precedent_refs` | jurisprudência e ligações com os artigos |
| `search` | busca de texto completo (FTS5): acentos ignorados, "aspas" para frase exata, `-palavra`, `lei:cdc`, `tipo:sumula` |
| `user_progress`, `notes`, `cards`, `reviews`, `questions`, `answers` | dados do usuário (usados a partir das etapas 4–6) |

Números atuais: 52 leis, 39.965 dispositivos, 11.076 remissões pré-calculadas, montado em poucos segundos.

## Arquitetura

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
  units.ts           lei → dispositivos (linhas da tabela units)
  precompute.ts      remissões pré-calculadas (inclui "lei declarada no caput")
  history.ts         diff entre coletas e diff por palavras
  meta.ts            número, data, ementa e URN LexML a partir do cabeçalho
src/collect/         coleta (Node): download + conversão
src/juris/           jurisprudência: importação, adaptador do STF, ligação aos artigos
src/db/              esquema SQLite, montagem do banco e busca
src/site/            exportação dos dados estáticos do site (public/data)
app/, components/    site Next.js (App Router): início, leis, leitor, jurisprudência, busca
lib/                 leitura de dados no build e estado do usuário no navegador
e2e/                 testes Playwright
scripts/             collect, collect-juris, build-db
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
- integração com as leis reais coletadas (CDC arts. 1–119, CF arts. 1–250 + ADCT, CPC arts. 1–1.072 sem buracos; ids únicos em todas as leis)
- etapa 2: dispositivos, metadados, histórico e diff, remissões pré-calculadas, jurisprudência (importação, ligação automática, lista do STF), busca e montagem do banco

São 341 testes unitários e 33 testes no navegador (página de privacidade, página 404, migração para o IndexedDB, backup, manifesto do PWA, leitura e flashcards offline; Playwright: remissões na margem e no pop-up, remissão para outra lei, link pontilhado, marcar como lido, ir para o artigo em código grande, sumário, busca na lei, anotação/favorito/mais cobrado, grifo, ajustes, jurisprudência, busca global, teclado, celular; meta diária, sequência, marcação em lote e painel semanal; sessão de flashcards, edição e cartão próprio, prática, simulado, questões próprias, caderno de erros e discursiva com a API simulada). O workflow [`ci.yml`](.github/workflows/ci.yml) roda tudo a cada push.

Para medir a qualidade em todas as leis coletadas:

```bash
npm run refs:report
```

Resultado atual nas 52 leis: **97,8%** das 10.735 remissões para leis do acervo resolvem (outras 341 apontam para leis ainda fora do catálogo e viram link pontilhado). O que sobra é, em boa parte, texto que cita redação antiga (ex.: "art. 155, I, "a"" da versão anterior da CF) ou dispositivos que o próprio Planalto deixou tachados. Limitação conhecida, registrada no teste: em "o disposto no art. 16 e as regras do art. 77 da Constituição" o primeiro artigo fica sem lei indicada.

## Plano de etapas

1. ✅ **Parser e motor de remissões com testes**
2. ✅ **Coleta e banco:** 52 leis, metadados, remissões pré-calculadas, histórico de alterações, coleta semanal, jurisprudência (importação + STF; STJ/TST bloqueiam acesso automatizado)
3. ✅ **Leitor:** Next.js + Tailwind, páginas estáticas, remissões na margem e em pop-up, sumário, busca, grifos, anotações, histórico
4. ✅ **Checklist:** progresso por lei, seção e geral; meta diária; sequência de dias; painel semanal
5. ✅ **Flashcards e questões:** FSRS, lacuna/frente-verso/súmula, cartões próprios; certo/errado, lacuna, dispositivo, súmula, ligação; simulados, estatísticas, caderno de erros, banco próprio, discursiva com o Claude
6. ✅ **Contas, sincronização e PWA:** IndexedDB, backup (juntar ou substituir), PWA instalável com leis offline, sincronização por registros no Supabase (falta configurar as chaves e testar com o projeto real)

## Fonte e licença do conteúdo

Leis federais são de domínio público (Lei nº 9.610/1998, art. 8º, IV). O texto vem das páginas oficiais do Planalto (`planalto.gov.br/ccivil_03`), cujo link é guardado e exibido em cada lei. Confira sempre a fonte oficial.
