import { redirect } from "next/navigation";
import { VerificacaoMfa } from "@/components/VerificacaoMfa";
import { adminPrecisaMfa, obterSessao } from "@/lib/sessao";

export default async function Mfa() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  if (sessao.perfil.papel !== "admin" || !(await adminPrecisaMfa(sessao.supabase))) redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold">Verificação em duas etapas</h1>
        <p className="mb-5 mt-1 text-sm text-stone-600">
          A área de administração exige um código do aplicativo autenticador (Google Authenticator, Microsoft
          Authenticator, 1Password etc.).
        </p>
        <VerificacaoMfa />
      </div>
    </main>
  );
}
