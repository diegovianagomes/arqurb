"use client";

import { useMemo, useState, useTransition } from "react";
import { Aviso, Botao, Entrada, Rotulo, Selo, cx } from "@/components/ui";
import { montarArvore } from "@/lib/avaliacao/arvore";
import { ROTULO_TIPO, type Etapa, type Item, type No, type TipoItem } from "@/lib/avaliacao/tipos";
import { descreverSaldo, formatarNota, validarEstrutura } from "@/lib/avaliacao/validacao";
import type { Oferta } from "@/lib/oferta";
import { atualizarItem, criarItem, dividirIgualmente, excluirItem, salvarEtapa, type Resultado } from "../acoes";

type Formulario =
  | { modo: "novo"; etapaId: string; parentId: string | null; tipo: TipoItem }
  | { modo: "editar"; itemId: string }
  | { modo: "etapa"; etapaId: string }
  | null;

const soma = (vs: number[]) => vs.reduce((a, v) => a + Math.round(v * 100), 0) / 100;

function SaldoSelo({ esperado, encontrado }: { esperado: number; encontrado: number }) {
  const s = descreverSaldo(esperado, encontrado);
  return <Selo tom={s.ok ? "ok" : "erro"}>{s.ok ? "✓ fecha" : s.texto}</Selo>;
}

export function EditorEstrutura({ oferta, etapas, itens }: { oferta: Oferta; etapas: Etapa[]; itens: Item[] }) {
  const editavel = oferta.status === "rascunho";
  const [form, setForm] = useState<Formulario>(null);
  const [erro, setErro] = useState<string>();
  const [pendente, iniciar] = useTransition();

  const divergencias = useMemo(() => validarEstrutura(oferta, etapas, itens), [oferta, etapas, itens]);
  const totalEtapas = soma(etapas.map((e) => e.valor));

  const executar = (fn: () => Promise<Resultado>, fechar = true) => {
    setErro(undefined);
    iniciar(async () => {
      const r = await fn();
      if (r.erro) setErro(r.erro);
      else if (fechar) setForm(null);
    });
  };

  const ctx = { oferta, itens, editavel, form, setForm, executar, pendente };

  return (
    <div className="flex flex-col gap-5">
      {!editavel && (
        <Aviso tom="info">
          A estrutura está fechada. {oferta.status === "estrutura_fechada" ? "Use “Reabrir estrutura” para alterar." : "Ela não pode mais ser alterada."}
        </Aviso>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-stone-200 bg-white px-4 py-3 text-sm">
        <span className="font-medium">Total do semestre</span>
        <span className="tabular text-stone-600">
          {etapas.map((e) => formatarNota(e.valor)).join(" + ")} = {formatarNota(totalEtapas)} de {formatarNota(oferta.nota_total)}
        </span>
        <SaldoSelo esperado={oferta.nota_total} encontrado={totalEtapas} />
        <span className="ml-auto">
          {divergencias.length === 0 ? (
            <Selo tom="ok">Todos os somatórios fecham</Selo>
          ) : (
            <Selo tom="alerta">{divergencias.length} somatório(s) por ajustar</Selo>
          )}
        </span>
      </div>

      {erro && <Aviso tom="erro">{erro}</Aviso>}

      <div className="grid gap-5 xl:grid-cols-2">
        {etapas.map((etapa) => (
          <CartaoEtapa key={etapa.id} etapa={etapa} ctx={ctx} />
        ))}
      </div>
    </div>
  );
}

type Ctx = {
  oferta: Oferta;
  itens: Item[];
  editavel: boolean;
  form: Formulario;
  setForm: (f: Formulario) => void;
  executar: (fn: () => Promise<Resultado>, fechar?: boolean) => void;
  pendente: boolean;
};

function CartaoEtapa({ etapa, ctx }: { etapa: Etapa; ctx: Ctx }) {
  const raizes = montarArvore(ctx.itens, etapa.id);
  const somaRaizes = soma(raizes.map((r) => r.valor));
  const editandoEtapa = ctx.form?.modo === "etapa" && ctx.form.etapaId === etapa.id;
  const novoAqui = ctx.form?.modo === "novo" && ctx.form.etapaId === etapa.id && ctx.form.parentId === null ? ctx.form : null;

  return (
    <section className="rounded-lg border border-stone-200 bg-white" data-testid={`etapa-${etapa.ordem}`}>
      <header className="flex flex-wrap items-center gap-2 border-b border-stone-200 px-4 py-3">
        {editandoEtapa ? (
          <FormEtapa etapa={etapa} ctx={ctx} />
        ) : (
          <>
            <h2 className="font-semibold">{etapa.nome}</h2>
            <span className="tabular text-sm text-stone-600">{formatarNota(etapa.valor)} pts</span>
            <SaldoSelo esperado={etapa.valor} encontrado={somaRaizes} />
            {ctx.editavel && (
              <Botao variante="fantasma" className="ml-auto" onClick={() => ctx.setForm({ modo: "etapa", etapaId: etapa.id })}>
                Editar etapa
              </Botao>
            )}
          </>
        )}
      </header>

      <div className="flex flex-col p-2">
        {raizes.map((no) => (
          <LinhaItem key={no.id} no={no} nivel={0} ctx={ctx} />
        ))}
        {!raizes.length && <p className="px-2 py-3 text-sm text-stone-500">Nenhuma entrega ou orientação cadastrada.</p>}

        {novoAqui && <FormItem ctx={ctx} novo={novoAqui} />}

        {ctx.editavel && !novoAqui && (
          <div className="flex gap-2 px-2 pb-1 pt-2">
            <Botao variante="secundario" onClick={() => ctx.setForm({ modo: "novo", etapaId: etapa.id, parentId: null, tipo: "entrega" })}>
              + Entrega
            </Botao>
            <Botao variante="secundario" onClick={() => ctx.setForm({ modo: "novo", etapaId: etapa.id, parentId: null, tipo: "orientacao" })}>
              + Orientação pontuada
            </Botao>
          </div>
        )}
      </div>
    </section>
  );
}

function LinhaItem({ no, nivel, ctx }: { no: No; nivel: number; ctx: Ctx }) {
  const temFilhos = no.filhos.length > 0;
  const somaFilhos = soma(no.filhos.map((f) => f.valor));
  const editando = ctx.form?.modo === "editar" && ctx.form.itemId === no.id;
  const novoFilho = ctx.form?.modo === "novo" && ctx.form.parentId === no.id ? ctx.form : null;

  return (
    <div className={cx(nivel === 0 && "mt-1 rounded-md border border-stone-100 bg-stone-50/60")}>
      {editando ? (
        <div style={{ paddingLeft: nivel * 20 }}>
          <FormItem ctx={ctx} item={no} />
        </div>
      ) : (
        <div className="group flex flex-wrap items-center gap-2 rounded px-2 py-1.5 hover:bg-stone-100" style={{ paddingLeft: 8 + nivel * 20 }}>
          {nivel > 0 && <span className="text-stone-300">└</span>}
          <Selo tom={no.tipo === "entrega" ? "info" : no.tipo === "orientacao" ? "alerta" : "neutro"}>{ROTULO_TIPO[no.tipo]}</Selo>
          <span className={cx("text-sm", nivel === 0 && "font-medium")}>{no.nome}</span>
          {no.prazo && <span className="text-xs text-stone-500">até {new Date(no.prazo + "T12:00").toLocaleDateString("pt-BR")}</span>}
          <span className="tabular ml-auto text-sm">{formatarNota(no.valor)}</span>
          {temFilhos && <SaldoSelo esperado={no.valor} encontrado={somaFilhos} />}
          {ctx.editavel && (
            <span className="flex gap-0.5 opacity-60 group-hover:opacity-100">
              <Botao variante="fantasma" title="Adicionar sub-avaliação" onClick={() => ctx.setForm({ modo: "novo", etapaId: no.etapa_id, parentId: no.id, tipo: "subavaliacao" })}>
                + sub
              </Botao>
              {temFilhos && (
                <Botao variante="fantasma" title="Dividir o valor igualmente entre as sub-avaliações" disabled={ctx.pendente} onClick={() => ctx.executar(() => dividirIgualmente(ctx.oferta.id, no.id), false)}>
                  ÷
                </Botao>
              )}
              <Botao variante="fantasma" onClick={() => ctx.setForm({ modo: "editar", itemId: no.id })}>Editar</Botao>
              <Botao
                variante="fantasma"
                className="text-red-600"
                disabled={ctx.pendente}
                onClick={() => {
                  const msg = temFilhos ? `Excluir "${no.nome}" e suas ${no.filhos.length} sub-avaliações?` : `Excluir "${no.nome}"?`;
                  if (window.confirm(msg)) ctx.executar(() => excluirItem(ctx.oferta.id, no.id), false);
                }}
              >
                Excluir
              </Botao>
            </span>
          )}
        </div>
      )}
      {no.filhos.map((f) => (
        <LinhaItem key={f.id} no={f} nivel={nivel + 1} ctx={ctx} />
      ))}
      {novoFilho && (
        <div style={{ paddingLeft: (nivel + 1) * 20 }}>
          <FormItem ctx={ctx} novo={novoFilho} restante={Math.max(0, (Math.round(no.valor * 100) - Math.round(somaFilhos * 100)) / 100)} />
        </div>
      )}
    </div>
  );
}

function FormItem({
  ctx,
  item,
  novo,
  restante,
}: {
  ctx: Ctx;
  item?: No;
  novo?: { etapaId: string; parentId: string | null; tipo: TipoItem };
  restante?: number;
}) {
  const [nome, setNome] = useState(item?.nome ?? "");
  const [valor, setValor] = useState(String(item?.valor ?? (restante || "")));
  const [prazo, setPrazo] = useState(item?.prazo ?? "");
  const tipo = item?.tipo ?? novo!.tipo;
  const mostraPrazo = tipo !== "subavaliacao";

  const salvar = (e: React.FormEvent) => {
    e.preventDefault();
    const dados = { nome, valor, prazo: mostraPrazo ? prazo : "" };
    ctx.executar(() =>
      item
        ? atualizarItem(ctx.oferta.id, item.id, dados)
        : criarItem(ctx.oferta.id, { ...dados, etapa_id: novo!.etapaId, parent_id: novo!.parentId, tipo }),
    );
  };

  return (
    <form onSubmit={salvar} className="my-1 flex flex-wrap items-end gap-2 rounded-md border border-stone-300 bg-white p-2">
      <Selo>{ROTULO_TIPO[tipo]}</Selo>
      <Rotulo titulo="Nome" className="min-w-48 flex-1">
        <Entrada value={nome} onChange={(e) => setNome(e.target.value)} required autoFocus placeholder={tipo === "orientacao" ? "Ex.: Orientação 1" : tipo === "entrega" ? "Ex.: Estudo preliminar" : "Ex.: Implantação"} />
      </Rotulo>
      <Rotulo titulo="Valor (pts)" className="w-28">
        <Entrada value={valor} onChange={(e) => setValor(e.target.value)} type="number" step="0.01" min="0.01" required className="tabular" />
      </Rotulo>
      {mostraPrazo && (
        <Rotulo titulo="Prazo" className="w-40">
          <Entrada value={prazo} onChange={(e) => setPrazo(e.target.value)} type="date" />
        </Rotulo>
      )}
      <Botao type="submit" disabled={ctx.pendente}>{item ? "Salvar" : "Adicionar"}</Botao>
      <Botao type="button" variante="fantasma" onClick={() => ctx.setForm(null)}>Cancelar</Botao>
    </form>
  );
}

function FormEtapa({ etapa, ctx }: { etapa: Etapa; ctx: Ctx }) {
  const [nome, setNome] = useState(etapa.nome);
  const [valor, setValor] = useState(String(etapa.valor));
  return (
    <form
      className="flex w-full flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        ctx.executar(() => salvarEtapa(ctx.oferta.id, etapa.id, { nome, valor }));
      }}
    >
      <Rotulo titulo="Nome da etapa" className="min-w-48 flex-1">
        <Entrada value={nome} onChange={(e) => setNome(e.target.value)} required autoFocus />
      </Rotulo>
      <Rotulo titulo="Valor (pts)" className="w-28">
        <Entrada value={valor} onChange={(e) => setValor(e.target.value)} type="number" step="0.01" min="0" required className="tabular" />
      </Rotulo>
      <Botao type="submit" disabled={ctx.pendente}>Salvar</Botao>
      <Botao type="button" variante="fantasma" onClick={() => ctx.setForm(null)}>Cancelar</Botao>
    </form>
  );
}
