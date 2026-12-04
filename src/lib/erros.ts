/** Converte erros do Postgres/PostgREST em mensagens para o usuário. */
export function mensagemErro(e: { code?: string; message: string } | null | undefined, padrao = "Não foi possível salvar.") {
  if (!e) return padrao;
  if (e.code === "23505") return "Já existe um registro com esses dados.";
  if (e.code === "23503") return "Este registro está em uso e não pode ser removido.";
  if (e.code === "42501") return "Você não tem permissão para esta ação.";
  if (e.code === "P0001") return e.message; // raise exception das regras do banco
  return e.message || padrao;
}
