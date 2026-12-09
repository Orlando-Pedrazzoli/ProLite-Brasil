// src/lib/auth/requireAdminPage.ts
// Porta de entrada das áreas internas (/admin e /pos) em Server Components.
// Sem sessão → login normal da loja (volta para a página pedida depois).
// Logado mas sem role admin → home da loja.
// A proteção dos DADOS continua nas rotas de API (requireAdminGuard).
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth/config';

export async function requireAdminPage(callbackPath: string) {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user) {
    redirect(`/login?callbackUrl=${encodeURIComponent(callbackPath)}`);
  }
  if (role !== 'admin') redirect('/');
  return session;
}
