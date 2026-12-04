import { redirect } from "next/navigation";
import { FormLogin } from "@/components/FormLogin";
import { obterSessao } from "@/lib/sessao";

export default async function Login() {
  if (await obterSessao()) redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-widest text-stone-500">Ateliê</p>
        <h1 className="mb-6 text-xl font-semibold">Avaliação</h1>
        <FormLogin />
        <p className="mt-6 text-xs text-stone-500">As contas são criadas pela coordenação. Esqueceu a senha? Fale com ela.</p>
      </div>
    </main>
  );
}
