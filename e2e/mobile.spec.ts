import { expect, test } from '@playwright/test';

test('celular: sem rolagem horizontal, margem logo abaixo do artigo, alvos de toque de 44 px', async ({ page }) => {
  await page.goto('/lei/cdc/#art-18');
  const a = page.locator('[id="art-18"]');
  await expect(a).toBeVisible();
  const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  expect(sw).toBeLessThanOrEqual(w);
  // A margem fica abaixo do texto (mesma coluna).
  const text = await a.locator('.reader-text').boundingBox();
  const margin = await a.locator('aside').boundingBox();
  expect(margin!.y).toBeGreaterThan(text!.y + text!.height - 1);
  // Toque abre o pop-up.
  await page.locator('[id="cdc:art18:p4"] a.ref').first().tap();
  await expect(page.getByRole('dialog', { name: 'Dispositivo citado' })).toContainText('CDC, art. 18, § 1º, I');
  await page.getByRole('button', { name: 'Fechar' }).tap();
  // Alvos de toque.
  const h = await a.getByRole('button', { name: 'Marcar como lido' }).evaluate((el) => el.getBoundingClientRect().height);
  expect(h).toBeGreaterThanOrEqual(44);
  // Sumário pela barra inferior.
  await page.getByRole('button', { name: 'Sumário' }).last().tap();
  await expect(page.getByRole('navigation', { name: 'Sumário' })).toBeVisible();
});

test('celular: painel "Meu estudo" sem rolagem horizontal', async ({ page }) => {
  await page.goto('/estudo/');
  await expect(page.getByRole('heading', { name: 'Meu estudo' })).toBeVisible();
  await expect(page.getByRole('figure').first()).toBeVisible();
  const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  expect(sw).toBeLessThanOrEqual(w);
});
