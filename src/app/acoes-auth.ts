"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";
import { obterSessao, rotaInicial } from "@/lib/sessao";

export type EstadoForm = { erro?: string; ok?: string } | undefined;

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  senha: z.string().min(1, "Informe a senha."),
});

export async function entrar(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const r = loginSchema.safeParse({ email: form.get("email"), senha: form.get("senha") });
  if (!r.success) return { erro: r.error.issues[0].message };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({ email: r.data.email, password: r.data.senha });
  // Mensagem genérica: não revela se o e-mail existe.
  if (error) return { erro: "E-mail ou senha incorretos." };
  redirect("/");
}

export async function sair() {
  const supabase = await criarClienteServidor();
  await supabase.auth.signOut();
  redirect("/login");
}

const senhaSchema = z
  .object({
    senha: z
      .string()
      .min(10, "A senha precisa de pelo menos 10 caracteres.")
      .regex(/[a-z]/, "Use ao menos uma letra minúscula.")
      .regex(/[A-Z]/, "Use ao menos uma letra maiúscula.")
      .regex(/\d/, "Use ao menos um número."),
    confirmacao: z.string(),
  })
  .refine((d) => d.senha === d.confirmacao, { message: "As senhas não conferem.", path: ["confirmacao"] });

export async function definirSenha(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login");

  const r = senhaSchema.safeParse({ senha: form.get("senha"), confirmacao: form.get("confirmacao") });
  if (!r.success) return { erro: r.error.issues[0].message };

  const { error } = await sessao.supabase.auth.updateUser({ password: r.data.senha });
  if (error) return { erro: "Não foi possível trocar a senha: " + error.message };

  // profiles só é gravável pelo servidor; aqui altera apenas o próprio registro.
  const { error: e2 } = await criarClienteAdmin()
    .from("profiles")
    .update({ trocar_senha: false })
    .eq("id", sessao.perfil.id);
  if (e2) return { erro: "Senha trocada, mas não foi possível concluir o cadastro. Tente de novo." };

  redirect(rotaInicial(sessao.perfil.papel));
}
