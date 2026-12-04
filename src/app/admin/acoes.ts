"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { EstadoForm } from "@/app/acoes-auth";
import { mensagemErro } from "@/lib/erros";
import { exigirSessao } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";

const uuid = z.string().uuid();

function senhaProvisoria() {
  const grupos = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnopqrstuvwxyz", "23456789"];
  const todos = grupos.join("");
  const chars = grupos.map((g) => g[randomInt(g.length)]);
  while (chars.length < 14) chars.push(todos[randomInt(todos.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

const usuarioSchema = z.object({
  nome: z.string().trim().min(3, "Informe o nome completo."),
  email: z.string().trim().toLowerCase().email("E-mail inválido."),
  papel: z.enum(["admin", "professor", "aluno"]),
  matricula: z.string().trim().max(30).optional().transform((v) => v || null),
});

export async function criarUsuario(_: EstadoForm, form: FormData): Promise<EstadoForm & { senha?: string }> {
  await exigirSessao(["admin"]);
  const r = usuarioSchema.safeParse(Object.fromEntries(form));
  if (!r.success) return { erro: r.error.issues[0].message };

  const senha = senhaProvisoria();
  const { error } = await criarClienteAdmin().auth.admin.createUser({
    email: r.data.email,
    password: senha,
    email_confirm: true,
    app_metadata: { papel: r.data.papel, trocar_senha: true },
    user_metadata: { nome: r.data.nome, matricula: r.data.matricula },
  });
  if (error) {
    return { erro: /already|registered|exists/i.test(error.message) ? "Este e-mail já tem conta." : error.message };
  }
  revalidatePath("/admin");
  return { ok: `Conta criada para ${r.data.nome}.`, senha };
}

const disciplinaSchema = z.object({
  codigo: z.string().trim().min(2, "Informe o código.").max(20),
  nome: z.string().trim().min(3, "Informe o nome.").max(120),
});

export async function criarDisciplina(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const { supabase } = await exigirSessao(["admin"]);
  const r = disciplinaSchema.safeParse(Object.fromEntries(form));
  if (!r.success) return { erro: r.error.issues[0].message };
  const { error } = await supabase.from("disciplinas").insert(r.data);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/admin");
  return { ok: "Disciplina criada." };
}

const ofertaSchema = z.object({
  disciplina_id: uuid,
  ano: z.coerce.number().int().min(2000).max(2100),
  semestre: z.coerce.number().int().min(1).max(2),
  num_professores: z.coerce.number().int().min(2, "Mínimo de 2 professores.").max(3, "Máximo de 3 professores."),
  nota_total: z.coerce.number().positive().max(1000),
});

export async function criarOferta(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const { supabase } = await exigirSessao(["admin"]);
  const r = ofertaSchema.safeParse(Object.fromEntries(form));
  if (!r.success) return { erro: r.error.issues[0].message };
  const { data, error } = await supabase.from("ofertas").insert(r.data).select("id").single();
  if (error) return { erro: mensagemErro(error) };
  redirect(`/admin/ofertas/${data.id}`);
}

const vinculoSchema = z.object({ oferta_id: uuid, usuario_id: uuid, papel: z.enum(["professor", "aluno"]) });

export async function vincular(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const { supabase } = await exigirSessao(["admin"]);
  const r = vinculoSchema.safeParse(Object.fromEntries(form));
  if (!r.success) return { erro: "Selecione um usuário." };
  const { oferta_id, usuario_id, papel } = r.data;
  const { error } =
    papel === "professor"
      ? await supabase.from("oferta_professores").insert({ oferta_id, professor_id: usuario_id })
      : await supabase.from("oferta_alunos").insert({ oferta_id, aluno_id: usuario_id });
  if (error) return { erro: mensagemErro(error) };
  revalidatePath(`/admin/ofertas/${oferta_id}`);
  return { ok: "Vínculo criado." };
}

export async function desvincular(form: FormData) {
  const { supabase } = await exigirSessao(["admin"]);
  const r = vinculoSchema.safeParse(Object.fromEntries(form));
  if (!r.success) return;
  const { oferta_id, usuario_id, papel } = r.data;
  const q =
    papel === "professor"
      ? supabase.from("oferta_professores").delete().match({ oferta_id, professor_id: usuario_id })
      : supabase.from("oferta_alunos").delete().match({ oferta_id, aluno_id: usuario_id });
  const { error } = await q;
  if (error) throw new Error(mensagemErro(error));
  revalidatePath(`/admin/ofertas/${oferta_id}`);
}

export async function excluirOferta(form: FormData) {
  const { supabase } = await exigirSessao(["admin"]);
  const id = uuid.parse(form.get("oferta_id"));
  const { error } = await supabase.from("ofertas").delete().eq("id", id).eq("status", "rascunho");
  if (error) throw new Error(mensagemErro(error));
  redirect("/admin");
}
