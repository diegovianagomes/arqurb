"use client";

import { useActionState, useRef, useEffect } from "react";
import { criarDisciplina, criarOferta, criarUsuario, vincular } from "./acoes";
import { Aviso, Botao, Entrada, Rotulo, Selecao } from "@/components/ui";

function useLimparAoSalvar(ok?: string) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (ok) ref.current?.reset();
  }, [ok]);
  return ref;
}

export function FormUsuario() {
  const [estado, acao, pendente] = useActionState(criarUsuario, undefined);
  const ref = useLimparAoSalvar(estado?.ok);
  return (
    <div className="flex flex-col gap-3">
      <form ref={ref} action={acao} className="grid gap-3 sm:grid-cols-2">
        <Rotulo titulo="Nome completo" className="sm:col-span-2">
          <Entrada name="nome" required />
        </Rotulo>
        <Rotulo titulo="E-mail">
          <Entrada name="email" type="email" required />
        </Rotulo>
        <Rotulo titulo="Papel">
          <Selecao name="papel" defaultValue="aluno">
            <option value="aluno">Aluno(a)</option>
            <option value="professor">Professor(a)</option>
            <option value="admin">Administração</option>
          </Selecao>
        </Rotulo>
        <Rotulo titulo="Matrícula (alunos)">
          <Entrada name="matricula" />
        </Rotulo>
        <div className="flex items-end">
          <Botao type="submit" disabled={pendente} className="w-full">{pendente ? "Criando…" : "Criar conta"}</Botao>
        </div>
      </form>
      {estado?.erro && <Aviso tom="erro">{estado.erro}</Aviso>}
      {estado?.ok && estado.senha && (
        <Aviso tom="ok">
          {estado.ok} Senha provisória (aparece só agora; a pessoa troca no primeiro acesso):{" "}
          <code className="rounded bg-white px-1 font-mono">{estado.senha}</code>
        </Aviso>
      )}
    </div>
  );
}

export function FormDisciplina() {
  const [estado, acao, pendente] = useActionState(criarDisciplina, undefined);
  const ref = useLimparAoSalvar(estado?.ok);
  return (
    <form ref={ref} action={acao} className="flex flex-col gap-3">
      <div className="grid grid-cols-[8rem_1fr] gap-3">
        <Rotulo titulo="Código"><Entrada name="codigo" required /></Rotulo>
        <Rotulo titulo="Nome"><Entrada name="nome" required /></Rotulo>
      </div>
      {estado?.erro && <Aviso tom="erro">{estado.erro}</Aviso>}
      <Botao type="submit" disabled={pendente} variante="secundario">Adicionar disciplina</Botao>
    </form>
  );
}

export function FormOferta({ disciplinas }: { disciplinas: { id: string; codigo: string; nome: string }[] }) {
  const [estado, acao, pendente] = useActionState(criarOferta, undefined);
  const ano = new Date().getFullYear();
  return (
    <form action={acao} className="grid gap-3 sm:grid-cols-6">
      <Rotulo titulo="Disciplina" className="sm:col-span-6">
        <Selecao name="disciplina_id" required defaultValue="">
          <option value="" disabled>Selecione…</option>
          {disciplinas.map((d) => (
            <option key={d.id} value={d.id}>{d.codigo} · {d.nome}</option>
          ))}
        </Selecao>
      </Rotulo>
      <Rotulo titulo="Ano" className="sm:col-span-2"><Entrada name="ano" type="number" defaultValue={ano} required /></Rotulo>
      <Rotulo titulo="Semestre" className="sm:col-span-1">
        <Selecao name="semestre" defaultValue="1"><option value="1">1º</option><option value="2">2º</option></Selecao>
      </Rotulo>
      <Rotulo titulo="Professores" className="sm:col-span-1">
        <Selecao name="num_professores" defaultValue="3"><option value="2">2</option><option value="3">3</option></Selecao>
      </Rotulo>
      <Rotulo titulo="Nota total" className="sm:col-span-2">
        <Entrada name="nota_total" type="number" step="0.01" min="1" defaultValue={100} required />
      </Rotulo>
      {estado?.erro && <div className="sm:col-span-6"><Aviso tom="erro">{estado.erro}</Aviso></div>}
      <Botao type="submit" disabled={pendente} className="sm:col-span-6">Criar oferta</Botao>
    </form>
  );
}

export function FormVinculo({
  ofertaId,
  papel,
  opcoes,
  desabilitado,
}: {
  ofertaId: string;
  papel: "professor" | "aluno";
  opcoes: { id: string; nome: string; detalhe?: string | null }[];
  desabilitado?: boolean;
}) {
  const [estado, acao, pendente] = useActionState(vincular, undefined);
  return (
    <form action={acao} className="flex flex-col gap-2">
      <input type="hidden" name="oferta_id" value={ofertaId} />
      <input type="hidden" name="papel" value={papel} />
      <div className="flex gap-2">
        <Selecao name="usuario_id" defaultValue="" disabled={desabilitado || !opcoes.length}>
          <option value="" disabled>
            {opcoes.length ? `Adicionar ${papel === "professor" ? "professor(a)" : "aluno(a)"}…` : "Ninguém disponível"}
          </option>
          {opcoes.map((o) => (
            <option key={o.id} value={o.id}>{o.nome}{o.detalhe ? ` · ${o.detalhe}` : ""}</option>
          ))}
        </Selecao>
        <Botao type="submit" variante="secundario" disabled={pendente || desabilitado || !opcoes.length}>Adicionar</Botao>
      </div>
      {estado?.erro && <Aviso tom="erro">{estado.erro}</Aviso>}
    </form>
  );
}
