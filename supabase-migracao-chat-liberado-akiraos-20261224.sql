-- Libera o chat global para o akiraos (exceção pessoal, sem voltar a ser ADM)
-- privado.chat_liberados: quem pode falar no chat mesmo nos modos 'adm'/'influenciador'
-- (o modo 'fechado' continua valendo para todos, exceto ADM). Silêncio (chat_calados) continua valendo.

create table if not exists privado.chat_liberados (
  jogador uuid primary key,
  criado_em timestamptz not null default now()
);

alter table privado.chat_liberados enable row level security;

insert into privado.chat_liberados (jogador)
values ('64675981-2b2c-4af3-baee-4ea06d7ced77')
on conflict (jogador) do nothing;

create or replace function public.chat_le()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare modo text;
begin
  if auth.uid() is null then raise exception 'sem conta' using errcode = '42501'; end if;
  modo := coalesce((select dados->>'chatModo' from public.ajustes where id = 1),
    case when coalesce((select (dados->>'chatFechado')::boolean from public.ajustes where id = 1), false) then 'fechado' else 'todos' end);
  return jsonb_build_object(
    'msgs', coalesce((select jsonb_agg(privado.chat_json(c) order by c.id) from (select * from privado.chat order by id desc limit 60) x join privado.chat c on c.id = x.id), '[]'::jsonb),
    'modo', modo,
    'fechado', modo = 'fechado',
    'pode', public.sou_admin() or (modo <> 'fechado' and (exists (select 1 from privado.chat_liberados where jogador = auth.uid()) or modo = 'todos' or (modo = 'influenciador' and exists (select 1 from public.perfis where id = auth.uid() and influenciador)))),
    'calado', (select floor(extract(epoch from ate) * 1000) from privado.chat_calados where jogador = auth.uid() and ate > now()),
    'calados', case when public.sou_admin() then coalesce((select jsonb_agg(jogador) from privado.chat_calados where ate > now()), '[]'::jsonb) else '[]'::jsonb end);
end;
$function$;

create or replace function public.chat_manda(p_texto text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare eu uuid := auth.uid(); t text := trim(regexp_replace(coalesce(p_texto, ''), '\s+', ' ', 'g')); c privado.chat; m jsonb; modo text;
begin
  if eu is null or not exists (select 1 from public.perfis where id = eu) then raise exception 'sem conta' using errcode = '42501'; end if;
  if char_length(t) not between 1 and 150 then raise exception 'texto invalido' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('chat:' || eu));
  modo := coalesce((select dados->>'chatModo' from public.ajustes where id = 1),
    case when coalesce((select (dados->>'chatFechado')::boolean from public.ajustes where id = 1), false) then 'fechado' else 'todos' end);
  if not public.sou_admin() then
    if modo = 'fechado' then raise exception 'chat_fechado' using errcode = 'P0001';
    elsif modo = 'adm' and not exists (select 1 from privado.chat_liberados where jogador = eu) then raise exception 'chat_adm' using errcode = 'P0001';
    elsif modo = 'influenciador' and not exists (select 1 from public.perfis where id = eu and influenciador) and not exists (select 1 from privado.chat_liberados where jogador = eu) then raise exception 'chat_influenciador' using errcode = 'P0001';
    end if;
  end if;
  if exists (select 1 from privado.chat_calados where jogador = eu and ate > now()) then raise exception 'calado' using errcode = 'P0001'; end if;
  if exists (select 1 from privado.chat where de = eu and quando > now() - interval '2 seconds') or (select count(*) from privado.chat where de = eu and quando > now() - interval '1 minute') >= 15 then raise exception 'espere' using errcode = 'P0001'; end if;
  insert into privado.chat (de, texto) values (eu, left(privado.chat_limpa(t), 150)) returning * into c;
  delete from privado.chat where id <= c.id - 500;
  m := privado.chat_json(c); perform realtime.send(m, 'fala', 'chat', true); return m;
end;
$function$;

notify pgrst, 'reload schema';
