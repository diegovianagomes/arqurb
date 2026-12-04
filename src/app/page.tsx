import { redirect } from "next/navigation";
import { exigirSessao, rotaInicial } from "@/lib/sessao";

export default async function Inicio() {
  const { perfil } = await exigirSessao();
  redirect(rotaInicial(perfil.papel));
}
