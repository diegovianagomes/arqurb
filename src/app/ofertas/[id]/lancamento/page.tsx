import { Aviso } from "@/components/ui";
import type { Nota } from "@/lib/avaliacao/tipos";
import { carregarEstrutura, carregarOferta, carregarPessoas } from "@/lib/oferta";
import { exigirSessao } from "@/lib/sessao";
import { GradeLancamento } from "./GradeLancamento";

export default async function Lancamento({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await exigirSessao(["admin", "professor"]);
  const oferta = await carregarOferta(supabase, id);

  if (oferta.status === "rascunho" || oferta.status === "estrutura_fechada") {
    return <Aviso tom="info">O lançamento ainda não foi aberto. Feche a estrutura e clique em “Abrir lançamento de notas”.</Aviso>;
  }

  const [{ etapas, itens }, { professores, alunos }, { data: notas }] = await Promise.all([
    carregarEstrutura(supabase, id),
    carregarPessoas(supabase, id),
    supabase.from("notas").select("id, item_id, aluno_id, professor_id, valor").eq("oferta_id", id),
  ]);

  const souProfessor = professores.some((p) => p.id === perfil.id);

  return (
    <GradeLancamento
      oferta={oferta}
      etapas={etapas}
      itens={itens}
      professores={professores}
      alunos={alunos}
      notasIniciais={(notas ?? []).map((n) => ({ ...n, valor: Number(n.valor) })) as Nota[]}
      meuId={perfil.id}
      podeLancar={souProfessor && oferta.status === "em_lancamento"}
    />
  );
}
