-- Todo mundo no máximo de TEMPO do ranking: ms = 2147483647 (máximo do inteiro, o teto do campo)
-- Backup do estado anterior (todo mundo em 3150074/no e 8891 moedas/yes) na tabela abaixo.
-- O backup ORIGINAL (antes do primeiro máximo) continua em privado.backup_recordes_20261224_maximo.

create table if not exists privado.backup_recordes_antes_milhoes_20261224 as
select *, now() as backup_em from public.recordes;

alter table privado.backup_recordes_antes_milhoes_20261224 enable row level security;

update public.recordes set ms = 2147483647;
