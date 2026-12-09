import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/auth/requireAdminPage';

export const metadata: Metadata = {
  title: 'POS — Pro-Lite',
  robots: { index: false, follow: false },
};

export default async function PosLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // O PDV usa o contexto interno de produtos (custo, rascunhos) — só admin.
  await requireAdminPage('/pos');
  return <>{children}</>;
}
