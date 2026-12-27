-- Top semanal: melhores recordes definidos/atualizados nesta semana (domingo 00:00 de Brasília)
-- public.recordes guarda 1 linha por jogador/modo; `quando` muda quando o recorde melhora.

create or replace function public.ranking_semanal(p_modo text default 'no', p_limite integer default 100)
returns jsonb
language sql
stable security definer
set search_path = public, auth
as $$
  with limites as (
    select date_trunc('week', (now() at time zone 'America/Sao_Paulo') + interval '1 day') - interval '1 day' as local_inicio
  ), faixas as (
    select local_inicio at time zone 'America/Sao_Paulo' as inicio,
           (local_inicio + interval '7 days') at time zone 'America/Sao_Paulo' as fim
    from limites
  ), lista as (
    select r.*, row_number() over (
      order by case when r.modo = 'no' then r.ms end desc,
               case when r.modo = 'yes' then r.moedas end desc,
               r.ms desc, r.quando desc, r.jogador
    ) as pos
    from public.recordes r cross join faixas f
    where r.modo = coalesce(p_modo, 'no')
      and r.quando >= f.inicio and r.quando < f.fim
      and r.ms > 0 and (r.modo = 'no' or r.moedas > 0)
    order by pos
    limit least(
      greatest(coalesce(p_limite, case when p_modo = 'yes' then 20 else 100 end), 1),
      case when p_modo = 'yes' then 20 else 100 end
    )
  )
  select jsonb_build_object(
    'inicio', (select inicio from faixas),
    'fim', (select fim from faixas),
    'fuso', 'America/Sao_Paulo',
    'modo', p_modo,
    'jogadores', coalesce((
      select jsonb_agg(
        privado.cartao(l.jogador) || jsonb_build_object('ms', l.ms, 'moedas', l.moedas, 'inicio', l.quando)
        order by l.pos
      )
      from lista l
    ), '[]'::jsonb)
  )
$$;

grant execute on function public.ranking_semanal(text, integer) to anon, authenticated, service_role;
