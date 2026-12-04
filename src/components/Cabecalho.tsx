import Link from "next/link";
import { sair } from "@/app/acoes-auth";
import type { Perfil } from "@/lib/sessao";

const PAPEL: Record<Perfil["papel"], string> = { admin: "Administração", professor: "Professor(a)", aluno: "Aluno(a)" };

export function Cabecalho({ perfil }: { perfil: Perfil }) {
  const links =
    perfil.papel === "admin"
      ? [{ href: "/admin", rotulo: "Administração" }, { href: "/ofertas", rotulo: "Ofertas" }]
      : perfil.papel === "professor"
        ? [{ href: "/ofertas", rotulo: "Minhas ofertas" }]
        : [{ href: "/aluno", rotulo: "Meu boletim" }];

  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3">
        <Link href="/" className="text-sm font-semibold tracking-tight">
          Ateliê <span className="text-stone-400">·</span> Avaliação
        </Link>
        <nav className="flex gap-1">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded px-2 py-1 text-sm text-stone-600 hover:bg-stone-100">
              {l.rotulo}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <div className="text-right leading-tight">
            <div className="font-medium">{perfil.nome}</div>
            <div className="text-xs text-stone-500">{PAPEL[perfil.papel]}</div>
          </div>
          <form action={sair}>
            <button className="rounded px-2 py-1 text-stone-600 hover:bg-stone-100">Sair</button>
          </form>
        </div>
      </div>
    </header>
  );
}

export function Pagina({ perfil, children }: { perfil: Perfil; children: React.ReactNode }) {
  return (
    <>
      <Cabecalho perfil={perfil} />
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </>
  );
}
