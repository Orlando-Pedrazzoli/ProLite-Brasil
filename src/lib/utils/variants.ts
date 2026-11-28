// src/lib/utils/variants.ts
// Agrupamento de variantes da mesma família por COR.
// Variantes só de tamanho (variantType 'size') partilham todas a mesma cor;
// nas restantes, a cor é identificada por colorCode + colorCode2 + nome.

export interface ColorIdentity {
  variantType?: string;
  color?: string;
  colorCode?: string;
  colorCode2?: string;
}

export function colorKey(v: ColorIdentity): string {
  if (v.variantType === 'size') return '__default';
  const key = [v.colorCode, v.colorCode2, v.color]
    .filter(Boolean)
    .join('|')
    .toLowerCase();
  return key || '__default';
}
