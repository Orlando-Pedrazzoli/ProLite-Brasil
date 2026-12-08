// 📄 src/app/api/rentals/items/route.ts
// LOCAÇÃO — capas (admin).
//   GET   → todas as capas (ativas e inativas) + nº de pedidos em aberto
//   POST  → cria capa (body = campos do RentalItem)

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/db/connect';
import RentalItem from '@/lib/models/RentalItem';
import { requireAdminGuard } from '@/lib/auth/guards';
import { sanitizeRentalItem } from '@/lib/rental/sanitize';
import { slugify, toRentalItemDTO } from '@/lib/rental/server';
import type { IRentalItem } from '@/lib/types/rental';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bad = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

export async function GET() {
  const guard = await requireAdminGuard();
  if (guard.response) return guard.response;
  try {
    await connectDB();
    const items = await RentalItem.find()
      .sort({ sortOrder: 1, createdAt: 1 })
      .lean<IRentalItem[]>();
    return NextResponse.json({
      success: true,
      items: items.map(toRentalItemDTO),
    });
  } catch (error) {
    console.error('[Rentals] GET items erro:', error);
    return bad('Erro ao listar capas.', 500);
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireAdminGuard();
  if (guard.response) return guard.response;
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = sanitizeRentalItem(body);
    if ('error' in parsed) return bad(parsed.error);

    await connectDB();
    // Slug único (sufixo -2, -3… se já existir)
    const base = slugify(parsed.data.name) || 'capa';
    let slug = base;
    for (let n = 2; await RentalItem.exists({ slug }); n++) slug = `${base}-${n}`;

    const item = await RentalItem.create({ ...parsed.data, slug });
    return NextResponse.json({
      success: true,
      item: toRentalItemDTO(item.toObject()),
    });
  } catch (error) {
    console.error('[Rentals] POST items erro:', error);
    return bad('Erro ao criar a capa.', 500);
  }
}
