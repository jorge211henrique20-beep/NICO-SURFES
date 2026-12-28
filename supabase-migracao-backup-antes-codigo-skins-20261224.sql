-- BACKUP antes de liberar o selo </> (desenvolvedor) e todas as skins pra todo mundo (2026-12-28)
-- Cópia integral de public.perfis (495) e de public.guardados (495, com os codigos/skins de cada um).
-- Para restaurar: perfis a partir da cópia 1; guardados (jogador, codigos) a partir da cópia 2.

create table if not exists privado.backup_perfis_antes_codigo_skins_20261224 as
select *, now() as backup_em from public.perfis;

create table if not exists privado.backup_guardados_antes_codigo_skins_20261224 as
select jogador, codigos, now() as backup_em from public.guardados;

alter table privado.backup_perfis_antes_codigo_skins_20261224 enable row level security;
alter table privado.backup_guardados_antes_codigo_skins_20261224 enable row level security;

notify pgrst, 'reload schema';
