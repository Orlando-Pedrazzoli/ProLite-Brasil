// 📄 src/app/(shop)/produtos/[slug]/ProductPageClient.tsx
// v4.1: fix de sintaxe — generic do useState<Record<string, string>> e tag <a>
// de abertura no link "Não sei meu CEP".
// v4: AddToCartModal aposentado — ao comprar, abre a CartSidebar (padrão de
// e-commerce: mostra o item adicionado + CTAs de carrinho/checkout, tudo que
// o modal fazia e mais). Estado showCartModal e import removidos.
// v3: cotação usa peso E dimensões reais do produto (dimensions.length/width/
// height do catálogo) + atributos name/autoComplete no campo CEP (autofill).
// v2: cálculo de frete real via Melhor Envio (5 opções, somente visualização —
// cotação automática ao completar o CEP) + scroll para o topo sempre que a
// página de detalhe abre ou troca de produto (variantes da família).
'use client';

import { useState, useEffect, use } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Star,
  Heart,
  Share2,
  ShoppingCart,
  Check,
  Truck,
  Zap,
  Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { formatCurrency } from '@/lib/utils/formatCurrency';
import { compareSizes } from '@/lib/utils/sizeOrder';
import { colorKey, firstImage } from '@/lib/utils/variants';
import { cardImage } from '@/lib/utils/cardImage';
import {
  calculateInstallments,
  calculatePixPrice,
} from '@/lib/utils/installments';
import ProductCard from '@/components/product/ProductCard';
import ProductGallery from '@/components/product/ProductGallery';
import { useCart } from '@/lib/context/CartProvider';
import { useWishlist } from '@/lib/context/WishlistProvider';
import { useShippingQuotes } from '@/lib/hooks/useShippingQuotes';

interface ProductData {
  _id: string;
  name: string;
  slug: string;
  description: string;
  richDescription?: string;
  sku: string;
  price: number;
  compareAtPrice?: number;
  category: { _id: string; name: string; slug: string } | null;
  brand: { _id: string; name: string; slug: string; logo?: string } | null;
  images: string[];
  thumbnail?: string;
  variants: {
    name: string;
    options: { label: string; value: string; stock: number; sku?: string }[];
  }[];
  specifications: { key: string; value: string }[];
  stock: number;
  weight: number; // gramas (catálogo)
  dimensions?: { length: number; width: number; height: number }; // cm
  tags: string[];
  isActive: boolean;
  isFeatured: boolean;
  isNewArrival: boolean;
  isOnSale: boolean;
  salePercentage?: number;
  averageRating: number;
  reviewCount: number;
  productFamily?: string;
  variantType?: 'color' | 'size' | 'both';
  color?: string;
  colorCode?: string;
  colorCode2?: string;
  size?: string;
  isMainVariant?: boolean;
}

interface FamilyProduct {
  _id: string;
  name: string;
  slug: string;
  price: number;
  compareAtPrice?: number;
  images: string[];
  thumbnail?: string;
  variantType?: 'color' | 'size' | 'both';
  color?: string;
  colorCode?: string;
  colorCode2?: string;
  size?: string;
  isMainVariant?: boolean;
  stock: number;
}

interface RelatedProduct {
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

const maskCep = (v: string) =>
  v
    .replace(/\D/g, '')
    .slice(0, 8)
    .replace(/(\d{5})(\d)/, '$1-$2');

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const router = useRouter();
  const { addToCart, openCart } = useCart();
  const [product, setProduct] = useState<ProductData | null>(null);
  const [familyProducts, setFamilyProducts] = useState<FamilyProduct[]>([]);
  const [related, setRelated] = useState<RelatedProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [selectedVariants, setSelectedVariants] = useState<
    Record<string, string>
  >({});
  // v2: ligado ao WishlistProvider (o useState local era fake).
  // product carrega async — enquanto null, coração fica no estado vazio.
  const { isInWishlist, toggleWishlist } = useWishlist();
  const isFavorite = product ? isInWishlist(product._id) : false;
  const [cepFrete, setCepFrete] = useState('');

  // ═══ SCROLL TOP: sempre que a página de detalhe abre ou troca de produto
  // (ex: clique numa variante de cor/tamanho da família) ═══
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [slug]);

  useEffect(() => {
    const fetchProduct = async () => {
      try {
        const res = await fetch(`/api/products/slug/${slug}`);
        const data = await res.json();
        if (data.success) {
          setProduct(data.product);
          setFamilyProducts(data.familyProducts || []);
          setRelated(data.related || []);
          setQuantity(1);
        } else {
          router.push('/404');
        }
      } catch {
        toast.error('Erro ao carregar produto');
      } finally {
        setLoading(false);
      }
    };
    setLoading(true);
    fetchProduct();
  }, [slug, router]);

  // ═══ FRETE: cotação automática (Melhor Envio) ao completar o CEP.
  // Envia peso (gramas — normalizado no servidor) e dimensões reais do
  // catálogo. Somente visualização — a escolha acontece no checkout. ═══
  const {
    quotes,
    loading: freteLoading,
    error: freteError,
  } = useShippingQuotes({
    cep: cepFrete,
    items: product
      ? [
          {
            quantity,
            price: product.price,
            weight: product.weight,
            length: product.dimensions?.length,
            width: product.dimensions?.width,
            height: product.dimensions?.height,
          },
        ]
      : [],
    subtotal: product ? product.price * quantity : 0,
  });

  if (loading) {
    return (
      <div className='max-w-7xl mx-auto px-4 py-8'>
        <div className='grid grid-cols-1 md:grid-cols-2 gap-8'>
          <div className='aspect-square bg-gray-100 rounded-lg animate-pulse' />
          <div className='space-y-4'>
            <div className='h-8 bg-gray-100 rounded animate-pulse w-3/4' />
            <div className='h-6 bg-gray-100 rounded animate-pulse w-1/2' />
            <div className='h-10 bg-gray-100 rounded animate-pulse w-1/3' />
          </div>
        </div>
      </div>
    );
  }

  if (!product) return null;

  const pixPrice = calculatePixPrice(product.price);
  const installment = calculateInstallments(product.price);
  const images = product.images.length > 0 ? product.images : [];

  // ═══ BADGES: desconto (compareAtPrice) + promoção/novidade ═══
  const hasDiscount = !!(
    product.compareAtPrice && product.compareAtPrice > product.price
  );
  const discountPct = hasDiscount
    ? product.salePercentage ||
      Math.round(
        ((product.compareAtPrice! - product.price) / product.compareAtPrice!) *
          100,
      )
    : 0;
  const showBadges = product.isNewArrival || product.isOnSale || hasDiscount;

  // ═══ VARIANTES DA FAMÍLIA ═══
  // Cores: UMA miniatura por cor (antes cada tamanho da mesma cor gerava
  // uma bolinha repetida). Ao trocar de cor, abre o mesmo tamanho nessa cor
  // quando existe. Tamanhos: só os da cor atual, ordenados (PP → GG).
  const currentColorKey = colorKey(product);
  const hasFamily = familyProducts.length > 1;

  const colorOptions = (() => {
    const groups = new Map<string, FamilyProduct[]>();
    for (const fp of familyProducts) {
      const key = colorKey(fp);
      groups.set(key, [...(groups.get(key) ?? []), fp]);
    }
    return [...groups.entries()].map(([key, members]) => {
      const pick =
        (key === currentColorKey &&
          members.find(m => m._id === product._id)) ||
        members.find(m => m.size && m.size === product.size && m.stock > 0) ||
        members.find(m => m.stock > 0 && m.isMainVariant) ||
        members.find(m => m.stock > 0) ||
        members[0];
      return {
        key,
        target: pick,
        label: pick.color || members.find(m => m.color)?.color || '',
        // 1ª imagem da variante escolhida para essa cor (fallback: qualquer
        // membro da cor com imagem)
        image:
          firstImage(pick) ||
          members.map(m => firstImage(m)).find(Boolean),
        soldOut: members.every(m => m.stock <= 0),
      };
    });
  })();

  const sizeOptions = (() => {
    const bySize = new Map<string, FamilyProduct>();
    for (const fp of familyProducts) {
      if (!fp.size || colorKey(fp) !== currentColorKey) continue;
      const current = bySize.get(fp.size);
      if (!current || (current.stock <= 0 && fp.stock > 0)) {
        bySize.set(fp.size, fp);
      }
    }
    return [...bySize.values()].sort((a, b) => compareSizes(a.size!, b.size!));
  })();

  const showColorSection =
    hasFamily && (colorOptions.length > 1 || Boolean(product.color));
  const showSizeSection = sizeOptions.length > 1;

  const handleAddToCart = () => {
    addToCart(
      {
        productId: product._id,
        name: product.name,
        slug: product.slug,
        price: product.price,
        compareAtPrice: product.compareAtPrice,
        image: product.images[0] || '',
        sku: product.sku,
        color: product.color,
        colorCode: product.colorCode,
        size: product.size,
        weight: product.weight,
        stock: product.stock,
      },
      quantity,
    );
    openCart();
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({ title: product.name, url: window.location.href });
    } else {
      navigator.clipboard.writeText(window.location.href);
      toast.success('Link copiado!');
    }
  };

  const renderStars = (rating: number) =>
    Array.from({ length: 5 }, (_, i) => (
      <Star
        key={i}
        size={16}
        className={
          i < Math.round(rating)
            ? 'fill-yellow-400 text-yellow-400'
            : 'text-gray-300'
        }
      />
    ));

  const isLight = (c: string) =>
    ['#FFFFFF', '#FFF', '#ffffff', '#fff'].includes(c);

  return (
    <div className='max-w-7xl mx-auto px-4 py-4'>
      {/* Breadcrumb */}
      <nav className='text-sm text-gray-500 mb-6'>
        <Link href='/' className='hover:text-brand'>
          Início
        </Link>
        {product.category && (
          <>
            <span className='mx-2'>/</span>
            <Link
              href={`/categoria/${product.category.slug}`}
              className='hover:text-brand'
            >
              {product.category.name}
            </Link>
          </>
        )}
        <span className='mx-2'>/</span>
        <span className='text-gray-700'>{product.name}</span>
      </nav>

      {/* Product Section */}
      <div className='grid grid-cols-1 md:grid-cols-2 gap-6 mb-12'>
        {/* Gallery */}
        <ProductGallery images={images} productName={product.name} />

        {/* Product Info */}
        <div className='space-y-4'>
          {/* ═══ BADGES ═══ */}
          {showBadges && (
            <div className='flex flex-wrap items-center gap-2'>
              {product.isNewArrival && (
                <span className='bg-brand text-white font-bold rounded text-xs px-2.5 py-1'>
                  NOVIDADE
                </span>
              )}
              {product.isOnSale && (
                <span className='bg-green-600 text-white font-bold rounded text-xs px-2.5 py-1'>
                  PROMOÇÃO
                </span>
              )}
              {hasDiscount && !product.isOnSale && (
                <span className='bg-red-600 text-white font-bold rounded text-xs px-2.5 py-1'>
                  -{discountPct}%
                </span>
              )}
            </div>
          )}

          <h1 className='text-xl md:text-2xl font-bold text-brand leading-tight'>
            {product.name}
          </h1>
          <p className='text-xs text-gray-400'>(Cód. {product.sku})</p>

          {product.reviewCount > 0 && (
            <div className='flex items-center gap-2'>
              <div className='flex'>{renderStars(product.averageRating)}</div>
              <span className='text-sm text-gray-500'>
                {product.reviewCount} avaliação
                {product.reviewCount !== 1 ? 'ões' : ''}
              </span>
            </div>
          )}

          {product.brand && (
            <Link
              href={`/marca/${product.brand.slug}`}
              className='text-sm text-gray-600 hover:text-brand transition-colors inline-block'
            >
              {product.brand.name}
            </Link>
          )}

          {/* Price + Buy */}
          <div className='flex items-start justify-between gap-4'>
            <div>
              {product.compareAtPrice != null &&
                product.compareAtPrice > product.price && (
                  <p className='text-sm text-gray-400 line-through'>
                    de {formatCurrency(product.compareAtPrice)}
                  </p>
                )}
              <p className='text-3xl font-black text-gray-900'>
                {formatCurrency(product.price)}
              </p>
              <p className='text-sm text-gray-500'>
                {installment.count}x de{' '}
                <span className='font-semibold'>
                  {formatCurrency(installment.value)}
                </span>{' '}
                sem juros
              </p>
            </div>
            <div className='text-right'>
              {product.stock > 0 && (
                <div className='flex items-center gap-1 text-green-600 mb-2'>
                  <Check size={16} />
                  <span className='text-sm font-semibold'>EM ESTOQUE</span>
                </div>
              )}
              <button
                onClick={handleAddToCart}
                disabled={product.stock <= 0}
                className='px-8 py-3 bg-brand text-white font-bold text-lg rounded-md hover:bg-brand-dark disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors'
              >
                COMPRAR
              </button>
            </div>
          </div>

          {/* PIX / Boleto */}
          <div className='border rounded-lg divide-y'>
            <div className='flex items-center justify-between px-4 py-3'>
              <div className='flex items-center gap-3'>
                <span className='text-lg'>◉</span>
                <span className='text-sm font-medium'>PIX</span>
              </div>
              <div className='text-right'>
                <span className='font-bold'>{formatCurrency(pixPrice)}</span>
                <span className='text-sm text-green-600 ml-2'>
                  (10% de desconto)
                </span>
              </div>
            </div>
            <div className='flex items-center justify-between px-4 py-3'>
              <div className='flex items-center gap-3'>
                <span className='text-lg'>▨</span>
                <span className='text-sm font-medium'>Boleto</span>
              </div>
              <div className='text-right'>
                <span className='font-bold'>{formatCurrency(pixPrice)}</span>
                <span className='text-sm text-green-600 ml-2'>
                  (10% de desconto)
                </span>
              </div>
            </div>
          </div>

          {/* ═══ COR (miniaturas, 1 por cor) ═══ */}
          {showColorSection && (
            <div>
              <p className='text-sm text-gray-700 mb-2'>
                <span className='font-semibold'>Cor</span>{' '}
                <span className='text-gray-600'>{product.color}</span>
              </p>
              <div className='flex flex-wrap gap-2'>
                {colorOptions.map(opt => {
                  const isActive = opt.key === currentColorKey;
                  const t = opt.target;
                  const isDual = t.colorCode2 && t.colorCode2 !== t.colorCode;
                  return (
                    <Link
                      key={opt.key}
                      href={`/produtos/${t.slug}`}
                      aria-current={isActive ? 'true' : undefined}
                      aria-label={`Cor: ${opt.label || 'padrão'}`}
                      title={opt.label}
                      className={`relative block w-[72px] h-[90px] overflow-hidden rounded-md bg-white transition-all ${
                        isActive
                          ? 'ring-2 ring-chumbo ring-offset-1'
                          : 'ring-1 ring-gray-200 hover:ring-gray-500'
                      } ${opt.soldOut ? 'opacity-50' : ''}`}
                    >
                      {opt.image ? (
                        <Image
                          src={cardImage(opt.image)}
                          alt={opt.label || product.name}
                          fill
                          sizes='72px'
                          className='object-contain p-1'
                        />
                      ) : (
                        <span
                          className='absolute inset-3 rounded-full'
                          style={
                            isDual
                              ? {
                                  background: `linear-gradient(135deg, ${t.colorCode} 50%, ${t.colorCode2} 50%)`,
                                }
                              : {
                                  backgroundColor: t.colorCode || '#e5e7eb',
                                  border:
                                    t.colorCode && isLight(t.colorCode)
                                      ? '1px solid #d1d5db'
                                      : undefined,
                                }
                          }
                        />
                      )}
                      {opt.soldOut && (
                        <span className='absolute inset-x-0 bottom-0 bg-white/85 text-[10px] font-medium text-gray-600 text-center py-0.5'>
                          Esgotado
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* ═══ TAMANHO (só da cor atual) ═══ */}
          {showSizeSection && (
            <div>
              <p className='text-sm text-gray-700 mb-2'>
                <span className='font-semibold'>Tamanho</span>{' '}
                <span className='text-gray-600'>{product.size}</span>
              </p>
              <div className='flex flex-wrap gap-2'>
                {sizeOptions.map(fp => {
                  const isActive = fp._id === product._id;
                  const soldOut = fp.stock <= 0;
                  const className = `min-w-[3.5rem] h-11 px-3 flex items-center justify-center border text-sm font-semibold transition-colors ${
                    isActive
                      ? 'border-chumbo bg-chumbo text-white'
                      : soldOut
                        ? 'border-gray-200 text-gray-300 line-through cursor-not-allowed'
                        : 'border-gray-300 text-gray-900 hover:border-chumbo'
                  }`;
                  return soldOut && !isActive ? (
                    <span
                      key={fp._id}
                      className={className}
                      title='Esgotado'
                      aria-disabled='true'
                    >
                      {fp.size}
                    </span>
                  ) : (
                    <Link
                      key={fp._id}
                      href={`/produtos/${fp.slug}`}
                      aria-current={isActive ? 'true' : undefined}
                      className={className}
                    >
                      {fp.size}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* Legacy Variants */}
          {product.variants.map((variant, vi) => (
            <div key={vi}>
              <p className='text-sm font-medium text-gray-700 mb-2'>
                {variant.name}:
              </p>
              <div className='flex flex-wrap gap-2'>
                {variant.options.map((opt, oi) => (
                  <button
                    key={oi}
                    onClick={() =>
                      setSelectedVariants(prev => ({
                        ...prev,
                        [variant.name]: opt.value,
                      }))
                    }
                    className={`px-3 py-1.5 border rounded-md text-sm transition-colors ${selectedVariants[variant.name] === opt.value ? 'border-brand bg-brand/10 text-brand font-medium' : 'border-gray-300 text-gray-600 hover:border-gray-500'} ${opt.stock <= 0 ? 'opacity-40 cursor-not-allowed' : ''}`}
                    disabled={opt.stock <= 0}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ))}

          {/* Quantity */}
          <div className='flex items-center gap-3'>
            <span className='text-sm font-medium text-gray-700'>
              Quantidade:
            </span>
            <div className='flex items-center border border-gray-300 rounded-md'>
              <button
                onClick={() => setQuantity(q => Math.max(1, q - 1))}
                className='px-3 py-1.5 text-gray-600 hover:bg-gray-100'
              >
                &minus;
              </button>
              <span className='px-4 py-1.5 text-sm font-medium border-x border-gray-300'>
                {quantity}
              </span>
              <button
                onClick={() => setQuantity(q => Math.min(product.stock, q + 1))}
                className='px-3 py-1.5 text-gray-600 hover:bg-gray-100'
              >
                +
              </button>
            </div>
          </div>

          {/* ═══ FRETE: cotação real Melhor Envio (somente visualização) ═══ */}
          <div className='border-t pt-4'>
            <div className='flex items-center gap-3 mb-2'>
              <Truck size={18} className='text-gray-500' />
              <span className='text-sm font-medium text-gray-700'>
                Frete e prazo
              </span>
            </div>
            <div className='relative w-40'>
              <input
                type='text'
                id='cep-frete'
                name='cep'
                autoComplete='postal-code'
                inputMode='numeric'
                placeholder='Digite seu CEP'
                maxLength={9}
                value={cepFrete}
                onChange={e => setCepFrete(maskCep(e.target.value))}
                className='w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-brand'
              />
              {freteLoading && (
                <Loader2
                  size={16}
                  className='absolute right-3 top-2.5 animate-spin text-gray-400'
                />
              )}
            </div>
            <a
              href='https://buscacepinter.correios.com.br/app/endereco/index.php'
              target='_blank'
              rel='noopener noreferrer'
              className='text-xs text-gray-400 hover:text-brand mt-1 inline-block'
            >
              Não sei meu CEP
            </a>

            {freteError && (
              <p className='mt-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-600'>
                {freteError}
              </p>
            )}

            {quotes.length > 0 && (
              <div className='mt-3 overflow-hidden rounded-lg border border-gray-200'>
                {quotes.map((q, i) => (
                  <div
                    key={q.id}
                    className={`flex items-center justify-between px-3 py-2 text-sm ${
                      i % 2 === 0 ? 'bg-gray-50' : 'bg-white'
                    }`}
                  >
                    <div className='flex flex-wrap items-center gap-1.5'>
                      <span className='font-medium text-gray-800'>
                        {q.company} — {q.name}
                      </span>
                      {q.cheapest && !q.isFree && (
                        <span className='rounded bg-green-100 px-1.5 py-0.5 text-[10px] font-semibold text-green-700'>
                          Mais barata
                        </span>
                      )}
                      {q.fastest && (
                        <span className='inline-flex items-center gap-0.5 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700'>
                          <Zap className='h-2.5 w-2.5' /> Mais rápida
                        </span>
                      )}
                      <span className='text-xs text-gray-500'>
                        · até {q.deliveryDays}{' '}
                        {q.deliveryDays === 1 ? 'dia útil' : 'dias úteis'}
                      </span>
                    </div>
                    <div className='text-right'>
                      {q.isFree ? (
                        <>
                          <span className='mr-1.5 text-xs text-gray-400 line-through'>
                            {formatCurrency(q.price)}
                          </span>
                          <span className='font-bold text-green-600'>
                            Grátis
                          </span>
                        </>
                      ) : (
                        <span className='font-bold text-gray-900'>
                          {formatCurrency(q.price)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                <p className='bg-white px-3 py-1.5 text-center text-[11px] text-gray-400'>
                  Cotação via Melhor Envio · você escolhe o envio no checkout
                </p>
              </div>
            )}
          </div>

          {/* Share + Wishlist */}
          <div className='flex items-center justify-between border-t pt-4'>
            <div>
              <p className='text-xs text-gray-500 mb-2 uppercase font-medium'>
                Compartilhar
              </p>
              <button
                onClick={handleShare}
                className='flex items-center gap-2 text-sm text-gray-600 hover:text-brand transition-colors'
              >
                <Share2 size={18} /> Compartilhar
              </button>
            </div>
            <div>
              <p className='text-xs text-gray-500 mb-2 uppercase font-medium'>
                Lista de desejos
              </p>
              <button
                onClick={() => toggleWishlist(product._id, product.name)}
                className={`flex items-center gap-2 text-sm border rounded-md px-4 py-2 transition-colors ${isFavorite ? 'border-brand text-brand' : 'border-gray-300 text-gray-600 hover:border-brand hover:text-brand'}`}
              >
                <Heart
                  size={16}
                  className={isFavorite ? 'fill-brand' : ''}
                />{' '}
                {isFavorite ? 'Adicionado' : 'Adicionar'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Description */}
      <div className='mb-12'>
        <div className='mb-6'>
          <span className='bg-brand text-white px-6 py-3 font-bold text-sm uppercase inline-block'>
            Informações do Produto
          </span>
        </div>
        <div className='prose max-w-none text-gray-700 text-sm leading-relaxed'>
          {product.richDescription ? (
            <div
              dangerouslySetInnerHTML={{
                __html: product.richDescription || '',
              }}
            />
          ) : (
            <p className='whitespace-pre-line'>{product.description}</p>
          )}
        </div>
      </div>

      {/* Specifications */}
      {product.specifications.length > 0 && (
        <div className='mb-12'>
          <h2 className='text-lg font-bold text-gray-900 mb-4'>
            Informações Técnicas
          </h2>
          <table className='w-full'>
            <tbody>
              {product.specifications.map((spec, i) => (
                <tr key={i} className={i % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                  <td className='px-4 py-3 text-sm font-medium text-gray-700 w-1/3'>
                    {spec.key}
                  </td>
                  <td className='px-4 py-3 text-sm text-gray-600'>
                    {spec.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Reviews */}
      <div className='mb-12 text-center'>
        <div className='mb-6'>
          <ShoppingCart size={40} className='mx-auto text-brand mb-2' />
          <h2 className='text-xl font-bold text-gray-900 uppercase'>
            Opinião dos Clientes
          </h2>
          {product.reviewCount > 0 ? (
            <div className='flex items-center justify-center gap-2 mt-2'>
              <div className='flex'>{renderStars(product.averageRating)}</div>
              <span className='text-sm text-gray-500'>
                {product.averageRating.toFixed(1)} de 5 estrelas |{' '}
                {product.reviewCount} avaliação
                {product.reviewCount !== 1 ? 'ões' : ''}
              </span>
            </div>
          ) : (
            <p className='text-sm text-gray-400 mt-2'>
              Nenhuma avaliação ainda
            </p>
          )}
        </div>
        <button className='px-6 py-2.5 bg-brand text-white font-medium rounded-md hover:bg-brand-dark transition-colors inline-flex items-center gap-2'>
          <Star size={16} /> Avaliar este produto
        </button>
      </div>

      {/* Related */}
      {related.length > 0 && (
        <div className='mb-12'>
          <h2 className='text-xl font-bold text-gray-900 uppercase mb-2'>
            Você também deve gostar
          </h2>
          <div className='border-t-2 border-gray-200 mb-6' />
          <div className='grid grid-cols-2 md:grid-cols-4 gap-4'>
            {related.slice(0, 4).map(prod => (
              <ProductCard key={prod._id} product={prod} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
