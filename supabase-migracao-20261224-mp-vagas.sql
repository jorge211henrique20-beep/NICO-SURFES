-- MP: vagas fantasmas das salas (quem fechou o jogo sem clicar em sair ficava na sala_gente para sempre
-- e a sala aparecia cheia para os proximos). Limpa quem nao esta na presenca recente no mp_batida (a cada 10s
-- no cliente) e no mp_entra (antes de contar as vagas). O host nunca e limpo.
-- Aplicado em 2026-12-24 via migracao "mp_salas_limpeza_vagas". Resumo das trocas:
CREATE OR REPLACE FUNCTION public.mp_batida(p_correndo boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $f$
declare eu uuid := auth.uid(); v_nao boolean;
begin
  if eu is null then return '[]'::jsonb; end if;
  select p.nao_perturbe into v_nao from public.perfis p where p.id = eu for update;
  if not found then return '[]'::jsonb; end if;
  insert into privado.presenca (jogador, correndo) values (eu, coalesce(p_correndo, false)) on conflict (jogador) do update set visto = now(), correndo = excluded.correndo;
  update privado.salas set viva = now() where host = eu;
  delete from privado.convites where quando < now() - interval '2 minutes';
  delete from privado.sala_gente g using privado.salas s where g.sala = s.id and g.jogador <> s.host and not exists (select 1 from privado.presenca p where p.jogador = g.jogador and p.visto > now() - interval '70 seconds');
  delete from privado.sala_gente g where not exists (select 1 from privado.salas s where s.id = g.sala);
  if v_nao then delete from privado.convites where para = eu; return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(privado.convite_json(c) order by c.quando) from privado.convites c join privado.salas s on s.id = c.sala and s.viva > now() - interval '90 seconds' where c.para = eu), '[]'::jsonb);
end $f$;

CREATE OR REPLACE FUNCTION public.mp_entra(p_codigo text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $f$
declare eu uuid := auth.uid(); v privado.salas;
begin
  if eu is null then raise exception 'sem conta' using errcode = '42501'; end if;
  select * into v from privado.salas where codigo = upper(btrim(p_codigo)) and viva > now() - interval '90 seconds' for update;
  if v.id is null then raise exception 'sala nao existe' using errcode = 'P0001'; end if;
  if v.host = eu then raise exception 'sala e sua' using errcode = 'P0001'; end if;
  delete from privado.sala_gente g where g.sala = v.id and g.jogador <> v.host and not exists (select 1 from privado.presenca p where p.jogador = g.jogador and p.visto > now() - interval '70 seconds');
  if (select count(*) from privado.sala_gente where sala = v.id and jogador <> eu) >= 4 then raise exception 'sala cheia' using errcode = 'P0001'; end if;
  delete from privado.salas where host = eu;
  insert into privado.sala_gente (jogador, sala) values (eu, v.id) on conflict (jogador) do update set sala = excluded.sala, entrou = now();
  delete from privado.convites where para = eu and sala = v.id;
  return jsonb_build_object('id', v.id, 'codigo', v.codigo, 'host', privado.cartao(v.host));
end $f$;
