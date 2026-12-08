// 📄 src/app/api/rentals/requests/route.ts
// LOCAÇÃO — lista de pedidos para o admin.
//   GET ?status=pending|confirmed|picked_up|returned|cancelled&search=

import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/db/connect';
import RentalRequest from '@/lib/models/RentalRequest';
import { requireAdminGuard } from '@/lib/auth/guards';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STATUSES = ['pending', 'confirmed', 'picked_up', 'returned', 'cancelled'];

export async function GET(request: NextRequest) {
  const guard = await requireAdminGuard();
  if (guard.response) return guard.response;

  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const search = searchParams.get('search')?.trim();

    const filter: Record<string, unknown> = {};
    if (status && STATUSES.includes(status)) filter.status = status;
    if (search) {
      const rx = {
        $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        $options: 'i',
      };
      const digits = search.replace(/\D/g, '');
      filter.$or = [
        { code: rx },
        { 'customer.name': rx },
        { 'customer.email': rx },
        { 'itemSnapshot.name': rx },
        { destination: rx },
        ...(digits.length >= 4
          ? [{ 'customer.phone': { $regex: digits } }]
          : []),
      ];
    }

    const [requests, counts] = await Promise.all([
      RentalRequest.find(filter)
        .select('-userAgent -ip')
        .sort({ createdAt: -1 })
        .limit(500)
        .lean(),
      RentalRequest.aggregate<{ _id: string; n: number }>([
        { $group: { _id: '$status', n: { $sum: 1 } } },
      ]),
    ]);

    const summary: Record<string, number> = Object.fromEntries(
      STATUSES.map(s => [s, 0]),
    );
    for (const c of counts) if (c._id in summary) summary[c._id] = c.n;

    return NextResponse.json({ success: true, requests, summary });
  } catch (error) {
    console.error('[Rentals] GET requests erro:', error);
    return NextResponse.json(
      { success: false, error: 'Erro ao listar pedidos.' },
      { status: 500 },
    );
  }
}
