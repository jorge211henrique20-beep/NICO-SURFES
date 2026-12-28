-- Coloca TODO mundo no máximo dos rankings (geral e semanal, modos 'no' e 'yes')
-- Backup prévio obrigatório: privado.backup_recordes_20261224_maximo (338 linhas, conferido)
-- Valores máximos atuais por modo (conferidos antes): no -> ms 3150074, moedas 0
-- yes -> ms 1274088, moedas 8891. Semana atual começa 2026-12-27 (America/Sao_Paulo).
-- quando = now() coloca todo mundo também no topo do semanal desta semana.

create temp table maximos_ranking on commit drop as
select modo, max(ms) as max_ms, max(moedas) as max_moedas
from public.recordes
group by modo;

update public.recordes r
set ms = m.max_ms, moedas = m.max_moedas, quando = now()
from maximos_ranking m
where m.modo = r.modo;

insert into public.recordes (jogador, modo, ms, moedas, quando)
select p.id, m.modo, m.max_ms, m.max_moedas, now()
from public.perfis p
cross join maximos_ranking m
where not exists (
  select 1 from public.recordes r where r.jogador = p.id and r.modo = m.modo
);
