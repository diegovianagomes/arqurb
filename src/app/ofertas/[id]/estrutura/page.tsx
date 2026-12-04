import { carregarEstrutura, carregarOferta } from "@/lib/oferta";
import { exigirSessao } from "@/lib/sessao";
import { EditorEstrutura } from "./EditorEstrutura";

export default async function Estrutura({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await exigirSessao(["admin", "professor"]);
  const [oferta, { etapas, itens }] = await Promise.all([carregarOferta(supabase, id), carregarEstrutura(supabase, id)]);
  return <EditorEstrutura oferta={oferta} etapas={etapas} itens={itens} />;
}
