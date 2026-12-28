-- Tickets do SNIPER SUPORTE: jogador abre pelo chat (/ticket), adm/dono veem e respondem no painel
-- Acesso só pelas funções abaixo (a tabela fica sem acesso direto)

create table if not exists privado.tickets (
  id bigint generated always as identity primary key,
  jogador uuid not null,
  tipo text not null default 'Outro',
  texto text not null check (char_length(btrim(texto)) between 1 and 500),
  resposta text check (resposta is null or char_length(btrim(resposta)) between 1 and 500),
  criada_em timestamptz not null default now(),
  respondida_em timestamptz
);

alter table privado.tickets enable row level security;

create or replace function public.cria_ticket(p_tipo text, p_texto text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  eu uuid := auth.uid();
  v_tipo text := coalesce(nullif(btrim(p_tipo), ''), 'Outro');
  v_texto text := btrim(coalesce(p_texto, ''));
  r privado.tickets;
begin
  if eu is null then raise exception 'sem conta' using errcode = '42501'; end if;
  if v_tipo not in ('Problema', 'Denúncia', 'Sugestão', 'Outro') then v_tipo := 'Outro'; end if;
  if char_length(v_texto) < 1 or char_length(v_texto) > 500 then
    raise exception 'ticket invalido' using errcode = 'P0001';
  end if;
  insert into privado.tickets (jogador, tipo, texto) values (eu, v_tipo, v_texto) returning * into r;
  return jsonb_build_object('id', r.id, 'tipo', r.tipo, 'texto', r.texto,
    'criada_ms', floor(extract(epoch from r.criada_em) * 1000));
end;
$function$;

create or replace function public.meus_tickets()
returns jsonb
language sql
stable security definer
set search_path to ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'tipo', t.tipo, 'texto', t.texto, 'resposta', t.resposta,
    'criada_ms', floor(extract(epoch from t.criada_em) * 1000)
  ) order by t.criada_em desc), '[]'::jsonb)
  from privado.tickets t
  where t.jogador = (select auth.uid())
$function$;

create or replace function public.adm_tickets(p_limite integer default 50)
returns jsonb
language plpgsql
stable security definer
set search_path to ''
as $function$
begin
  if not public.sou_admin() then raise exception 'so o dono' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', t.id, 'jogador', t.jogador, 'nome', p.nome, 'tipo', t.tipo, 'texto', t.texto,
      'resposta', t.resposta, 'criada_ms', floor(extract(epoch from t.criada_em) * 1000)
    ) order by t.criada_em desc)
    from (
      select * from privado.tickets order by criada_em desc
      limit least(greatest(coalesce(p_limite, 50), 1), 100)
    ) t
    left join public.perfis p on p.id = t.jogador
  ), '[]'::jsonb);
end;
$function$;

create or replace function public.adm_responde_ticket(p_id bigint, p_texto text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_texto text := btrim(coalesce(p_texto, ''));
begin
  if not public.sou_admin() then raise exception 'so o dono' using errcode = '42501'; end if;
  if char_length(v_texto) < 1 or char_length(v_texto) > 500 then
    raise exception 'resposta invalida' using errcode = 'P0001';
  end if;
  update privado.tickets set resposta = v_texto, respondida_em = now() where id = p_id;
  if not found then raise exception 'ticket nao existe' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'id', p_id);
end;
$function$;

grant execute on function public.cria_ticket(text, text) to authenticated;
grant execute on function public.meus_tickets() to authenticated;
grant execute on function public.adm_tickets(integer) to authenticated;
grant execute on function public.adm_responde_ticket(bigint, text) to authenticated;
notify pgrst, 'reload schema';
