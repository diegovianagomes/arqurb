import Link from "next/link";
import { notFound } from "next/navigation";
import { Pagina } from "@/components/Cabecalho";
import { Aviso, Botao, Cartao, Selo } from "@/components/ui";
import { ROTULO_STATUS, type StatusOferta } from "@/lib/avaliacao/tipos";
import { exigirSessao } from "@/lib/sessao";
import { desvincular, excluirOferta } from "../../acoes";
import { FormVinculo } from "../../formularios";

type Pessoa = { id: string; nome: string; matricula: string | null };

export default async function VinculosOferta({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await exigirSessao(["admin"]);

  const { data: oferta } = await supabase
    .from("ofertas")
    .select("id, ano, semestre, status, num_professores, nota_total, disciplinas(codigo, nome)")
    .eq("id", id)
    .maybeSingle();
  if (!oferta) notFound();

  const [{ data: profs }, { data: alunos }, { data: todos }] = await Promise.all([
    supabase.from("oferta_professores").select("profiles(id, nome, matricula)").eq("oferta_id", id),
    supabase.from("oferta_alunos").select("profiles(id, nome, matricula)").eq("oferta_id", id),
    supabase.from("profiles").select("id, nome, matricula, papel").in("papel", ["professor", "aluno"]).order("nome"),
  ]);

  const vProfs = (profs ?? []).map((p) => p.profiles as unknown as Pessoa);
  const vAlunos = (alunos ?? []).map((a) => a.profiles as unknown as Pessoa);
  const ids = new Set([...vProfs, ...vAlunos].map((p) => p.id));
  const livresProf = (todos ?? []).filter((u) => u.papel === "professor" && !ids.has(u.id));
  const livresAluno = (todos ?? []).filter((u) => u.papel === "aluno" && !ids.has(u.id));

  const d = oferta.disciplinas as unknown as { codigo: string; nome: string };
  const status = oferta.status as StatusOferta;
  const profsTravados = status !== "rascunho";
  const lotado = vProfs.length >= oferta.num_professores;

  const Lista = ({ pessoas, papel, travado }: { pessoas: Pessoa[]; papel: "professor" | "aluno"; travado: boolean }) => (
    <ul className="divide-y divide-stone-100 text-sm">
      {pessoas.map((p) => (
        <li key={p.id} className="flex items-center justify-between py-1.5">
          <span>{p.nome}{p.matricula && <span className="text-stone-400"> · {p.matricula}</span>}</span>
          <form action={desvincular}>
            <input type="hidden" name="oferta_id" value={id} />
            <input type="hidden" name="usuario_id" value={p.id} />
            <input type="hidden" name="papel" value={papel} />
            <Botao variante="fantasma" disabled={travado} title={travado ? "Bloqueado após fechar a estrutura" : undefined}>Remover</Botao>
          </form>
        </li>
      ))}
      {!pessoas.length && <li className="py-2 text-stone-500">Ninguém vinculado.</li>}
    </ul>
  );

  return (
    <Pagina perfil={perfil}>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Link href="/admin" className="text-sm text-stone-500 hover:underline">← Administração</Link>
        <h1 className="text-xl font-semibold">{d.codigo} · {d.nome} — {oferta.ano}/{oferta.semestre}</h1>
        <Selo>{ROTULO_STATUS[status]}</Selo>
        <Link href={`/ofertas/${id}/estrutura`} className="ml-auto text-sm font-medium underline-offset-2 hover:underline">Abrir estrutura →</Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Cartao titulo={<>Professores <Selo tom={vProfs.length === oferta.num_professores ? "ok" : "alerta"}>{vProfs.length}/{oferta.num_professores}</Selo></>}>
          <p className="mb-3 text-xs text-stone-500">
            Todos os professores avaliam todos os itens; a nota é a média deles. A equipe fica travada quando a estrutura é fechada.
          </p>
          <Lista pessoas={vProfs} papel="professor" travado={profsTravados} />
          <div className="mt-3">
            <FormVinculo ofertaId={id} papel="professor" opcoes={livresProf} desabilitado={profsTravados || lotado} />
          </div>
        </Cartao>

        <Cartao titulo={<>Alunos <Selo>{vAlunos.length}</Selo></>}>
          <Lista pessoas={vAlunos} papel="aluno" travado={status === "encerrada"} />
          <div className="mt-3">
            <FormVinculo
              ofertaId={id}
              papel="aluno"
              opcoes={livresAluno.map((a) => ({ id: a.id, nome: a.nome, detalhe: a.matricula }))}
              desabilitado={status === "encerrada"}
            />
          </div>
        </Cartao>

        {status === "rascunho" && (
          <Cartao titulo="Excluir oferta" className="lg:col-span-2">
            <div className="flex items-center justify-between gap-4">
              <Aviso tom="alerta">Só ofertas em rascunho podem ser excluídas. Etapas e itens cadastrados também serão apagados.</Aviso>
              <form action={excluirOferta}>
                <input type="hidden" name="oferta_id" value={id} />
                <Botao variante="perigo">Excluir oferta</Botao>
              </form>
            </div>
          </Cartao>
        )}
      </div>
    </Pagina>
  );
}
