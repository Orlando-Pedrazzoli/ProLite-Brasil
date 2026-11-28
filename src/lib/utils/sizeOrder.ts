// src/lib/utils/sizeOrder.ts
// Ordem natural de tamanhos: vestuário (PP → GG...) primeiro, depois
// numéricos (6, 8, 12...) e por fim o resto (ex.: "6'0", "MS", "MT").

const SIZE_ORDER = [
  'PPP', 'PP', 'XS', 'P', 'S', 'MP', 'M', 'MG', 'G', 'L', 'GG', 'XL',
  'XG', 'XGG', 'XXG', 'XXL', 'EG', 'EGG', 'G1', 'G2', 'G3', 'U', 'ÚNICO',
];

export function sizeRank(size: string): number {
  const idx = SIZE_ORDER.indexOf(size.trim().toUpperCase());
  if (idx >= 0) return idx;
  const n = parseFloat(size.replace(',', '.'));
  return Number.isFinite(n) ? 100 + n : 1000;
}

export function compareSizes(a: string, b: string): number {
  return sizeRank(a) - sizeRank(b) || a.localeCompare(b, 'pt-BR');
}
