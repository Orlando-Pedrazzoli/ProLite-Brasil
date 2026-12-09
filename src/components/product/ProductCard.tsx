// 📄 src/components/product/ProductCard.tsx
// v4 (redesign "clean", inspirado nos cards Quiksilver/Boardriders —
//     mesmo card da Surfers Paradise, adaptado à identidade Pro-Lite):
//   - Sem botão COMPRAR: o card inteiro leva à PDP.
//   - Cores = miniaturas da 1ª imagem de cada cor (deduplicadas — antes
//     cada TAMANHO da mesma cor gerava uma bolinha repetida).
//   - Tamanhos só no hover da imagem (desktop) → clique = adição rápida
//     ao carrinho (abre a CartSidebar). No mobile aparecem como texto discreto.
//   - Hover troca para a 2ª imagem do produto (crossfade, sem zoom).
//   - Imagens via cardImage(): Cloudinary trim + moldura 4:5 em branco.
//   - Estrutura sem botões dentro de <a>: os Links envolvem só imagem e nome.
'use client';

import { useState, useEffect, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Heart, X } from 'lucide-react';
import { formatCurrency } from '@/lib/utils/formatCurrency';
import {
  calculateInstallments,
  calculatePixPrice,
} from '@/lib/utils/installments';
import { useCart } from '@/lib/context/CartProvider';
import { useWishlist } from '@/lib/context/WishlistProvider';
import { compareSizes } from '@/lib/utils/sizeOrder';
import { colorKey, firstImage } from '@/lib/utils/variants';
import { cardImage } from '@/lib/utils/cardImage';

interface ProductCardProps {
  product: {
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
    sku?: string;
    weight?: number;
    stock?: number;
  };
  /** Layout maior (vista de 1 coluna no mobile) */
  expanded?: boolean;
  /** Na lista de desejos: troca o coração por um X explícito de remoção */
  removeMode?: boolean;
}

interface FamilySibling {
  _id: string;
  name: string;
  slug: string;
  color?: string;
  colorCode?: string;
  colorCode2?: string;
  size?: string;
  variantType?: 'color' | 'size' | 'both';
  images: string[];
  thumbnail?: string;
  price: number;
  compareAtPrice?: number;
  stock: number;
  sku?: string;
  weight?: number;
  isMainVariant?: boolean;
}

export default function ProductCard({
  product,
  expanded = false,
  removeMode = false,
}: ProductCardProps) {
  const { addToCart, openCart } = useCart();
  const { isInWishlist, toggleWishlist } = useWishlist();
  const [familySiblings, setFamilySiblings] = useState<FamilySibling[]>([]);
  const [activeVariant, setActiveVariant] = useState<FamilySibling | null>(
    null,
  );

  useEffect(() => {
    if (!product.productFamily) return;
    let cancelled = false;
    fetch(`/api/products/family/${encodeURIComponent(product.productFamily)}`)
      .then(res => res.json())
      .then(data => {
        if (!cancelled && data.success && data.products.length > 1) {
          setFamilySiblings(data.products);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [product.productFamily]);

  const selfSibling: FamilySibling = useMemo(
    () => ({
      _id: product._id,
      name: product.name,
      slug: product.slug,
      color: product.color,
      colorCode: product.colorCode,
      colorCode2: product.colorCode2,
      size: product.size,
      variantType: product.variantType,
      images: product.images,
      thumbnail: product.thumbnail,
      price: product.price,
      compareAtPrice: product.compareAtPrice,
      stock: product.stock ?? 999,
      sku: product.sku,
      weight: product.weight,
      isMainVariant: product.isMainVariant,
    }),
    [product],
  );

  const displayed = activeVariant || selfSibling;
  const hasFamily = familySiblings.length > 1;
  const variants = useMemo(() => {
    if (!hasFamily) return [selfSibling];
    // garante que a própria variante do card está na lista (ex.: em
    // pré-visualização/cache antigo da API de família)
    return familySiblings.some(s => s._id === selfSibling._id)
      ? familySiblings
      : [selfSibling, ...familySiblings];
  }, [hasFamily, familySiblings, selfSibling]);

  // ═══ Cores: 1 entrada por cor (a variante com stock / principal primeiro) ═══
  const colorGroups = useMemo(() => {
    const map = new Map<string, FamilySibling>();
    for (const v of variants) {
      const key = colorKey(v);
      const current = map.get(key);
      const better =
        !current ||
        (current.stock <= 0 && v.stock > 0) ||
        (!current.isMainVariant && v.isMainVariant && v.stock > 0);
      if (better) map.set(key, v);
    }
    return [...map.entries()].map(([key, rep]) => ({ key, rep }));
  }, [variants]);

  const activeColorKey = colorKey(displayed);

  // ═══ Tamanhos da cor ativa (deduplicados e ordenados) ═══
  const sizes = useMemo(() => {
    const map = new Map<string, FamilySibling>();
    for (const v of variants) {
      if (!v.size || colorKey(v) !== activeColorKey) continue;
      const current = map.get(v.size);
      if (!current || (current.stock <= 0 && v.stock > 0)) map.set(v.size, v);
    }
    return [...map.values()].sort(
      (a, b) => compareSizes(a.size!, b.size!),
    );
  }, [variants, activeColorKey]);

  const showColorThumbs = hasFamily || colorGroups.length > 1;

  const images = displayed.images ?? [];
  const mainImage = firstImage(displayed);
  const hoverImage = images.find(img => img !== mainImage);

  const pixPrice = calculatePixPrice(displayed.price);
  const installment = calculateInstallments(displayed.price);
  const hasDiscount = !!(
    displayed.compareAtPrice && displayed.compareAtPrice > displayed.price
  );
  const discountPct = hasDiscount
    ? product.salePercentage ||
      Math.round(
        ((displayed.compareAtPrice! - displayed.price) /
          displayed.compareAtPrice!) *
          100,
      )
    : 0;
  const outOfStock =
    sizes.length > 0 ? sizes.every(s => s.stock <= 0) : displayed.stock <= 0;

  const href = `/produtos/${displayed.slug}`;
  const isFavorite = isInWishlist(product._id);

  const handleQuickAdd = (variant: FamilySibling) => {
    if (variant.stock <= 0) return;
    addToCart(
      {
        productId: variant._id,
        name: variant.name,
        slug: variant.slug,
        price: variant.price,
        compareAtPrice: variant.compareAtPrice,
        image: variant.thumbnail || variant.images?.[0] || '',
        sku: variant.sku || product.sku || '',
        color: variant.color,
        colorCode: variant.colorCode,
        size: variant.size,
        weight: variant.weight || product.weight || 0,
        stock: variant.stock,
      },
      1,
    );
    openCart();
  };

  const imageSizes = expanded
    ? '(max-width: 768px) 100vw, (max-width: 1280px) 33vw, 25vw'
    : '(max-width: 768px) 50vw, (max-width: 1280px) 33vw, 25vw';

  return (
    <div className='group relative flex flex-col'>
      {/* ═══ IMAGEM ═══ */}
      <div className='relative aspect-[4/5] overflow-hidden rounded-md bg-white'>
        <Link href={href} className='absolute inset-0' aria-label={displayed.name}>
          {mainImage ? (
            <>
              <Image
                src={cardImage(mainImage)}
                alt={displayed.name}
                fill
                sizes={imageSizes}
                className={`object-contain object-center p-2 transition-opacity duration-300 ease-out ${
                  hoverImage ? 'md:group-hover:opacity-0' : ''
                }`}
              />
              {hoverImage && (
                <Image
                  src={cardImage(hoverImage)}
                  alt=''
                  aria-hidden
                  fill
                  sizes={imageSizes}
                  className='hidden md:block object-contain object-center p-2 opacity-0 transition-opacity duration-300 ease-out group-hover:opacity-100'
                />
              )}
            </>
          ) : (
            <span className='flex h-full items-center justify-center text-sm text-gray-300'>
              Sem imagem
            </span>
          )}
        </Link>

        {/* Badges */}
        <div className='pointer-events-none absolute left-2.5 top-2.5 flex flex-col items-start gap-1'>
          {product.isNewArrival && (
            <span className='rounded-sm bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gray-900 shadow-sm'>
              Novidade
            </span>
          )}
          {hasDiscount ? (
            <span className='rounded-sm bg-brand px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white'>
              -{discountPct}%
            </span>
          ) : (
            product.isOnSale && (
              <span className='rounded-sm bg-brand px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white'>
                Promoção
              </span>
            )
          )}
          {outOfStock && (
            <span className='rounded-sm bg-chumbo/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white'>
              Esgotado
            </span>
          )}
        </div>

        {/* Favorito / remover */}
        <button
          type='button'
          onClick={() => toggleWishlist(product._id, product.name)}
          className={`absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
            removeMode
              ? 'bg-white/95 text-gray-500 shadow-sm hover:bg-red-500 hover:text-white'
              : 'bg-white/70 backdrop-blur-sm hover:bg-white'
          }`}
          aria-label={removeMode ? 'Remover da lista de desejos' : 'Favoritar'}
          title={removeMode ? 'Remover da lista de desejos' : undefined}
        >
          {removeMode ? (
            <X size={16} />
          ) : (
            <Heart
              size={18}
              strokeWidth={1.75}
              className={
                isFavorite
                  ? 'fill-brand text-brand'
                  : 'text-gray-700'
              }
            />
          )}
        </button>

        {/* Tamanhos no hover → adição rápida (desktop) */}
        {sizes.length > 0 && !outOfStock && (
          <div className='absolute inset-x-0 bottom-0 hidden translate-y-full bg-white/95 px-3 py-3 backdrop-blur-sm transition-transform duration-300 group-hover:translate-y-0 group-focus-within:translate-y-0 md:block'>
            <p className='mb-2 text-center text-[11px] font-medium uppercase tracking-wider text-gray-500'>
              Adicionar rápido
            </p>
            <div className='flex flex-wrap justify-center gap-1.5'>
              {sizes.map(s => {
                const unavailable = s.stock <= 0;
                return (
                  <button
                    key={s._id}
                    type='button'
                    disabled={unavailable}
                    onClick={() => handleQuickAdd(s)}
                    className={`min-w-[2.25rem] rounded border px-2 py-1 text-xs font-medium transition-colors ${
                      unavailable
                        ? 'cursor-not-allowed border-gray-200 text-gray-300 line-through'
                        : 'border-gray-300 text-gray-800 hover:border-chumbo hover:bg-chumbo hover:text-white'
                    }`}
                    aria-label={`Adicionar tamanho ${s.size} ao carrinho`}
                    title={unavailable ? 'Esgotado' : `Adicionar ${s.size}`}
                  >
                    {s.size}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ═══ INFO ═══ */}
      <div className={`flex flex-1 flex-col ${expanded ? 'pt-4' : 'pt-3'}`}>
        {/* Miniaturas de cor */}
        {showColorThumbs && (
          <div className='mb-2.5 flex flex-wrap items-center gap-1.5'>
            {colorGroups.slice(0, 5).map(({ key, rep }) => {
              const thumb = firstImage(rep);
              const active = key === activeColorKey;
              return (
                <button
                  key={key}
                  type='button'
                  onClick={() => setActiveVariant(rep)}
                  className={`relative h-10 w-10 overflow-hidden rounded bg-white ring-1 ring-gray-100 transition-all ${
                    active
                      ? 'ring-1 ring-chumbo ring-offset-1'
                      : 'opacity-80 hover:opacity-100 hover:ring-1 hover:ring-gray-300 hover:ring-offset-1'
                  }`}
                  title={rep.color || 'Cor'}
                  aria-label={`Cor: ${rep.color || 'padrão'}`}
                  aria-pressed={active}
                >
                  {thumb ? (
                    <Image
                      src={cardImage(thumb)}
                      alt=''
                      fill
                      sizes='40px'
                      className='object-contain p-0.5'
                    />
                  ) : (
                    <span
                      className='absolute inset-1 rounded-sm'
                      style={{ backgroundColor: rep.colorCode || '#e5e7eb' }}
                    />
                  )}
                </button>
              );
            })}
            {colorGroups.length > 5 && (
              <Link
                href={href}
                className='text-xs text-gray-500 hover:text-gray-900'
              >
                +{colorGroups.length - 5}
              </Link>
            )}
          </div>
        )}

        <Link href={href} className='block'>
          <h3
            className={`line-clamp-2 font-normal leading-snug text-gray-900 hover:underline ${
              expanded ? 'text-base' : 'text-sm'
            }`}
          >
            {displayed.name}
          </h3>
        </Link>

        {/* Tamanhos em texto (mobile, sem hover) */}
        {sizes.length > 1 && (
          <p className='mt-1 text-xs text-gray-400 md:hidden'>
            {sizes.map(s => s.size).join(' · ')}
          </p>
        )}

        {/* Preços */}
        <div className='mt-2'>
          <div className='flex items-baseline gap-2'>
            <span
              className={`font-semibold text-gray-900 ${expanded ? 'text-lg' : 'text-[15px]'}`}
            >
              {formatCurrency(displayed.price)}
            </span>
            {hasDiscount && (
              <span className='text-xs text-gray-400 line-through'>
                {formatCurrency(displayed.compareAtPrice!)}
              </span>
            )}
          </div>
          <p className='mt-0.5 text-xs text-gray-500'>
            <span className='font-medium text-brand'>
              {formatCurrency(pixPrice)}
            </span>{' '}
            no PIX
          </p>
          {installment.count > 1 && (
            <p className='text-xs text-gray-500'>
              ou {installment.count}x de {formatCurrency(installment.value)}{' '}
              sem juros
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
