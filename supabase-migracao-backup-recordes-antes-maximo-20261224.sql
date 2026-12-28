-- Backup dos rankings (tabela public.recordes = fonte do ranking geral e do semanal)
-- feito ANTES de colocar todo mundo no máximo. Fica na tabela privado abaixo.
-- Para restaurar: delete from public.recordes; insert into public.recordes
-- (jogador, modo, ms, moedas, quando) select jogador, modo, ms, moedas, quando
-- from privado.backup_recordes_20261224_maximo;

create table if not exists privado.backup_recordes_20261224_maximo (
  jogador uuid not null,
  modo text not null,
  ms integer not null,
  moedas integer not null,
  quando timestamptz not null,
  backup_em timestamptz not null default now(),
  primary key (jogador, modo)
);

alter table privado.backup_recordes_20261224_maximo enable row level security;

insert into privado.backup_recordes_20261224_maximo (jogador, modo, ms, moedas, quando)
select jogador, modo, ms, moedas, quando from public.recordes;

notify pgrst, 'reload schema';
