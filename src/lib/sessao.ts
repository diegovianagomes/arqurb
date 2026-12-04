import "server-only";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";

export type Papel = "admin" | "professor" | "aluno";

export type Perfil = {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  matricula: string | null;
  trocar_senha: boolean;
};

export async function obterSessao() {
  const supabase = await criarClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: perfil } = await supabase
    .from("profiles")
    .select("id, nome, email, papel, matricula, trocar_senha")
    .eq("id", user.id)
    .single<Perfil>();
  if (!perfil) return null;
  return { supabase, user, perfil };
}

/** Admin precisa de MFA (aal2) quando a configuração exige. */
export async function adminPrecisaMfa(supabase: Awaited<ReturnType<typeof criarClienteServidor>>) {
  const { data: cfg } = await supabase.from("config_seguranca").select("admin_mfa").single();
  if (!cfg?.admin_mfa) return false;
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return aal?.currentLevel !== "aal2";
}

/**
 * Garante usuário logado, senha definitiva, MFA de admin e papel permitido.
 * Use no topo de toda página/ação protegida.
 */
export async function exigirSessao(papeis?: Papel[]) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");
  if (sessao.perfil.trocar_senha) redirect("/definir-senha");
  if (sessao.perfil.papel === "admin" && (await adminPrecisaMfa(sessao.supabase))) redirect("/mfa");
  if (papeis && !papeis.includes(sessao.perfil.papel)) redirect("/");
  return sessao;
}

export function rotaInicial(papel: Papel) {
  return papel === "admin" ? "/admin" : papel === "professor" ? "/ofertas" : "/aluno";
}
