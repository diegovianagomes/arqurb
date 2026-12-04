import type { Etapa, Item } from "./tipos";

export type Divergencia = {
  nivel: "oferta" | "etapa" | "item";
  ref_id: string;
  nome: string;
  esperado: number;
  encontrado: number;
};

/** Valores em centavos para comparar somas sem erro de ponto flutuante. */
export const centavos = (v: number) => Math.round(v * 100);
const soma = (vs: number[]) => vs.reduce((a, v) => a + centavos(v), 0) / 100;

/**
 * Espelha public.validar_estrutura: lista onde o somatório não fecha.
 * Serve para o contador ao vivo do editor; o banco continua sendo a fonte da verdade.
 */
export function validarEstrutura(
  oferta: { id: string; nota_total: number },
  etapas: Etapa[],
  itens: Item[],
): Divergencia[] {
  const out: Divergencia[] = [];

  const totalEtapas = soma(etapas.map((e) => e.valor));
  if (centavos(totalEtapas) !== centavos(oferta.nota_total)) {
    out.push({ nivel: "oferta", ref_id: oferta.id, nome: "Total do semestre", esperado: oferta.nota_total, encontrado: totalEtapas });
  }

  for (const e of etapas) {
    const s = soma(itens.filter((i) => i.etapa_id === e.id && !i.parent_id).map((i) => i.valor));
    if (centavos(s) !== centavos(e.valor)) {
      out.push({ nivel: "etapa", ref_id: e.id, nome: e.nome, esperado: e.valor, encontrado: s });
    }
  }

  for (const p of itens) {
    const filhos = itens.filter((i) => i.parent_id === p.id);
    if (!filhos.length) continue;
    const s = soma(filhos.map((f) => f.valor));
    if (centavos(s) !== centavos(p.valor)) {
      out.push({ nivel: "item", ref_id: p.id, nome: p.nome, esperado: p.valor, encontrado: s });
    }
  }

  return out;
}

/** Texto curto para o contador: "faltam 5,00 pts" / "excede 2,00 pts" / "fecha". */
export function descreverSaldo(esperado: number, encontrado: number) {
  const dif = (centavos(esperado) - centavos(encontrado)) / 100;
  if (dif === 0) return { ok: true, texto: "fecha" };
  const v = formatarNota(Math.abs(dif));
  return dif > 0 ? { ok: false, texto: `faltam ${v} pts` } : { ok: false, texto: `excede ${v} pts` };
}

export function formatarNota(n: number | null | undefined) {
  if (n === null || n === undefined || Number.isNaN(n)) return "–";
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
