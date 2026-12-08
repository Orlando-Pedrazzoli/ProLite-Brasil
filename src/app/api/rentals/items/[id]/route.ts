// 📄 src/app/api/rentals/items/[id]/route.ts
// LOCAÇÃO — editar / apagar uma capa (admin).
//   PATCH  body = campos do RentalItem (substitui os editáveis)
//   DELETE apaga a capa só se não tiver pedidos; com pedidos, desative-a
//          (os pedidos guardam uma cópia do nome/preço, mas o histórico
//          fica mais claro com a capa existente).

import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import connectDB from '@/lib/db/connect';
import RentalItem from '@/lib/models/RentalItem';
import RentalRequest from '@/lib/models/RentalRequest';
import { requireAdminGuard } from '@/lib/auth/guards';
import { sanitizeRentalItem } from '@/lib/rental/sanitize';
import { toRentalItemDTO } from '@/lib/rental/server';
import type { IRentalItem } from '@/lib/types/rental';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

const bad = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

export async function PATCH(request: NextRequest, { params }: Params) {
  const guard = await requireAdminGuard();
  if (guard.response) return guard.response;
  const { id } = await params;
  if (!Types.ObjectId.isValid(id)) return bad('ID inválido.');

  try {
    const body = await request.json().catch(() => ({}));
    const parsed = sanitizeRentalItem(body);
    if ('error' in parsed) return bad(parsed.error);

    await connectDB();
    const item = await RentalItem.findByIdAndUpdate(id, parsed.data, {
      new: true,
      runValidators: true,
    }).lean<IRentalItem>();
    if (!item) return bad('Capa não encontrada.', 404);
    return NextResponse.json({ success: true, item: toRentalItemDTO(item) });
  } catch (error) {
    console.error('[Rentals] PATCH item erro:', error);
    return bad('Erro ao salvar a capa.', 500);
  }
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const guard = await requireAdminGuard();
  if (guard.response) return guard.response;
  const { id } = await params;
  if (!Types.ObjectId.isValid(id)) return bad('ID inválido.');

  try {
    await connectDB();
    const used = await RentalRequest.exists({ item: id });
    if (used)
      return bad(
        'Esta capa já tem pedidos. Desative-a em vez de excluir (deixa de aparecer no site).',
        409,
      );
    const res = await RentalItem.findByIdAndDelete(id);
    if (!res) return bad('Capa não encontrada.', 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[Rentals] DELETE item erro:', error);
    return bad('Erro ao excluir a capa.', 500);
  }
}
