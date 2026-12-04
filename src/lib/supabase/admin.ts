import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Cliente com service role: ignora RLS. Usar SOMENTE em Server Actions,
 * depois de conferir a permissão de quem chamou.
 */
export function criarClienteAdmin() {
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!chave) throw new Error("SUPABASE_SERVICE_ROLE_KEY não configurada.");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, chave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
