-- Selo roxo de X1 (perfis.x1) + modos de quem pode falar no chat
-- chatModo em public.ajustes.dados: 'todos' | 'adm' | 'influenciador' | 'fechado'
-- (chatFechado continua salvo como legado: true só quando chatModo = 'fechado')

alter table public.perfis add column if not exists x1 boolean not null default false;

update public.ajustes
set dados = dados || jsonb_build_object(
  'chatModo', case when coalesce((dados->>'chatFechado')::boolean, false) then 'fechado' else 'todos' end,
  'chatFechado', coalesce((dados->>'chatFechado')::boolean, false))
where id = 1;

create or replace function public.meu_estado()
returns jsonb
language sql
stable security definer
set search_path = public, auth
as $$
  select jsonb_build_object(
    'id', p.id,
    'nome', p.nome,
    'avatar', p.avatar,
    'foto', p.foto,
    'moldura', p.moldura,
    'efeito', p.efeito,
    'verificado', case when p.influenciador then to_jsonb('influenciador'::text) when p.x1 then to_jsonb('x1'::text) else to_jsonb(p.verificado) end,
    'influenciador', p.influenciador,
    'x1', p.x1,
    'titulo', (select t.texto from public.titulos t where t.id = p.titulo),
    'titulo_id', p.titulo,
    'titulos', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'texto', t.texto) order by j.ganho_em desc, t.id desc)
      from public.titulos_jogador j
      join public.titulos t on t.id = j.titulo
      where j.jogador = p.id
    ), '[]'::jsonb),
    'corridas', p.corridas,
    'moedas_total', p.moedas_total,
    'moedas_livres', p.moedas_total - p.moedas_gastas,
    'notas', p.notas,
    'codigos', coalesce((
      select g.codigos from public.guardados g where g.jogador = p.id
    ), '{}'::jsonb),
    'nao_perturbe', p.nao_perturbe,
    'recordes', coalesce((
      select jsonb_object_agg(r.modo, jsonb_build_object('ms', r.ms, 'moedas', r.moedas))
      from public.recordes r
      where r.jogador = p.id
    ), '{}'::jsonb),
    'admin', public.sou_admin(),
    'mensagem', public.pode_mandar()
  )
  from public.perfis p
  where p.id = (select auth.uid())
$$;

create or replace function privado.cartao(p_id uuid)
returns jsonb
language sql
stable security definer
set search_path = public, auth
as $$
  select jsonb_build_object(
    'id', p.id,
    'nome', p.nome,
    'avatar', p.avatar,
    'foto', p.foto,
    'moldura', p.moldura,
    'efeito', p.efeito,
    'verificado', case when p.influenciador then to_jsonb('influenciador'::text) when p.x1 then to_jsonb('x1'::text) else to_jsonb(p.verificado) end,
    'influenciador', p.influenciador,
    'x1', p.x1,
    'titulo', (select t.texto from public.titulos t where t.id = p.titulo)
  )
  from public.perfis p
  where p.id = p_id
$$;

create or replace function public.adm_selo(p_jogador uuid, p_tipo text, p_on boolean)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.sou_admin() then raise exception 'so o dono' using errcode = '42501'; end if;
  if p_tipo = 'influenciador' then
    update public.perfis set influenciador = coalesce(p_on, false) where id = p_jogador;
  elsif p_tipo = 'x1' then
    update public.perfis set x1 = coalesce(p_on, false) where id = p_jogador;
  else
    raise exception 'tipo invalido' using errcode = 'P0001';
  end if;
  if not found then raise exception 'jogador nao existe' using errcode = 'P0001'; end if;
end;
$$;

grant execute on function public.adm_selo(uuid, text, boolean) to authenticated;

create or replace function public.adm_ajustes(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare v jsonb; modo text; antigo text;
begin
  if not public.sou_admin() then raise exception 'so o dono' using errcode = '42501'; end if;
  modo := coalesce(nullif(p->>'chatModo', ''), case when coalesce((p->>'chatFechado')::boolean, false) then 'fechado' else 'todos' end);
  if modo not in ('todos', 'adm', 'influenciador', 'fechado') then raise exception 'ajuste invalido' using errcode = 'P0001'; end if;
  antigo := coalesce((select dados->>'chatModo' from public.ajustes where id = 1),
    case when coalesce((select (dados->>'chatFechado')::boolean from public.ajustes where id = 1), false) then 'fechado' else 'todos' end);
  v := jsonb_build_object('velInicial', least(24, greatest(10, (p->>'velInicial')::int)), 'velMax', least(44, greatest(24, (p->>'velMax')::int)),
    'aceleracao', least(10, greatest(1, (p->>'aceleracao')::int)), 'moedas', least(10, greatest(1, (p->>'moedas')::int)), 'trensMoveis', (p->>'trensMoveis')::boolean,
    'chatFechado', modo = 'fechado', 'chatModo', modo);
  if v @> any (array['{"velInicial":null}','{"velMax":null}','{"aceleracao":null}','{"moedas":null}','{"trensMoveis":null}']::jsonb[]) then raise exception 'ajuste invalido'; end if;
  update public.ajustes set dados = v where id = 1;
  if antigo is distinct from modo then perform realtime.send(jsonb_build_object('modo', modo), 'modo', 'chat', true); end if;
  return v;
end;
$$;

create or replace function public.chat_manda(p_texto text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare eu uuid := auth.uid(); t text := trim(regexp_replace(coalesce(p_texto, ''), '\s+', ' ', 'g')); c privado.chat; m jsonb; modo text;
begin
  if eu is null or not exists (select 1 from public.perfis where id = eu) then raise exception 'sem conta' using errcode = '42501'; end if;
  if char_length(t) not between 1 and 150 then raise exception 'texto invalido' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('chat:' || eu));
  modo := coalesce((select dados->>'chatModo' from public.ajustes where id = 1),
    case when coalesce((select (dados->>'chatFechado')::boolean from public.ajustes where id = 1), false) then 'fechado' else 'todos' end);
  if not public.sou_admin() then
    if modo = 'fechado' then raise exception 'chat_fechado' using errcode = 'P0001';
    elsif modo = 'adm' then raise exception 'chat_adm' using errcode = 'P0001';
    elsif modo = 'influenciador' and not exists (select 1 from public.perfis where id = eu and influenciador) then raise exception 'chat_influenciador' using errcode = 'P0001';
    end if;
  end if;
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
declare modo text;
begin
  if auth.uid() is null then raise exception 'sem conta' using errcode = '42501'; end if;
  modo := coalesce((select dados->>'chatModo' from public.ajustes where id = 1),
    case when coalesce((select (dados->>'chatFechado')::boolean from public.ajustes where id = 1), false) then 'fechado' else 'todos' end);
  return jsonb_build_object(
    'msgs', coalesce((select jsonb_agg(privado.chat_json(c) order by c.id) from (select * from privado.chat order by id desc limit 60) x join privado.chat c on c.id = x.id), '[]'::jsonb),
    'modo', modo,
    'fechado', modo = 'fechado',
    'pode', public.sou_admin() or modo = 'todos' or (modo = 'influenciador' and exists (select 1 from public.perfis where id = auth.uid() and influenciador)),
    'calado', (select floor(extract(epoch from ate) * 1000) from privado.chat_calados where jogador = auth.uid() and ate > now()),
    'calados', case when public.sou_admin() then coalesce((select jsonb_agg(jogador) from privado.chat_calados where ate > now()), '[]'::jsonb) else '[]'::jsonb end);
end;
$$;
