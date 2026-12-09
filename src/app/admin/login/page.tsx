import { redirect } from 'next/navigation';

// O admin entra pelo login normal da loja (navbar → Entrar).
export default function AdminLoginRedirect() {
  redirect('/login?callbackUrl=%2Fadmin');
}
