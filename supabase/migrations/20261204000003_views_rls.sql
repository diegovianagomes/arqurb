-- Views de cálculo (cálculo oficial fica no banco), boletim do aluno, RLS e Realtime.

------------------------------------------------------------------------------
-- Views (security_invoker: respeitam o RLS de quem consulta)
------------------------------------------------------------------------------

create view public.v_itens_folha with (security_invoker = true) as
select i.*, e.oferta_id
from public.itens i
join public.etapas e on e.id = i.etapa_id
where not exists (select 1 from public.itens c where c.parent_id = i.id);

-- Média dos professores em cada folha, por aluno. "completa" = todos lançaram.
create view public.v_media_folha with (security_invoker = true) as
select
  f.oferta_id,
  f.etapa_id,
  f.id                                     as item_id,
  oa.aluno_id,
  avg(n.valor)                             as media,
  count(n.id)::int                         as lancadas,
  o.num_professores::int                   as esperadas,
  count(n.id) = o.num_professores          as completa
from public.v_itens_folha f
join public.ofertas o        on o.id = f.oferta_id
join public.oferta_alunos oa on oa.oferta_id = f.oferta_id
left join public.notas n     on n.item_id = f.id and n.aluno_id = oa.aluno_id
group by f.oferta_id, f.etapa_id, f.id, oa.aluno_id, o.num_professores;

-- Cada item ligado a ele mesmo e a todos os seus ancestrais.
create view public.v_item_ancestrais with (security_invoker = true) as
with recursive a as (
  select id as item_id, id as ancestral_id, parent_id from public.itens
  union all
  select a.item_id, p.id, p.parent_id
  from a join public.itens p on p.id = a.parent_id
)
select item_id, ancestral_id from a;

-- Nota de qualquer item = soma das médias das folhas abaixo dele.
create view public.v_nota_item with (security_invoker = true) as
select m.oferta_id, m.aluno_id, a.ancestral_id as item_id,
       round(sum(coalesce(m.media, 0)), 2) as nota,
       bool_and(m.completa)                as completa
from public.v_media_folha m
join public.v_item_ancestrais a on a.item_id = m.item_id
group by m.oferta_id, m.aluno_id, a.ancestral_id;

create view public.v_nota_etapa with (security_invoker = true) as
select oferta_id, etapa_id, aluno_id,
       round(sum(coalesce(media, 0)), 2) as nota,
       bool_and(completa)                as completa
from public.v_media_folha
group by oferta_id, etapa_id, aluno_id;

create view public.v_nota_oferta with (security_invoker = true) as
select oferta_id, aluno_id,
       round(sum(coalesce(media, 0)), 2) as nota,
       bool_and(completa)                as completa
from public.v_media_folha
group by oferta_id, aluno_id;

------------------------------------------------------------------------------
-- Boletim do aluno: só as próprias notas consolidadas, só etapas publicadas.
-- O aluno não lê a tabela notas (não vê a nota individual de cada professor).
------------------------------------------------------------------------------

create or replace function public.boletim(p_oferta uuid)
returns table (
  nivel text, id uuid, parent_id uuid, etapa_id uuid, tipo text,
  nome text, valor numeric, ordem int, nota numeric, completa boolean
)
language sql stable security definer set search_path = '' as $$
  with minhas as (
    select m.* from public.v_media_folha m
    join public.etapas e on e.id = m.etapa_id
    where m.oferta_id = p_oferta and m.aluno_id = auth.uid() and e.publicada
  )
  select 'etapa', e.id, null::uuid, e.id, null::text, e.nome, e.valor, e.ordem::int,
         round(sum(coalesce(m.media, 0)), 2), coalesce(bool_and(m.completa), false)
  from public.etapas e
  left join minhas m on m.etapa_id = e.id
  where e.oferta_id = p_oferta and e.publicada
    and public.is_aluno_da_oferta(p_oferta)
  group by e.id

  union all

  select 'item', i.id, i.parent_id, i.etapa_id, i.tipo::text, i.nome, i.valor, i.ordem,
         round(sum(coalesce(m.media, 0)), 2), coalesce(bool_and(m.completa), false)
  from public.itens i
  join public.etapas e on e.id = i.etapa_id
  join public.v_item_ancestrais a on a.ancestral_id = i.id
  left join minhas m on m.item_id = a.item_id
  where e.oferta_id = p_oferta and e.publicada
    and public.is_aluno_da_oferta(p_oferta)
  group by i.id
$$;

------------------------------------------------------------------------------
-- RLS
------------------------------------------------------------------------------

alter table public.profiles           enable row level security;
alter table public.config_seguranca   enable row level security;
alter table public.disciplinas        enable row level security;
alter table public.ofertas            enable row level security;
alter table public.oferta_professores enable row level security;
alter table public.oferta_alunos      enable row level security;
alter table public.etapas             enable row level security;
alter table public.itens              enable row level security;
alter table public.notas              enable row level security;
alter table public.notas_historico    enable row level security;

-- profiles: escrita só pelo servidor (service role) ou admin
create policy profiles_select on public.profiles for select to authenticated
  using (public.pode_ver_perfil(id));
create policy profiles_admin_update on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- config_seguranca: leitura para logados; escrita só via service role
create policy config_select on public.config_seguranca for select to authenticated using (true);

-- disciplinas
create policy disciplinas_select on public.disciplinas for select to authenticated using (true);
create policy disciplinas_admin on public.disciplinas for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ofertas
create policy ofertas_select on public.ofertas for select to authenticated
  using (public.is_admin() or public.is_professor_da_oferta(id) or public.is_aluno_da_oferta(id));
create policy ofertas_admin on public.ofertas for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- vínculos
create policy op_select on public.oferta_professores for select to authenticated
  using (public.is_admin() or public.is_professor_da_oferta(oferta_id) or public.is_aluno_da_oferta(oferta_id));
create policy op_admin on public.oferta_professores for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy oa_select on public.oferta_alunos for select to authenticated
  using (public.pode_gerir_oferta(oferta_id) or aluno_id = auth.uid());
create policy oa_admin on public.oferta_alunos for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- etapas: criadas por trigger; professor edita nome/valor (trigger bloqueia fora do rascunho)
create policy etapas_select on public.etapas for select to authenticated
  using (public.pode_gerir_oferta(oferta_id) or (publicada and public.is_aluno_da_oferta(oferta_id)));
create policy etapas_update on public.etapas for update to authenticated
  using (public.pode_gerir_oferta(oferta_id)) with check (public.pode_gerir_oferta(oferta_id));

-- itens
create policy itens_select on public.itens for select to authenticated
  using (
    public.pode_gerir_oferta(public.oferta_da_etapa(etapa_id))
    or (public.etapa_publicada(etapa_id) and public.is_aluno_da_oferta(public.oferta_da_etapa(etapa_id)))
  );
create policy itens_insert on public.itens for insert to authenticated
  with check (public.pode_gerir_oferta(public.oferta_da_etapa(etapa_id)));
create policy itens_update on public.itens for update to authenticated
  using (public.pode_gerir_oferta(public.oferta_da_etapa(etapa_id)))
  with check (public.pode_gerir_oferta(public.oferta_da_etapa(etapa_id)));
create policy itens_delete on public.itens for delete to authenticated
  using (public.pode_gerir_oferta(public.oferta_da_etapa(etapa_id)));

-- notas: professores da oferta leem todas; cada um escreve só as suas
create policy notas_select on public.notas for select to authenticated
  using (public.pode_gerir_oferta(oferta_id));
create policy notas_insert on public.notas for insert to authenticated
  with check (professor_id = auth.uid() and public.is_professor_da_oferta(oferta_id));
create policy notas_update on public.notas for update to authenticated
  using (professor_id = auth.uid() and public.is_professor_da_oferta(oferta_id))
  with check (professor_id = auth.uid() and public.is_professor_da_oferta(oferta_id));
create policy notas_delete on public.notas for delete to authenticated
  using (professor_id = auth.uid() and public.is_professor_da_oferta(oferta_id));

-- histórico: só leitura, gravado pelo trigger
create policy historico_select on public.notas_historico for select to authenticated
  using (public.pode_gerir_oferta(oferta_id));

------------------------------------------------------------------------------
-- Privilégios: nada para anon; funções internas fora da API
------------------------------------------------------------------------------

revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon, public;
grant execute on all functions in schema public to authenticated;
revoke execute on function public._transicao(uuid, public.status_oferta, public.status_oferta) from authenticated;
revoke execute on function public.tg_novo_usuario() from authenticated;
revoke execute on function public.tg_oferta_cria_etapas() from authenticated;
revoke execute on function public.tg_vinculo_professor() from authenticated;
revoke execute on function public.tg_vinculo_aluno() from authenticated;
revoke execute on function public.tg_nota_guarda() from authenticated;
revoke execute on function public.tg_nota_historico() from authenticated;

-- Tabelas novas não herdam acesso de anon por padrão
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on functions from anon, public;

------------------------------------------------------------------------------
-- Realtime: notas ao vivo entre professores (respeita o RLS de select)
------------------------------------------------------------------------------

alter publication supabase_realtime add table public.notas;
