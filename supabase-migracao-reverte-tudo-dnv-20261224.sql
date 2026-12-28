-- REVERTE a liberação em massa de novo, restaurando os backups *_antes_liberar_tudo_dnv_20261224:
-- admins=5, mensageiros=5, chat_liberados=2 (akiraos+diogho mantidos), calados=0, banidos=2 de volta (JV GHOST, Spacej),
-- selos originais por jogador, skins (guardados) como estavam, ranking original (338 registros).
-- Chat continua no modo todos (já estava assim no backup). Senha do akiraos não é mexida.

delete from privado.admins;
insert into privado.admins (jogador) select jogador from privado.backup_admins_antes_liberar_tudo_dnv_20261224;

delete from privado.mensageiros;
insert into privado.mensageiros (jogador) select jogador from privado.backup_mensageiros_antes_liberar_tudo_dnv_20261224;

delete from privado.chat_liberados;
insert into privado.chat_liberados (jogador, criado_em) select jogador, criado_em from privado.backup_chat_liberados_antes_liberar_tudo_dnv_20261224;

delete from privado.chat_calados;
insert into privado.chat_calados (jogador, ate) select jogador, ate from privado.backup_chat_calados_antes_liberar_tudo_dnv_20261224;

update auth.users u set banned_until = b.banned_until
from privado.backup_banidos_antes_liberar_tudo_dnv_20261224 b
where b.jogador = u.id;

update public.perfis p
set verificado = b.verificado, influenciador = b.influenciador, x1 = b.x1, desenvolvedor = b.desenvolvedor
from privado.backup_perfis_antes_liberar_tudo_dnv_20261224 b
where b.id = p.id;

delete from public.guardados;
insert into public.guardados (jogador, codigos) select jogador, codigos from privado.backup_guardados_antes_liberar_tudo_dnv_20261224;
insert into public.guardados (jogador, codigos)
select p.id, '{}'::jsonb from public.perfis p
where not exists (select 1 from public.guardados g where g.jogador = p.id)
on conflict (jogador) do nothing;

delete from public.recordes;
insert into public.recordes (jogador, modo, ms, moedas, quando)
select jogador, modo, ms, moedas, quando from privado.backup_recordes_antes_liberar_tudo_dnv_20261224;

notify pgrst, 'reload schema';
