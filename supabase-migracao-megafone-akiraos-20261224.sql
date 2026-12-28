-- Libera o megafone (mensagem global de ADM) para o akiraos, sem ele voltar a ser ADM
-- A permissão é a tabela privado.mensageiros, conferida por public.pode_mandar()
-- (usada por public.adm_mensagem e pelo botão do megafone no jogo).

insert into privado.mensageiros (jogador)
values ('64675981-2b2c-4af3-baee-4ea06d7ced77')
on conflict do nothing;
