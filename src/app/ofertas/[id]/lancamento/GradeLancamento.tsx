"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Aviso, Selo, cx } from "@/components/ui";
import { folhasEmOrdem, montarArvore } from "@/lib/avaliacao/arvore";
import { mediaFolha, notaEtapa, notaItem } from "@/lib/avaliacao/calculo";
import type { Etapa, Item, Nota } from "@/lib/avaliacao/tipos";
import { formatarNota } from "@/lib/avaliacao/validacao";
import type { Oferta } from "@/lib/oferta";
import { criarClienteNavegador } from "@/lib/supabase/client";

type Pessoa = { id: string; nome: string; matricula?: string | null };
type EstadoCelula = { fase: "salvando" | "salvo" | "erro"; msg?: string };
type Conexao = "conectando" | "ao_vivo" | "offline";

const chave = (itemId: string, alunoId: string) => `${itemId}|${alunoId}`;
const primeiroNome = (n: string) => n.split(" ")[0];
function semChave<T>(obj: Record<string, T>, k: string): Record<string, T> {
  const copia = { ...obj };
  delete copia[k];
  return copia;
}

/** Aceita "7,5" e "7.5". Vazio = apagar a nota. */
function lerValor(txt: string): number | null | "invalido" {
  const t = txt.trim().replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  if (!Number.isFinite(n)) return "invalido";
  return Math.round(n * 100) / 100;
}

export function GradeLancamento({
  oferta,
  etapas,
  itens,
  professores,
  alunos,
  notasIniciais,
  meuId,
  podeLancar,
}: {
  oferta: Oferta;
  etapas: Etapa[];
  itens: Item[];
  professores: Pessoa[];
  alunos: Pessoa[];
  notasIniciais: Nota[];
  meuId: string;
  podeLancar: boolean;
}) {
  const supabase = useMemo(() => criarClienteNavegador(), []);
  const [notas, setNotas] = useState<Nota[]>(notasIniciais);
  const [etapaId, setEtapaId] = useState(etapas[0]?.id);
  const [rascunhos, setRascunhos] = useState<Record<string, string>>({});
  const [celulas, setCelulas] = useState<Record<string, EstadoCelula>>({});
  const [conexao, setConexao] = useState<Conexao>("conectando");
  const [recentes, setRecentes] = useState<Record<string, number>>({});
  const editando = useRef<string | null>(null);

  const np = oferta.num_professores;
  const nomeProf = useMemo(() => new Map(professores.map((p) => [p.id, p.nome])), [professores]);

  // ---------- Realtime: notas dos colegas aparecem sem recarregar ----------
  const recarregar = useCallback(async () => {
    const { data, error } = await supabase
      .from("notas")
      .select("id, item_id, aluno_id, professor_id, valor")
      .eq("oferta_id", oferta.id);
    if (!error && data) setNotas(data.map((n) => ({ ...n, valor: Number(n.valor) })));
  }, [supabase, oferta.id]);

  useEffect(() => {
    const canal = supabase
      .channel(`notas-${oferta.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notas", filter: `oferta_id=eq.${oferta.id}` },
        (p) => {
          if (p.eventType === "DELETE") {
            const id = (p.old as { id: string }).id;
            setNotas((ns) => ns.filter((n) => n.id !== id));
            return;
          }
          const n = p.new as Nota;
          const nova = { id: n.id, item_id: n.item_id, aluno_id: n.aluno_id, professor_id: n.professor_id, valor: Number(n.valor) };
          setNotas((ns) => [...ns.filter((x) => x.id !== nova.id), nova]);
          if (nova.professor_id !== meuId) {
            const k = chave(nova.item_id, nova.aluno_id);
            setRecentes((r) => ({ ...r, [k]: Date.now() }));
            setTimeout(() => setRecentes((r) => semChave(r, k)), 2500);
          }
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setConexao("ao_vivo");
          recarregar(); // cobre eventos perdidos durante a reconexão
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setConexao("offline");
        }
      });
    return () => {
      supabase.removeChannel(canal);
    };
  }, [supabase, oferta.id, meuId, recarregar]);

  // ---------- Gravação: cada erro aparece na célula ----------
  async function salvar(item: Item, alunoId: string) {
    const k = chave(item.id, alunoId);
    const texto = rascunhos[k];
    if (texto === undefined) return;
    const minha = notas.find((n) => n.item_id === item.id && n.aluno_id === alunoId && n.professor_id === meuId);
    const v = lerValor(texto);

    if (v === "invalido" || (v !== null && (v < 0 || v > item.valor))) {
      setCelulas((c) => ({ ...c, [k]: { fase: "erro", msg: `Use um número de 0 a ${formatarNota(item.valor)}.` } }));
      return;
    }
    if (v === (minha?.valor ?? null)) {
      setRascunhos((r) => semChave(r, k));
      return;
    }

    setCelulas((c) => ({ ...c, [k]: { fase: "salvando" } }));

    if (v === null) {
      const { error } = minha ? await supabase.from("notas").delete().eq("id", minha.id) : { error: null };
      if (error) return setCelulas((c) => ({ ...c, [k]: { fase: "erro", msg: error.message } }));
      setNotas((ns) => ns.filter((n) => n.id !== minha?.id));
    } else {
      const { data, error } = await supabase
        .from("notas")
        .upsert(
          { oferta_id: oferta.id, item_id: item.id, aluno_id: alunoId, professor_id: meuId, valor: v },
          { onConflict: "item_id,aluno_id,professor_id" },
        )
        .select("id, item_id, aluno_id, professor_id, valor")
        .single();
      if (error || !data) {
        return setCelulas((c) => ({ ...c, [k]: { fase: "erro", msg: error?.message ?? "Não foi possível salvar." } }));
      }
      const nova = { ...data, valor: Number(data.valor) } as Nota;
      setNotas((ns) => [...ns.filter((n) => n.id !== nova.id), nova]);
    }

    setRascunhos((r) => semChave(r, k));
    setCelulas((c) => ({ ...c, [k]: { fase: "salvo" } }));
    setTimeout(() => setCelulas((c) => (c[k]?.fase === "salvo" ? semChave(c, k) : c)), 1500);
  }

  // ---------- Montagem da grade ----------
  const etapa = etapas.find((e) => e.id === etapaId);
  const raizes = useMemo(() => montarArvore(itens, etapaId), [itens, etapaId]);
  const grupos = useMemo(() => raizes.map((r) => ({ raiz: r, folhas: folhasEmOrdem([r]) })), [raizes]);
  const pendentes = Object.values(celulas).filter((c) => c.fase === "salvando").length;
  const comErro = Object.values(celulas).filter((c) => c.fase === "erro").length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {etapas.map((e) => (
          <button
            key={e.id}
            onClick={() => setEtapaId(e.id)}
            className={cx("rounded-md px-3 py-1.5 text-sm", e.id === etapaId ? "bg-stone-900 text-white" : "bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-100")}
          >
            {e.nome} <span className="opacity-60">· {formatarNota(e.valor)}</span>
          </button>
        ))}
        <span className="ml-auto flex items-center gap-2 text-xs">
          {pendentes > 0 && <Selo tom="info">Salvando {pendentes}…</Selo>}
          {comErro > 0 && <Selo tom="erro">{comErro} nota(s) com erro</Selo>}
          <Selo tom={conexao === "ao_vivo" ? "ok" : conexao === "offline" ? "erro" : "neutro"}>
            <span className={cx("mr-1 inline-block size-1.5 rounded-full", conexao === "ao_vivo" ? "bg-emerald-500" : conexao === "offline" ? "bg-red-500" : "bg-stone-400")} />
            {conexao === "ao_vivo" ? "Ao vivo" : conexao === "offline" ? "Sem conexão ao vivo — recarregue" : "Conectando…"}
          </Selo>
        </span>
      </div>

      {!podeLancar && (
        <Aviso tom="info">
          {oferta.status === "encerrada" ? "Oferta encerrada: notas somente para consulta." : "Você está vendo as notas sem poder lançar (apenas professores vinculados lançam)."}
        </Aviso>
      )}

      {etapa && grupos.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
          <table className="w-full border-collapse text-sm">
            <thead className="text-xs">
              <tr className="border-b border-stone-200 bg-stone-50">
                <th rowSpan={2} className="sticky left-0 z-10 min-w-44 bg-stone-50 px-3 py-2 text-left font-medium">Aluno(a)</th>
                {grupos.map(({ raiz, folhas }) => (
                  <th key={raiz.id} colSpan={folhas.length + (folhas.length > 1 ? 1 : 0)} className="border-l border-stone-200 px-2 py-1.5 text-left font-semibold">
                    {raiz.nome} <span className="font-normal text-stone-500">· {formatarNota(raiz.valor)}</span>
                  </th>
                ))}
                <th rowSpan={2} className="border-l border-stone-200 px-3 py-2 text-right font-semibold">Etapa<br /><span className="font-normal text-stone-500">{formatarNota(etapa.valor)}</span></th>
              </tr>
              <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                {grupos.map(({ raiz, folhas }) => (
                  <FolhasCabecalho key={raiz.id} folhas={folhas} raizId={raiz.id} />
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {alunos.map((aluno) => {
                const total = notaEtapa(itens, notas, etapa.id, aluno.id, np);
                return (
                  <tr key={aluno.id} className="hover:bg-stone-50/60">
                    <td className="sticky left-0 z-10 bg-white px-3 py-1.5">
                      <div className="font-medium">{aluno.nome}</div>
                      {aluno.matricula && <div className="text-xs text-stone-500">{aluno.matricula}</div>}
                    </td>
                    {grupos.map(({ raiz, folhas }) => (
                      <GrupoCelulas
                        key={raiz.id}
                        raiz={raiz}
                        folhas={folhas.map((f) => f.item)}
                        aluno={aluno}
                        ctx={{ itens, notas, np, meuId, podeLancar, rascunhos, setRascunhos, celulas, recentes, nomeProf, salvar, editando }}
                      />
                    ))}
                    <td className="tabular border-l border-stone-200 px-3 text-right font-semibold">
                      {formatarNota(total.nota)}
                      {!total.completa && <div className="text-[10px] font-normal text-amber-700">parcial</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Aviso tom="alerta">Esta etapa não tem itens.</Aviso>
      )}

      <p className="text-xs text-stone-500">
        Cada professor lança a própria nota; a nota de cada sub-avaliação é a média dos {np} professores. Nas células, a linha de baixo mostra as notas
        dos colegas. Totais marcados como “parcial” ainda esperam notas. O resultado oficial está na aba Resultado.
      </p>
    </div>
  );
}

function FolhasCabecalho({ folhas, raizId }: { folhas: { item: Item; caminho: string[] }[]; raizId: string }) {
  return (
    <>
      {folhas.map(({ item, caminho }, k) => (
        <th key={item.id} className={cx("min-w-28 px-2 py-1.5 text-left font-normal", k === 0 && "border-l border-stone-200")}>
          {item.id === raizId ? "Nota" : (
            <>
              {caminho.length > 1 && <span className="block text-[10px] text-stone-400">{caminho.slice(1).join(" › ")}</span>}
              {item.nome}
            </>
          )}
          <span className="block text-[10px] text-stone-400">máx. {formatarNota(item.valor)}</span>
        </th>
      ))}
      {folhas.length > 1 && <th className="px-2 py-1.5 text-right font-medium">Subtotal</th>}
    </>
  );
}

type CtxCelula = {
  itens: Item[];
  notas: Nota[];
  np: number;
  meuId: string;
  podeLancar: boolean;
  rascunhos: Record<string, string>;
  setRascunhos: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  celulas: Record<string, EstadoCelula>;
  recentes: Record<string, number>;
  nomeProf: Map<string, string>;
  salvar: (item: Item, alunoId: string) => Promise<void>;
  editando: React.RefObject<string | null>;
};

function GrupoCelulas({ raiz, folhas, aluno, ctx }: { raiz: Item; folhas: Item[]; aluno: Pessoa; ctx: CtxCelula }) {
  const sub = notaItem(ctx.itens, ctx.notas, raiz.id, aluno.id, ctx.np);
  return (
    <>
      {folhas.map((f, k) => (
        <Celula key={f.id} item={f} aluno={aluno} ctx={ctx} primeira={k === 0} />
      ))}
      {folhas.length > 1 && (
        <td className="tabular px-2 text-right font-medium text-stone-700">
          {formatarNota(sub.nota)}
          {!sub.completa && <span className="text-amber-600">*</span>}
        </td>
      )}
    </>
  );
}

function Celula({ item, aluno, ctx, primeira }: { item: Item; aluno: Pessoa; ctx: CtxCelula; primeira: boolean }) {
  const k = chave(item.id, aluno.id);
  const daCelula = ctx.notas.filter((n) => n.item_id === item.id && n.aluno_id === aluno.id);
  const minha = daCelula.find((n) => n.professor_id === ctx.meuId);
  const outras = daCelula.filter((n) => n.professor_id !== ctx.meuId);
  const m = mediaFolha(ctx.notas, item.id, aluno.id, ctx.np);
  const estado = ctx.celulas[k];
  const valorInput = ctx.rascunhos[k] ?? (minha ? String(minha.valor).replace(".", ",") : "");
  const detalhe = daCelula.map((n) => `${ctx.nomeProf.get(n.professor_id) ?? "?"}: ${formatarNota(n.valor)}`).join("\n");

  return (
    <td className={cx("px-2 py-1 align-top transition-colors", primeira && "border-l border-stone-200", !!ctx.recentes[k] && "bg-sky-50")}>
      <div className="flex items-center gap-1.5">
        {ctx.podeLancar ? (
          <input
            aria-label={`Nota de ${aluno.nome} em ${item.nome}`}
            inputMode="decimal"
            value={valorInput}
            onFocus={() => (ctx.editando.current = k)}
            onChange={(e) => ctx.setRascunhos((r) => ({ ...r, [k]: e.target.value }))}
            onBlur={() => {
              ctx.editando.current = null;
              ctx.salvar(item, aluno.id);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              if (e.key === "Escape") ctx.setRascunhos((r) => semChave(r, k));
            }}
            className={cx(
              "tabular w-14 rounded border px-1.5 py-0.5 text-right outline-none focus:ring-2",
              estado?.fase === "erro" ? "border-red-400 focus:ring-red-100" : "border-stone-300 focus:border-stone-500 focus:ring-stone-200",
            )}
          />
        ) : null}
        <span title={detalhe || "Sem notas"} className={cx("tabular text-xs", m.completa ? "font-semibold text-stone-900" : "text-stone-500")}>
          {m.media === null ? "–" : formatarNota(m.media)}
          <span className="ml-0.5 text-[10px] font-normal text-stone-400">{m.lancadas}/{m.esperadas}</span>
        </span>
        {estado?.fase === "salvando" && <span className="text-[10px] text-sky-700">…</span>}
        {estado?.fase === "salvo" && <span className="text-[10px] text-emerald-700">✓</span>}
      </div>
      {outras.length > 0 && (
        <div className="mt-0.5 text-[10px] leading-tight text-stone-500">
          {outras.map((n) => `${primeiroNome(ctx.nomeProf.get(n.professor_id) ?? "?")} ${formatarNota(n.valor)}`).join(" · ")}
        </div>
      )}
      {estado?.fase === "erro" && (
        <div className="mt-0.5 max-w-40 text-[10px] leading-tight text-red-700" role="alert">
          {estado.msg}{" "}
          <button className="underline" onClick={() => ctx.salvar(item, aluno.id)}>tentar de novo</button>
        </div>
      )}
    </td>
  );
}
