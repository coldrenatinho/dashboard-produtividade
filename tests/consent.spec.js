import { test, expect } from '@playwright/test';

const id = 'a'.repeat(32);
const path = '/auth/v1/oauth/authorizations/' + id;
const stable = 'https://chatgpt.com/connector_platform_oauth_redirect';
const specific = 'https://chatgpt.com/connector/oauth/test-client_123';
const user = { id: 'conta', email: 'teste@example.com' };

async function openConsent(page, { allowed = true, callback = specific, next, previous = false, expired = false } = {}) {
  const calls = [];
  await page.route('https://chatgpt.com/**', route => route.fulfill({ body: 'Retorno simulado' }));
  await page.route('https://*.supabase.co/**', route => {
    const request = route.request();
    const url = new URL(request.url());
    calls.push(url.pathname);
    if (url.pathname === '/auth/v1/token') {
      expect(url.searchParams.get('grant_type')).toBe('password');
      return route.fulfill({ json: { access_token: 'simulado', expires_in: 3600, user } });
    }
    expect(request.headers().authorization).toBe('Bearer simulado');
    if (url.pathname === '/rest/v1/dashboard_acesso_web') {
      return route.fulfill({ json: [{ permitido: allowed }] });
    }
    if (url.pathname === path) {
      if (expired) return route.fulfill({ status: 404 });
      if (previous) return route.fulfill({ json: { redirect_url: callback + '?code=test' } });
      return route.fulfill({ json: {
        authorization_id: id, user, client: { id: 'app-1', name: 'Cliente <teste>' },
        scope: 'openid email', redirect_uri: callback,
      } });
    }
    expect(url.pathname).toBe(path + '/consent');
    const { action } = request.postDataJSON();
    const response = action === 'approve' ? 'code=test' : 'error=access_denied';
    return route.fulfill({ json: { redirect_url: (next || callback) + '?' + response + '&state=ok' } });
  });
  await page.goto('/consent.html?authorization_id=' + id);
  await page.getByLabel('E-mail').fill(user.email);
  await page.getByLabel('Senha').fill('exemplo');
  await page.getByRole('button', { name: 'Revisar solicitação' }).click();
  return calls;
}

for (const [button, callback, result] of [
  ['Autorizar', specific, 'code=test'],
  ['Recusar', stable, 'error=access_denied'],
]) {
  test('OAuth com decisão explícita de ' + button, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    const calls = await openConsent(page, { callback });
    await expect(page.locator('#client')).toHaveText('Cliente <teste>');
    await expect(page.locator('#scopes')).toContainText('E-mail');
    await expect(page.locator('#password')).toHaveValue('');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(calls).toEqual(['/auth/v1/token', '/rest/v1/dashboard_acesso_web', path]);
    await page.getByRole('button', { name: button }).click();
    await expect(page).toHaveURL(callback + '?' + result + '&state=ok');
    expect(calls.at(-1)).toBe(path + '/consent');
  });
}

test('conta sem permissão não consulta a solicitação OAuth', async ({ page }) => {
  const calls = await openConsent(page, { allowed: false });
  await expect(page.getByRole('status')).toContainText('não tem acesso');
  expect(calls).not.toContain(path);
});

test('solicitação expirada não oferece autorização', async ({ page }) => {
  await openConsent(page, { expired: true });
  await expect(page.getByRole('status')).toContainText('expirou');
  await expect(page.locator('#actions')).toBeHidden();
});

test('rejeita domínio semelhante antes do consentimento', async ({ page }) => {
  const calls = await openConsent(page, { callback: 'https://chatgpt.com.example.org/connector/oauth/id' });
  await expect(page.getByRole('status')).toContainText('destino');
  await expect(page.locator('#actions')).toBeHidden();
  expect(calls).not.toContain(path + '/consent');
});

test('recusa troca de callback após a aprovação', async ({ page }) => {
  await openConsent(page, { callback: specific, next: stable });
  await page.getByRole('button', { name: 'Autorizar' }).click();
  await expect(page.getByRole('status')).toContainText('destino');
  await expect(page).toHaveURL(/\/consent\.html/);
});

test('consentimento prévio pede confirmação sem repetir o POST', async ({ page }) => {
  const calls = await openConsent(page, { previous: true });
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page).toHaveURL(specific + '?code=test');
  expect(calls).not.toContain(path + '/consent');
});
