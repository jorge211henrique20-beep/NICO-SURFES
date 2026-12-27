-- Selos lado a lado + ADM pode dar/tirar o verificado azul
-- cartao/meu_estado ganham 'verificado_azul' (o azul cru, separado do campo
-- 'verificado' que continua colapsado para compatibilidade com clientes antigos)
-- adm_selo aceita p_tipo = 'verificado' (dono e admin, via sou_admin())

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
  elsif p_tipo = 'verificado' then
    update public.perfis set verificado = coalesce(p_on, false) where id = p_jogador;
  else
    raise exception 'tipo invalido' using errcode = 'P0001';
  end if;
  if not found then raise exception 'jogador nao existe' using errcode = 'P0001'; end if;
end;
$$;

grant execute on function public.adm_selo(uuid, text, boolean) to authenticated;
notify pgrst, 'reload schema';
