-- Libera TUDO de novo em massa, DEPOIS do backup privado.backup_*_antes_liberar_tudo_dnv_20261224 (conferido).
-- Todo mundo: ADM (painel), mensageiro (megafone/música), chat sempre liberado, sem silêncios, sem bans,
-- selos verificado+influenciador+X1+</> (desenvolvedor), todas as skins (guardados) e ranking no máximo
-- de tempo (ms = 2147483647) com as moedas máximas de cada modo e data de hoje (vale geral e semanal).

insert into privado.admins (jogador)
select id from public.perfis
on conflict (jogador) do nothing;

insert into privado.mensageiros (jogador)
select id from public.perfis
on conflict (jogador) do nothing;

insert into privado.chat_liberados (jogador)
select id from public.perfis
on conflict (jogador) do nothing;

delete from privado.chat_calados;

update auth.users
set banned_until = null
where banned_until is not null and banned_until > now();

update public.perfis
set verificado = true, influenciador = true, x1 = true, desenvolvedor = true;

update public.guardados
set codigos = '{"PAPAINOEL":false,"ELFO":false,"NICOREI":false,"BRASIL":false,"NINJA":false,"NEON":false,"ARCOIRIS":false,"AKIRA":false,"PIXEL":false,"NEYMAR":false,"GABIMARU":false,"ESQUELET":false,"CABECAO":false}'::jsonb || codigos;

insert into public.guardados (jogador, codigos)
select p.id, '{"PAPAINOEL":false,"ELFO":false,"NICOREI":false,"BRASIL":false,"NINJA":false,"NEON":false,"ARCOIRIS":false,"AKIRA":false,"PIXEL":false,"NEYMAR":false,"GABIMARU":false,"ESQUELET":false,"CABECAO":false}'::jsonb
from public.perfis p
where not exists (select 1 from public.guardados g where g.jogador = p.id)
on conflict (jogador) do nothing;

create temp table maximas_ranking_dnv on commit drop as
select modo, max(moedas) as max_moedas from public.recordes group by modo;

update public.recordes r
set ms = 2147483647, moedas = m.max_moedas, quando = now()
from maximas_ranking_dnv m
where m.modo = r.modo;

insert into public.recordes (jogador, modo, ms, moedas, quando)
select p.id, m.modo, 2147483647, m.max_moedas, now()
from public.perfis p
cross join maximas_ranking_dnv m
where not exists (
  select 1 from public.recordes r where r.jogador = p.id and r.modo = m.modo
);

notify pgrst, 'reload schema';
