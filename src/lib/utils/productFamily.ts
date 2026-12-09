// src/lib/utils/productFamily.ts
// Derivação do slug da FAMÍLIA de um produto a partir do nome.
//
// Porquê: a família era gerada com `nome.replace(cor)`, que deixava restos
// — ex.: "Deck Mad Wax ( Preto/Verde)" virava "Deck Mad Wax ( )", e tamanhos
// como 5'11" sobreviviam parcialmente ("…-short-board-511"). Resultado:
// variantes do MESMO produto ficavam em famílias diferentes e o card/PDP
// só mostravam 1 cor. Esta função remove cor, tamanho, parênteses vazios e
// separadores soltos antes de gerar o slug, de forma determinística —
// usada no admin (ProductForm) e no script scripts/fix-product-families.ts.

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Remove acentos mantendo o comprimento (para comparar sem acento). */
function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * Nome-base da família: nome do produto sem a cor e sem o tamanho.
 * Ex.: ("Deck Mad Wax ( Preto/Verde)", "Preto/Verde")        → "Deck Mad Wax"
 *      ("Capa Refletiva Hardcore Short Board 6'3\"", "", "6'3\"") → "Capa Refletiva Hardcore Short Board"
 */
export function familyBaseName(
  name: string,
  color?: string,
  size?: string,
): string {
  let base = stripAccents(name);

  const colorTerms: string[] = [];
  if (color?.trim()) {
    const c = stripAccents(color.trim());
    colorTerms.push(c);
    // partes de cores compostas ("Preto/Verde", "Preto e Verde", "Preto - Verde")
    for (const part of c.split(/\s*(?:\/|\be\b|-|\+|&)\s*/i)) {
      if (part.trim().length > 1) colorTerms.push(part.trim());
    }
  }
  for (const term of colorTerms.sort((a, b) => b.length - a.length)) {
    // cor + variações de género (Branco/Branca, Preto/Preta)
    const stem = term.replace(/[oa]$/i, '');
    const pattern =
      stem.length >= 3 && stem !== term
        ? `${escapeRegex(stem)}[oa]s?`
        : escapeRegex(term);
    base = base.replace(new RegExp(`(^|[^a-z0-9])${pattern}(?=$|[^a-z0-9])`, 'gi'), '$1 ');
  }

  if (size?.trim()) {
    const s = stripAccents(size.trim());
    const variants = new Set([s, s.replace(/["”″]+$/, ''), s.replace(/['’′"”″]/g, '')]);
    for (const v of [...variants].filter(Boolean).sort((a, b) => b.length - a.length)) {
      // Número "nu" (sem aspas/unidade, ex. 5 ou 12) só sai no FIM do nome —
      // no meio faz parte do modelo ("Leash PL 5 / 4 mm", "Leash PL 12 / …").
      const bareNumber = /^\d+([.,]\d+)?$/.test(v);
      const pattern = bareNumber
        ? `(^|[\\s(\\-–—/])${escapeRegex(v)}["”″'’′]*\\s*$`
        : // depois do tamanho só espaço, fim, ")" ou "," — um hífen colado
          // faz parte do modelo ("G-Bomb" com tamanho G, "E-Bomb"…)
          `(^|[\\s(\\-–—/])${escapeRegex(v)}["”″'’′]*(?=$|[\\s),])`;
      base = base.replace(new RegExp(pattern, 'gi'), '$1 ');
    }
  }

  return base
    .replace(/\(\s*[/\-–—,&+]*\s*\)/g, ' ') // parênteses que ficaram vazios
    .replace(/\s*[-–—/,]+\s*$/g, '') // separadores soltos no fim
    .replace(/^\s*[-–—/,]+\s*/g, '') // …e no início
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Slug da família derivado do nome (sem cor e sem tamanho). */
export function deriveFamilySlug(
  name: string,
  color?: string,
  size?: string,
): string {
  return slugify(familyBaseName(name, color, size));
}
