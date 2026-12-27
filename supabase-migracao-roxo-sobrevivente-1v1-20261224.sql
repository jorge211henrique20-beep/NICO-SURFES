-- Roxo do sobrevivente no 1v1: quando Nathan ou NICO OWNER morrem de verdade
-- num 1v1, quem ficou vivo ganha o verificado roxo (X1) — só 1 vez: se já
-- tiver o roxo, não ganha de novo. Nathan/NICO NÃO perdem o azul.
-- Só o próprio Nathan/NICO pode chamar (auth.uid = quem morreu), e o banco
-- confere que a sala está viva e é um 1v1 com ele dentro.
-- Substitui o mp_verificado_caiu criado antes (mecânica errada, removida aqui).

drop function if exists public.mp_verificado_caiu(uuid, integer);

create or replace function public.mp_roxo_1v1_morreu(p_sala uuid, p_partida integer)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  eu uuid := auth.uid();
  v_sala privado.salas;
  v_sobrevivente uuid;
  v_linhas integer;
  v_result jsonb;
begin
  if eu is null then raise exception 'sem conta' using errcode = '42501'; end if;
  if eu not in ('678b29e9-042a-4450-b450-6f8da4003f92'::uuid, '1323e0f9-6370-468a-a28b-b8373436b26d'::uuid) then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  if p_partida is null or p_partida < 1 then raise exception 'partida invalida' using errcode = 'P0001'; end if;

  select s.* into v_sala from privado.salas s
    where s.id = p_sala and s.viva > now() - interval '90 seconds'
    for update;
  if v_sala.id is null then raise exception 'sala invalida' using errcode = '42501'; end if;
  if (select count(*) from privado.sala_gente g where g.sala = p_sala) <> 2 then
    raise exception 'partida invalida' using errcode = 'P0001';
  end if;
  if not exists (select 1 from privado.sala_gente g where g.sala = p_sala and g.jogador = eu) then
    raise exception 'voce nao participa' using errcode = 'P0001';
  end if;

  select g.jogador into v_sobrevivente from privado.sala_gente g
    where g.sala = p_sala and g.jogador <> eu;
  if v_sobrevivente is null or v_sobrevivente = eu then
    raise exception 'sobrevivente invalido' using errcode = 'P0001';
  end if;

  update public.perfis set x1 = true where id = v_sobrevivente and x1 = false;
  get diagnostics v_linhas = row_count;

  v_result := jsonb_build_object('ok', true, 'sala', p_sala, 'partida', p_partida,
    'jogador', v_sobrevivente, 'ganhou', v_linhas > 0, 'ja_tem', v_linhas = 0);
  if v_linhas > 0 then
    perform realtime.send(v_result, 'x1_desbloqueado', 'jogador:' || v_sobrevivente, true);
  end if;
  return v_result;
end;
$function$;

grant execute on function public.mp_roxo_1v1_morreu(uuid, integer) to authenticated;
notify pgrst, 'reload schema';
