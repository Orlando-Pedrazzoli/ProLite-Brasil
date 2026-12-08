// 📄 src/app/api/rentals/route.ts
// LOCAÇÃO — pedido de reserva público (formulário /locacao).
//   POST { itemId, days, pickupDate:'YYYY-MM-DD', name, email, phone,
//          destination?, message?, acceptedTerms }
//
// Sem pagamento online: grava o pedido (status pending), avisa a loja e
// confirma ao cliente. O servidor recalcula datas e total (não confia no
// cliente) e recusa datas sem unidades livres (pedidos confirmados ou
// retirados ocupam a capa). Anti-spam igual ao /api/resellers.
//
// E-mails AGUARDADOS (Vercel congela promises após a resposta). O pedido
// fica gravado mesmo que o e-mail falhe — a equipe vê tudo no painel.

import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import connectDB from '@/lib/db/connect';
import RentalItem from '@/lib/models/RentalItem';
import RentalRequest from '@/lib/models/RentalRequest';
import { auth } from '@/lib/auth/config';
import { isValidEmail, isValidPhone } from '@/lib/utils/validators';
import { isDisposableEmail } from '@/lib/utils/disposableEmails';
import {
  addDays,
  earliestPickup,
  parseISODate,
  rentalTotal,
  todaySaoPaulo,
  RENTAL_MAX_ADVANCE_DAYS,
  RENTAL_MAX_DAYS,
} from '@/lib/rental/pricing';
import { freeUnits, generateRentalCode } from '@/lib/rental/server';
import {
  sendRentalRequestNotification,
  sendRentalRequestReceived,
} from '@/lib/services/email';
import type { IRentalItem } from '@/lib/types/rental';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const RATE_WINDOW_MS = 30 * 60 * 1000;
const RATE_MAX = 5;
const hits = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < RATE_WINDOW_MS);
  if (list.length >= RATE_MAX) {
    hits.set(ip, list);
    return true;
  }
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 1000) {
    for (const [k, v] of hits) {
      if (v.every(t => now - t >= RATE_WINDOW_MS)) hits.delete(k);
    }
  }
  return false;
}

const clean = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';

const bad = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));

    // Honeypot: sucesso falso de propósito
    if (typeof body.website_url === 'string' && body.website_url.trim()) {
      return NextResponse.json({ success: true });
    }

    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown';
    if (isRateLimited(ip)) {
      return bad(
        'Muitos pedidos em pouco tempo. Aguarde alguns minutos ou fale conosco pelo WhatsApp.',
        429,
      );
    }

    const itemId = clean(body.itemId, 40);
    const days = Math.floor(Number(body.days));
    const pickup = parseISODate(body.pickupDate);
    const name = clean(body.name, 120);
    const email = clean(body.email, 200).toLowerCase();
    const phone = clean(body.phone, 30).replace(/\D/g, '');
    const destination = clean(body.destination, 120);
    const message = clean(body.message, 1000);

    if (!Types.ObjectId.isValid(itemId)) return bad('Escolha uma capa.');
    if (!pickup) return bad('Escolha a data de retirada.');
    if (name.length < 3) return bad('Informe o seu nome.');
    if (!isValidEmail(email)) return bad('E-mail inválido.');
    if (isDisposableEmail(email))
      return bad('E-mail descartável não é permitido.');
    if (!isValidPhone(phone)) return bad('WhatsApp inválido (com DDD).');
    if (body.acceptedTerms !== true)
      return bad('Para continuar, aceite as condições de locação.');

    await connectDB();
    const item = await RentalItem.findOne({
      _id: itemId,
      isActive: true,
    }).lean<IRentalItem>();
    if (!item) return bad('Esta capa não está disponível para locação.', 404);

    const minDays = item.minDays || 1;
    if (!Number.isFinite(days) || days < minDays || days > RENTAL_MAX_DAYS)
      return bad(
        `O período deve ter entre ${minDays} e ${RENTAL_MAX_DAYS} dias.`,
      );

    if (pickup < earliestPickup())
      return bad(
        'A retirada precisa ser marcada com pelo menos 2 dias de antecedência.',
      );
    if (pickup > addDays(todaySaoPaulo(), RENTAL_MAX_ADVANCE_DAYS))
      return bad('Escolha uma data de retirada dentro dos próximos 12 meses.');

    const returnDate = addDays(pickup, days);
    const free = await freeUnits(item, pickup, returnDate);
    if (free < 1) {
      return bad(
        'Esta capa já está reservada nessas datas. Escolha outra data ou outro modelo — ou fale conosco pelo WhatsApp.',
        409,
      );
    }

    // Utilizador logado (opcional): liga o pedido à conta
    let userId: Types.ObjectId | null = null;
    try {
      const session = await auth();
      const uid = (session?.user as { id?: string } | undefined)?.id;
      if (uid && Types.ObjectId.isValid(uid)) userId = new Types.ObjectId(uid);
    } catch {
      /* sem sessão */
    }

    // Código único (tenta de novo na rara colisão)
    let created = null;
    for (let attempt = 0; attempt < 3 && !created; attempt++) {
      try {
        created = await RentalRequest.create({
          code: generateRentalCode(),
          item: item._id,
          itemSnapshot: {
            name: item.name,
            image: item.images?.[0] || '',
            dailyRate: item.dailyRate,
            deposit: item.deposit ?? 0,
          },
          days,
          pickupDate: pickup,
          returnDate,
          total: rentalTotal(item.dailyRate, days),
          customer: { name, email, phone },
          destination,
          message,
          acceptedTerms: true,
          user: userId,
          status: 'pending',
          statusHistory: [{ status: 'pending', at: new Date() }],
          ip,
          userAgent: (request.headers.get('user-agent') || '').slice(0, 300),
        });
      } catch (err) {
        const dup = (err as { code?: number })?.code === 11000;
        if (!dup || attempt === 2) throw err;
      }
    }
    if (!created) return bad('Erro ao registrar o pedido.', 500);

    const plain = created.toObject();
    const [storeOk] = await Promise.all([
      sendRentalRequestNotification(plain),
      sendRentalRequestReceived(plain).catch(() => false),
    ]);
    if (!storeOk) {
      console.error(
        '[Rentals] pedido gravado, mas e-mail à loja falhou:',
        plain.code,
      );
    }

    return NextResponse.json({
      success: true,
      code: plain.code,
      total: plain.total,
      pickupDate: plain.pickupDate,
      returnDate: plain.returnDate,
    });
  } catch (error) {
    console.error('[Rentals] POST erro:', error);
    return bad('Erro ao enviar o pedido. Tente novamente.', 500);
  }
}
