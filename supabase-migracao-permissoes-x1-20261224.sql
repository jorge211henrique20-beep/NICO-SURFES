-- Permissão de leitura da coluna nova x1 (ranking geral usa anon; painel usa authenticated)

grant select (x1) on public.perfis to anon, authenticated;

notify pgrst, 'reload schema';
