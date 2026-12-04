-- Esquema base do sistema de avaliação de ateliê.
-- Hierarquia: oferta (semestre) -> 2 etapas -> itens (entrega/orientação) -> sub-avaliações (n níveis).
-- Notas são lançadas só nas folhas, por professor; a nota da folha é a média dos professores.

create type public.papel as enum ('admin', 'professor', 'aluno');
create type public.status_oferta as enum ('rascunho', 'estrutura_fechada', 'em_lancamento', 'encerrada');
create type public.tipo_item as enum ('entrega', 'orientacao', 'subavaliacao');

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  nome         text not null check (length(trim(nome)) > 0),
  email        text not null,
  papel        public.papel not null,
  matricula    text,
  trocar_senha boolean not null default true,
  created_at   timestamptz not null default now()
);

-- Configuração global de segurança (linha única).
create table public.config_seguranca (
  id        boolean primary key default true check (id),
  admin_mfa boolean not null default true
);
insert into public.config_seguranca (id, admin_mfa) values (true, true);

create table public.disciplinas (
  id         uuid primary key default gen_random_uuid(),
  codigo     text not null unique check (length(trim(codigo)) > 0),
  nome       text not null check (length(trim(nome)) > 0),
  created_at timestamptz not null default now()
);

create table public.ofertas (
  id              uuid primary key default gen_random_uuid(),
  disciplina_id   uuid not null references public.disciplinas (id) on delete restrict,
  ano             smallint not null check (ano between 2000 and 2100),
  semestre        smallint not null check (semestre in (1, 2)),
  num_professores smallint not null check (num_professores between 2 and 3),
  nota_total      numeric(6, 2) not null default 100 check (nota_total > 0),
  status          public.status_oferta not null default 'rascunho',
  created_at      timestamptz not null default now(),
  unique (disciplina_id, ano, semestre)
);

create table public.oferta_professores (
  oferta_id    uuid not null references public.ofertas (id) on delete cascade,
  professor_id uuid not null references public.profiles (id) on delete restrict,
  primary key (oferta_id, professor_id)
);
create index on public.oferta_professores (professor_id);

create table public.oferta_alunos (
  oferta_id uuid not null references public.ofertas (id) on delete cascade,
  aluno_id  uuid not null references public.profiles (id) on delete restrict,
  primary key (oferta_id, aluno_id)
);
create index on public.oferta_alunos (aluno_id);

create table public.etapas (
  id        uuid primary key default gen_random_uuid(),
  oferta_id uuid not null references public.ofertas (id) on delete cascade,
  ordem     smallint not null check (ordem in (1, 2)),
  nome      text not null check (length(trim(nome)) > 0),
  valor     numeric(6, 2) not null check (valor >= 0),
  publicada boolean not null default false,
  unique (oferta_id, ordem)
);

create table public.itens (
  id         uuid primary key default gen_random_uuid(),
  etapa_id   uuid not null references public.etapas (id) on delete cascade,
  parent_id  uuid references public.itens (id) on delete cascade,
  tipo       public.tipo_item not null,
  nome       text not null check (length(trim(nome)) > 0),
  descricao  text,
  valor      numeric(6, 2) not null check (valor > 0),
  ordem      integer not null default 0,
  prazo      date,
  created_at timestamptz not null default now(),
  -- entrega/orientação ficam no topo da etapa; sub-avaliação sempre tem pai
  check ((tipo = 'subavaliacao') = (parent_id is not null))
);
create index on public.itens (etapa_id);
create index on public.itens (parent_id);

create table public.notas (
  id           uuid primary key default gen_random_uuid(),
  oferta_id    uuid not null references public.ofertas (id) on delete cascade,
  item_id      uuid not null references public.itens (id) on delete cascade,
  aluno_id     uuid not null references public.profiles (id) on delete cascade,
  professor_id uuid not null references public.profiles (id) on delete restrict,
  valor        numeric(6, 2) not null check (valor >= 0),
  updated_at   timestamptz not null default now(),
  unique (item_id, aluno_id, professor_id)
);
create index on public.notas (oferta_id);

create table public.notas_historico (
  id           bigint generated always as identity primary key,
  oferta_id    uuid not null references public.ofertas (id) on delete cascade,
  nota_id      uuid not null,
  item_id      uuid not null,
  aluno_id     uuid not null,
  professor_id uuid not null,
  operacao     text not null check (operacao in ('INSERT', 'UPDATE', 'DELETE')),
  valor_antigo numeric(6, 2),
  valor_novo   numeric(6, 2),
  alterado_por uuid,
  alterado_em  timestamptz not null default now()
);
create index on public.notas_historico (oferta_id, alterado_em desc);
