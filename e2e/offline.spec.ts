import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const state = (page: Page) => page.evaluate(() => (window as unknown as { __vmv: { getState: () => any } }).__vmv.getState());
const flush = (page: Page) => page.evaluate(() => (window as unknown as { __vmv: { flush: () => Promise<unknown> } }).__vmv.flush());

const SEED = {
  v: 1, read: { 'cdc:art1': '2026-11-20', 'cdc:art2': '2026-11-21' }, bulk: {}, notes: { 'cdc:art1': 'minha nota' }, fav: {}, hot: {}, hl: {},
  settings: { size: 19, theme: 'auto', focus: false, goal: 10 }, cards: {}, cardEdits: {}, custom: {}, suspended: {}, answers: [], errs: {}, myQuestions: {},
};

async function seedLegacy(page: Page, s: object) {
  await page.addInitScript((x) => {
    if (sessionStorage.getItem('vmv:init')) return;
    sessionStorage.setItem('vmv:init', '1');
    localStorage.clear();
    localStorage.setItem('vmv:user', JSON.stringify(x));
  }, s);
}

test('dados antigos do localStorage migram para o IndexedDB', async ({ page }) => {
  await seedLegacy(page, SEED);
  await page.goto('/estudo/');
  await expect(page.getByTestId('study-stats')).toContainText('Lidos no total2 /');
  await flush(page);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('vmv:user'))).toBeNull();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vmv:settings')!).size)).toBe(19);
  await page.reload();
  await expect(page.getByTestId('study-stats')).toContainText('Lidos no total2 /');
  expect((await state(page)).notes['cdc:art1']).toBe('minha nota');
});

test('backup: baixar, apagar tudo e restaurar', async ({ page }) => {
  await seedLegacy(page, SEED);
  await page.goto('/conta/');
  await expect(page.getByRole('heading', { name: 'Conta e sincronização' })).toBeVisible();
  await expect(page.getByText('ainda não foi configurada neste site')).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Baixar backup' }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^vade-mecum-vivo-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const path = await dl.path();
  const file = JSON.parse(readFileSync(path!, 'utf8'));
  expect(file).toMatchObject({ app: 'vade-mecum-vivo', v: 1 });
  expect(file.state.read).toEqual(SEED.read);

  await page.getByRole('button', { name: 'Apagar todo o progresso deste aparelho…' }).click();
  await page.getByRole('button', { name: 'Apagar tudo' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Progresso apagado.' })).toBeVisible();
  expect(Object.keys((await state(page)).read)).toHaveLength(0);
  expect((await state(page)).settings.size).toBe(19); // preferências ficam

  await page.getByLabel('Arquivo de backup').setInputFiles(path!);
  await expect(page.getByText('O que tem no arquivo')).toBeVisible();
  await expect(page.getByRole('row', { name: /Artigos lidos 0 2/ })).toBeVisible();
  await page.getByRole('button', { name: 'Substituir tudo pelo backup' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'substituído' })).toBeVisible();
  expect((await state(page)).read).toEqual(SEED.read);
});

test('PWA: manifesto e ícones', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const m = await (await request.get(href!)).json();
  expect(m).toMatchObject({ name: 'Vade Mecum Vivo', display: 'standalone', start_url: '/' });
  for (const i of m.icons) expect((await request.get(i.src)).status()).toBe(200);
  expect((await request.get('/sw.js')).status()).toBe(200);
});

test('offline: lei baixada abre e estuda sem internet', async ({ page, context }) => {
  await page.goto('/conta/');
  // Espera o service worker assumir a página.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.getByRole('button', { name: 'Baixar CDC para ler offline' }).click();
  await expect(page.getByLabel('disponível offline')).toBeVisible({ timeout: 20_000 });

  await context.setOffline(true);
  // Artigo de um bloco que não vem embutido na página (carregamento progressivo, do cache).
  await page.goto('/lei/cdc/#art-49');
  await expect(page.locator('[id="art-49"]')).toContainText('O consumidor pode desistir do contrato');
  // Remissões na margem continuam funcionando.
  await page.goto('/lei/cdc/#art-18');
  await expect(page.locator('[id="art-18"] aside')).toContainText('CDC, art. 18, § 1º, I');
  // Flashcards da lei baixada.
  await page.goto('/flashcards/');
  await expect(page.getByText(/para revisar · \d+ novos hoje/)).toBeVisible();
  await page.getByRole('button', { name: 'Começar' }).click();
  await expect(page.getByText(/Cartão 1 de \d+/)).toBeVisible();
  await context.setOffline(false);
});
