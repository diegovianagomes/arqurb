"use client";

import { useActionState } from "react";
import { definirSenha } from "@/app/acoes-auth";
import { Aviso, Botao, Entrada, Rotulo } from "@/components/ui";

export function FormSenha() {
  const [estado, acao, pendente] = useActionState(definirSenha, undefined);
  return (
    <form action={acao} className="flex flex-col gap-3">
      <Rotulo titulo="Nova senha">
        <Entrada name="senha" type="password" autoComplete="new-password" minLength={10} required />
      </Rotulo>
      <Rotulo titulo="Repita a senha">
        <Entrada name="confirmacao" type="password" autoComplete="new-password" minLength={10} required />
      </Rotulo>
      {estado?.erro && <Aviso tom="erro">{estado.erro}</Aviso>}
      <Botao type="submit" disabled={pendente}>
        {pendente ? "Salvando…" : "Salvar senha"}
      </Botao>
    </form>
  );
}
