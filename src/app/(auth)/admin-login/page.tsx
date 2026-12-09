import { redirect } from 'next/navigation';

// Página de login separada do admin descontinuada: o admin entra pelo login
// normal da loja (navbar → Entrar) e é levado ao painel automaticamente.
// Mantida só como redirecionamento para links/favoritos antigos.
export default function AdminLoginRedirect() {
  redirect('/login?callbackUrl=%2Fadmin');
}
