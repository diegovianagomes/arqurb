import { redirect } from "next/navigation";
import { FormSenha } from "@/components/FormSenha";
import { obterSessao } from "@/lib/sessao";

export default async function DefinirSenha() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold">Defina sua senha</h1>
        <p className="mb-5 mt-1 text-sm text-stone-600">
          Olá, {sessao.perfil.nome}. Troque a senha provisória por uma senha só sua: no mínimo 10 caracteres, com letra
          maiúscula, minúscula e número.
        </p>
        <FormSenha />
      </div>
    </main>
  );
}
