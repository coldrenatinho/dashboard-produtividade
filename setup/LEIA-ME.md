# Configuração privada do painel

O site pode ser aberto imediatamente no modo demonstração. **Não habilite o acesso real até criar e verificar a conta de acesso do proprietário no Supabase.** Na tela Authentication > Users, crie a conta do proprietário com senha exclusiva, por fluxo de confirmação ou convite oficial. Não reutilize senhas de outros serviços, não publique chaves secretas. O acesso ao painel é somente leitura.

1. Confirme o e-mail e a identidade da conta e obtenha seu UUID em Authentication > Users.
2. Em `ativar_acesso.sql`, substitua apenas o placeholder do UUID; execute pelo SQL Editor do projeto.
3. Antes de abrir publicamente, valide RLS e teste as três situações descritas no final do SQL. Se algum teste falhar, mantenha as permissões fechadas.
4. Publique **somente o conteúdo de site/** num repositório GitHub dedicado. Não envie a pasta setup/ após inserir UUID, nem credenciais.
5. Use o GitHub Pages como hospedagem estática gratuita; quando o plano exigir repositório público, o código permanece público, mas a leitura do banco exige sessão autenticada e UUID autorizado.

O site não grava informações, não dispara automações e não simula dados reais. As tarefas existentes no Supabase são uma fotografia inicial do Notion. O n8n ainda precisa ser configurado para sincronizar.

Referências: https://supabase.com/docs/guides/database/postgres/row-level-security ; https://supabase.com/docs/guides/database/views ; https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site .
