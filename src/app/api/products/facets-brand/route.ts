// src/app/api/products/facets-brand/route.ts
import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/db/connect';
import Product from '@/lib/models/Product';
import Category from '@/lib/models/Category';

export const dynamic = 'force-dynamic';

/**
 * GET /api/products/facets-brand?brand=<id>&...
 *
 * Facets da página de marca (/marca/[slug]) — os MESMOS filtros das páginas
 * de categoria (Gênero, Tipo, Espessura, Linha, Sistema de entrada,
 * Quilhas, Tamanho, Preço), mas sempre limitados aos produtos da marca.
 *
 * Query params:
 *   - brand (obrigatório): _id da marca
 *   - categorySlug: categoria-raiz selecionada
 *   - subcategory: _id da subcategoria selecionada
 *   - wetsuitType, thickness, gender, wetsuitLine, zipperType
 *   - setup, construction, template, size, minPrice, maxPrice
 *
 * Counts contextuais: cada facet ignora o seu próprio filtro, para o user
 * ver as outras opções mesmo depois de escolher uma.
 */

type Id = mongoose.Types.ObjectId;

interface CatDoc {
  _id: Id;
  name: string;
  slug: string;
  parent?: Id | null;
  level?: number;
  order?: number;
}

interface CatFacet {
  _id: string;
  name: string;
  slug: string;
  count: number;
}

const ATTRIBUTE_FIELDS = [
  'wetsuitType',
  'thickness',
  'gender',
  'wetsuitLine',
  'zipperType',
  'setup',
  'construction',
  'template',
  'size',
] as const;

type AttributeField = (typeof ATTRIBUTE_FIELDS)[number];

const toId = (v: string): Id | null =>
  v && mongoose.Types.ObjectId.isValid(v) ? new mongoose.Types.ObjectId(v) : null;

const byOrderThenName = (a: CatDoc, b: CatDoc) =>
  (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, 'pt-BR');

export async function GET(request: NextRequest) {
  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const brandId = toId(searchParams.get('brand') || '');
    const categorySlug = searchParams.get('categorySlug') || '';
    const subcategoryId = toId(searchParams.get('subcategory') || '');
    const minPrice = searchParams.get('minPrice');
    const maxPrice = searchParams.get('maxPrice');

    if (!brandId) {
      return NextResponse.json(
        { success: false, error: 'Marca inválida' },
        { status: 400 },
      );
    }

    // ═══ Árvore de categorias ═══
    const allCats = (await Category.find({ isActive: true })
      .select('name slug parent level order')
      .lean()) as unknown as CatDoc[];

    const catById = new Map(allCats.map(c => [String(c._id), c]));
    const rootOf = (id: unknown): CatDoc | null => {
      let cat = catById.get(String(id));
      for (let i = 0; cat && cat.parent && i < 5; i++) {
        const parent = catById.get(String(cat.parent));
        if (!parent) break;
        cat = parent;
      }
      return cat ?? null;
    };
    const childIdsOf = (root: CatDoc) =>
      allCats
        .filter(c => String(c.parent) === String(root._id))
        .map(c => c._id);

    // ═══ Filtros ═══
    const base: Record<string, unknown> = {
      isActive: true,
      isPublishedOnline: true,
      isMainVariant: true,
      brand: brandId,
    };

    const attributes: Partial<Record<AttributeField, string>> = {};
    for (const field of ATTRIBUTE_FIELDS) {
      const value = searchParams.get(field);
      if (value) attributes[field] = value;
    }

    const priceFilter: Record<string, number> = {};
    if (minPrice) priceFilter.$gte = parseFloat(minPrice);
    if (maxPrice) priceFilter.$lte = parseFloat(maxPrice);
    const hasPrice = Object.keys(priceFilter).length > 0;

    const selectedRoot = categorySlug
      ? (() => {
          const selected = allCats.find(c => c.slug === categorySlug);
          return selected ? rootOf(selected._id) : null;
        })()
      : null;

    /** Monta o $match, omitindo as chaves pedidas (para counts contextuais) */
    const buildMatch = (
      omit: {
        category?: boolean;
        subcategory?: boolean;
        price?: boolean;
        field?: AttributeField;
      } = {},
    ) => {
      const match: Record<string, unknown> = { ...base };
      if (!omit.category && selectedRoot) {
        match.category = { $in: [selectedRoot._id, ...childIdsOf(selectedRoot)] };
      }
      if (!omit.subcategory && subcategoryId) match.subcategory = subcategoryId;
      for (const field of ATTRIBUTE_FIELDS) {
        if (field !== omit.field && attributes[field]) {
          match[field] = attributes[field];
        }
      }
      if (!omit.price && hasPrice) match.price = priceFilter;
      return match;
    };

    // ═══ Categorias-raiz (ignora categoria/subcategoria) ═══
    async function aggregateCategories(): Promise<CatFacet[]> {
      const rows: { _id: Id; count: number }[] = await Product.aggregate([
        { $match: buildMatch({ category: true, subcategory: true }) },
        { $group: { _id: '$category', count: { $sum: 1 } } },
      ]);
      const counts = new Map<string, { cat: CatDoc; count: number }>();
      for (const row of rows) {
        const root = rootOf(row._id);
        if (!root) continue;
        const key = String(root._id);
        counts.set(key, {
          cat: root,
          count: (counts.get(key)?.count || 0) + row.count,
        });
      }
      return [...counts.values()]
        .sort((a, b) => byOrderThenName(a.cat, b.cat))
        .map(({ cat, count }) => ({
          _id: String(cat._id),
          name: cat.name,
          slug: cat.slug,
          count,
        }));
    }

    // ═══ Subcategorias da categoria ativa (ignora subcategoria) ═══
    async function aggregateSubcategories(root: CatDoc): Promise<CatFacet[]> {
      const match = buildMatch({ category: true, subcategory: true });
      match.category = { $in: [root._id, ...childIdsOf(root)] };
      const rows: { _id: Id; count: number }[] = await Product.aggregate([
        { $match: { ...match, subcategory: { $ne: null, $exists: true } } },
        { $group: { _id: '$subcategory', count: { $sum: 1 } } },
      ]);
      return rows
        .map(row => {
          const cat = catById.get(String(row._id));
          return cat ? { cat, count: row.count } : null;
        })
        .filter((x): x is { cat: CatDoc; count: number } => x !== null)
        .sort((a, b) => byOrderThenName(a.cat, b.cat))
        .map(({ cat, count }) => ({
          _id: String(cat._id),
          name: cat.name,
          slug: cat.slug,
          count,
        }));
    }

    // ═══ Atributos (ignora o próprio filtro) ═══
    async function aggregateField(field: AttributeField) {
      const rows: { _id: string; count: number }[] = await Product.aggregate([
        { $match: buildMatch({ field }) },
        { $match: { [field]: { $nin: ['', null], $exists: true } } },
        { $group: { _id: `$${field}`, count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]);
      return rows.map(r => ({ value: String(r._id), count: r.count }));
    }

    async function aggregatePriceRange() {
      const rows = await Product.aggregate([
        { $match: buildMatch({ price: true }) },
        {
          $group: {
            _id: null,
            min: { $min: '$price' },
            max: { $max: '$price' },
          },
        },
      ]);
      return rows.length > 0
        ? { min: rows[0].min || 0, max: rows[0].max || 0 }
        : { min: 0, max: 0 };
    }

    const categories = await aggregateCategories();

    // Categoria ativa = a selecionada ou, se a marca só tiver uma, essa
    const activeRoot =
      selectedRoot ??
      (categories.length === 1 ? (catById.get(categories[0]._id) ?? null) : null);

    const [
      subcategories,
      wetsuitTypes,
      thicknesses,
      genders,
      wetsuitLines,
      zipperTypes,
      setups,
      constructions,
      templates,
      sizes,
      priceRange,
      total,
    ] = await Promise.all([
      activeRoot ? aggregateSubcategories(activeRoot) : Promise.resolve([]),
      aggregateField('wetsuitType'),
      aggregateField('thickness'),
      aggregateField('gender'),
      aggregateField('wetsuitLine'),
      aggregateField('zipperType'),
      aggregateField('setup'),
      aggregateField('construction'),
      aggregateField('template'),
      aggregateField('size'),
      aggregatePriceRange(),
      Product.countDocuments(buildMatch()),
    ]);

    return NextResponse.json({
      success: true,
      facets: {
        categories,
        subcategories,
        wetsuitTypes,
        thicknesses,
        genders,
        wetsuitLines,
        zipperTypes,
        setups,
        constructions,
        templates,
        sizes,
        priceRange,
      },
      activeCategory: activeRoot
        ? {
            _id: String(activeRoot._id),
            name: activeRoot.name,
            slug: activeRoot.slug,
          }
        : null,
      total,
    });
  } catch (error) {
    console.error('GET facets-brand error:', error);
    const message =
      error instanceof Error ? error.message : 'Erro ao buscar filtros';
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}
