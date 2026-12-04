import { Pagina } from "@/components/Cabecalho";
import { Cartao, Selo, cx } from "@/components/ui";
import { formatarNota } from "@/lib/avaliacao/validacao";
import { exigirSessao } from "@/lib/sessao";

type LinhaBoletim = {
  nivel: "etapa" | "item";
  id: string;
  parent_id: string | null;
  etapa_id: string;
  tipo: string | null;
  nome: string;
  valor: number;
  ordem: number;
  nota: number;
  completa: boolean;
};

export default async function Boletim() {
  const { supabase, perfil } = await exigirSessao(["aluno"]);
  const { data: ofertas } = await supabase
    .from("ofertas")
    .select("id, ano, semestre, nota_total, disciplinas(codigo, nome)")
    .order("ano", { ascending: false })
    .order("semestre", { ascending: false });

  const boletins = await Promise.all(
    (ofertas ?? []).map(async (o) => {
      const { data } = await supabase.rpc("boletim", { p_oferta: o.id });
      return { oferta: o, linhas: ((data ?? []) as LinhaBoletim[]).map((l) => ({ ...l, valor: Number(l.valor), nota: Number(l.nota) })) };
    }),
  );

  return (
    <Pagina perfil={perfil}>
      <h1 className="mb-6 text-xl font-semibold">Meu boletim</h1>
      <div className="flex flex-col gap-6">
        {boletins.map(({ oferta, linhas }) => {
          const d = oferta.disciplinas as unknown as { codigo: string; nome: string };
          const etapas = linhas.filter((l) => l.nivel === "etapa").sort((a, b) => a.ordem - b.ordem);
          const total = etapas.reduce((s, e) => s + e.nota, 0);
          return (
            <Cartao
              key={oferta.id}
              titulo={<>{d.codigo} · {d.nome} <span className="font-normal text-stone-500">— {oferta.ano}/{oferta.semestre}</span></>}
              acoes={etapas.length > 0 && <span className="tabular text-sm font-semibold">{formatarNota(total)} <span className="font-normal text-stone-500">até agora</span></span>}
            >
              {etapas.length === 0 ? (
                <p className="text-sm text-stone-500">Nenhuma etapa publicada ainda.</p>
              ) : (
                <div className="flex flex-col gap-4">
                  {etapas.map((e) => (
                    <div key={e.id}>
                      <div className="flex items-baseline justify-between border-b border-stone-200 pb-1">
                        <h3 className="font-medium">{e.nome}</h3>
                        <span className="tabular font-semibold">
                          {formatarNota(e.nota)} <span className="font-normal text-stone-500">/ {formatarNota(e.valor)}</span>
                        </span>
                      </div>
                      <ArvoreBoletim linhas={linhas.filter((l) => l.nivel === "item" && l.etapa_id === e.id)} pai={null} nivel={0} />
                      {!e.completa && <p className="mt-1 text-xs text-amber-700">Algumas notas ainda estão sendo lançadas.</p>}
                    </div>
                  ))}
                </div>
              )}
            </Cartao>
          );
        })}
        {!boletins.length && <p className="text-sm text-stone-500">Você ainda não está matriculado(a) em nenhuma oferta.</p>}
      </div>
    </Pagina>
  );
}

function ArvoreBoletim({ linhas, pai, nivel }: { linhas: LinhaBoletim[]; pai: string | null; nivel: number }) {
  const filhos = linhas.filter((l) => l.parent_id === pai).sort((a, b) => a.ordem - b.ordem);
  if (!filhos.length) return null;
  return (
    <ul>
      {filhos.map((l) => (
        <li key={l.id}>
          <div className={cx("flex justify-between py-1 text-sm", nivel === 0 && "font-medium")} style={{ paddingLeft: nivel * 18 }}>
            <span>
              {l.nome}{" "}
              {nivel === 0 && l.tipo && <Selo tom={l.tipo === "orientacao" ? "alerta" : "info"}>{l.tipo === "orientacao" ? "Orientação" : "Entrega"}</Selo>}
            </span>
            <span className="tabular">
              {formatarNota(l.nota)} <span className="text-stone-400">/ {formatarNota(l.valor)}</span>
            </span>
          </div>
          <ArvoreBoletim linhas={linhas} pai={l.id} nivel={nivel + 1} />
        </li>
      ))}
    </ul>
  );
}
