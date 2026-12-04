import Link from "next/link";
import { Pagina } from "@/components/Cabecalho";
import { Selo } from "@/components/ui";
import { ROTULO_STATUS, type StatusOferta } from "@/lib/avaliacao/tipos";
import { exigirSessao } from "@/lib/sessao";

export default async function Ofertas() {
  const { supabase, perfil } = await exigirSessao(["admin", "professor"]);
  // RLS já limita às ofertas em que o professor está vinculado
  const { data: ofertas } = await supabase
    .from("ofertas")
    .select("id, ano, semestre, status, num_professores, disciplinas(codigo, nome), oferta_alunos(count)")
    .order("ano", { ascending: false })
    .order("semestre", { ascending: false });

  return (
    <Pagina perfil={perfil}>
      <h1 className="mb-6 text-xl font-semibold">{perfil.papel === "admin" ? "Ofertas" : "Minhas ofertas"}</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(ofertas ?? []).map((o) => {
          const d = o.disciplinas as unknown as { codigo: string; nome: string };
          const status = o.status as StatusOferta;
          const destino = status === "em_lancamento" ? "lancamento" : status === "encerrada" ? "resultado" : "estrutura";
          const na = (o.oferta_alunos as unknown as { count: number }[])[0]?.count ?? 0;
          return (
            <Link
              key={o.id}
              href={`/ofertas/${o.id}/${destino}`}
              className="rounded-lg border border-stone-200 bg-white p-4 transition hover:border-stone-400"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-stone-500">{d.codigo} · {o.ano}/{o.semestre}</p>
                  <p className="mt-0.5 font-medium">{d.nome}</p>
                </div>
                <Selo tom={status === "em_lancamento" ? "info" : status === "rascunho" ? "alerta" : "neutro"}>{ROTULO_STATUS[status]}</Selo>
              </div>
              <p className="mt-3 text-xs text-stone-500">{na} alunos · {o.num_professores} professores</p>
            </Link>
          );
        })}
        {!ofertas?.length && <p className="text-sm text-stone-500">Você ainda não está vinculado a nenhuma oferta.</p>}
      </div>
    </Pagina>
  );
}
