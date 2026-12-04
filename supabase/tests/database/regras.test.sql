-- Testes das regras de negócio e permissões. Rodar com: npx supabase test db
begin;
select plan(16);

-- 1. RLS ligado em todas as tabelas do schema public
select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0,
  'todas as tabelas de public têm RLS ativo'
);

-- 2. notas está publicada no Realtime
select ok(
  exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'notas'),
  'notas publicada no Realtime'
);

-- 3–4. Somatório
select is_empty(
  $$ select * from public.validar_estrutura('20000000-0000-4000-a000-000000000001') $$,
  'oferta do seed fecha exatamente'
);
select isnt_empty(
  $$ select * from public.validar_estrutura('20000000-0000-4000-a000-000000000002') $$,
  'oferta em rascunho sem itens aponta divergências'
);

-- Helper para simular usuário logado
create or replace function pg_temp.logar(p_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_id, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- ===== Professora Ana (prof1) =====
select pg_temp.logar('00000000-0000-4000-a000-000000000011');
set local role authenticated;

select throws_like(
  $$ select public.fechar_estrutura('20000000-0000-4000-a000-000000000002') $$,
  '%somatórios ainda não fecham%',
  'não fecha estrutura com soma errada'
);

select throws_like(
  $$ insert into public.notas (oferta_id, item_id, aluno_id, professor_id, valor)
     values ('20000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000102',
             '00000000-0000-4000-a000-000000000023', '00000000-0000-4000-a000-000000000011', 9) $$,
  '%passa do valor do item%',
  'nota acima do valor do item é recusada'
);

select throws_like(
  $$ insert into public.notas (oferta_id, item_id, aluno_id, professor_id, valor)
     values ('20000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000101',
             '00000000-0000-4000-a000-000000000023', '00000000-0000-4000-a000-000000000011', 3) $$,
  '%sub-avaliações finais%',
  'nota em item com filhos é recusada'
);

-- tenta lançar em nome do Bruno: o trigger força professor_id = quem está logado
insert into public.notas (oferta_id, item_id, aluno_id, professor_id, valor)
values ('20000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000103',
        '00000000-0000-4000-a000-000000000021', '00000000-0000-4000-a000-000000000012', 3);
select is(
  (select professor_id from public.notas
   where item_id = '30000000-0000-4000-a000-000000000103' and aluno_id = '00000000-0000-4000-a000-000000000021'),
  '00000000-0000-4000-a000-000000000011'::uuid,
  'professor_id é sempre o usuário logado'
);

-- tenta alterar nota do Bruno: RLS não deixa (0 linhas)
update public.notas set valor = 0
where professor_id = '00000000-0000-4000-a000-000000000012';
reset role;
select is(
  (select sum(valor) from public.notas where professor_id = '00000000-0000-4000-a000-000000000012'),
  8.0::numeric,
  'professor não altera nota de colega'
);

select pg_temp.logar('00000000-0000-4000-a000-000000000011');
set local role authenticated;

select throws_like(
  $$ insert into public.itens (etapa_id, tipo, nome, valor)
     select id, 'entrega', 'Item novo', 5 from public.etapas
     where oferta_id = '20000000-0000-4000-a000-000000000001' and ordem = 1 $$,
  '%Estrutura bloqueada%',
  'estrutura não muda com lançamento aberto'
);

update public.ofertas set status = 'encerrada' where id = '20000000-0000-4000-a000-000000000001';
reset role;
select is(
  (select status::text from public.ofertas where id = '20000000-0000-4000-a000-000000000001'),
  'em_lancamento',
  'professor não altera oferta direto'
);
set local role authenticated;

-- média parcial: Orientação 1 do aluno1 = (4.5 + 4.0) / 2, incompleta
select results_eq(
  $$ select round(media, 2), completa from public.v_media_folha
     where item_id = '30000000-0000-4000-a000-000000000102'
       and aluno_id = '00000000-0000-4000-a000-000000000021' $$,
  $$ values (4.25::numeric, false) $$,
  'média parcial calculada no banco'
);

-- ===== Aluno Daniel =====
select pg_temp.logar('00000000-0000-4000-a000-000000000021');
set local role authenticated;

select is_empty($$ select * from public.notas $$, 'aluno não lê notas individuais');
select is_empty(
  $$ select * from public.boletim('20000000-0000-4000-a000-000000000001') $$,
  'boletim vazio antes da publicação'
);

-- publica etapa 1 como professora e confere o boletim
reset role;
select pg_temp.logar('00000000-0000-4000-a000-000000000011');
set local role authenticated;
select public.publicar_etapa(
  (select id from public.etapas where oferta_id = '20000000-0000-4000-a000-000000000001' and ordem = 1), true);

select pg_temp.logar('00000000-0000-4000-a000-000000000021');
select isnt_empty(
  $$ select * from public.boletim('20000000-0000-4000-a000-000000000001') where nivel = 'etapa' $$,
  'boletim mostra etapa publicada'
);

-- ===== anon =====
reset role;
set local role anon;
select throws_like($$ select * from public.notas $$, '%permission denied%', 'anon sem acesso');

select * from finish();
rollback;
