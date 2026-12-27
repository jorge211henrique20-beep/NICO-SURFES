-- E-mail de recuperação + troca de senha só no perfil
-- O login continua por nome: email_por_nome acha o e-mail atual da conta no Auth.
-- troca_email_conta: só o próprio jogador logado, troca o e-mail da conta dele.

create or replace function public.email_por_nome(p_nome text)
returns text
language sql
stable
security definer
set search_path = public, auth
as $$
  select u.email
  from public.perfis p
  join auth.users u on u.id = p.id
  where lower(p.nome) = lower(btrim(coalesce(p_nome, '')))
  limit 1;
$$;

grant execute on function public.email_por_nome(text) to anon, authenticated;

create or replace function public.troca_email_conta(p_email text)
returns text
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  eu uuid := auth.uid();
  em text := lower(btrim(coalesce(p_email, '')));
begin
  if eu is null then
    raise exception 'sem conta' using errcode = '42501';
  end if;

  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or em like '%@nicosurfes.invalid' then
    raise exception 'email invalido' using errcode = 'P0001';
  end if;

  if exists (select 1 from auth.users where lower(email) = em and id <> eu) then
    raise exception 'email em uso' using errcode = '23505';
  end if;

  update auth.users
     set email = em,
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         confirmation_token = '',
         email_change = '',
         email_change_token_new = '',
         email_change_token_current = '',
         email_change_confirm_status = 0,
         updated_at = now()
   where id = eu;

  update auth.identities
     set identity_data = jsonb_set(coalesce(identity_data, '{}'::jsonb), '{email}', to_jsonb(em)),
         updated_at = now()
   where user_id = eu
     and provider = 'email';

  return em;
end;
$$;

grant execute on function public.troca_email_conta(text) to authenticated;
