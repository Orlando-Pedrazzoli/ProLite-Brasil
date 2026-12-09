import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Admin / PDV — sem cookie de sessão vai para o login normal da loja.
  // (A verificação de role admin é feita no layout e nas APIs.)
  if (pathname.startsWith('/admin') || pathname.startsWith('/pos')) {
    const token =
      request.cookies.get('authjs.session-token') ||
      request.cookies.get('__Secure-authjs.session-token');

    if (!token) {
      const url = new URL('/login', request.url);
      url.searchParams.set('callbackUrl', pathname);
      return NextResponse.redirect(url);
    }
  }

  // Account routes — check for auth cookie
  if (
    pathname.startsWith('/minha-conta') ||
    pathname.startsWith('/meus-pedidos') ||
    pathname.startsWith('/enderecos') ||
    pathname.startsWith('/avaliacoes')
  ) {
    const token =
      request.cookies.get('authjs.session-token') ||
      request.cookies.get('__Secure-authjs.session-token');

    if (!token) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/pos/:path*',
    '/minha-conta/:path*',
    '/meus-pedidos/:path*',
    '/enderecos/:path*',
    '/avaliacoes/:path*',
  ],
};
