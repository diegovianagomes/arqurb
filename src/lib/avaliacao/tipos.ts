export type TipoItem = "entrega" | "orientacao" | "subavaliacao";
export type StatusOferta = "rascunho" | "estrutura_fechada" | "em_lancamento" | "encerrada";

export type Item = {
  id: string;
  etapa_id: string;
  parent_id: string | null;
  tipo: TipoItem;
  nome: string;
  descricao?: string | null;
  valor: number;
  ordem: number;
  prazo?: string | null;
};

export type Etapa = {
  id: string;
  oferta_id: string;
  ordem: number;
  nome: string;
  valor: number;
  publicada: boolean;
};

export type Nota = {
  id: string;
  item_id: string;
  aluno_id: string;
  professor_id: string;
  valor: number;
};

export type No = Item & { filhos: No[] };

export const ROTULO_TIPO: Record<TipoItem, string> = {
  entrega: "Entrega",
  orientacao: "Orientação",
  subavaliacao: "Sub-avaliação",
};

export const ROTULO_STATUS: Record<StatusOferta, string> = {
  rascunho: "Rascunho",
  estrutura_fechada: "Estrutura fechada",
  em_lancamento: "Lançamento aberto",
  encerrada: "Encerrada",
};
