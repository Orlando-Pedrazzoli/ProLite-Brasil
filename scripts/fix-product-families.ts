// scripts/fix-product-families.ts
// ============================================================
// CORREÇÃO DAS FAMÍLIAS DE PRODUTOS (variantes de cor/tamanho)
//
// Problema: a família automática era gerada com nome.replace(cor), que
// deixava restos ("Deck Mad Wax ( )", "...short-board-511"), e algumas
// foram escritas à mão com sufixos ("deck-mad-wax-v"). Variantes do mesmo
// produto ficaram em famílias diferentes → card e página do produto só
// mostravam 1 cor.
//
// Este script recalcula a família de cada produto que tem cor, tamanho ou
// família, com a MESMA regra que o admin passou a usar
// (src/lib/utils/productFamily.ts), e mostra o plano antes de gravar.
//
// NÃO DESTRUTIVO: só altera o campo productFamily (nada é apagado).
//
// Uso (na raiz do projeto, PowerShell):
//   npx tsx scripts/fix-product-families.ts            só mostra o plano (dry-run)
//   npx tsx scripts/fix-product-families.ts --apply    grava as alterações
// ============================================================

import { config } from 'dotenv';
config({ path: '.env.local' });

import mongoose from 'mongoose';
import Product from '../src/lib/models/Product';
import { deriveFamilySlug } from '../src/lib/utils/productFamily';

const APPLY = process.argv.includes('--apply');

interface Row {
  _id: mongoose.Types.ObjectId;
  name: string;
  productFamily?: string;
  color?: string;
  size?: string;
  isMainVariant?: boolean;
  isActive?: boolean;
  isPublishedOnline?: boolean;
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI não definido em .env.local');
  await mongoose.connect(uri);

  const products = (await Product.find({
    $or: [
      { productFamily: { $nin: ['', null] } },
      { color: { $nin: ['', null] } },
      { size: { $nin: ['', null] } },
    ],
  })
    .select('name productFamily color size isMainVariant isActive isPublishedOnline')
    .lean()) as unknown as Row[];

  const changes: { row: Row; from: string; to: string }[] = [];
  const finalFamily = new Map<string, Row[]>();

  // 1.ª passagem: família derivada de cada produto
  const derivedOf = new Map<string, string>();
  const derivedCount = new Map<string, number>();
  for (const p of products) {
    const d = deriveFamilySlug(p.name, p.color, p.size) || p.productFamily || '';
    derivedOf.set(String(p._id), d);
    if (d) derivedCount.set(d, (derivedCount.get(d) ?? 0) + 1);
  }

  // 2.ª passagem: só muda quando isso JUNTA o produto a outros (corrigir é
  // agrupar variantes) — um produto sozinho mantém a família que já tem.
  for (const p of products) {
    const current = p.productFamily || '';
    const derived = derivedOf.get(String(p._id)) || '';
    const merges = (derivedCount.get(derived) ?? 0) > 1;
    const target = derived && derived !== current && (merges || !current) ? derived : current;
    if (target !== current) changes.push({ row: p, from: current, to: target });
    if (target) finalFamily.set(target, [...(finalFamily.get(target) ?? []), p]);
  }

  console.log(`\n${products.length} produtos analisados · ${changes.length} com família a corrigir\n`);
  for (const c of changes.sort((a, b) => a.to.localeCompare(b.to))) {
    const tag = c.row.isPublishedOnline ? 'pub ' : 'rasc';
    console.log(
      `  [${tag}] ${c.row.name.slice(0, 50).padEnd(50)}  ${(c.from || '∅').padEnd(42)} → ${c.to}`,
    );
  }

  // Famílias resultantes com mais de uma cor (o que passará a aparecer
  // como miniaturas) e avisos de várias variantes "principais" publicadas
  console.log('\nFamílias com várias variantes após a correção:');
  for (const [fam, rows] of [...finalFamily.entries()].sort()) {
    if (rows.length < 2) continue;
    const colors = [...new Set(rows.map(r => r.color).filter(Boolean))];
    const mainsPub = rows.filter(r => r.isMainVariant && r.isPublishedOnline).length;
    console.log(
      `  ${fam.padEnd(42)} ${String(rows.length).padStart(2)} variantes · cores: ${colors.join(', ') || '—'}` +
        (mainsPub > 1 ? `  ⚠ ${mainsPub} "principais" publicadas (= ${mainsPub} cards na listagem)` : ''),
    );
  }

  if (!APPLY) {
    console.log('\nDry-run: nada foi gravado. Corra com --apply para aplicar.\n');
  } else {
    for (const c of changes) {
      await Product.updateOne({ _id: c.row._id }, { $set: { productFamily: c.to } });
    }
    console.log(`\n✓ ${changes.length} produtos atualizados.\n`);
  }

  await mongoose.disconnect();
}

main().catch(async err => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
