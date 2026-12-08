// 📄 src/lib/rental/sanitize.ts
// Validação dos campos editáveis de uma capa de locação (admin).

const str = (v: unknown, max: number) =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';
const num = (v: unknown, def: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

export interface RentalItemInput {
  name: string;
  shortDescription: string;
  description: string;
  images: string[];
  boardCapacity: number;
  maxBoardSize: string;
  hasWheels: boolean;
  features: string[];
  dailyRate: number;
  minDays: number;
  deposit: number;
  maxInstallments: number;
  quantity: number;
  isActive: boolean;
  sortOrder: number;
}

export function sanitizeRentalItem(
  body: Record<string, unknown>,
): { data: RentalItemInput } | { error: string } {
  const name = str(body.name, 120);
  if (name.length < 3) return { error: 'Informe o nome da capa.' };

  const dailyRate = Math.round(num(body.dailyRate, NaN, 0, 10000) * 100) / 100;
  if (!Number.isFinite(dailyRate) || dailyRate <= 0)
    return { error: 'Informe o valor da diária.' };

  const images = Array.isArray(body.images)
    ? body.images
        .filter(
          (u): u is string =>
            typeof u === 'string' && /^https:\/\//.test(u) && u.length < 500,
        )
        .slice(0, 10)
    : [];

  const features = Array.isArray(body.features)
    ? body.features
        .map(f => str(f, 120))
        .filter(Boolean)
        .slice(0, 12)
    : [];

  return {
    data: {
      name,
      shortDescription: str(body.shortDescription, 200),
      description: str(body.description, 5000),
      images,
      boardCapacity: Math.round(num(body.boardCapacity, 1, 1, 10)),
      maxBoardSize: str(body.maxBoardSize, 20),
      hasWheels: body.hasWheels === true,
      features,
      dailyRate,
      minDays: Math.round(num(body.minDays, 10, 1, 90)),
      deposit: Math.round(num(body.deposit, 0, 0, 100000) * 100) / 100,
      maxInstallments: Math.round(num(body.maxInstallments, 4, 1, 12)),
      quantity: Math.round(num(body.quantity, 1, 0, 999)),
      isActive: body.isActive !== false,
      sortOrder: Math.round(num(body.sortOrder, 0, -999, 999)),
    },
  };
}
