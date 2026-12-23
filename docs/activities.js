export const statuses = {
  pendente: 'Pendente', em_andamento: 'Em andamento', aguardando: 'Aguardando',
  concluida: 'Concluída', cancelada: 'Cancelada'
};
export const zone = 'America/Cuiaba';
export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(new Date());
export const isOpen = t => t.status !== 'concluida' && t.status !== 'cancelada';
export const isDue = (t, date) => isOpen(t) && t.status !== 'aguardando' && t.prazo === date;
export const isLate = (t, date) => isOpen(t) && t.status !== 'aguardando' && !!t.prazo && t.prazo < date;
export const dateLabel = date => date ? new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit', month: 'short', timeZone: 'UTC',
  ...(date.slice(0, 4) !== today().slice(0, 4) && { year: 'numeric' })
}).format(new Date(date + 'T12:00:00Z')).replaceAll(' de ', ' ').replace('.', '') : 'Sem prazo';

export function groups(tasks, key) {
  const counts = new Map();
  for (const item of tasks) {
    if (item[key]) counts.set(item[key], (counts.get(item[key]) || 0) + 1);
  }
  return Array.from(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
}

const normalize = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export function filterTasks(tasks, options) {
  const { status, area, agent, search, filter, sort } = options;
  const date = today();
  const query = normalize(search.trim());
  const field = {
    all: () => true, open: isOpen, today: t => isDue(t, date),
    late: t => isLate(t, date), done: t => t.status === 'concluida'
  };
  return tasks.filter(t => field[filter](t)
    && (!status || status === t.status)
    && (!area || t.area_codigo === area)
    && (!agent || t.agente === agent)
    && (!query || normalize([t.titulo, t.area, t.projeto, t.agente].join(' ')).includes(query))
  ).sort((a, b) => {
    const title = a.titulo.localeCompare(b.titulo, 'pt-BR');
    const due = (a.prazo || '9999-12-31').localeCompare(b.prazo || '9999-12-31');
    const priority = a.prioridade - b.prioridade;
    return Number(isOpen(b)) - Number(isOpen(a)) ||
      (sort === 'titulo' ? title : sort === 'prioridade' ? priority || due : due || priority) || title;
  });
}

export function demoData() {
  const day = new Date(today() + 'T12:00:00Z');
  const offset = n => new Date(day.getTime() + n * 86400000).toISOString().slice(0, 10);
  const areas = ['Trabalho', 'Estudos', 'Pessoal', 'Carreira', 'Automações'].map(
    (nome, i) => ({ codigo: 'area-' + i, nome })
  );
  const projetos = ['Planejamento', 'Laboratório', 'Organização', 'Portfólio', 'Integrações'].map(
    (nome, i) => ({ id: 'projeto-' + i, nome, area: areas[i].nome, area_codigo: areas[i].codigo, status: 'ativo' })
  );
  const tarefas = [
    ['Revisar proposta do projeto', 0, 1, -1, 'em_andamento', 'Dot de trabalho'],
    ['Organizar materiais de estudo', 1, 2, -1],
    ['Preparar apresentação semanal', 0, 1, 0, 'em_andamento'],
    ['Atualizar portfólio profissional', 3, 2, 0, 'pendente', 'Dot de carreira'],
    ['Revisar agenda da semana', 2, 3, 0],
    ['Testar fluxo de automação', 4, 2, 0, 'pendente', 'Dot de automações'],
    ['Concluir módulo de redes', 1, 1, 1],
    ['Confirmar reunião com a equipe', 0, 2, 1, 'aguardando'],
    ['Praticar exercícios de Linux', 1, 3, 2],
    ['Organizar arquivos do projeto', 0, 3, 3, 'pendente', 'Dot de trabalho'],
    ['Planejar as compras da semana', 2, 2, 3],
    ['Pesquisar vagas remotas', 3, 3, null, 'pendente', 'Dot de carreira'],
    ['Finalizar relatório', 0, 1, 0, 'concluida'],
    ['Ler o capítulo de revisão', 1, 2, -1, 'concluida'],
    ['Agendar revisão mensal', 2, 3, -1, 'concluida'],
    ['Criar ambiente de teste', 4, 2, -2, 'concluida'],
    ['Revisar plano de estudos', 1, 2, -2, 'concluida']
  ].map(([titulo, i, prioridade, prazo, status = 'pendente', agente = null], n) => ({
    id: 'demo-' + n, titulo, prioridade, status, agente, prazo: prazo === null ? null : offset(prazo),
    area_codigo: areas[i].codigo, area: areas[i].nome, projeto_id: projetos[i].id,
    projeto: projetos[i].nome, estimativa_min: 15 * (1 + n % 4)
  }));
  return {
    tarefas, areas, projetos,
    rotinas: [{ nome: 'Revisão semanal', area: 'Trabalho', frequencia: 'semanal', estado: 'planejada', origem: 'dot' }],
    oportunidades: [{ titulo: 'Analista de infraestrutura', organizacao: 'Empresa exemplo', status: 'em_analise', tipo: 'vaga' }],
    habitos: [{ nome: 'Leitura', frequencia: 'diaria', dias_concluidos: 3, minutos_registrados: 90 }]
  };
}
