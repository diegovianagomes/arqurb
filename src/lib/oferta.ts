import "server-only";
import { notFound } from "next/navigation";
import type { Etapa, Item, StatusOferta } from "@/lib/avaliacao/tipos";
import type { criarClienteServidor } from "@/lib/supabase/server";

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>;

export type Oferta = {
  id: string;
  ano: number;
  semestre: number;
  status: StatusOferta;
  num_professores: number;
  nota_total: number;
  disciplina: { codigo: string; nome: string };
};

export async function carregarOferta(supabase: Cliente, id: string) {
  const { data } = await supabase
    .from("ofertas")
    .select("id, ano, semestre, status, num_professores, nota_total, disciplinas(codigo, nome)")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const { disciplinas, ...resto } = data;
  return {
    ...resto,
    nota_total: Number(resto.nota_total),
    disciplina: disciplinas as unknown as Oferta["disciplina"],
  } as Oferta;
}

export async function carregarEstrutura(supabase: Cliente, ofertaId: string) {
  const { data: etapas } = await supabase
    .from("etapas")
    .select("id, oferta_id, ordem, nome, valor, publicada")
    .eq("oferta_id", ofertaId)
    .order("ordem");
  const ids = (etapas ?? []).map((e) => e.id);
  const { data: itens } = ids.length
    ? await supabase
        .from("itens")
        .select("id, etapa_id, parent_id, tipo, nome, descricao, valor, ordem, prazo")
        .in("etapa_id", ids)
    : { data: [] };
  return {
    etapas: (etapas ?? []).map((e) => ({ ...e, valor: Number(e.valor) })) as Etapa[],
    itens: (itens ?? []).map((i) => ({ ...i, valor: Number(i.valor) })) as Item[],
  };
}

export async function carregarPessoas(supabase: Cliente, ofertaId: string) {
  const [{ data: profs }, { data: alunos }] = await Promise.all([
    supabase.from("oferta_professores").select("profiles(id, nome)").eq("oferta_id", ofertaId),
    supabase.from("oferta_alunos").select("profiles(id, nome, matricula)").eq("oferta_id", ofertaId),
  ]);
  const ordenar = <T extends { nome: string }>(l: T[]) => l.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return {
    professores: ordenar((profs ?? []).map((p) => p.profiles as unknown as { id: string; nome: string })),
    alunos: ordenar((alunos ?? []).map((a) => a.profiles as unknown as { id: string; nome: string; matricula: string | null })),
  };
}
