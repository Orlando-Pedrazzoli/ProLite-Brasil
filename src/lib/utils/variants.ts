// src/lib/utils/variants.ts
// Agrupamento de variantes da mesma família por COR.
//
// v2: a identidade da cor passa a ser o NOME da cor normalizado (sem
// acentos, maiúsculas ou espaços extra). Antes a chave juntava
// colorCode + colorCode2 + nome, e também descartava a cor sempre que
// variantType === 'size' — duas falhas reais:
//   • o mesmo "Preto/Cinza" com hex ligeiramente diferente em tamanhos
//     distintos gerava miniaturas repetidas;
//   • produtos antigos (importados como 'size') que depois ganharam cor
//     colapsavam todos numa só miniatura.
// Só sem nome de cor caímos para os códigos hex; sem nada → '__default'.

export interface ColorIdentity {
  variantType?: string;
  color?: string;
  colorCode?: string;
  colorCode2?: string;
}

function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .trim();
}

export function colorKey(v: ColorIdentity): string {
  if (v.color?.trim()) return `c:${normalize(v.color)}`;
  const codes = [v.colorCode, v.colorCode2].filter(Boolean).join('|');
  if (codes && v.variantType !== 'size') return `h:${codes.toLowerCase()}`;
  return '__default';
}

/** Primeira imagem da variante (a miniatura de cor usa sempre esta). */
export function firstImage(v: {
  images?: string[];
  thumbnail?: string;
}): string | undefined {
  return v.images?.find(Boolean) || v.thumbnail || undefined;
}
