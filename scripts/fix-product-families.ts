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

  // Regras (v2 — conservadoras, para catálogos com famílias antigas):
  //  1. NUNCA parte uma família existente: se os membros de uma família
  //     derivam para destinos diferentes (ex.: cor escrita em inglês no
  //     nome e em português no campo cor), a família fica como está e é
  //     listada como "a rever".
  //  2. Só mexe quando JUNTA famílias diferentes (ou um produto sem
  //     família) no mesmo destino derivado. Famílias já coerentes não são
  //     renomeadas, mesmo que o slug antigo seja feio.
  const derivedOf = (p: Row) =>
    deriveFamilySlug(p.name, p.color, p.size) || p.productFamily || '';

  // 1) destino de cada família atual (ou null se se partiria)
  const byCurrent = new Map<string, Row[]>();
  const loose: Row[] = []; // produtos sem família
  for (const p of products) {
    if (p.productFamily) {
      byCurrent.set(p.productFamily, [...(byCurrent.get(p.productFamily) ?? []), p]);
    } else loose.push(p);
  }
  const targetOfFamily = new Map<string, string | null>();
  const toReview: { family: string; targets: string[] }[] = [];
  for (const [fam, rows] of byCurrent) {
    const targets = [...new Set(rows.map(derivedOf).filter(Boolean))];
    if (targets.length === 1) targetOfFamily.set(fam, targets[0]);
    else {
      targetOfFamily.set(fam, null);
      if (targets.length > 1) toReview.push({ family: fam, targets });
    }
  }

  // 2) destinos que juntam mais de uma origem (famílias ou soltos)
  const sources = new Map<string, Set<string>>();
  for (const [fam, t] of targetOfFamily) {
    if (t) sources.set(t, (sources.get(t) ?? new Set()).add(`f:${fam}`));
  }
  for (const p of loose) {
    const t = derivedOf(p);
    if (t) sources.set(t, (sources.get(t) ?? new Set()).add(`p:${p._id}`));
  }
  const merges = (t: string | null | undefined) =>
    !!t && (sources.get(t)?.size ?? 0) > 1;

  for (const p of products) {
    const current = p.productFamily || '';
    const t = current ? targetOfFamily.get(current) : derivedOf(p);
    const target = merges(t) ? (t as string) : current;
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

  if (toReview.length) {
    console.log('\nFamílias mantidas como estão (os nomes dos membros não batem — rever no admin se quiser):');
    for (const r of toReview.sort((a, b) => a.family.localeCompare(b.family))) {
      console.log(`  ${r.family}  ←  ${r.targets.join('  |  ')}`);
    }
  }

  // Famílias resultantes com mais de uma cor (o que passará a aparecer
  // como miniaturas) e avisos de várias variantes "principais" publicadas
  // Só as famílias afetadas pela correção (as outras ficam iguais)
  const touched = new Set(changes.map(c => c.to));
  console.log('\nFamílias que mudam com a correção:');
  for (const [fam, rows] of [...finalFamily.entries()].sort()) {
    if (rows.length < 2 || !touched.has(fam)) continue;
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
