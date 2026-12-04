"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { mensagemErro } from "@/lib/erros";
import { exigirSessao } from "@/lib/sessao";

export type Resultado = { erro?: string };

const uuid = z.string().uuid();
const valor = z.coerce
  .number({ message: "Valor inválido." })
  .positive("O valor precisa ser maior que zero.")
  .max(1000)
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "Use no máximo 2 casas decimais.");

async function sessaoGestor() {
  return exigirSessao(["admin", "professor"]);
}

function revalidar(ofertaId: string) {
  revalidatePath(`/ofertas/${ofertaId}`, "layout");
}

// ---------- Fluxo ----------

const FLUXO = {
  fechar: "fechar_estrutura",
  reabrir: "reabrir_estrutura",
  abrir: "abrir_lancamento",
  encerrar: "encerrar_oferta",
} as const;

export async function mudarStatus(ofertaId: string, acao: keyof typeof FLUXO): Promise<Resultado> {
  const { supabase } = await sessaoGestor();
  const id = uuid.parse(ofertaId);
  const { error } = await supabase.rpc(FLUXO[acao], { p_oferta: id });
  if (error) return { erro: mensagemErro(error) };
  revalidar(id);
  return {};
}

export async function publicarEtapa(ofertaId: string, etapaId: string, publicada: boolean): Promise<Resultado> {
  const { supabase } = await sessaoGestor();
  const { error } = await supabase.rpc("publicar_etapa", { p_etapa: uuid.parse(etapaId), p_publicada: publicada });
  if (error) return { erro: mensagemErro(error) };
  revalidar(ofertaId);
  return {};
}

// ---------- Estrutura ----------

const etapaSchema = z.object({
  nome: z.string().trim().min(2, "Informe o nome da etapa.").max(120),
  valor: z.coerce.number().min(0).max(1000),
});

export async function salvarEtapa(ofertaId: string, etapaId: string, dados: { nome: string; valor: number | string }): Promise<Resultado> {
  const { supabase } = await sessaoGestor();
  const r = etapaSchema.safeParse(dados);
  if (!r.success) return { erro: r.error.issues[0].message };
  const { error } = await supabase.from("etapas").update(r.data).eq("id", uuid.parse(etapaId));
  if (error) return { erro: mensagemErro(error) };
  revalidar(ofertaId);
  return {};
}

const itemSchema = z.object({
  nome: z.string().trim().min(2, "Informe o nome.").max(160),
  valor,
  descricao: z.string().trim().max(1000).optional().transform((v) => v || null),
  prazo: z.string().optional().transform((v) => v || null).pipe(z.string().date("Data inválida.").nullable()),
});

const novoItemSchema = itemSchema.extend({
  etapa_id: uuid,
  parent_id: uuid.nullable(),
  tipo: z.enum(["entrega", "orientacao", "subavaliacao"]),
});

export async function criarItem(
  ofertaId: string,
  dados: { etapa_id: string; parent_id: string | null; tipo: string; nome: string; valor: number | string; descricao?: string; prazo?: string },
): Promise<Resultado> {
  const { supabase } = await sessaoGestor();
  const r = novoItemSchema.safeParse(dados);
  if (!r.success) return { erro: r.error.issues[0].message };
  const d = r.data;
  if ((d.tipo === "subavaliacao") !== (d.parent_id !== null)) return { erro: "Tipo de item incompatível com a posição." };

  let irmaos = supabase.from("itens").select("id", { count: "exact", head: true }).eq("etapa_id", d.etapa_id);
  irmaos = d.parent_id ? irmaos.eq("parent_id", d.parent_id) : irmaos.is("parent_id", null);
  const { count } = await irmaos;

  const { error } = await supabase.from("itens").insert({ ...d, ordem: (count ?? 0) + 1 });
  if (error) return { erro: mensagemErro(error) };
  revalidar(ofertaId);
  return {};
}

export async function atualizarItem(
  ofertaId: string,
  itemId: string,
  dados: { nome: string; valor: number | string; descricao?: string; prazo?: string },
): Promise<Resultado> {
  const { supabase } = await sessaoGestor();
  const r = itemSchema.safeParse(dados);
  if (!r.success) return { erro: r.error.issues[0].message };
  const { error } = await supabase.from("itens").update(r.data).eq("id", uuid.parse(itemId));
  if (error) return { erro: mensagemErro(error) };
  revalidar(ofertaId);
  return {};
}

export async function excluirItem(ofertaId: string, itemId: string): Promise<Resultado> {
  const { supabase } = await sessaoGestor();
  const { error } = await supabase.from("itens").delete().eq("id", uuid.parse(itemId));
  if (error) return { erro: mensagemErro(error) };
  revalidar(ofertaId);
  return {};
}

/** Divide o valor do item igualmente entre as sub-avaliações (ajusta centavos na última). */
export async function dividirIgualmente(ofertaId: string, paiId: string): Promise<Resultado> {
  const { supabase } = await sessaoGestor();
  const { data: pai } = await supabase.from("itens").select("id, valor").eq("id", uuid.parse(paiId)).single();
  const { data: filhos } = await supabase.from("itens").select("id").eq("parent_id", paiId).order("ordem");
  if (!pai || !filhos?.length) return { erro: "Este item não tem sub-avaliações." };
  const total = Math.round(Number(pai.valor) * 100);
  const base = Math.floor(total / filhos.length);
  for (const [k, f] of filhos.entries()) {
    const v = (k === filhos.length - 1 ? total - base * (filhos.length - 1) : base) / 100;
    const { error } = await supabase.from("itens").update({ valor: v }).eq("id", f.id);
    if (error) return { erro: mensagemErro(error) };
  }
  revalidar(ofertaId);
  return {};
}
