"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { Aviso, Botao, Entrada, Rotulo } from "@/components/ui";

type Fase = { tipo: "carregando" } | { tipo: "cadastrar"; fatorId: string; qr: string; segredo: string } | { tipo: "verificar"; fatorId: string };

export function VerificacaoMfa() {
  const router = useRouter();
  const [fase, setFase] = useState<Fase>({ tipo: "carregando" });
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string>();
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const supabase = criarClienteNavegador();
    (async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) return setErro(error.message);
      const verificado = data.totp.find((f) => f.status === "verified");
      if (verificado) return setFase({ tipo: "verificar", fatorId: verificado.id });
      // descarta cadastros incompletos de tentativas anteriores
      for (const f of data.all.filter((f) => f.status !== "verified")) await supabase.auth.mfa.unenroll({ factorId: f.id });
      const { data: novo, error: e2 } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Ateliê" });
      if (e2) return setErro(e2.message);
      setFase({ tipo: "cadastrar", fatorId: novo.id, qr: novo.totp.qr_code, segredo: novo.totp.secret });
    })();
  }, []);

  async function confirmar(e: React.FormEvent) {
    e.preventDefault();
    if (fase.tipo === "carregando") return;
    setEnviando(true);
    setErro(undefined);
    const { error } = await criarClienteNavegador().auth.mfa.challengeAndVerify({ factorId: fase.fatorId, code: codigo.trim() });
    setEnviando(false);
    if (error) return setErro("Código inválido ou expirado. Tente o código atual do aplicativo.");
    router.replace("/admin");
    router.refresh();
  }

  if (fase.tipo === "carregando") return erro ? <Aviso tom="erro">{erro}</Aviso> : <p className="text-sm text-stone-500">Carregando…</p>;

  return (
    <form onSubmit={confirmar} className="flex flex-col gap-3">
      {fase.tipo === "cadastrar" && (
        <div className="flex flex-col items-center gap-2 rounded-md border border-stone-200 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fase.qr} alt="QR code para o aplicativo autenticador" width={180} height={180} />
          <p className="text-center text-xs text-stone-500">
            Escaneie no aplicativo ou digite a chave:
            <code className="mt-1 block break-all font-mono text-stone-800">{fase.segredo}</code>
          </p>
        </div>
      )}
      <Rotulo titulo="Código de 6 dígitos">
        <Entrada
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          autoFocus
        />
      </Rotulo>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <Botao type="submit" disabled={enviando}>{enviando ? "Verificando…" : "Confirmar"}</Botao>
    </form>
  );
}
