"use client";

import { useTransition } from "react";
import { Botao } from "@/components/ui";
import type { Etapa } from "@/lib/avaliacao/tipos";
import { publicarEtapa } from "../acoes";

export function BotaoPublicar({ ofertaId, etapa }: { ofertaId: string; etapa: Etapa }) {
  const [pendente, iniciar] = useTransition();
  return (
    <Botao
      variante={etapa.publicada ? "secundario" : "primario"}
      disabled={pendente}
      onClick={() =>
        iniciar(async () => {
          const r = await publicarEtapa(ofertaId, etapa.id, !etapa.publicada);
          if (r.erro) window.alert(r.erro);
        })
      }
    >
      {etapa.publicada ? `Ocultar ${etapa.nome.split(" ·")[0]}` : `Publicar ${etapa.nome.split(" ·")[0]}`}
    </Botao>
  );
}
