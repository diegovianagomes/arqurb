"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { Aviso, Botao, cx } from "@/components/ui";
import type { StatusOferta } from "@/lib/avaliacao/tipos";
import { mudarStatus } from "./acoes";

export function Abas({ ofertaId }: { ofertaId: string }) {
  const caminho = usePathname();
  const abas = [
    { href: `/ofertas/${ofertaId}/estrutura`, rotulo: "Estrutura" },
    { href: `/ofertas/${ofertaId}/lancamento`, rotulo: "Lançamento" },
    { href: `/ofertas/${ofertaId}/resultado`, rotulo: "Resultado" },
  ];
  return (
    <nav className="flex gap-1 border-b border-stone-200">
      {abas.map((a) => (
        <Link
          key={a.href}
          href={a.href}
          className={cx(
            "-mb-px border-b-2 px-3 py-2 text-sm",
            caminho === a.href ? "border-stone-900 font-medium text-stone-900" : "border-transparent text-stone-500 hover:text-stone-800",
          )}
        >
          {a.rotulo}
        </Link>
      ))}
    </nav>
  );
}

const ACOES: Record<StatusOferta, { acao: Parameters<typeof mudarStatus>[1]; rotulo: string; confirmar?: string; variante?: "primario" | "secundario" | "perigo" }[]> = {
  rascunho: [{ acao: "fechar", rotulo: "Fechar estrutura" }],
  estrutura_fechada: [
    { acao: "reabrir", rotulo: "Reabrir estrutura", variante: "secundario" },
    { acao: "abrir", rotulo: "Abrir lançamento de notas", confirmar: "Depois de abrir o lançamento, a estrutura e a equipe de professores não podem mais mudar. Continuar?" },
  ],
  em_lancamento: [
    { acao: "encerrar", rotulo: "Encerrar oferta", variante: "perigo", confirmar: "Encerrar trava todas as notas definitivamente. Continuar?" },
  ],
  encerrada: [],
};

export function BarraFluxo({ ofertaId, status }: { ofertaId: string; status: StatusOferta }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string>();
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">
        {ACOES[status].map((a) => (
          <Botao
            key={a.acao}
            variante={a.variante ?? "primario"}
            disabled={pendente}
            onClick={() => {
              if (a.confirmar && !window.confirm(a.confirmar)) return;
              setErro(undefined);
              iniciar(async () => {
                const r = await mudarStatus(ofertaId, a.acao);
                if (r.erro) setErro(r.erro);
              });
            }}
          >
            {a.rotulo}
          </Botao>
        ))}
      </div>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </div>
  );
}
