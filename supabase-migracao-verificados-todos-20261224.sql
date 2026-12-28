-- Dá os selos da categoria Verificados para TODOS os jogadores (495 perfis atuais),
-- DEPOIS do backup completo privado.backup_perfis_antes_verificados_20261224 (495 linhas, conferido).
-- Antes: verificado=7, influenciador=30, x1=8, desenvolvedor=1.
-- desenvolvedor NÃO muda: continua só o NICO OWNER (regra anterior).

update public.perfis
set verificado = true, influenciador = true, x1 = true;

notify pgrst, 'reload schema';
