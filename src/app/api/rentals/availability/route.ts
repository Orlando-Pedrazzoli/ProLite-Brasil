// 📄 src/app/api/rentals/availability/route.ts
// LOCAÇÃO — disponibilidade pública de uma capa num período.
//   GET ?itemId=&pickupDate=YYYY-MM-DD&days=10  →  { available: boolean }
// Só devolve sim/não (não expõe quantas unidades ou outros pedidos).

import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import connectDB from '@/lib/db/connect';
import RentalItem from '@/lib/models/RentalItem';
import { addDays, parseISODate, RENTAL_MAX_DAYS } from '@/lib/rental/pricing';
import { freeUnits } from '@/lib/rental/server';
import type { IRentalItem } from '@/lib/types/rental';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const itemId = searchParams.get('itemId') || '';
  const pickup = parseISODate(searchParams.get('pickupDate'));
  const days = Math.floor(Number(searchParams.get('days')));

  if (
    !Types.ObjectId.isValid(itemId) ||
    !pickup ||
    !Number.isFinite(days) ||
    days < 1 ||
    days > RENTAL_MAX_DAYS
  ) {
    return NextResponse.json(
      { success: false, error: 'Parâmetros inválidos' },
      { status: 400 },
    );
  }

  try {
    await connectDB();
    const item = await RentalItem.findOne({ _id: itemId, isActive: true })
      .select('_id quantity')
      .lean<Pick<IRentalItem, '_id' | 'quantity'>>();
    if (!item) {
      return NextResponse.json({ success: true, available: false });
    }
    const free = await freeUnits(item, pickup, addDays(pickup, days));
    return NextResponse.json(
      { success: true, available: free > 0 },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error('[Rentals] availability erro:', error);
    // Na dúvida não bloqueia: o servidor volta a verificar no POST
    return NextResponse.json({ success: true, available: true });
  }
}
