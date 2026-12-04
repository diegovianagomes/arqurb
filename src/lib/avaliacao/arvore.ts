import type { Item, No } from "./tipos";

const porOrdem = (a: Item, b: Item) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR");

/** Monta a árvore de itens de uma etapa (raízes = parent_id nulo). */
export function montarArvore(itens: Item[], etapaId?: string): No[] {
  const daEtapa = etapaId ? itens.filter((i) => i.etapa_id === etapaId) : itens;
  const nos = new Map<string, No>(daEtapa.map((i) => [i.id, { ...i, filhos: [] }]));
  const raizes: No[] = [];
  for (const no of nos.values()) {
    const pai = no.parent_id ? nos.get(no.parent_id) : undefined;
    if (pai) pai.filhos.push(no);
    else raizes.push(no);
  }
  const ordenar = (lista: No[]) => {
    lista.sort(porOrdem);
    lista.forEach((n) => ordenar(n.filhos));
  };
  ordenar(raizes);
  return raizes;
}

/** Itens sem filhos: onde as notas são lançadas. */
export function folhas(itens: Item[]): Item[] {
  const comFilho = new Set(itens.map((i) => i.parent_id).filter(Boolean));
  return itens.filter((i) => !comFilho.has(i.id));
}

/** Folhas em ordem de leitura (profundidade), com o caminho de nomes até elas. */
export function folhasEmOrdem(raizes: No[]): { item: No; caminho: string[] }[] {
  const saida: { item: No; caminho: string[] }[] = [];
  const visitar = (no: No, caminho: string[]) => {
    if (no.filhos.length === 0) saida.push({ item: no, caminho });
    else no.filhos.forEach((f) => visitar(f, [...caminho, no.nome]));
  };
  raizes.forEach((r) => visitar(r, []));
  return saida;
}

/** IDs de todas as folhas abaixo de cada item (incluindo ele, se for folha). */
export function folhasPorItem(itens: Item[]): Map<string, string[]> {
  const filhos = new Map<string, string[]>();
  for (const i of itens) {
    if (i.parent_id) filhos.set(i.parent_id, [...(filhos.get(i.parent_id) ?? []), i.id]);
  }
  const memo = new Map<string, string[]>();
  const resolver = (id: string): string[] => {
    const cache = memo.get(id);
    if (cache) return cache;
    const f = filhos.get(id);
    const r = f && f.length ? f.flatMap(resolver) : [id];
    memo.set(id, r);
    return r;
  };
  itens.forEach((i) => resolver(i.id));
  return memo;
}
