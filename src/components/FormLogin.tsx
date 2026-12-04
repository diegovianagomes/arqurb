"use client";

import { useActionState } from "react";
import { entrar } from "@/app/acoes-auth";
import { Aviso, Botao, Entrada, Rotulo } from "@/components/ui";

export function FormLogin() {
  const [estado, acao, pendente] = useActionState(entrar, undefined);
  return (
    <form action={acao} className="flex flex-col gap-3">
      <Rotulo titulo="E-mail">
        <Entrada name="email" type="email" autoComplete="username" required autoFocus />
      </Rotulo>
      <Rotulo titulo="Senha">
        <Entrada name="senha" type="password" autoComplete="current-password" required />
      </Rotulo>
      {estado?.erro && <Aviso tom="erro">{estado.erro}</Aviso>}
      <Botao type="submit" disabled={pendente} className="mt-1 py-2">
        {pendente ? "Entrando…" : "Entrar"}
      </Botao>
    </form>
  );
}
