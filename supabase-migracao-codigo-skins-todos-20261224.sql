-- Libera o selo </> (desenvolvedor) e TODAS as skins para todo mundo (495 perfis atuais),
-- DEPOIS do backup privado.backup_perfis/guardados_antes_codigo_skins_20261224 (495/495 conferido).
-- Skins: junta as 13 chaves de CODIGOS como "tem, mas desligada" (false) em cada guardados.codigos,
-- preservando quem já está com alguma skin equipada (true continua true).
-- A tela de Skins do jogo também foi liberada no frontend (temSkin sempre true), então vale pra conta nova.

update public.perfis set desenvolvedor = true;

update public.guardados
set codigos = '{"PAPAINOEL":false,"ELFO":false,"NICOREI":false,"BRASIL":false,"NINJA":false,"NEON":false,"ARCOIRIS":false,"AKIRA":false,"PIXEL":false,"NEYMAR":false,"GABIMARU":false,"ESQUELET":false,"CABECAO":false}'::jsonb || codigos;

insert into public.guardados (jogador, codigos)
select p.id, '{"PAPAINOEL":false,"ELFO":false,"NICOREI":false,"BRASIL":false,"NINJA":false,"NEON":false,"ARCOIRIS":false,"AKIRA":false,"PIXEL":false,"NEYMAR":false,"GABIMARU":false,"ESQUELET":false,"CABECAO":false}'::jsonb
from public.perfis p
where not exists (select 1 from public.guardados g where g.jogador = p.id)
on conflict (jogador) do nothing;

notify pgrst, 'reload schema';
