import AdminSidebar from '@/components/admin/AdminSidebar';
import AdminHeader from '@/components/admin/AdminHeader';
import { requireAdminPage } from '@/lib/auth/requireAdminPage';

export const metadata = {
  title: 'Admin',
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Só admins entram no painel (antes bastava ter qualquer sessão).
  await requireAdminPage('/admin');

  return (
    <div className='flex min-h-screen bg-gray-100'>
      <AdminSidebar />
      <div className='flex-1 flex flex-col'>
        <AdminHeader />
        <main className='flex-1 p-6'>{children}</main>
      </div>
    </div>
  );
}
