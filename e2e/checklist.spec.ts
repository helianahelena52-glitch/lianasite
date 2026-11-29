import { expect, test, type Page } from '@playwright/test';

const iso = (back: number) => {
  const d = new Date();
  d.setDate(d.getDate() - back);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Estado inicial no navegador (só na primeira carga do teste). */
async function seed(page: Page, state: object | null) {
  await page.addInitScript((s) => {
    if (sessionStorage.getItem('vmv:init')) return;
    sessionStorage.setItem('vmv:init', '1');
    localStorage.clear();
    if (s) localStorage.setItem('vmv:user', JSON.stringify(s));
  }, state);
}

const stats = (page: Page) => page.getByTestId('study-stats');

test('meta diária: artigos marcados hoje contam; mudar a meta atualiza a sequência', async ({ page }) => {
  await seed(page, null);
  await page.goto('/lei/cdc/#art-1');
  for (const k of ['1', '2', '3']) await page.locator(`[id="art-${k}"]`).getByRole('button', { name: 'Marcar como lido' }).click();
  await page.goto('/estudo/');
  await expect(stats(page)).toContainText('Lidos hoje3 / 10');
  await expect(stats(page)).toContainText('Faltam 7 para a meta.');
  await expect(stats(page)).toContainText('Sequência0 dias');
  await page.getByRole('button', { name: 'Mudar a meta diária' }).click();
  await page.getByLabel('Meta diária').fill('3');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(stats(page)).toContainText('Meta do dia cumprida.');
  await expect(stats(page)).toContainText('Sequência1 dia');
  // Progresso por lei e "lidos recentemente".
  await expect(page.getByRole('link', { name: 'CDC', exact: true })).toBeVisible();
  await expect(page.getByText('3 / 130 · 2%')).toBeVisible();
  await expect(page.getByRole('link', { name: 'CDC, art. 3' })).toBeVisible();
});

test('"marcar lei inteira" conta no total, mas não na meta do dia', async ({ page }) => {
  await seed(page, null);
  await page.goto('/lei/lindb/');
  await page.getByRole('button', { name: 'Marcar lei inteira como lida' }).click();
  await expect(page.getByText(/^30 de 30 artigos lidos$/)).toBeVisible();
  await page.goto('/estudo/');
  await expect(stats(page)).toContainText('Lidos hoje0 / 10');
  await expect(stats(page)).toContainText('Lidos no total30 /');
  await expect(page.getByText('30 / 30 · 100%')).toBeVisible();
});

test('sequência e painel semanal a partir do histórico', async ({ page }) => {
  const read: Record<string, string> = {};
  let k = 0;
  // 4 dias seguidos com 10 artigos (hoje incluído) e um dia antigo com 3.
  for (const back of [0, 1, 2, 3]) for (let i = 0; i < 10; i++) read[`cc:art${++k}`] = iso(back);
  for (let i = 0; i < 3; i++) read[`cc:art${++k}`] = iso(20);
  await seed(page, { v: 1, read, bulk: {}, notes: {}, fav: {}, hot: {}, hl: {}, settings: { size: 17, theme: 'auto', focus: false, goal: 10 } });
  await page.goto('/estudo/');
  await expect(stats(page)).toContainText('Sequência4 dias');
  await expect(stats(page)).toContainText('Recorde: 4 dias');
  // Gráfico desta semana: a coluna de hoje informa 10 artigos (dica no foco do teclado).
  const chart = page.getByRole('figure').filter({ hasText: 'Esta semana, por dia' });
  const bars = chart.locator('rect[tabindex="0"]');
  await expect(bars).toHaveCount(7);
  const todayLabel = await chart.locator('rect[tabindex="0"]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  expect(todayLabel.some((l) => l?.endsWith(': 10 artigos'))).toBe(true);
  await bars.first().focus();
  await expect(chart.getByRole('tooltip')).toContainText('artigos');
  // Tabela com os mesmos valores.
  const weeks = page.getByRole('figure').filter({ hasText: 'Últimas 12 semanas' });
  await weeks.getByText('Ver em tabela').click();
  await expect(weeks.locator('table tbody tr')).toHaveCount(12);
  const total = await weeks.locator('table tbody td:nth-child(2)').evaluateAll((tds) => tds.reduce((n, td) => n + Number(td.textContent), 0));
  expect(total).toBe(43);
});

test('início mostra o checklist e o botão "continuar"', async ({ page }) => {
  await seed(page, { v: 1, read: { 'cdc:art18': iso(0) }, bulk: {}, notes: {}, fav: {}, hot: {}, hl: {}, last: { law: 'cdc', art: '18', label: 'Art. 18' }, settings: { size: 17, theme: 'auto', focus: false, goal: 10 } });
  await page.goto('/');
  await expect(stats(page)).toContainText('Lidos hoje1 / 10');
  await page.getByRole('link', { name: 'Continuar: CDC, art. 18' }).click();
  await expect(page.locator('[id="art-18"]')).toBeInViewport();
});
