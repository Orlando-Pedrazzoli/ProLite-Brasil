// 📄 src/lib/rental/pricing.ts
// Regras de preço e datas da locação — partilhadas entre a página pública,
// a API e o admin (o servidor recalcula sempre: nunca confia no total
// enviado pelo cliente).
//
// Preço (email do Maurício): diária fixa por capa × nº de dias.
//   Ex.: R$ 18/dia → 10 dias R$ 180 · 15 dias R$ 270 · 20 dias R$ 360.
// Períodos sugeridos 10/15/20 dias, ou mais dias à escolha.

export const RENTAL_PERIODS = [10, 15, 20] as const;
export const RENTAL_MAX_DAYS = 90;
/** Antecedência mínima para retirar (a equipe precisa de combinar) */
export const RENTAL_MIN_LEAD_DAYS = 2;
/** Até quando se pode marcar a retirada */
export const RENTAL_MAX_ADVANCE_DAYS = 365;

export function rentalTotal(dailyRate: number, days: number): number {
  return Math.round(dailyRate * days * 100) / 100;
}

export function rentalInstallment(
  total: number,
  maxInstallments: number,
): { count: number; value: number } {
  const count = Math.max(1, Math.floor(maxInstallments || 1));
  return { count, value: Math.round((total / count) * 100) / 100 };
}

export const brl = (v: number) =>
  (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// ── Datas: trabalhamos com 'YYYY-MM-DD' e Date à meia-noite UTC ──

/** 'YYYY-MM-DD' → Date (meia-noite UTC) ou null se inválida */
export function parseISODate(v: unknown): Date | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v
    ? null
    : d;
}

export function toISODate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 86_400_000);
}

/** Hoje em São Paulo, como Date à meia-noite UTC */
export function todaySaoPaulo(): Date {
  const iso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
  }).format(new Date());
  return new Date(`${iso}T00:00:00.000Z`);
}

export function earliestPickup(): Date {
  return addDays(todaySaoPaulo(), RENTAL_MIN_LEAD_DAYS);
}

/** "sáb., 12 de dez." */
export function formatRentalDate(
  d: Date | string,
  opts: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  },
): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  return date.toLocaleDateString('pt-BR', { timeZone: 'UTC', ...opts });
}

export function formatRentalDateLong(d: Date | string): string {
  return formatRentalDate(d, {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export const RENTAL_STATUS_LABEL = {
  pending: 'Aguardando contato',
  confirmed: 'Confirmada',
  picked_up: 'Retirada',
  returned: 'Devolvida',
  cancelled: 'Cancelada',
} as const;
