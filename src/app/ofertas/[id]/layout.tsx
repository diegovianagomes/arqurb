import { Pagina } from "@/components/Cabecalho";
import { Selo } from "@/components/ui";
import { ROTULO_STATUS } from "@/lib/avaliacao/tipos";
import { carregarOferta } from "@/lib/oferta";
import { exigirSessao } from "@/lib/sessao";
import { Abas, BarraFluxo } from "./navegacao";

export default async function LayoutOferta({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await exigirSessao(["admin", "professor"]);
  const oferta = await carregarOferta(supabase, id);

  return (
    <Pagina perfil={perfil}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div>
          <p className="text-xs font-semibold text-stone-500">{oferta.disciplina.codigo} · {oferta.ano}/{oferta.semestre} · {oferta.num_professores} professores · total {oferta.nota_total} pts</p>
          <h1 className="text-xl font-semibold">{oferta.disciplina.nome}</h1>
        </div>
        <Selo tom={oferta.status === "em_lancamento" ? "info" : oferta.status === "rascunho" ? "alerta" : "neutro"}>{ROTULO_STATUS[oferta.status]}</Selo>
        <div className="ml-auto"><BarraFluxo ofertaId={id} status={oferta.status} /></div>
      </div>
      <Abas ofertaId={id} />
      <div className="mt-5">{children}</div>
    </Pagina>
  );
}
