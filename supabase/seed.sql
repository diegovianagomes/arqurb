-- Dados de desenvolvimento local. NÃO usar em produção.
-- Senha de todos os usuários de teste: ver .env.example (SEED_PASSWORD).

-- MFA de admin desligado só no ambiente local.
update public.config_seguranca set admin_mfa = false;

do $$
declare
  v_senha text := 'Atelie2026teste';
  u record;
begin
  for u in
    select * from (values
      ('00000000-0000-4000-a000-000000000001'::uuid, 'admin@atelie.test',   'Coordenação',        'admin',     null),
      ('00000000-0000-4000-a000-000000000011'::uuid, 'prof1@atelie.test',   'Ana Professora',     'professor', null),
      ('00000000-0000-4000-a000-000000000012'::uuid, 'prof2@atelie.test',   'Bruno Professor',    'professor', null),
      ('00000000-0000-4000-a000-000000000013'::uuid, 'prof3@atelie.test',   'Carla Professora',   'professor', null),
      ('00000000-0000-4000-a000-000000000021'::uuid, 'aluno1@atelie.test',  'Daniel Aluno',       'aluno',     '2023001'),
      ('00000000-0000-4000-a000-000000000022'::uuid, 'aluno2@atelie.test',  'Elisa Aluna',        'aluno',     '2023002'),
      ('00000000-0000-4000-a000-000000000023'::uuid, 'aluno3@atelie.test',  'Felipe Aluno',       'aluno',     '2023003'),
      ('00000000-0000-4000-a000-000000000024'::uuid, 'aluno4@atelie.test',  'Gabriela Aluna',     'aluno',     '2023004')
    ) as t(id, email, nome, papel, matricula)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
      extensions.crypt(v_senha, extensions.gen_salt('bf')), now(),
      jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'),
                         'papel', u.papel, 'trocar_senha', false),
      jsonb_build_object('nome', u.nome, 'matricula', u.matricula),
      now(), now(), '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), u.id, u.id::text,
            jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
            'email', now(), now(), now());
  end loop;
end $$;

insert into public.disciplinas (id, codigo, nome) values
  ('10000000-0000-4000-a000-000000000001', 'ARQ601', 'Ateliê de Projeto VI'),
  ('10000000-0000-4000-a000-000000000002', 'ARQ701', 'Ateliê de Projeto VII');

-- Oferta 1: estrutura completa, lançamento aberto, notas parciais
insert into public.ofertas (id, disciplina_id, ano, semestre, num_professores, nota_total)
values ('20000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000001', 2026, 2, 3, 100);

insert into public.oferta_professores (oferta_id, professor_id) values
  ('20000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000011'),
  ('20000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000012'),
  ('20000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000013');

insert into public.oferta_alunos (oferta_id, aluno_id) values
  ('20000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000021'),
  ('20000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000022'),
  ('20000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000023'),
  ('20000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000024');

update public.etapas set nome = 'Etapa 1 · Estudo preliminar'
where oferta_id = '20000000-0000-4000-a000-000000000001' and ordem = 1;
update public.etapas set nome = 'Etapa 2 · Anteprojeto'
where oferta_id = '20000000-0000-4000-a000-000000000001' and ordem = 2;

do $$
declare
  e1 uuid := (select id from public.etapas where oferta_id = '20000000-0000-4000-a000-000000000001' and ordem = 1);
  e2 uuid := (select id from public.etapas where oferta_id = '20000000-0000-4000-a000-000000000001' and ordem = 2);
begin
  insert into public.itens (id, etapa_id, parent_id, tipo, nome, valor, ordem) values
    -- Etapa 1 = 15 + 35
    ('30000000-0000-4000-a000-000000000101', e1, null, 'orientacao', 'Orientações pontuadas', 15, 1),
    ('30000000-0000-4000-a000-000000000102', e1, '30000000-0000-4000-a000-000000000101', 'subavaliacao', 'Orientação 1', 5, 1),
    ('30000000-0000-4000-a000-000000000103', e1, '30000000-0000-4000-a000-000000000101', 'subavaliacao', 'Orientação 2', 5, 2),
    ('30000000-0000-4000-a000-000000000104', e1, '30000000-0000-4000-a000-000000000101', 'subavaliacao', 'Orientação 3', 5, 3),
    ('30000000-0000-4000-a000-000000000111', e1, null, 'entrega', 'Entrega parcial · Estudo preliminar', 35, 2),
    ('30000000-0000-4000-a000-000000000112', e1, '30000000-0000-4000-a000-000000000111', 'subavaliacao', 'Conceito e partido', 10, 1),
    ('30000000-0000-4000-a000-000000000113', e1, '30000000-0000-4000-a000-000000000111', 'subavaliacao', 'Implantação', 10, 2),
    ('30000000-0000-4000-a000-000000000114', e1, '30000000-0000-4000-a000-000000000111', 'subavaliacao', 'Plantas e cortes', 10, 3),
    ('30000000-0000-4000-a000-000000000115', e1, '30000000-0000-4000-a000-000000000111', 'subavaliacao', 'Apresentação oral', 5, 4),
    -- Etapa 2 = 10 + 40
    ('30000000-0000-4000-a000-000000000201', e2, null, 'orientacao', 'Orientações pontuadas', 10, 1),
    ('30000000-0000-4000-a000-000000000202', e2, '30000000-0000-4000-a000-000000000201', 'subavaliacao', 'Orientação 4', 5, 1),
    ('30000000-0000-4000-a000-000000000203', e2, '30000000-0000-4000-a000-000000000201', 'subavaliacao', 'Orientação 5', 5, 2),
    ('30000000-0000-4000-a000-000000000211', e2, null, 'entrega', 'Entrega final · Anteprojeto', 40, 2),
    ('30000000-0000-4000-a000-000000000212', e2, '30000000-0000-4000-a000-000000000211', 'subavaliacao', 'Pranchas técnicas', 15, 1),
    ('30000000-0000-4000-a000-000000000213', e2, '30000000-0000-4000-a000-000000000212', 'subavaliacao', 'Plantas', 5, 1),
    ('30000000-0000-4000-a000-000000000214', e2, '30000000-0000-4000-a000-000000000212', 'subavaliacao', 'Cortes e fachadas', 5, 2),
    ('30000000-0000-4000-a000-000000000215', e2, '30000000-0000-4000-a000-000000000212', 'subavaliacao', 'Detalhamento', 5, 3),
    ('30000000-0000-4000-a000-000000000216', e2, '30000000-0000-4000-a000-000000000211', 'subavaliacao', 'Coerência com o conceito', 15, 2),
    ('30000000-0000-4000-a000-000000000217', e2, '30000000-0000-4000-a000-000000000211', 'subavaliacao', 'Defesa oral', 10, 3);
end $$;

do $$
begin
  if exists (select 1 from public.validar_estrutura('20000000-0000-4000-a000-000000000001')) then
    raise exception 'Seed com somatório inválido';
  end if;
end $$;

-- Avança o fluxo direto (seed roda sem usuário logado)
do $$
begin
  perform set_config('app.transicao', 'on', true);
  update public.ofertas set status = 'em_lancamento' where id = '20000000-0000-4000-a000-000000000001';
  perform set_config('app.transicao', 'off', true);
end $$;

-- Notas parciais: Ana e Bruno já lançaram a Orientação 1; Carla ainda não.
insert into public.notas (oferta_id, item_id, aluno_id, professor_id, valor)
select '20000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000102',
       a.aluno_id, p.professor_id, p.valor
from (values
  ('00000000-0000-4000-a000-000000000021'::uuid),
  ('00000000-0000-4000-a000-000000000022'::uuid)
) a(aluno_id)
cross join (values
  ('00000000-0000-4000-a000-000000000011'::uuid, 4.5),
  ('00000000-0000-4000-a000-000000000012'::uuid, 4.0)
) p(professor_id, valor);

-- Oferta 2: rascunho com 2 professores, para testar o editor de estrutura
insert into public.ofertas (id, disciplina_id, ano, semestre, num_professores, nota_total)
values ('20000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000002', 2026, 2, 2, 100);

insert into public.oferta_professores (oferta_id, professor_id) values
  ('20000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000011'),
  ('20000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000013');

insert into public.oferta_alunos (oferta_id, aluno_id) values
  ('20000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000023'),
  ('20000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000024');
