// 📄 src/app/(institutional)/locacao/page.tsx
// 🔍 Server wrapper da página "Aluguel de capa sarcófago".
// Rota pública: /locacao (aba lateral fixa em todo o site). As capas vêm
// do Mongo (geridas em /admin/locacao); o formulário envia para
// POST /api/rentals.

import type { Metadata } from 'next';
import { Suspense } from 'react';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbJsonLd, faqPageJsonLd } from '@/lib/seo/jsonld';
import { getActiveRentalItems } from '@/lib/rental/server';
import { getRentalFaq } from '@/lib/rental/content';
import type { RentalItemDTO } from '@/lib/types/rental';
import RentalPageClient from './RentalPageClient';

export const metadata: Metadata = {
  title: 'Aluguel de Capa Sarcófago para Prancha de Surf — Locação',
  description:
    'Alugue uma capa sarcófago Pro-Lite para a sua surf trip: 10, 15 ou 20 dias ou mais, a partir de R$ 18 por dia, com seguro contra avarias incluso. Retirada e devolução em São Paulo.',
  alternates: { canonical: '/locacao' },
  openGraph: {
    title: 'Aluguel de capa sarcófago · Pro-Lite',
    description:
      'Proteção de sarcófago para a sua trip sem gastar o preço de um novo. Reserve online, retire na loja.',
    url: '/locacao',
  },
};

// Lê as capas do Mongo em cada request (preço/estoque mudam no admin)
export const dynamic = 'force-dynamic';

export default async function LocacaoPage() {
  let items: RentalItemDTO[] = [];
  try {
    items = await getActiveRentalItems();
  } catch (error) {
    console.error('Erro ao carregar capas para locação:', error);
  }

  const deposit = items[0]?.deposit ?? 2500;

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: 'Aluguel de capa sarcófago', path: '/locacao' },
        ])}
      />
      <JsonLd data={faqPageJsonLd(getRentalFaq(deposit))} />
      {/* useSearchParams (?capa=) exige Suspense no build */}
      <Suspense>
        <RentalPageClient items={items} />
      </Suspense>
    </>
  );
}
