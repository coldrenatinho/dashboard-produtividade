# Central de produtividade

Dashboard estático para GitHub Pages com acesso restrito via Supabase Auth, em português e responsivo. O modo de demonstração utiliza somente dados fictícios. O modo real depende de configuração e validação da conta do proprietário no Supabase.

## Implantação
No GitHub Pages, escolha **Deploy from a branch**, branch `main`, pasta `/docs`.

## Organização
- `docs/`: frontend estático (HTML, CSS e JavaScript).
- `setup/`: documentação e template SQL de configuração restrita. Antes de usar, faça uma cópia privada e siga as instruções de verificação. Nunca faça commit de UUIDs autorizados, credenciais, registros pessoais ou chaves secretas.
- O frontend utiliza exclusivamente uma chave publishable, adequada para clientes públicos. Os dados permanecem protegidos no banco. Não use service_role.

A sincronização entre Notion, Supabase e n8n é uma etapa separada, ainda não configurada.


## Tarefas e automações
Em uma sessão autorizada, use **Nova tarefa** ou **Editar**. Cancelar usa o status Cancelada e preserva o registro. Projetos são filtrados pela área. As gravações são realizadas pelo RPC `dashboard_salvar_tarefa` com proteção contra edição concorrente; o modo demonstrativo permanece isolado do banco. O token de acesso é mantido apenas na memória da aba.

`npm run check` e `npm test` validam o código local; o workflow `Dashboard CI` usa Node.js, não lê dados pessoais e não necessita secrets. Para configurar o MCP de diagnóstico somente leitura, consulte [setup/MCP-CODEX.md](setup/MCP-CODEX.md).


As seções Vagas e candidaturas (privada, via Supabase) e Notícias (curadoria manual com links oficiais) são independentes. Notícias não sincronizam automaticamente; as oportunidades só aparecem quando cadastradas no banco.
