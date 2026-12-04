import { folhasPorItem } from "./arvore";
import type { Item, Nota } from "./tipos";

export type Media = { media: number | null; lancadas: number; esperadas: number; completa: boolean };

/**
 * Média dos professores numa folha para um aluno.
 * Só para exibição imediata na grade; o resultado oficial vem das views do banco.
 */
export function mediaFolha(notas: Nota[], itemId: string, alunoId: string, esperadas: number): Media {
  const vs = notas.filter((n) => n.item_id === itemId && n.aluno_id === alunoId).map((n) => n.valor);
  const media = vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null;
  return { media, lancadas: vs.length, esperadas, completa: vs.length === esperadas };
}

/** Nota de um item (qualquer nível) = soma das médias das folhas abaixo dele. */
export function notaItem(itens: Item[], notas: Nota[], itemId: string, alunoId: string, esperadas: number) {
  const mapa = folhasPorItem(itens);
  const fs = mapa.get(itemId) ?? [itemId];
  let total = 0;
  let completa = true;
  for (const f of fs) {
    const m = mediaFolha(notas, f, alunoId, esperadas);
    total += m.media ?? 0;
    completa &&= m.completa;
  }
  return { nota: Math.round(total * 100) / 100, completa };
}

/** Nota de uma etapa = soma das médias de todas as folhas da etapa. */
export function notaEtapa(itens: Item[], notas: Nota[], etapaId: string, alunoId: string, esperadas: number) {
  const raizes = itens.filter((i) => i.etapa_id === etapaId && !i.parent_id);
  let total = 0;
  let completa = raizes.length > 0;
  for (const r of raizes) {
    const n = notaItem(itens, notas, r.id, alunoId, esperadas);
    total += n.nota;
    completa &&= n.completa;
  }
  return { nota: Math.round(total * 100) / 100, completa };
}
