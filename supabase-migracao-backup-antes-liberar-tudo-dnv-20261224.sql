-- BACKUP DE TUDO antes de liberar tudo de novo em massa (estado pós-revert, 2026-12-28):
-- perfis=497 (verif=7, inf=30, x1=8, dev=1), guardados=497, recordes=338,
-- admins=5, mensageiros=5, chat_liberados=2, chat_calados=0, banidos=2.
-- Para restaurar: reinsere cada tabela a partir da sua cópia abaixo.

create table if not exists privado.backup_perfis_antes_liberar_tudo_dnv_20261224 as
select *, now() as backup_em from public.perfis;

create table if not exists privado.backup_guardados_antes_liberar_tudo_dnv_20261224 as
select jogador, codigos, now() as backup_em from public.guardados;

create table if not exists privado.backup_recordes_antes_liberar_tudo_dnv_20261224 as
select jogador, modo, ms, moedas, quando, now() as backup_em from public.recordes;

create table if not exists privado.backup_admins_antes_liberar_tudo_dnv_20261224 as
select jogador, now() as backup_em from privado.admins;

create table if not exists privado.backup_mensageiros_antes_liberar_tudo_dnv_20261224 as
select jogador, now() as backup_em from privado.mensageiros;

create table if not exists privado.backup_chat_liberados_antes_liberar_tudo_dnv_20261224 as
select jogador, criado_em, now() as backup_em from privado.chat_liberados;

create table if not exists privado.backup_chat_calados_antes_liberar_tudo_dnv_20261224 as
select jogador, ate, now() as backup_em from privado.chat_calados;

create table if not exists privado.backup_banidos_antes_liberar_tudo_dnv_20261224 as
select id as jogador, banned_until, now() as backup_em
from auth.users
where banned_until is not null and banned_until > now();

alter table privado.backup_perfis_antes_liberar_tudo_dnv_20261224 enable row level security;
alter table privado.backup_guardados_antes_liberar_tudo_dnv_20261224 enable row level security;
alter table privado.backup_recordes_antes_liberar_tudo_dnv_20261224 enable row level security;
alter table privado.backup_admins_antes_liberar_tudo_dnv_20261224 enable row level security;
alter table privado.backup_mensageiros_antes_liberar_tudo_dnv_20261224 enable row level security;
alter table privado.backup_chat_liberados_antes_liberar_tudo_dnv_20261224 enable row level security;
alter table privado.backup_chat_calados_antes_liberar_tudo_dnv_20261224 enable row level security;
alter table privado.backup_banidos_antes_liberar_tudo_dnv_20261224 enable row level security;

notify pgrst, 'reload schema';
