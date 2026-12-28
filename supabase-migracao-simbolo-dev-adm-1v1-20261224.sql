-- Símbolo de desenvolvedor (</>) só do NICO OWNER + roxo do sobrevivente vale para todo adm
-- perfis.desenvolvedor: true só no NICO OWNER; cartao/meu_estado expõem o campo
-- mp_roxo_1v1_morreu: quem chama pode ser qualquer adm (sou_admin), não só Nathan/NICO

alter table public.perfis add column if not exists desenvolvedor boolean not null default false;
grant select (desenvolvedor) on public.perfis to anon, authenticated;
update public.perfis set desenvolvedor = (id = '1323e0f9-6370-468a-a28b-b8373436b26d'::uuid);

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
    'verificado_azul', p.verificado,
    'desenvolvedor', p.desenvolvedor,
    'influenciador', p.influenciador,
    'x1', p.x1,
    'titulo', (select t.texto from public.titulos t where t.id = p.titulo)
  )
  from public.perfis p
  where p.id = p_id
$$;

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
    'verificado_azul', p.verificado,
    'desenvolvedor', p.desenvolvedor,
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
  if not public.sou_admin() then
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
