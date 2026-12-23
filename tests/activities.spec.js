import { test, expect } from '@playwright/test';

// As rotas simuladas dos testes de sessão têm precedência sobre esta barreira.
test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === new URL(baseURL).origin && request.method() === 'GET' &&
        !url.search && (url.pathname === '/assets/icons.svg' ||
          ['document', 'stylesheet', 'script', 'image', 'font'].includes(request.resourceType()))) {
      return route.continue();
    }
    await route.abort();
    throw new Error('Requisição inesperada na demonstração: ' + url.pathname);
  });
});

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

async function navigate(page, name) {
  if (await page.locator('#menu').isVisible()) await page.locator('#menu').click();
  await page.locator('#pages').getByRole('button', { name }).click();
  await expect(page.locator('#title')).toHaveText(name);
  await expect(page.locator('#drawer')).toBeHidden();
}

async function checkLayout(page) {
  const overflow = await page.evaluate(async () => {
    await document.fonts.ready;
    const nodes = document.querySelectorAll(
      'html, header, main, #activities, #filters, .table-wrap, #kpis, #tabs, #details, dialog[open]'
    );
    return [...nodes].filter(el => el.scrollWidth > el.clientWidth + 1)
      .map(el => [el.id || el.tagName, el.clientWidth, el.scrollWidth]);
  });
  expect(overflow).toEqual([]);
}

for (const width of [320, 375, 720, 768, 1024, 1440]) {
  test('painel, filtros e formulários cabem em ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await expect(page.locator('#taskTable tr')).toHaveCount(7);
    await checkLayout(page);
    await page.locator('#filterToggle').click();
    await expect(page.locator('#filters')).toBeVisible();
    await checkLayout(page);
    await page.locator('#newTask').click();
    await expect(page.locator('#editor')).toBeVisible();
    await checkLayout(page);
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await page.locator('#login').click();
    await expect(page.locator('#auth')).toBeVisible();
    await checkLayout(page);
    await page.locator('#demo').click();
    await navigate(page, 'Integrações');
    await expect(page.getByLabel('URL do MCP')).toHaveValue(/^https:\/\/.+\.supabase\.co\/functions\/v1\/central-mcp$/);
    await checkLayout(page);
  });
}

test('paginação, períodos e filtros combinados', async ({ page }) => {
  await page.goto('/');
  const count = page.locator('#taskCount');
  await expect(count).toHaveText('1–7 de 17 atividades');
  await expect(page.locator('#prev')).toBeDisabled();
  await page.locator('#next').click();
  await expect(count).toHaveText('8–14 de 17 atividades');
  await page.locator('#next').click();
  await expect(count).toHaveText('15–17 de 17 atividades');
  await expect(page.locator('#next')).toBeDisabled();
  await page.locator('#prev').click();
  await expect(count).toHaveText('8–14 de 17 atividades');
  for (const [key, n] of [['today', 4], ['late', 2], ['done', 5]]) {
    await page.locator('[data-filter="' + key + '"]').click();
    await expect(page.locator('#taskTable tr')).toHaveCount(n);
  }
  await navigate(page, 'Atividades');
  await page.locator('#areaFilter').selectOption({ label: 'Trabalho' });
  await page.locator('#agentFilter').selectOption('Dot de trabalho');
  await page.locator('#statusFilter').selectOption('em_andamento');
  await expect(page.locator('.task-title')).toHaveText(['Revisar proposta do projeto']);
  await page.locator('#search').fill('inexistente');
  await expect(page.locator('#taskTable')).toContainText('Nenhum resultado');
  await page.locator('#clear').click();
  await expect(count).toHaveText('1–7 de 17 atividades');
  await page.locator('#search').fill('AUTOMACAO');
  await expect(page.locator('.task-title')).toContainText(['Testar fluxo de automação']);
});

test('criação e edição local, fila do agente, conclusão e reabertura no celular', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto('/');
  await page.locator('#newTask').click();
  await page.locator('#taskTitle').fill('Atividade temporária');
  await page.locator('#taskArea').selectOption({ label: 'Estudos' });
  await page.locator('#taskProject').selectOption({ label: 'Laboratório' });
  await page.locator('#priority').selectOption('1');
  await page.locator('#estimate').fill('45');
  await page.locator('#due').fill('2027-03-04');
  await page.locator('#agent').fill('Dot de teste');
  await page.locator('#save').click();
  await expect(page.locator('#editor')).toBeHidden();
  await navigate(page, 'Agentes');
  await page.locator('#details').getByRole('button', { name: /Dot de teste/ }).click();
  await expect(page.locator('#agentFilter')).toHaveValue('Dot de teste');
  await expect(page.locator('.task-title')).toHaveText(['Atividade temporária']);
  await page.locator('.task-title').click();
  await expect(page.locator('#estimate')).toHaveValue('45');
  await expect(page.locator('#due')).toHaveValue('2027-03-04');
  await expect(page.locator('#priority')).toHaveValue('1');
  const title = 'Revisão <b>final</b> ' + 'a'.repeat(160);
  await page.locator('#taskTitle').fill(title);
  await page.locator('#save').click();
  await expect(page.locator('#editor')).toBeHidden();
  await page.locator('#search').fill('Revisão <b>final');
  await expect(page.locator('.task-title')).toHaveText([title]);
  await checkLayout(page);
  const check = page.getByRole('checkbox');
  await check.click();
  await expect(check).toBeChecked();
  await check.click();
  await expect(check).not.toBeChecked();
  await page.reload();
  await expect(page.locator('#taskCount')).toHaveText('1–7 de 17 atividades');
  await expect(page.locator('#agentFilter')).not.toContainText('Dot de teste');
});

const task = {
  id: '00000000-0000-4000-8000-000000000123',
  titulo: 'Atividade da sessão simulada', area_codigo: 'teste', area: 'Teste',
  prioridade: 2, status: 'pendente', prazo: null, agente: 'Dot simulado',
  atualizado_em: '2026-10-01T00:00:00.123456+00:00'
};

async function login(page, { allowed = true, saveError } = {}) {
  const calls = [];
  const writes = [];
  await page.route('https://*.supabase.co/**', async route => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    calls.push(pathname);
    if (pathname === '/auth/v1/token') {
      expect(searchParams.get('grant_type')).toBe('password');
      expect(request.headers().authorization).toBeUndefined();
      return route.fulfill({ json: { access_token: 'token-simulado', expires_in: 3600 } });
    }
    expect(request.headers().authorization).toBe('Bearer token-simulado');
    if (pathname === '/auth/v1/logout') {
      expect(searchParams.get('scope')).toBe('local');
      return route.fulfill({ status: 204 });
    }
    if (pathname === '/rest/v1/dashboard_acesso_web') {
      return route.fulfill({ json: [{ permitido: allowed }] });
    }
    expect(calls[1]).toBe('/rest/v1/dashboard_acesso_web');
    if (pathname === '/rest/v1/rpc/dashboard_salvar_tarefa') {
      expect(request.method()).toBe('POST');
      const body = request.postDataJSON();
      writes.push(body);
      if (saveError) return route.fulfill({ status: saveError });
      return route.fulfill({ json: { ...task, ...body.p_dados, atualizado_em: '2026-10-02T00:00:00Z' } });
    }
    const views = {
      tarefas: [task], areas: [{ codigo: 'teste', nome: 'Teste' }],
      projetos: [], rotinas: [], oportunidades: [], habitos: []
    };
    const name = pathname.match(/^\/rest\/v1\/dashboard_(\w+)_web$/)?.[1];
    expect(views).toHaveProperty(name);
    return route.fulfill({ json: views[name] });
  });
  await page.goto('/');
  await page.locator('#login').click();
  await page.locator('#email').fill('teste@example.org');
  await page.locator('#password').fill('senha-ficticia');
  await page.locator('#signin').click();
  return { calls, writes };
}

test('sessão autorizada usa versão, grava somente o status e limpa os dados ao sair', async ({ page }) => {
  const { calls, writes } = await login(page);
  await expect(page.locator('.task-title')).toHaveText([task.titulo]);
  await expect(page.locator('#password')).toHaveValue('');
  const check = page.getByRole('checkbox');
  await check.click();
  await expect(check).toBeChecked();
  expect(writes).toEqual([{ p_dados: { status: 'concluida' }, p_id: task.id, p_versao: task.atualizado_em }]);
  await page.locator('#logout').click();
  await expect.poll(() => calls.at(-1)).toBe('/auth/v1/logout');
  await expect(page.locator('#login')).toBeVisible();
  await expect(page.locator('#taskCount')).toHaveText('1–7 de 17 atividades');
  await expect(page.locator('body')).not.toContainText(task.titulo);
  await expect(page.locator('body')).not.toContainText(task.agente);
});

test('a falta de autorização bloqueia as consultas e edições', async ({ page }) => {
  const { calls } = await login(page, { allowed: false });
  await expect(page.locator('#loginError')).toContainText('não autorizada');
  await expect(page.locator('#taskCount')).toHaveText('1–7 de 17 atividades');
  expect(calls.filter(path => path.startsWith('/rest/'))).toEqual(['/rest/v1/dashboard_acesso_web']);
});

test('erro 403 durante a gravação encerra a sessão e remove os dados privados', async ({ page }) => {
  await login(page, { saveError: 403 });
  await page.getByRole('checkbox', { name: 'Concluir ' + task.titulo }).click();
  await expect(page.locator('#loginError')).toContainText('Sessão encerrada');
  await expect(page.locator('body')).not.toContainText(task.titulo);
  await expect(page.locator('body')).not.toContainText(task.agente);
});

test('um conflito com o agente recarrega a lista sem repetir a gravação', async ({ page }) => {
  const { calls, writes } = await login(page, { saveError: 409 });
  await page.getByRole('checkbox', { name: 'Concluir ' + task.titulo }).click();
  await expect(page.locator('#banner')).toContainText('nova versão');
  await expect(page.getByRole('checkbox')).not.toBeChecked();
  expect(writes).toHaveLength(1);
  expect(calls.filter(path => path === '/rest/v1/dashboard_tarefas_web')).toHaveLength(2);
});
