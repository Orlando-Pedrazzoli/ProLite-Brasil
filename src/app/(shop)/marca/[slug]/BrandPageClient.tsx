// src/app/(shop)/marca/[slug]/BrandPageClient.tsx
'use client';

import { useState, useEffect, useCallback, useMemo, use } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { SlidersHorizontal, X } from 'lucide-react';
import Link from 'next/link';
import ProductGrid from '@/components/product/ProductGrid';
import ProductSort from '@/components/product/ProductSort';
import BrandFilters, {
  BRAND_FILTER_KEYS,
  type BrandFilterValues,
} from '@/components/product/BrandFilters';

interface Product {
  _id: string;
  name: string;
  slug: string;
  price: number;
  compareAtPrice?: number;
  images: string[];
  thumbnail?: string;
  isOnSale?: boolean;
  isNewArrival?: boolean;
  isFeatured?: boolean;
  salePercentage?: number;
  productFamily?: string;
  variantType?: 'color' | 'size' | 'both';
  color?: string;
  colorCode?: string;
  colorCode2?: string;
  size?: string;
  isMainVariant?: boolean;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

interface BrandInfo {
  _id: string;
  name: string;
  slug: string;
  logo?: string;
}

const PAGE_SIZE = 24;

export default function MarcaPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();

  const [products, setProducts] = useState<Product[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    pages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [brandInfo, setBrandInfo] = useState<BrandInfo | null>(null);
  const [brandNotFound, setBrandNotFound] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const page = searchParams.get('page') || '1';
  const sort = searchParams.get('sort') || '-createdAt';

  // Todos os filtros vêm da URL. ?category= é o SLUG da categoria-raiz;
  // ?subcategory= é o _id. A string serve de dependência estável.
  const filtersKey = BRAND_FILTER_KEYS.map(
    k => `${k}=${searchParams.get(k) || ''}`,
  ).join('&');
  const selected = useMemo<BrandFilterValues>(() => {
    const values: BrandFilterValues = {};
    for (const part of filtersKey.split('&')) {
      const [k, ...rest] = part.split('=');
      const v = rest.join('=');
      if (v) values[k as keyof BrandFilterValues] = v;
    }
    return values;
  }, [filtersKey]);

  useEffect(() => {
    const fetchBrand = async () => {
      try {
        const res = await fetch('/api/catalog');
        const data = await res.json();
        if (data.success) {
          const brand = data.brands.find((b: BrandInfo) => b.slug === slug);
          if (brand) {
            setBrandInfo(brand);
            setBrandNotFound(false);
          } else {
            setBrandNotFound(true);
            setLoading(false);
          }
        }
      } catch {
        console.error('Erro ao carregar marca');
        setLoading(false);
      }
    };
    fetchBrand();
  }, [slug]);

  const fetchProducts = useCallback(async () => {
    if (!brandInfo) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page,
        limit: String(PAGE_SIZE),
        sort,
        isActive: 'true',
        brand: brandInfo._id,
      });
      for (const key of BRAND_FILTER_KEYS) {
        const value = selected[key];
        if (!value) continue;
        // categorySlug inclui a raiz + todas as subcategorias dela
        params.set(key === 'category' ? 'categorySlug' : key, value);
      }

      const res = await fetch(`/api/products?${params}`);
      const data = await res.json();
      if (data.success) {
        setProducts(data.products);
        setPagination(data.pagination);
      }
    } catch {
      console.error('Erro ao carregar produtos');
    } finally {
      setLoading(false);
    }
  }, [page, sort, brandInfo, selected]);

  useEffect(() => {
    if (brandInfo) fetchProducts();
  }, [brandInfo, fetchProducts]);

  const basePath = `/marca/${slug}`;

  const updateParams = (updates: Record<string, string | undefined>) => {
    const p = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => {
      if (value) p.set(key, value);
      else p.delete(key);
    });
    p.delete('page');
    const qs = p.toString();
    router.push(qs ? `${basePath}?${qs}` : basePath);
  };

  const handleSortChange = (newSort: string) => {
    updateParams({ sort: newSort });
  };

  const handlePageChange = (newPage: number) => {
    const p = new URLSearchParams(searchParams.toString());
    p.set('page', newPage.toString());
    router.push(`${basePath}?${p.toString()}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleClearFilters = () => {
    // Mantém a ordenação escolhida
    router.push(sort !== '-createdAt' ? `${basePath}?sort=${sort}` : basePath);
  };

  const renderFilters = (insideMobileDrawer: boolean) =>
    brandInfo ? (
      <BrandFilters
        brandId={brandInfo._id}
        selected={selected}
        onFilterChange={f => {
          updateParams(f);
          if (insideMobileDrawer) setShowMobileFilters(false);
        }}
        onClearFilters={() => {
          handleClearFilters();
          if (insideMobileDrawer) setShowMobileFilters(false);
        }}
      />
    ) : null;

  if (brandNotFound) {
    return (
      <div className='max-w-7xl mx-auto px-4 py-16 text-center'>
        <h1 className='text-2xl font-bold text-gray-900 mb-2'>
          Marca não encontrada
        </h1>
        <Link href='/produtos' className='text-brand hover:underline'>
          Ver todos os produtos
        </Link>
      </div>
    );
  }

  return (
    <div className='max-w-7xl mx-auto px-4 py-6'>
      <nav className='text-sm text-gray-500 mb-6'>
        <Link href='/' className='hover:text-brand'>
          Início
        </Link>
        <span className='mx-2'>/</span>
        <span className='text-gray-700'>{brandInfo?.name || 'Marca'}</span>
      </nav>

      <h1 className='text-2xl font-bold text-gray-900 mb-6'>
        {brandInfo?.name || 'Marca'}
      </h1>

      <button
        onClick={() => setShowMobileFilters(true)}
        className='md:hidden flex items-center gap-2 mb-4 px-4 py-2 border border-gray-300 rounded-md text-sm text-gray-700'
      >
        <SlidersHorizontal size={16} />
        Filtros
      </button>

      <div className='flex gap-8'>
        <div className='hidden md:block w-56 flex-shrink-0'>
          {renderFilters(false)}
        </div>

        {showMobileFilters && (
          <div className='fixed inset-0 z-50 md:hidden'>
            <div
              className='absolute inset-0 bg-black/50'
              onClick={() => setShowMobileFilters(false)}
            />
            <div className='absolute right-0 top-0 bottom-0 w-72 bg-white p-6 overflow-y-auto'>
              <div className='flex items-center justify-between mb-4'>
                <h3 className='font-bold text-lg'>Filtros</h3>
                <button onClick={() => setShowMobileFilters(false)}>
                  <X size={20} />
                </button>
              </div>
              {renderFilters(true)}
            </div>
          </div>
        )}

        <div className='flex-1 min-w-0'>
          <ProductSort
            value={sort}
            onChange={handleSortChange}
            total={pagination.total}
          />
          <ProductGrid
            products={products}
            loading={loading}
            pagination={pagination}
            onPageChange={handlePageChange}
          />
        </div>
      </div>
    </div>
  );
}
