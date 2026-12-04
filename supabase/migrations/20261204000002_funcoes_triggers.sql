-- Funções auxiliares de permissão, regras de negócio (triggers) e fluxo de status.

------------------------------------------------------------------------------
-- Auxiliares de permissão (security definer: leem tabelas sem depender de RLS)
------------------------------------------------------------------------------

create or replace function public.meu_papel()
returns public.papel language sql stable security definer set search_path = '' as $$
  select papel from public.profiles where id = auth.uid()
$$;

-- Admin só vale com MFA (aal2) quando a configuração exige.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.meu_papel() = 'admin', false)
     and (
       not (select admin_mfa from public.config_seguranca)
       or coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     )
$$;

create or replace function public.is_professor_da_oferta(p_oferta uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.oferta_professores
    where oferta_id = p_oferta and professor_id = auth.uid()
  )
$$;

create or replace function public.is_aluno_da_oferta(p_oferta uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.oferta_alunos
    where oferta_id = p_oferta and aluno_id = auth.uid()
  )
$$;

create or replace function public.pode_gerir_oferta(p_oferta uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or public.is_professor_da_oferta(p_oferta)
$$;

create or replace function public.oferta_da_etapa(p_etapa uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select oferta_id from public.etapas where id = p_etapa
$$;

create or replace function public.etapa_publicada(p_etapa uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select publicada from public.etapas where id = p_etapa), false)
$$;

-- Professor vê todos os membros das suas ofertas; aluno vê só os professores das suas.
create or replace function public.pode_ver_perfil(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_id = auth.uid()
      or public.is_admin()
      or exists (
        select 1
        from public.oferta_professores eu
        where eu.professor_id = auth.uid()
          and (
            exists (select 1 from public.oferta_professores x where x.oferta_id = eu.oferta_id and x.professor_id = p_id)
            or exists (select 1 from public.oferta_alunos x where x.oferta_id = eu.oferta_id and x.aluno_id = p_id)
          )
      )
      or exists (
        select 1
        from public.oferta_alunos eu
        join public.oferta_professores x on x.oferta_id = eu.oferta_id
        where eu.aluno_id = auth.uid() and x.professor_id = p_id
      )
$$;

------------------------------------------------------------------------------
-- Perfil criado junto com o usuário. O papel vem de app_metadata, que só o
-- servidor (service role) consegue definir.
------------------------------------------------------------------------------

create or replace function public.tg_novo_usuario()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, nome, email, papel, matricula, trocar_senha)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'nome'), ''), split_part(new.email, '@', 1)),
    new.email,
    coalesce((new.raw_app_meta_data ->> 'papel')::public.papel, 'aluno'),
    nullif(trim(new.raw_user_meta_data ->> 'matricula'), ''),
    coalesce((new.raw_app_meta_data ->> 'trocar_senha')::boolean, true)
  );
  return new;
end $$;

create trigger novo_usuario
after insert on auth.users
for each row execute function public.tg_novo_usuario();

------------------------------------------------------------------------------
-- Ofertas
------------------------------------------------------------------------------

-- Toda oferta nasce com as 2 etapas, dividindo o total ao meio.
create or replace function public.tg_oferta_cria_etapas()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_metade numeric(6, 2) := round(new.nota_total / 2, 2);
begin
  insert into public.etapas (oferta_id, ordem, nome, valor) values
    (new.id, 1, 'Etapa 1', v_metade),
    (new.id, 2, 'Etapa 2', new.nota_total - v_metade);
  return new;
end $$;

create trigger oferta_cria_etapas
after insert on public.ofertas
for each row execute function public.tg_oferta_cria_etapas();

create or replace function public.tg_oferta_guarda()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status
     and coalesce(current_setting('app.transicao', true), '') <> 'on' then
    raise exception 'O status da oferta só muda pelas ações de fluxo (fechar estrutura, abrir lançamento, encerrar).';
  end if;
  if old.status <> 'rascunho'
     and (new.num_professores, new.nota_total, new.disciplina_id, new.ano, new.semestre)
         is distinct from (old.num_professores, old.nota_total, old.disciplina_id, old.ano, old.semestre) then
    raise exception 'Configuração da oferta bloqueada: a estrutura já foi fechada.';
  end if;
  return new;
end $$;

create trigger oferta_guarda
before update on public.ofertas
for each row execute function public.tg_oferta_guarda();

------------------------------------------------------------------------------
-- Vínculos
------------------------------------------------------------------------------

create or replace function public.tg_vinculo_professor()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_status public.status_oferta;
  v_max    smallint;
  v_atual  int;
  v_oferta uuid := coalesce(new.oferta_id, old.oferta_id);
begin
  select status, num_professores into v_status, v_max from public.ofertas where id = v_oferta;
  if v_status is not null and v_status <> 'rascunho' then
    raise exception 'Os professores da oferta não podem mudar depois que a estrutura foi fechada.';
  end if;
  if tg_op = 'INSERT' then
    if (select papel from public.profiles where id = new.professor_id) is distinct from 'professor' then
      raise exception 'O usuário vinculado não é professor.';
    end if;
    select count(*) into v_atual from public.oferta_professores where oferta_id = new.oferta_id;
    if v_atual >= v_max then
      raise exception 'Esta oferta comporta no máximo % professores.', v_max;
    end if;
    return new;
  end if;
  return old;
end $$;

create trigger vinculo_professor
before insert or delete on public.oferta_professores
for each row execute function public.tg_vinculo_professor();

create or replace function public.tg_vinculo_aluno()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_oferta uuid := coalesce(new.oferta_id, old.oferta_id);
begin
  if (select status from public.ofertas where id = v_oferta) = 'encerrada' then
    raise exception 'A oferta está encerrada.';
  end if;
  if tg_op = 'INSERT' then
    if (select papel from public.profiles where id = new.aluno_id) is distinct from 'aluno' then
      raise exception 'O usuário vinculado não é aluno.';
    end if;
    return new;
  end if;
  return old;
end $$;

create trigger vinculo_aluno
before insert or delete on public.oferta_alunos
for each row execute function public.tg_vinculo_aluno();

------------------------------------------------------------------------------
-- Etapas: valor/nome só mudam em rascunho; publicação só com lançamento aberto.
------------------------------------------------------------------------------

create or replace function public.tg_etapa_guarda()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_status public.status_oferta;
begin
  select status into v_status from public.ofertas where id = old.oferta_id;
  if (new.oferta_id, new.ordem) is distinct from (old.oferta_id, old.ordem) then
    raise exception 'A ordem e a oferta de uma etapa não podem mudar.';
  end if;
  if (new.nome, new.valor) is distinct from (old.nome, old.valor) and v_status <> 'rascunho' then
    raise exception 'Estrutura bloqueada: reabra a estrutura para alterar a etapa.';
  end if;
  if new.publicada is distinct from old.publicada and v_status not in ('em_lancamento', 'encerrada') then
    raise exception 'Só é possível publicar etapas depois de abrir o lançamento.';
  end if;
  return new;
end $$;

create trigger etapa_guarda
before update on public.etapas
for each row execute function public.tg_etapa_guarda();

------------------------------------------------------------------------------
-- Itens: só mudam em rascunho; pai na mesma etapa; pai e etapa imutáveis.
------------------------------------------------------------------------------

create or replace function public.tg_item_guarda()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_etapa  uuid := coalesce(new.etapa_id, old.etapa_id);
  v_status public.status_oferta;
begin
  select o.status into v_status
  from public.etapas e join public.ofertas o on o.id = e.oferta_id
  where e.id = v_etapa;

  if v_status is not null and v_status <> 'rascunho' then
    raise exception 'Estrutura bloqueada: reabra a estrutura para alterar itens.';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  if tg_op = 'UPDATE' and (new.etapa_id, new.parent_id) is distinct from (old.etapa_id, old.parent_id) then
    raise exception 'Não é possível mover um item; exclua e recrie.';
  end if;

  if new.parent_id is not null
     and (select etapa_id from public.itens where id = new.parent_id) is distinct from new.etapa_id then
    raise exception 'A sub-avaliação precisa estar na mesma etapa do item pai.';
  end if;

  return new;
end $$;

create trigger item_guarda
before insert or update or delete on public.itens
for each row execute function public.tg_item_guarda();

------------------------------------------------------------------------------
-- Notas
------------------------------------------------------------------------------

create or replace function public.tg_nota_guarda()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_item   public.itens;
  v_oferta uuid;
  v_status public.status_oferta;
begin
  if tg_op = 'DELETE' then
    if (select status from public.ofertas where id = old.oferta_id) <> 'em_lancamento' then
      raise exception 'O lançamento de notas não está aberto.';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    -- quem lançou, para qual aluno e em qual item nunca muda
    new.item_id := old.item_id;
    new.aluno_id := old.aluno_id;
    new.professor_id := old.professor_id;
  elsif auth.uid() is not null then
    -- o cliente nunca escolhe o professor: é sempre quem está logado
    new.professor_id := auth.uid();
  end if;

  select * into v_item from public.itens where id = new.item_id;
  if v_item.id is null then
    raise exception 'Item inexistente.';
  end if;

  select e.oferta_id, o.status into v_oferta, v_status
  from public.etapas e join public.ofertas o on o.id = e.oferta_id
  where e.id = v_item.etapa_id;

  new.oferta_id := v_oferta;

  if v_status <> 'em_lancamento' then
    raise exception 'O lançamento de notas não está aberto.';
  end if;
  if exists (select 1 from public.itens c where c.parent_id = new.item_id) then
    raise exception 'Notas só podem ser lançadas nas sub-avaliações finais.';
  end if;
  if new.valor > v_item.valor then
    raise exception 'A nota % passa do valor do item "%" (%).', new.valor, v_item.nome, v_item.valor;
  end if;
  if not exists (select 1 from public.oferta_professores where oferta_id = v_oferta and professor_id = new.professor_id) then
    raise exception 'Professor não vinculado a esta oferta.';
  end if;
  if not exists (select 1 from public.oferta_alunos where oferta_id = v_oferta and aluno_id = new.aluno_id) then
    raise exception 'Aluno não matriculado nesta oferta.';
  end if;

  new.updated_at := now();
  return new;
end $$;

create trigger nota_guarda
before insert or update or delete on public.notas
for each row execute function public.tg_nota_guarda();

create or replace function public.tg_nota_historico()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r public.notas := coalesce(new, old);
begin
  if tg_op = 'UPDATE' and new.valor = old.valor then
    return null;
  end if;
  insert into public.notas_historico
    (oferta_id, nota_id, item_id, aluno_id, professor_id, operacao, valor_antigo, valor_novo, alterado_por)
  values
    (r.oferta_id, r.id, r.item_id, r.aluno_id, r.professor_id, tg_op,
     case when tg_op <> 'INSERT' then old.valor end,
     case when tg_op <> 'DELETE' then new.valor end,
     auth.uid());
  return null;
end $$;

create trigger nota_historico
after insert or update or delete on public.notas
for each row execute function public.tg_nota_historico();

------------------------------------------------------------------------------
-- Validação do somatório: devolve só as divergências (vazio = tudo fecha).
------------------------------------------------------------------------------

create or replace function public.validar_estrutura(p_oferta uuid)
returns table (nivel text, ref_id uuid, nome text, esperado numeric, encontrado numeric)
language sql stable security invoker set search_path = '' as $$
  select 'oferta', o.id, 'Total do semestre', o.nota_total, coalesce(sum(e.valor), 0)
  from public.ofertas o
  left join public.etapas e on e.oferta_id = o.id
  where o.id = p_oferta
  group by o.id
  having o.nota_total <> coalesce(sum(e.valor), 0)

  union all

  select 'etapa', e.id, e.nome, e.valor, coalesce(sum(i.valor), 0)
  from public.etapas e
  left join public.itens i on i.etapa_id = e.id and i.parent_id is null
  where e.oferta_id = p_oferta
  group by e.id
  having e.valor <> coalesce(sum(i.valor), 0)

  union all

  select 'item', p.id, p.nome, p.valor, sum(c.valor)
  from public.itens p
  join public.itens c on c.parent_id = p.id
  join public.etapas e on e.id = p.etapa_id
  where e.oferta_id = p_oferta
  group by p.id
  having p.valor <> sum(c.valor)
$$;

------------------------------------------------------------------------------
-- Fluxo de status
------------------------------------------------------------------------------

create or replace function public._transicao(p_oferta uuid, p_de public.status_oferta, p_para public.status_oferta)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_status public.status_oferta;
begin
  if not public.pode_gerir_oferta(p_oferta) then
    raise exception 'Sem permissão para alterar esta oferta.' using errcode = '42501';
  end if;
  select status into v_status from public.ofertas where id = p_oferta for update;
  if v_status is null then
    raise exception 'Oferta inexistente.';
  end if;
  if v_status <> p_de then
    raise exception 'Ação indisponível: a oferta está em "%".', v_status;
  end if;
  perform set_config('app.transicao', 'on', true);
  update public.ofertas set status = p_para where id = p_oferta;
  perform set_config('app.transicao', 'off', true);
end $$;

create or replace function public.fechar_estrutura(p_oferta uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_np smallint;
  v_n  int;
begin
  if not public.pode_gerir_oferta(p_oferta) then
    raise exception 'Sem permissão para alterar esta oferta.' using errcode = '42501';
  end if;
  if exists (select 1 from public.validar_estrutura(p_oferta)) then
    raise exception 'Os somatórios ainda não fecham. Corrija os valores antes de fechar a estrutura.';
  end if;
  if not exists (
    select 1 from public.itens i join public.etapas e on e.id = i.etapa_id where e.oferta_id = p_oferta
  ) then
    raise exception 'Cadastre ao menos uma entrega ou orientação.';
  end if;
  select num_professores into v_np from public.ofertas where id = p_oferta;
  select count(*) into v_n from public.oferta_professores where oferta_id = p_oferta;
  if v_n <> v_np then
    raise exception 'A oferta precisa de % professores vinculados (há %).', v_np, v_n;
  end if;
  perform public._transicao(p_oferta, 'rascunho', 'estrutura_fechada');
end $$;

create or replace function public.reabrir_estrutura(p_oferta uuid)
returns void language sql security definer set search_path = '' as $$
  select public._transicao(p_oferta, 'estrutura_fechada', 'rascunho')
$$;

create or replace function public.abrir_lancamento(p_oferta uuid)
returns void language sql security definer set search_path = '' as $$
  select public._transicao(p_oferta, 'estrutura_fechada', 'em_lancamento')
$$;

create or replace function public.encerrar_oferta(p_oferta uuid)
returns void language sql security definer set search_path = '' as $$
  select public._transicao(p_oferta, 'em_lancamento', 'encerrada')
$$;

create or replace function public.publicar_etapa(p_etapa uuid, p_publicada boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.pode_gerir_oferta(public.oferta_da_etapa(p_etapa)) then
    raise exception 'Sem permissão para alterar esta oferta.' using errcode = '42501';
  end if;
  update public.etapas set publicada = p_publicada where id = p_etapa;
end $$;
