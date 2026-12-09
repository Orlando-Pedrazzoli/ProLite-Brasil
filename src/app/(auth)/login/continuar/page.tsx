// 📄 src/app/(auth)/login/continuar/page.tsx
// Destino único depois de qualquer login (e-mail/senha ou Google).
// Decide no servidor, pela role da sessão, para onde a pessoa vai:
//   • admin   → callbackUrl interno (/admin…, /pos…) ou o painel /admin
//   • cliente → callbackUrl da loja ou /minha-conta
// Assim o admin entra pelo login normal da navbar, sem página separada.
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth/config';

function safePath(value: string | string[] | undefined): string | null {
  const v = Array.isArray(value) ? value[0] : value;
  if (!v || !v.startsWith('/') || v.startsWith('//')) return null;
  if (v.startsWith('/login') || v.startsWith('/admin-login')) return null;
  return v;
}

const isInternal = (p: string) =>
  p === '/admin' || p.startsWith('/admin/') || p === '/pos' || p.startsWith('/pos/');

export default async function LoginContinuePage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[] }>;
}) {
  const session = await auth();
  if (!session?.user) redirect('/login');

  const role = (session.user as { role?: string }).role;
  const callback = safePath((await searchParams).callbackUrl);

  if (role === 'admin') redirect(callback ?? '/admin');
  redirect(callback && !isInternal(callback) ? callback : '/minha-conta');
}
