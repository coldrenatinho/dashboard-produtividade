# Central de produtividade

Dashboard estático para GitHub Pages com acesso restrito via Supabase Auth, em português e responsivo. O modo de demonstração utiliza somente dados fictícios. O modo real depende de configuração e validação da conta do proprietário no Supabase.

## Implantação
No GitHub Pages, escolha **Deploy from a branch**, branch `main`, pasta `/docs`.

## Organização
- `docs/`: frontend estático (HTML, CSS e JavaScript).
- `setup/`: documentação e template SQL de configuração restrita. Antes de usar, faça uma cópia privada e siga as instruções de verificação. Nunca faça commit de UUIDs autorizados, credenciais, registros pessoais ou chaves secretas.
- O frontend utiliza exclusivamente uma chave publishable, adequada para clientes públicos. Os dados permanecem protegidos no banco. Não use service_role.

A sincronização entre Notion, Supabase e n8n é uma etapa separada, ainda não configurada.
