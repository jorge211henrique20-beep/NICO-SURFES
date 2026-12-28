-- BACKUP COMPLETO dos perfis antes de dar os verificados pra todo mundo (2026-12-28)
-- Cópia integral de public.perfis (495 linhas) + backup_em.
-- Para restaurar os selos: update em public.perfis a partir desta tabela
-- (verificado, influenciador, x1, desenvolvedor por jogador/id).

create table if not exists privado.backup_perfis_antes_verificados_20261224 as
select *, now() as backup_em from public.perfis;

alter table privado.backup_perfis_antes_verificados_20261224 enable row level security;

notify pgrst, 'reload schema';
