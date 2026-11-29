import { expect, test, type Page } from '@playwright/test';

async function seed(page: Page, state: object | null = null, extra: Record<string, string> = {}) {
  await page.addInitScript(([s, x]) => {
    if (sessionStorage.getItem('vmv:init')) return;
    sessionStorage.setItem('vmv:init', '1');
    localStorage.clear();
    if (s) localStorage.setItem('vmv:user', JSON.stringify(s));
    for (const [k, v] of Object.entries(x as Record<string, string>)) localStorage.setItem(k, v);
  }, [state, extra] as const);
}

const BASE = { v: 1, read: {}, bulk: {}, notes: {}, fav: {}, hot: {}, hl: {}, settings: { size: 17, theme: 'auto', focus: false, goal: 10 }, cards: {}, cardEdits: {}, custom: {}, suspended: {}, answers: [], errs: {}, myQuestions: {} };

test.describe('flashcards', () => {
  test('sessão: mostrar resposta, avaliar e o cartão sai das revisões de hoje', async ({ page }) => {
    await seed(page);
    await page.goto('/flashcards/');
    // Só lacunas, para o teste ser previsível.
    await page.getByLabel('Frente e verso (dispositivo → texto)').uncheck();
    await page.getByLabel('Súmulas (número ↔ enunciado)').uncheck();
    await page.getByLabel('Cartões novos por dia').fill('3');
    await expect(page.getByText(/0 para revisar · 3 novos hoje/)).toBeVisible();
    await page.getByRole('button', { name: 'Começar' }).click();
    await expect(page.getByText('Cartão 1 de 3')).toBeVisible();
    await expect(page.getByLabel('lacuna')).toBeVisible();
    // Teclado: espaço mostra, 3 = bom.
    await page.keyboard.press('Space');
    await expect(page.getByTestId('card-text').locator('mark')).toBeVisible();
    await expect(page.getByRole('button', { name: /Bom/ })).toContainText(/\d+ d/);
    await page.keyboard.press('3');
    await expect(page.getByText('Cartão 2 de 3')).toBeVisible();
    // "Errei" faz o cartão voltar no fim da sessão.
    await page.getByRole('button', { name: 'Mostrar resposta' }).click();
    await page.getByRole('button', { name: /Errei/ }).click();
    await expect(page.getByText('Cartão 3 de 4')).toBeVisible();
    await page.getByRole('button', { name: 'Mostrar resposta' }).click();
    await page.getByRole('button', { name: /Fácil/ }).click();
    await page.getByRole('button', { name: 'Mostrar resposta' }).click();
    await page.getByRole('button', { name: /Bom/ }).click();
    await expect(page.getByRole('heading', { name: 'Sessão concluída' })).toBeVisible();
    // Os 3 cartões novos de hoje já foram estudados; o que errou e depois acertou não está vencido.
    await page.getByRole('button', { name: 'Voltar' }).click();
    await expect(page.getByText(/0 para revisar · 0 novos hoje/)).toBeVisible();
    const st = await page.evaluate(() => (window as unknown as { __vmv: { getState: () => any } }).__vmv.getState());
    expect(Object.keys(st.cards)).toHaveLength(3);
  });

  test('editar um cartão e criar cartão próprio', async ({ page }) => {
    await seed(page);
    await page.goto('/flashcards/');
    await page.getByLabel('Frente (pergunta)').fill('Prazo do direito de arrependimento (CDC)?');
    await page.getByLabel('Verso (resposta)').fill('7 dias (art. 49).');
    await page.getByLabel(/^Lei \(opcional/).selectOption('cdc');
    await page.getByRole('button', { name: 'Criar cartão' }).click();
    await expect(page.getByText('Prazo do direito de arrependimento (CDC)?')).toBeVisible();
    // Só o cartão próprio na sessão.
    for (const l of ['Lacuna (palavra-chave, prazo, número)', 'Frente e verso (dispositivo → texto)', 'Súmulas (número ↔ enunciado)']) await page.getByLabel(l).uncheck();
    await page.getByRole('button', { name: 'Começar' }).click();
    await expect(page.getByTestId('card-text')).toHaveText('Prazo do direito de arrependimento (CDC)?');
    await page.getByRole('button', { name: 'Editar cartão' }).click();
    await page.getByLabel('Verso').fill('7 dias, contados da assinatura ou do recebimento (CDC, art. 49).');
    await page.getByRole('button', { name: 'Salvar cartão' }).click();
    await page.getByRole('button', { name: 'Mostrar resposta' }).click();
    await expect(page.getByTestId('card-text')).toContainText('contados da assinatura');
  });
});

test.describe('questões', () => {
  test('prática: correção com o texto legal e estatísticas', async ({ page }) => {
    await seed(page);
    await page.goto('/questoes/');
    const types = ['Complete a lacuna', 'Qual é o dispositivo?', 'Qual súmula?', 'Súmula ↔ dispositivo', 'Minhas questões'];
    for (const t of types) await page.getByLabel(t, { exact: true }).uncheck();
    await page.getByLabel('Quantidade').selectOption('5');
    await page.getByRole('button', { name: 'Gerar questões' }).click();
    for (let i = 1; i <= 5; i++) {
      await expect(page.getByText(`Questão ${i} de 5`)).toBeVisible();
      await page.getByRole('radio', { name: 'Certo' }).click();
      const fb = page.getByRole('status').filter({ hasText: /Acertou|Errou/ });
      await expect(fb).toBeVisible();
      await expect(fb.getByRole('link', { name: 'Abrir na lei' })).toBeVisible();
      await page.getByRole('button', { name: i < 5 ? 'Próxima' : 'Ver resultado' }).click();
    }
    await expect(page.getByRole('heading', { name: /Resultado: \d de 5/ })).toBeVisible();
    await page.getByRole('button', { name: 'Nova rodada' }).click();
    await page.getByRole('tab', { name: 'Estatísticas' }).click();
    await expect(page.getByTestId('q-stats')).toContainText('Respondidas5');
    await expect(page.getByRole('cell', { name: 'CDC' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Certo ou errado' })).toBeVisible();
  });

  test('simulado cronometrado: entrega e resultado', async ({ page }) => {
    await seed(page);
    await page.goto('/questoes/');
    await page.getByRole('tab', { name: 'Simulado' }).click();
    await page.getByLabel('Quantidade').selectOption('5');
    await page.getByLabel('Tempo (minutos)').fill('2');
    await page.getByRole('button', { name: 'Começar simulado' }).click();
    await expect(page.getByRole('timer')).toHaveText(/0[12]:\d\d/);
    await page.getByRole('radio').first().click();
    await page.getByRole('button', { name: 'Próxima' }).click();
    await page.getByRole('radio').first().click();
    await expect(page.getByText('Respondidas: 2 de 5')).toBeVisible();
    await page.getByRole('button', { name: 'Entregar' }).click();
    await expect(page.getByText(/Resultado: \d de 5/)).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: /Acertou|Errou|Sem resposta/ })).toBeVisible();
    await page.getByRole('button', { name: 'Novo simulado' }).click();
    await page.getByRole('tab', { name: 'Estatísticas' }).click();
    await expect(page.getByTestId('q-stats')).toContainText('Simulados feitos1');
  });

  test('banco de questões próprias entra na prática', async ({ page }) => {
    await seed(page);
    await page.goto('/questoes/');
    await page.getByRole('tab', { name: 'Minhas questões' }).click();
    await page.getByLabel('Banca').fill('Cebraspe');
    await page.getByLabel('Ano').fill('2024');
    await page.getByLabel('Cargo').fill('Analista');
    await page.getByLabel('Lei', { exact: true }).selectOption('cdc');
    await page.getByLabel('Enunciado').fill('O prazo para desistir de compra feita fora do estabelecimento é de 7 dias.');
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(page.getByText('Minhas questões (1)')).toBeVisible();
    await page.getByRole('tab', { name: 'Praticar' }).click();
    for (const t of ['Certo ou errado (estilo Cebraspe)', 'Complete a lacuna', 'Qual é o dispositivo?', 'Qual súmula?', 'Súmula ↔ dispositivo']) await page.getByLabel(t, { exact: true }).uncheck();
    await page.getByRole('button', { name: 'Gerar questões' }).click();
    await expect(page.getByTestId('q-stem')).toHaveText('O prazo para desistir de compra feita fora do estabelecimento é de 7 dias.');
    await expect(page.getByText('Minha questão · Cebraspe 2024 · Analista')).toBeVisible();
    await page.getByRole('radio', { name: 'Certo' }).click();
    await expect(page.getByRole('status')).toContainText('Acertou');
  });

  test('caderno de erros lista o que errou e refaz só esses', async ({ page }) => {
    await seed(page, { ...BASE, errs: { 'cdc:art49': 2, 'cdc:art18:p1': 1 } });
    await page.goto('/questoes/');
    await page.getByRole('tab', { name: 'Caderno de erros' }).click();
    await expect(page.getByRole('link', { name: 'CDC, art. 49' })).toBeVisible();
    await expect(page.getByText('errou 2×')).toBeVisible();
    await expect(page.getByText(/não estiver em seu poder|prazo de 7 dias/).first()).toBeVisible();
    await page.getByRole('button', { name: 'Refazer questões destes' }).click();
    await expect(page.getByText(/Questão 1 de \d/)).toBeVisible();
    await expect(page.getByText(/CDC, art\. (49|18, § 1º)/).first()).toBeVisible();
  });

  test('discursiva com o Claude: envia o dispositivo e mostra a correção ao lado do texto legal', async ({ page }) => {
    await seed(page, null, { 'vmv:anthropic-key': 'sk-ant-teste' });
    const bodies: Record<string, unknown>[] = [];
    await page.route('https://api.anthropic.com/**', async (route) => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' } });
      const body = req.postDataJSON();
      bodies.push(body);
      const text = bodies.length === 1
        ? 'Maria comprou um curso por telefone. Explique, com base na lei, se ela pode desistir e em que prazo.'
        : 'Nota: 8/10\n- Correto: citou o prazo de 7 dias.\n- Faltou: a devolução imediata dos valores.\nResposta-modelo: CDC, art. 49…';
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
        body: JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', content: [{ type: 'text', text }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }),
      });
    });
    await page.goto('/questoes/');
    await page.getByRole('tab', { name: 'Discursiva (IA)' }).click();
    await page.getByRole('button', { name: 'Sortear dispositivo' }).click();
    const legal = page.locator('section').filter({ hasText: /^Texto legal — CDC/ });
    await expect(legal).toBeVisible();
    await page.getByRole('button', { name: 'Gerar questão discursiva' }).click();
    await expect(page.getByTestId('disc-q')).toContainText('Maria comprou um curso');
    await page.getByLabel('Sua resposta').fill('Pode desistir em 7 dias, art. 49 do CDC.');
    await page.getByRole('button', { name: 'Corrigir minha resposta' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Correção' })).toContainText('Nota: 8/10');
    await expect(legal).toBeVisible();
    // O pedido: modelo, fallback e o texto do dispositivo sorteado.
    expect(bodies[0]).toMatchObject({ model: 'claude-sonnet-5-5', fallbacks: 'default' });
    const legalText = await legal.locator('p.font-serif').innerText();
    expect(JSON.stringify(bodies[1])).toContain(legalText.slice(0, 40).replace(/"/g, '\\"'));
    expect(JSON.stringify(bodies[1])).toContain('Pode desistir em 7 dias');
    // Nota ≥ 6 conta como acerto nas estatísticas.
    const st = await page.evaluate(() => (window as unknown as { __vmv: { getState: () => any } }).__vmv.getState());
    expect(st.answers.at(-1)).toMatchObject({ type: 'disc', ok: true });
  });

  test('discursiva sem chave pede a chave e explica onde ela fica', async ({ page }) => {
    await seed(page);
    await page.goto('/questoes/');
    await page.getByRole('tab', { name: 'Discursiva (IA)' }).click();
    await expect(page.getByText('A chave fica salva só neste navegador')).toBeVisible();
    await expect(page.getByLabel('Chave da API')).toHaveAttribute('type', 'password');
  });
});
