import { redirect } from "next/navigation";

export default async function OfertaIndice({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/ofertas/${id}/estrutura`);
}
