import { expect, test } from '@playwright/test';

test('privacidade: acessível pelo menu e leva à conta', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Privacidade' }).click();
  await expect(page.getByRole('heading', { name: 'Política de privacidade' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Conta e backup' })).toBeVisible();
});

test('endereço inexistente mostra a página 404 do site', async ({ page }) => {
  await page.goto('/nao-existe/');
  await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ver as leis' })).toBeVisible();
});
