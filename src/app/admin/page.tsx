import Link from "next/link";
import { Pagina } from "@/components/Cabecalho";
import { Cartao, Selo } from "@/components/ui";
import { ROTULO_STATUS, type StatusOferta } from "@/lib/avaliacao/tipos";
import { exigirSessao } from "@/lib/sessao";
import { FormDisciplina, FormOferta, FormUsuario } from "./formularios";

const PAPEL = { admin: "Admin", professor: "Professor(a)", aluno: "Aluno(a)" } as const;

export default async function Admin() {
  const { supabase, perfil } = await exigirSessao(["admin"]);
  const [{ data: usuarios }, { data: disciplinas }, { data: ofertas }] = await Promise.all([
    supabase.from("profiles").select("id, nome, email, papel, matricula, trocar_senha").order("papel").order("nome"),
    supabase.from("disciplinas").select("id, codigo, nome").order("codigo"),
    supabase
      .from("ofertas")
      .select("id, ano, semestre, status, num_professores, nota_total, disciplinas(codigo, nome), oferta_professores(count), oferta_alunos(count)")
      .order("ano", { ascending: false })
      .order("semestre", { ascending: false }),
  ]);

  return (
    <Pagina perfil={perfil}>
      <h1 className="mb-6 text-xl font-semibold">Administração</h1>
      <div className="grid gap-6 lg:grid-cols-2">
        <Cartao titulo="Ofertas (disciplina por semestre)" className="lg:col-span-2">
          <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-stone-500">
                <tr><th className="py-1">Disciplina</th><th>Semestre</th><th>Professores</th><th>Alunos</th><th>Status</th><th /></tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {(ofertas ?? []).map((o) => {
                  const d = o.disciplinas as unknown as { codigo: string; nome: string };
                  const np = (o.oferta_professores as unknown as { count: number }[])[0]?.count ?? 0;
                  const na = (o.oferta_alunos as unknown as { count: number }[])[0]?.count ?? 0;
                  return (
                    <tr key={o.id}>
                      <td className="py-2"><span className="font-medium">{d.codigo}</span> · {d.nome}</td>
                      <td>{o.ano}/{o.semestre}</td>
                      <td><Selo tom={np === o.num_professores ? "ok" : "alerta"}>{np}/{o.num_professores}</Selo></td>
                      <td>{na}</td>
                      <td><Selo tom={o.status === "em_lancamento" ? "info" : "neutro"}>{ROTULO_STATUS[o.status as StatusOferta]}</Selo></td>
                      <td className="text-right">
                        <Link className="text-stone-700 underline-offset-2 hover:underline" href={`/admin/ofertas/${o.id}`}>Vínculos</Link>
                        {" · "}
                        <Link className="text-stone-700 underline-offset-2 hover:underline" href={`/ofertas/${o.id}/estrutura`}>Abrir</Link>
                      </td>
                    </tr>
                  );
                })}
                {!ofertas?.length && <tr><td colSpan={6} className="py-4 text-stone-500">Nenhuma oferta ainda.</td></tr>}
              </tbody>
            </table>
            <div className="rounded-md bg-stone-50 p-3">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-stone-500">Nova oferta</h3>
              <FormOferta disciplinas={disciplinas ?? []} />
            </div>
          </div>
        </Cartao>

        <Cartao titulo="Usuários">
          <FormUsuario />
          <ul className="mt-4 max-h-96 divide-y divide-stone-100 overflow-auto text-sm">
            {(usuarios ?? []).map((u) => (
              <li key={u.id} className="flex items-center gap-2 py-1.5">
                <span className="font-medium">{u.nome}</span>
                <span className="text-stone-500">{u.email}</span>
                {u.matricula && <span className="text-stone-400">· {u.matricula}</span>}
                <span className="ml-auto flex gap-1">
                  {u.trocar_senha && <Selo tom="alerta">1º acesso pendente</Selo>}
                  <Selo>{PAPEL[u.papel as keyof typeof PAPEL]}</Selo>
                </span>
              </li>
            ))}
          </ul>
        </Cartao>

        <Cartao titulo="Disciplinas">
          <FormDisciplina />
          <ul className="mt-4 divide-y divide-stone-100 text-sm">
            {(disciplinas ?? []).map((d) => (
              <li key={d.id} className="py-1.5"><span className="font-medium">{d.codigo}</span> · {d.nome}</li>
            ))}
          </ul>
        </Cartao>
      </div>
    </Pagina>
  );
}
