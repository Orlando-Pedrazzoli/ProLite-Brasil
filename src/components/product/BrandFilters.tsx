// src/components/product/BrandFilters.tsx
'use client';

// Filtros da página de marca (/marca/[slug]).
// Mesmo visual e mesmas secções das páginas de categoria (WetsuitsFilters /
// QuilhasFilters), mas os dados vêm de /api/products/facets-brand — sempre
// limitados aos produtos da marca. Secções com 0–1 opção ficam escondidas.

import { useState, useEffect } from 'react';
import { ChevronDown, ChevronUp, X, ChevronLeft } from 'lucide-react';
import { compareSizes } from '@/lib/utils/sizeOrder';

interface CatFacet {
  _id: string;
  name: string;
  slug: string;
  count: number;
}

interface ValueFacet {
  value: string;
  count: number;
}

interface Facets {
  categories: CatFacet[];
  subcategories: CatFacet[];
  wetsuitTypes: ValueFacet[];
  thicknesses: ValueFacet[];
  genders: ValueFacet[];
  wetsuitLines: ValueFacet[];
  zipperTypes: ValueFacet[];
  setups: ValueFacet[];
  constructions: ValueFacet[];
  templates: ValueFacet[];
  sizes: ValueFacet[];
  priceRange: { min: number; max: number };
}

/** Chaves de filtro suportadas (= nomes dos query params na URL) */
export const BRAND_FILTER_KEYS = [
  'category',
  'subcategory',
  'gender',
  'wetsuitType',
  'thickness',
  'wetsuitLine',
  'zipperType',
  'setup',
  'construction',
  'template',
  'size',
  'minPrice',
  'maxPrice',
] as const;

export type BrandFilterKey = (typeof BRAND_FILTER_KEYS)[number];
export type BrandFilterValues = Partial<Record<BrandFilterKey, string>>;

interface BrandFiltersProps {
  brandId: string;
  selected: BrandFilterValues;
  onFilterChange: (filters: BrandFilterValues) => void;
  onClearFilters: () => void;
}

// ═══ Labels amigáveis (iguais aos das páginas de categoria) ═══
const WETSUIT_TYPE_LABELS: Record<string, string> = {
  'long-john': 'Long John (manga e perna longa)',
  'short-john': 'Short John (manga ou perna curta)',
  jaqueta: 'Jaqueta',
  lycra: 'Lycra / Camisa térmica',
  calca: 'Calça',
  bermuda: 'Bermuda térmica',
  maio: 'Maiô',
  botinha: 'Botinha',
  luva: 'Luva',
  gorro: 'Gorro',
  capacete: 'Capacete',
  meia: 'Meia',
};

const GENDER_LABELS: Record<string, string> = {
  masculino: 'Masculino',
  feminino: 'Feminino',
  kids: 'Infantil / Juvenil',
  unissex: 'Unissex',
};

const ZIPPER_LABELS: Record<string, string> = {
  'zip-free': 'Zip Free (sem zíper)',
  'chest-zip': 'Chest Zip (peito)',
  'back-zip': 'Back Zip (costas)',
  'front-zip': 'Front Zip (frontal)',
};

const SETUP_LABELS: Record<string, string> = {
  thruster: 'Thruster (3 quilhas)',
  twin: 'Twin (2 quilhas)',
  'twin-1': 'Twin + 1',
  quad: 'Quad (4 quilhas)',
  'quad-rear': 'Quad Rear (par traseiras)',
  '5-fin': 'Set 5-Fin (tri/quad)',
  single: 'Single (1 quilha)',
};

const LIST_INITIAL_LIMIT = 6;

const ALL_PRICE_RANGES = [
  { label: 'Até R$ 200', min: '', max: '200' },
  { label: 'R$ 200 — R$ 500', min: '200', max: '500' },
  { label: 'R$ 500 — R$ 1.000', min: '500', max: '1000' },
  { label: 'R$ 1.000 — R$ 2.000', min: '1000', max: '2000' },
  { label: 'R$ 2.000 — R$ 3.000', min: '2000', max: '3000' },
  { label: 'Acima de R$ 3.000', min: '3000', max: '' },
];

const formatBRL = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function BrandFilters({
  brandId,
  selected,
  onFilterChange,
  onClearFilters,
}: BrandFiltersProps) {
  const [facets, setFacets] = useState<Facets | null>(null);
  const [activeCategory, setActiveCategory] = useState<{
    _id: string;
    name: string;
    slug: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [localMin, setLocalMin] = useState(selected.minPrice || '');
  const [localMax, setLocalMax] = useState(selected.maxPrice || '');

  const query = new URLSearchParams();
  query.set('brand', brandId);
  for (const key of BRAND_FILTER_KEYS) {
    const value = selected[key];
    if (!value) continue;
    // ?category= na URL é o slug da categoria-raiz
    query.set(key === 'category' ? 'categorySlug' : key, value);
  }
  const queryString = query.toString();

  useEffect(() => {
    setLocalMin(selected.minPrice || '');
    setLocalMax(selected.maxPrice || '');
  }, [selected.minPrice, selected.maxPrice]);

  useEffect(() => {
    if (!brandId) return;
    let cancelled = false;

    const fetchFacets = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/products/facets-brand?${queryString}`);
        const data = await res.json();
        if (cancelled) return;
        if (data.success) {
          setFacets(data.facets);
          setActiveCategory(data.activeCategory);
        }
      } catch {
        console.error('Erro ao carregar filtros da marca');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchFacets();
    return () => {
      cancelled = true;
    };
  }, [brandId, queryString]);

  const hasActiveFilters = BRAND_FILTER_KEYS.some(k => Boolean(selected[k]));

  // ── Skeleton ──
  if (loading && !facets) {
    return (
      <aside className='w-full'>
        <div className='space-y-4'>
          {[...Array(6)].map((_, i) => (
            <div key={i} className='animate-pulse'>
              <div className='h-4 bg-gray-200 rounded w-24 mb-3' />
              <div className='space-y-2'>
                <div className='h-3 bg-gray-100 rounded w-full' />
                <div className='h-3 bg-gray-100 rounded w-3/4' />
                <div className='h-3 bg-gray-100 rounded w-5/6' />
              </div>
            </div>
          ))}
        </div>
      </aside>
    );
  }

  if (!facets) return null;

  /** Toggle de um valor (clicar de novo desmarca) */
  const toggle = (key: BrandFilterKey, value: string) =>
    onFilterChange({ [key]: selected[key] === value ? undefined : value });

  /** Uma secção aparece se houver escolha real ou se já houver seleção */
  const worth = (items: unknown[], key: BrandFilterKey) =>
    items.length > 1 || Boolean(selected[key]);

  // ── Categoria: raízes → (categoria ativa) subcategorias ──
  const multipleRoots = facets.categories.length > 1;
  const showingSubs = Boolean(activeCategory) && facets.subcategories.length > 0;
  const showCategorySection =
    multipleRoots || showingSubs || Boolean(selected.category);

  const sizes = [...facets.sizes].sort((a, b) => compareSizes(a.value, b.value));

  const { min: pMin, max: pMax } = facets.priceRange;
  // Só as faixas que intersetam a faixa real de preços da marca
  const priceRanges = ALL_PRICE_RANGES.filter(r => {
    const lo = r.min ? Number(r.min) : 0;
    const hi = r.max ? Number(r.max) : Infinity;
    return hi >= pMin && lo <= pMax;
  });
  const isPriceRangeActive = (r: { min: string; max: string }) =>
    (selected.minPrice || '') === r.min && (selected.maxPrice || '') === r.max;
  const showPriceSection =
    pMax > pMin || Boolean(selected.minPrice || selected.maxPrice);

  return (
    <aside className='w-full text-sm'>
      {hasActiveFilters && (
        <button
          onClick={onClearFilters}
          className='flex items-center gap-1 text-sm text-brand hover:text-brand-dark mb-4 font-medium'
        >
          <X size={14} />
          Limpar filtros
        </button>
      )}

      {/* ━━━ CATEGORIA ━━━ */}
      {showCategorySection && (
        <FilterSection
          title={showingSubs && activeCategory ? activeCategory.name : 'Categoria'}
        >
          {showingSubs && activeCategory ? (
            <>
              {multipleRoots && (
                <button
                  onClick={() =>
                    onFilterChange({
                      category: undefined,
                      subcategory: undefined,
                    })
                  }
                  className='flex items-center gap-0.5 text-xs text-gray-500 hover:text-brand mb-1.5'
                >
                  <ChevronLeft size={14} />
                  Todas as categorias
                </button>
              )}
              {facets.subcategories.map(sub => (
                <CheckboxOption
                  key={sub._id}
                  label={sub.name}
                  count={sub.count}
                  checked={selected.subcategory === sub._id}
                  onChange={() =>
                    onFilterChange({
                      // mantém a categoria-raiz explícita na URL
                      category: activeCategory.slug,
                      subcategory:
                        selected.subcategory === sub._id ? undefined : sub._id,
                    })
                  }
                />
              ))}
            </>
          ) : (
            facets.categories.map(cat => (
              <CheckboxOption
                key={cat._id}
                label={cat.name}
                count={cat.count}
                checked={selected.category === cat.slug}
                onChange={() =>
                  onFilterChange({
                    category:
                      selected.category === cat.slug ? undefined : cat.slug,
                    subcategory: undefined,
                  })
                }
              />
            ))
          )}
        </FilterSection>
      )}

      {/* ━━━ GÊNERO ━━━ */}
      {worth(facets.genders, 'gender') && (
        <FilterSection title='Gênero'>
          {facets.genders.map(g => (
            <CheckboxOption
              key={g.value}
              label={GENDER_LABELS[g.value] || g.value}
              count={g.count}
              checked={selected.gender === g.value}
              onChange={() => toggle('gender', g.value)}
            />
          ))}
        </FilterSection>
      )}

      {/* ━━━ TIPO ━━━ */}
      {worth(facets.wetsuitTypes, 'wetsuitType') && (
        <CheckboxList
          title='Tipo'
          items={facets.wetsuitTypes}
          labels={WETSUIT_TYPE_LABELS}
          selectedValue={selected.wetsuitType}
          onToggle={v => toggle('wetsuitType', v)}
        />
      )}

      {/* ━━━ ESPESSURA ━━━ */}
      {worth(facets.thicknesses, 'thickness') && (
        <FilterSection title='Espessura'>
          <ChipList
            items={facets.thicknesses}
            selectedValue={selected.thickness}
            onToggle={v => toggle('thickness', v)}
          />
        </FilterSection>
      )}

      {/* ━━━ LINHA / MODELO ━━━ */}
      {worth(facets.wetsuitLines, 'wetsuitLine') && (
        <CheckboxList
          title='Linha / Modelo'
          items={facets.wetsuitLines}
          selectedValue={selected.wetsuitLine}
          onToggle={v => toggle('wetsuitLine', v)}
        />
      )}

      {/* ━━━ SISTEMA DE ENTRADA ━━━ */}
      {worth(facets.zipperTypes, 'zipperType') && (
        <FilterSection title='Sistema de Entrada'>
          {facets.zipperTypes.map(z => (
            <CheckboxOption
              key={z.value}
              label={ZIPPER_LABELS[z.value] || z.value}
              count={z.count}
              checked={selected.zipperType === z.value}
              onChange={() => toggle('zipperType', z.value)}
            />
          ))}
        </FilterSection>
      )}

      {/* ━━━ QUILHAS: CONFIGURAÇÃO / CONSTRUÇÃO / TEMPLATE ━━━ */}
      {worth(facets.setups, 'setup') && (
        <CheckboxList
          title='Configuração'
          items={facets.setups}
          labels={SETUP_LABELS}
          selectedValue={selected.setup}
          onToggle={v => toggle('setup', v)}
        />
      )}
      {worth(facets.constructions, 'construction') && (
        <CheckboxList
          title='Construção'
          items={facets.constructions}
          selectedValue={selected.construction}
          onToggle={v => toggle('construction', v)}
        />
      )}
      {worth(facets.templates, 'template') && (
        <CheckboxList
          title='Template'
          items={facets.templates}
          selectedValue={selected.template}
          onToggle={v => toggle('template', v)}
        />
      )}

      {/* ━━━ TAMANHO ━━━ */}
      {worth(sizes, 'size') && (
        <FilterSection title='Tamanho'>
          <ChipList
            items={sizes}
            selectedValue={selected.size}
            onToggle={v => toggle('size', v)}
          />
        </FilterSection>
      )}

      {/* ━━━ PREÇO ━━━ */}
      {showPriceSection && (
        <FilterSection title='Preço' isLast>
          <p className='text-xs text-gray-400 mb-2'>
            {formatBRL(pMin)} — {formatBRL(pMax)}
          </p>

          {priceRanges.length > 1 && (
            <div className='space-y-1 mb-3'>
              {priceRanges.map(range => (
                <button
                  key={range.label}
                  onClick={() =>
                    onFilterChange(
                      isPriceRangeActive(range)
                        ? { minPrice: undefined, maxPrice: undefined }
                        : {
                            minPrice: range.min || undefined,
                            maxPrice: range.max || undefined,
                          },
                    )
                  }
                  className={`w-full text-left text-xs px-2 py-1.5 rounded transition-colors ${
                    isPriceRangeActive(range)
                      ? 'bg-brand-50 text-brand font-semibold'
                      : 'text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {range.label}
                </button>
              ))}
            </div>
          )}

          <div className='border-t border-gray-100 pt-2'>
            <p className='text-xs text-gray-400 mb-1.5'>Ou personalizar:</p>
            <div className='flex items-center gap-1.5 mb-2'>
              <input
                type='number'
                inputMode='decimal'
                placeholder='Min'
                value={localMin}
                onChange={e => setLocalMin(e.target.value)}
                className='w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-2 focus:ring-brand'
              />
              <span className='text-gray-400 text-xs'>—</span>
              <input
                type='number'
                inputMode='decimal'
                placeholder='Max'
                value={localMax}
                onChange={e => setLocalMax(e.target.value)}
                className='w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-2 focus:ring-brand'
              />
            </div>
            <button
              onClick={() =>
                onFilterChange({
                  minPrice: localMin || undefined,
                  maxPrice: localMax || undefined,
                })
              }
              className='w-full py-1.5 bg-chumbo text-white text-xs font-medium rounded hover:bg-chumbo-light transition-colors'
            >
              Filtrar
            </button>
          </div>
        </FilterSection>
      )}
    </aside>
  );
}

// ═══════════════════════════════════════════════════════════════
// SUB-COMPONENTES (mesmo estilo de WetsuitsFilters / QuilhasFilters)
// ═══════════════════════════════════════════════════════════════

function FilterSection({
  title,
  children,
  isLast = false,
}: {
  title: string;
  children: React.ReactNode;
  isLast?: boolean;
}) {
  const [open, setOpen] = useState(true);
  return (
    <div className={isLast ? 'pb-4' : 'border-b border-gray-200 pb-4 mb-4'}>
      <button
        onClick={() => setOpen(!open)}
        className='flex items-center justify-between w-full text-xs font-bold text-gray-900 uppercase mb-3 tracking-wide'
      >
        {title}
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>
      {open && <div className='space-y-0.5'>{children}</div>}
    </div>
  );
}

function CheckboxList({
  title,
  items,
  labels,
  selectedValue,
  onToggle,
}: {
  title: string;
  items: ValueFacet[];
  labels?: Record<string, string>;
  selectedValue?: string;
  onToggle: (value: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? items : items.slice(0, LIST_INITIAL_LIMIT);
  return (
    <FilterSection title={title}>
      {visible.map(item => (
        <CheckboxOption
          key={item.value}
          label={labels?.[item.value] || item.value}
          count={item.count}
          checked={selectedValue === item.value}
          onChange={() => onToggle(item.value)}
        />
      ))}
      {items.length > LIST_INITIAL_LIMIT && (
        <button
          onClick={() => setShowAll(!showAll)}
          className='text-xs text-brand hover:text-brand-dark mt-1 font-medium'
        >
          {showAll
            ? '— Mostrar menos'
            : `+ Mostrar mais (${items.length - LIST_INITIAL_LIMIT})`}
        </button>
      )}
    </FilterSection>
  );
}

function ChipList({
  items,
  selectedValue,
  onToggle,
}: {
  items: ValueFacet[];
  selectedValue?: string;
  onToggle: (value: string) => void;
}) {
  return (
    <div className='flex flex-wrap gap-1.5'>
      {items.map(item => (
        <button
          key={item.value}
          onClick={() => onToggle(item.value)}
          className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
            selectedValue === item.value
              ? 'bg-brand-50 text-brand border-brand'
              : 'bg-white text-gray-700 border-gray-300 hover:border-gray-400'
          }`}
        >
          {item.value}{' '}
          <span className='text-gray-400 ml-0.5'>{item.count}</span>
        </button>
      ))}
    </div>
  );
}

function CheckboxOption({
  label,
  count,
  checked,
  onChange,
}: {
  label: string;
  count: number;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label
      className={`flex items-center gap-2 py-1 px-1 rounded cursor-pointer transition-colors ${
        checked ? 'bg-brand-50' : 'hover:bg-gray-50'
      }`}
    >
      <input
        type='checkbox'
        checked={checked}
        onChange={onChange}
        className='w-3.5 h-3.5 text-brand border-gray-300 rounded focus:ring-brand cursor-pointer'
      />
      <span
        className={`flex-1 text-sm ${checked ? 'text-brand font-semibold' : 'text-gray-700'}`}
      >
        {label}
      </span>
      <span className='text-xs text-gray-400'>{count}</span>
    </label>
  );
}
