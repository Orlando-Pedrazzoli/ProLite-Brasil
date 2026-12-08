// 📄 src/app/api/rentals/requests/[id]/route.ts
// LOCAÇÃO — ações do admin sobre UM pedido.
//
//   PATCH { action: 'status', status, notify? }  → muda o estado. Ao passar
//          a 'confirmed' verifica se ainda há unidade livre nas datas e,
//          com notify=true, envia o e-mail de confirmação ao cliente.
//   PATCH { action: 'dates', pickupDate, days }   → remarca (recalcula
//          devolução e total com a diária guardada no pedido)
//   PATCH { action: 'notes', notes }              → anotações internas
//   DELETE                                        → apaga o pedido

import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import connectDB from '@/lib/db/connect';
import RentalItem from '@/lib/models/RentalItem';
import RentalRequest from '@/lib/models/RentalRequest';
import { requireAdminGuard } from '@/lib/auth/guards';
import {
  addDays,
  parseISODate,
  rentalTotal,
  RENTAL_MAX_DAYS,
} from '@/lib/rental/pricing';
import { freeUnits } from '@/lib/rental/server';
import { sendRentalConfirmed } from '@/lib/services/email';
import {
  RENTAL_BLOCKING_STATUSES,
  type IRentalItem,
  type RentalStatus,
} from '@/lib/types/rental';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

type Params = { params: Promise<{ id: string }> };

const STATUSES: RentalStatus[] = [
  'pending',
  'confirmed',
  'picked_up',
  'returned',
  'cancelled',
];

const bad = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

export async function PATCH(request: NextRequest, { params }: Params) {
  const guard = await requireAdminGuard();
  if (guard.response) return guard.response;

  const { id } = await params;
  if (!Types.ObjectId.isValid(id)) return bad('ID inválido.');

  try {
    const body = await request.json().catch(() => ({}));
    const action = String(body.action || '');

    await connectDB();
    const req = await RentalRequest.findById(id);
    if (!req) return bad('Pedido não encontrado.', 404);

    let emailSent: boolean | null = null;

    switch (action) {
      case 'status': {
        const status = String(body.status) as RentalStatus;
        if (!STATUSES.includes(status)) return bad('Estado inválido.');
        if (status === req.status) break;

        // Passar a ocupar a capa → confirmar que há unidade livre
        const willBlock = RENTAL_BLOCKING_STATUSES.includes(status);
        const blocked = RENTAL_BLOCKING_STATUSES.includes(req.status);
        if (willBlock && !blocked) {
          const item = await RentalItem.findById(req.item)
            .select('_id quantity')
            .lean<Pick<IRentalItem, '_id' | 'quantity'>>();
          const free = item
            ? await freeUnits(item, req.pickupDate, req.returnDate, id)
            : 0;
          if (free < 1 && body.force !== true) {
            return NextResponse.json(
              {
                success: false,
                conflict: true,
                error:
                  'Não há unidade livre desta capa nessas datas (outra reserva confirmada ocupa a capa). Remarque as datas ou aumente o estoque.',
              },
              { status: 409 },
            );
          }
        }

        req.status = status;
        req.statusHistory.push({ status, at: new Date() });
        await req.save();

        if (status === 'confirmed' && body.notify === true) {
          emailSent = await sendRentalConfirmed(req.toObject());
        }
        break;
      }

      case 'dates': {
        const pickup = parseISODate(body.pickupDate);
        const days = Math.floor(Number(body.days));
        if (!pickup) return bad('Data de retirada inválida.');
        if (!Number.isFinite(days) || days < 1 || days > RENTAL_MAX_DAYS)
          return bad(`Período entre 1 e ${RENTAL_MAX_DAYS} dias.`);
        const ret = addDays(pickup, days);

        if (RENTAL_BLOCKING_STATUSES.includes(req.status)) {
          const item = await RentalItem.findById(req.item)
            .select('_id quantity')
            .lean<Pick<IRentalItem, '_id' | 'quantity'>>();
          const free = item ? await freeUnits(item, pickup, ret, id) : 0;
          if (free < 1 && body.force !== true)
            return NextResponse.json(
              {
                success: false,
                conflict: true,
                error: 'Não há unidade livre desta capa nas novas datas.',
              },
              { status: 409 },
            );
        }

        req.pickupDate = pickup;
        req.returnDate = ret;
        req.days = days;
        req.total = rentalTotal(req.itemSnapshot.dailyRate, days);
        await req.save();
        break;
      }

      case 'notes': {
        req.adminNotes = String(body.notes ?? '').slice(0, 2000);
        await req.save();
        break;
      }

      default:
        return bad('Ação inválida.');
    }

    const plain = req.toObject();
    delete (plain as { ip?: string }).ip;
    delete (plain as { userAgent?: string }).userAgent;
    return NextResponse.json({ success: true, request: plain, emailSent });
  } catch (error) {
    console.error('[Rentals] PATCH erro:', error);
    return bad('Erro ao atualizar o pedido.', 500);
  }
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const guard = await requireAdminGuard();
  if (guard.response) return guard.response;

  const { id } = await params;
  if (!Types.ObjectId.isValid(id)) return bad('ID inválido.');

  try {
    await connectDB();
    const res = await RentalRequest.findByIdAndDelete(id);
    if (!res) return bad('Pedido não encontrado.', 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[Rentals] DELETE erro:', error);
    return bad('Erro ao excluir o pedido.', 500);
  }
}
