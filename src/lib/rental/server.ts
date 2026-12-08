// 📄 src/lib/rental/server.ts
// Consultas da locação usadas no servidor (página /locacao e APIs).
import { Types } from 'mongoose';
import connectDB from '@/lib/db/connect';
import RentalItem from '@/lib/models/RentalItem';
import RentalRequest from '@/lib/models/RentalRequest';
import {
  RENTAL_BLOCKING_STATUSES,
  type IRentalItem,
  type RentalItemDTO,
} from '@/lib/types/rental';

export function toRentalItemDTO(i: IRentalItem): RentalItemDTO {
  return {
    _id: String(i._id),
    name: i.name,
    slug: i.slug,
    shortDescription: i.shortDescription || '',
    description: i.description || '',
    images: i.images || [],
    boardCapacity: i.boardCapacity ?? 1,
    maxBoardSize: i.maxBoardSize || '',
    hasWheels: !!i.hasWheels,
    features: i.features || [],
    dailyRate: i.dailyRate,
    minDays: i.minDays ?? 10,
    deposit: i.deposit ?? 0,
    maxInstallments: i.maxInstallments ?? 4,
    quantity: i.quantity ?? 0,
    isActive: !!i.isActive,
    sortOrder: i.sortOrder ?? 0,
  };
}

export async function getActiveRentalItems(): Promise<RentalItemDTO[]> {
  await connectDB();
  const items = await RentalItem.find({ isActive: true })
    .sort({ sortOrder: 1, dailyRate: 1, createdAt: 1 })
    .lean<IRentalItem[]>();
  return items.map(toRentalItemDTO);
}

/**
 * Quantas unidades da capa ainda estão livres no intervalo
 * [pickup, return). Conta só pedidos confirmados ou retirados.
 */
export async function freeUnits(
  item: Pick<IRentalItem, '_id' | 'quantity'>,
  pickup: Date,
  ret: Date,
  excludeRequestId?: string,
): Promise<number> {
  const filter: Record<string, unknown> = {
    item: item._id,
    status: { $in: RENTAL_BLOCKING_STATUSES },
    pickupDate: { $lt: ret },
    returnDate: { $gt: pickup },
  };
  if (excludeRequestId && Types.ObjectId.isValid(excludeRequestId)) {
    filter._id = { $ne: new Types.ObjectId(excludeRequestId) };
  }
  const busy = await RentalRequest.countDocuments(filter);
  return Math.max(0, (item.quantity ?? 0) - busy);
}

/** LOC-AAMMDD-NNNN (data de São Paulo) */
export function generateRentalCode(): string {
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  })
    .format(new Date())
    .replace(/-/g, '');
  const rnd = Math.floor(1000 + Math.random() * 9000);
  return `LOC-${ymd}-${rnd}`;
}

export function slugify(v: string): string {
  return v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
