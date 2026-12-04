import { Cartao, Selo } from "@/components/ui";
import { formatarNota } from "@/lib/avaliacao/validacao";
import { carregarEstrutura, carregarOferta, carregarPessoas } from "@/lib/oferta";
import { exigirSessao } from "@/lib/sessao";
import { BotaoPublicar } from "./BotaoPublicar";

type Linha = { aluno_id: string; nota: number; completa: boolean };

export default async function Resultado({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await exigirSessao(["admin", "professor"]);
  const [oferta, { etapas, itens }, { alunos, professores }, porEtapa, total, historico] = await Promise.all([
    carregarOferta(supabase, id),
    carregarEstrutura(supabase, id),
    carregarPessoas(supabase, id),
    supabase.from("v_nota_etapa").select("etapa_id, aluno_id, nota, completa").eq("oferta_id", id),
    supabase.from("v_nota_oferta").select("aluno_id, nota, completa").eq("oferta_id", id),
    supabase
      .from("notas_historico")
      .select("id, item_id, aluno_id, professor_id, operacao, valor_antigo, valor_novo, alterado_em")
      .eq("oferta_id", id)
      .order("alterado_em", { ascending: false })
      .limit(25),
  ]);

  const nEtapa = new Map((porEtapa.data ?? []).map((r) => [`${r.etapa_id}|${r.aluno_id}`, r]));
  const nTotal = new Map((total.data ?? []).map((r: Linha) => [r.aluno_id, r]));
  const nome = new Map([...alunos, ...professores].map((p) => [p.id, p.nome]));
  const nomeItem = new Map(itens.map((i) => [i.id, i.nome]));
  const lancamentoAberto = oferta.status === "em_lancamento" || oferta.status === "encerrada";

  return (
    <div className="flex flex-col gap-6">
      <Cartao
        titulo="Notas consolidadas"
        acoes={lancamentoAberto && etapas.map((e) => <BotaoPublicar key={e.id} ofertaId={id} etapa={e} />)}
      >
        <p className="mb-3 text-xs text-stone-500">
          Calculado no banco: média dos {oferta.num_professores} professores em cada sub-avaliação, somada por item, por etapa e no semestre.
          Alunos só veem etapas publicadas.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-stone-500">
              <tr className="border-b border-stone-200">
                <th className="py-2">Aluno(a)</th>
                {etapas.map((e) => (
                  <th key={e.id} className="px-3 text-right">
                    {e.nome} <span className="font-normal">({formatarNota(e.valor)})</span>{" "}
                    {e.publicada && <Selo tom="ok">publicada</Selo>}
                  </th>
                ))}
                <th className="px-3 text-right">Semestre ({formatarNota(oferta.nota_total)})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {alunos.map((a) => {
                const t = nTotal.get(a.id);
                return (
                  <tr key={a.id}>
                    <td className="py-2 font-medium">{a.nome}</td>
                    {etapas.map((e) => {
                      const r = nEtapa.get(`${e.id}|${a.id}`);
                      return (
                        <td key={e.id} className="tabular px-3 text-right">
                          {r ? formatarNota(Number(r.nota)) : "–"}
                          {r && !r.completa && <span className="ml-1 text-xs text-amber-700">parcial</span>}
                        </td>
                      );
                    })}
                    <td className="tabular px-3 text-right font-semibold">
                      {t ? formatarNota(Number(t.nota)) : "–"}
                      {t && !t.completa && <span className="ml-1 text-xs font-normal text-amber-700">parcial</span>}
                    </td>
                  </tr>
                );
              })}
              {!alunos.length && <tr><td className="py-3 text-stone-500">Nenhum aluno matriculado.</td></tr>}
            </tbody>
          </table>
        </div>
      </Cartao>

      <Cartao titulo="Histórico de alterações (auditoria)">
        <ul className="divide-y divide-stone-100 text-sm">
          {(historico.data ?? []).map((h) => (
            <li key={h.id} className="flex flex-wrap gap-x-2 py-1.5">
              <span className="text-xs text-stone-500">{new Date(h.alterado_em).toLocaleString("pt-BR")}</span>
              <span className="font-medium">{nome.get(h.professor_id) ?? "?"}</span>
              <span className="text-stone-600">
                {h.operacao === "INSERT" ? "lançou" : h.operacao === "UPDATE" ? "alterou" : "apagou"} {nomeItem.get(h.item_id) ?? "item"} de {nome.get(h.aluno_id) ?? "?"}:
              </span>
              <span className="tabular">
                {h.valor_antigo !== null && <s className="text-stone-400">{formatarNota(Number(h.valor_antigo))}</s>}{" "}
                {h.valor_novo !== null && formatarNota(Number(h.valor_novo))}
              </span>
            </li>
          ))}
          {!historico.data?.length && <li className="py-2 text-stone-500">Nenhuma nota lançada ainda.</li>}
        </ul>
      </Cartao>
    </div>
  );
}
