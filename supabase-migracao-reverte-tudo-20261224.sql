-- REVERTE as liberações em massa (mantém akiraos/diogho individuais, como antes do "libera tudo pra todo mundo"):
-- permissões, silêncios e bans do backup_antes_liberar_tudo; selos do backup antes dos verificados;
-- skins (guardados) do backup antes do código/skins; ranking ORIGINAL (338) do backup antes do máximo.
-- Megafone volta a ser só ADM/mensageiros (pode_mandar). Tickets/SNIPER removidos do banco (tabela tinha 0 linhas).

delete from privado.admins;
insert into privado.admins (jogador) select jogador from privado.backup_admins_antes_liberar_tudo_20261224;

delete from privado.mensageiros;
insert into privado.mensageiros (jogador) select jogador from privado.backup_mensageiros_antes_liberar_tudo_20261224;

delete from privado.chat_liberados;
insert into privado.chat_liberados (jogador, criado_em) select jogador, criado_em from privado.backup_chat_liberados_antes_liberar_tudo_20261224;

delete from privado.chat_calados;
insert into privado.chat_calados (jogador, ate) select jogador, ate from privado.backup_chat_calados_antes_liberar_tudo_20261224;

update auth.users u set banned_until = b.banned_until
from privado.backup_banidos_antes_liberar_tudo_20261224 b
where b.jogador = u.id;

update public.perfis p
set verificado = b.verificado, influenciador = b.influenciador, x1 = b.x1, desenvolvedor = b.desenvolvedor
from privado.backup_perfis_antes_verificados_20261224 b
where b.id = p.id;

delete from public.guardados;
insert into public.guardados (jogador, codigos) select jogador, codigos from privado.backup_guardados_antes_codigo_skins_20261224;
insert into public.guardados (jogador, codigos)
select p.id, '{}'::jsonb from public.perfis p
where not exists (select 1 from public.guardados g where g.jogador = p.id)
on conflict (jogador) do nothing;

delete from public.recordes;
insert into public.recordes (jogador, modo, ms, moedas, quando)
select jogador, modo, ms, moedas, quando from privado.backup_recordes_20261224_maximo;

create or replace function public.adm_mensagem(p_texto text)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare t text := trim(regexp_replace(coalesce(p_texto, ''), '\\s+', ' ', 'g')); m jsonb; v bigint; n integer := 0; j uuid;
begin
  if not public.pode_mandar() then raise exception 'so o dono' using errcode = '42501'; end if;
  if char_length(t) not between 1 and 120 then raise exception 'texto invalido' using errcode = 'P0001'; end if;
  if exists (select 1 from privado.mensagens where de = auth.uid() and quando > now() - interval '3 seconds') then raise exception 'espere' using errcode = 'P0001'; end if;
  insert into privado.mensagens (de, texto) values (auth.uid(), t) returning id into v;
  m := jsonb_build_object('id', v, 'texto', t, 'de', privado.cartao(auth.uid()));
  for j in select jogador from privado.presenca where visto > now() - interval '2 minutes' loop
    perform realtime.send(m, 'mensagem', 'jogador:' || j, true); n := n + 1;
  end loop;
  return n;
end $function$;

drop function if exists public.adm_responde_ticket(bigint, text);
drop function if exists public.adm_tickets(integer);
drop function if exists public.meus_tickets();
drop function if exists public.cria_ticket(text, text);
drop table if exists privado.tickets;

notify pgrst, 'reload schema';
