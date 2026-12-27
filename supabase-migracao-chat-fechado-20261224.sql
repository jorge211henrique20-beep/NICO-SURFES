-- Fechar/abrir o chat de conversa pelo painel ADM (flag nos ajustes, vale para todos)

create or replace function public.adm_ajustes(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare v jsonb;
begin
  if not public.sou_admin() then raise exception 'so o dono' using errcode = '42501'; end if;
  v := jsonb_build_object('velInicial', least(24, greatest(10, (p->>'velInicial')::int)), 'velMax', least(44, greatest(24, (p->>'velMax')::int)),
    'aceleracao', least(10, greatest(1, (p->>'aceleracao')::int)), 'moedas', least(10, greatest(1, (p->>'moedas')::int)), 'trensMoveis', (p->>'trensMoveis')::boolean,
    'chatFechado', coalesce((p->>'chatFechado')::boolean, false));
  if v @> any (array['{"velInicial":null}','{"velMax":null}','{"aceleracao":null}','{"moedas":null}','{"trensMoveis":null}']::jsonb[]) then raise exception 'ajuste invalido'; end if;
  update public.ajustes set dados = v where id = 1; return v;
end;
$$;

create or replace function public.chat_manda(p_texto text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare eu uuid := auth.uid(); t text := trim(regexp_replace(coalesce(p_texto, ''), '\s+', ' ', 'g')); c privado.chat; m jsonb;
begin
  if eu is null or not exists (select 1 from public.perfis where id = eu) then raise exception 'sem conta' using errcode = '42501'; end if;
  if char_length(t) not between 1 and 150 then raise exception 'texto invalido' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('chat:' || eu));
  if not public.sou_admin() and coalesce((select (dados->>'chatFechado')::boolean from public.ajustes where id = 1), false) then raise exception 'chat_fechado' using errcode = 'P0001'; end if;
  if exists (select 1 from privado.chat_calados where jogador = eu and ate > now()) then raise exception 'calado' using errcode = 'P0001'; end if;
  if exists (select 1 from privado.chat where de = eu and quando > now() - interval '2 seconds') or (select count(*) from privado.chat where de = eu and quando > now() - interval '1 minute') >= 15 then raise exception 'espere' using errcode = 'P0001'; end if;
  insert into privado.chat (de, texto) values (eu, left(privado.chat_limpa(t), 150)) returning * into c;
  delete from privado.chat where id <= c.id - 500;
  m := privado.chat_json(c); perform realtime.send(m, 'fala', 'chat', true); return m;
end;
$$;

create or replace function public.chat_le()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then raise exception 'sem conta' using errcode = '42501'; end if;
  return jsonb_build_object(
    'msgs', coalesce((select jsonb_agg(privado.chat_json(c) order by c.id) from (select * from privado.chat order by id desc limit 60) x join privado.chat c on c.id = x.id), '[]'::jsonb),
    'fechado', coalesce((select (dados->>'chatFechado')::boolean from public.ajustes where id = 1), false),
    'calado', (select floor(extract(epoch from ate) * 1000) from privado.chat_calados where jogador = auth.uid() and ate > now()),
    'calados', case when public.sou_admin() then coalesce((select jsonb_agg(jogador) from privado.chat_calados where ate > now()), '[]'::jsonb) else '[]'::jsonb end);
end;
$$;
