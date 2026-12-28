-- Libera a MENSAGEM GLOBAL (megafone) para todos os jogadores com conta,
-- SEM liberar o painel ADM: public.sou_admin() continua sendo só quem está em privado.admins.
-- A música global continua restrita a ADM/mensageiros (public.pode_mandar, sem mudança),
-- assim como a política de upload da música.
-- Quem está silenciado no chat (privado.chat_calados) também não manda mensagem global.
-- Continua o limite de 1 mensagem global a cada 3 segundos por jogador.

create or replace function public.adm_mensagem(p_texto text)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare t text := trim(regexp_replace(coalesce(p_texto, ''), '\s+', ' ', 'g')); m jsonb; v bigint; n integer := 0; j uuid;
begin
  if auth.uid() is null or not exists (select 1 from public.perfis where id = auth.uid()) then raise exception 'sem conta' using errcode = '42501'; end if;
  if char_length(t) not between 1 and 120 then raise exception 'texto invalido' using errcode = 'P0001'; end if;
  if exists (select 1 from privado.chat_calados where jogador = auth.uid() and ate > now()) then raise exception 'calado' using errcode = 'P0001'; end if;
  if exists (select 1 from privado.mensagens where de = auth.uid() and quando > now() - interval '3 seconds') then raise exception 'espere' using errcode = 'P0001'; end if;
  insert into privado.mensagens (de, texto) values (auth.uid(), t) returning id into v;
  m := jsonb_build_object('id', v, 'texto', t, 'de', privado.cartao(auth.uid()));
  for j in select jogador from privado.presenca where visto > now() - interval '2 minutes' loop
    perform realtime.send(m, 'mensagem', 'jogador:' || j, true); n := n + 1;
  end loop;
  return n;
end $function$;

grant execute on function public.adm_mensagem(text) to authenticated;
notify pgrst, 'reload schema';
