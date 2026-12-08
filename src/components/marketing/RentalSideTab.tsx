// 📄 src/components/marketing/RentalSideTab.tsx
// Aba lateral fixa "Alugue capa sarcófago" (lado esquerdo, a meio do
// ecrã), visível em todo o site — leva direto a /locacao.
//
// • Esquerda porque o botão de atendimento (assistente + WhatsApp) fica à
//   direita.
// • Escondida no admin, no PDV, no fluxo de compra (carrinho/checkout/
//   pagamento — não distrair) e na própria /locacao.
// • z-30: fica por baixo da navbar/mega-menu (z-40), do carrinho e dos
//   modais (z-50+).
// • Texto na vertical (writing-mode) lido de baixo para cima, como a aba
//   "15% OFF no cadastro" do site da Elite Surfing.
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Plane } from 'lucide-react';

const HIDDEN_PREFIXES = [
  '/admin',
  '/pos',
  '/carrinho',
  '/checkout',
  '/pagamento',
  '/pedido-confirmado',
  '/locacao',
  '/revendedor/',
];

export default function RentalSideTab() {
  const pathname = usePathname() || '/';
  if (HIDDEN_PREFIXES.some(p => pathname === p || pathname.startsWith(p)))
    return null;

  return (
    <Link
      href='/locacao'
      aria-label='Aluguel de capa sarcófago para a sua surf trip'
      className='group fixed left-0 top-1/2 z-30 -translate-y-1/2 rounded-r-2xl bg-chumbo p-1 pl-0 text-white shadow-lg shadow-black/20 outline-none transition-[padding,background-color] duration-200 hover:bg-chumbo-dark hover:pl-1.5 focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 md:p-1.5 md:pl-0'
    >
      <span className='relative flex flex-col items-center gap-2 rounded-r-xl border border-l-0 border-dashed border-white/35 px-1.5 py-3 md:gap-3 md:px-2 md:py-4'>
        {/* "Novo": pontinho a pulsar (sem animação com reduzir movimento) */}
        <span className='absolute -right-1 -top-1 flex h-3 w-3'>
          <span className='absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-60 motion-reduce:hidden' />
          <span className='relative inline-flex h-3 w-3 rounded-full bg-brand ring-2 ring-chumbo' />
        </span>

        <Plane
          size={16}
          className='shrink-0 rotate-[-45deg] text-brand-300 transition-transform duration-300 group-hover:-translate-y-0.5 md:h-[18px] md:w-[18px]'
          aria-hidden='true'
        />
        <span
          className='rotate-180 whitespace-nowrap text-[11px] leading-none tracking-wide [writing-mode:vertical-rl] md:text-[13px]'
          aria-hidden='true'
        >
          <span className='font-black uppercase tracking-wider'>Alugue</span>{' '}
          <span className='font-medium text-gray-200'>capa sarcófago</span>
        </span>
      </span>
    </Link>
  );
}
