// src/components/layout/Navbar.tsx
// v4 (pedido do Maurício): o CTA da barra de categorias passou a ser
//     "SEJA UM REVENDEDOR" (→ /revendedores, formulário de lojista). O
//     "Fale Conosco" subiu para a barra superior, ao lado do bloco
//     "Olá, seja bem vindo! / ENTRAR | CADASTRE-SE" (desktop), e no mobile
//     fica como link simples no fim do menu lateral, abaixo do CTA de
//     revenda.
// v2: CTA preenchido no extremo direito da barra de categorias (desktop):
//     cor contrastante sobre o fundo escuro, no caminho natural do olhar,
//     visualmente distinto dos links de navegação (best practice de CTA).
'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Image from 'next/image';
import { useSession } from 'next-auth/react';
import {
  Search,
  User,
  Menu,
  X,
  ChevronDown,
  ArrowRight,
  MessageCircle,
  Store,
} from 'lucide-react';
import { specialNavItems, fallbackCategories } from '@/lib/config/navigation';
import CartIcon from '@/components/layout/CartIcon';
import WishlistIcon from '@/components/layout/WishlistIcon';

interface Category {
  _id: string;
  name: string;
  slug: string;
  parent?: string | null;
  level?: number;
  image?: string;
  megaImage?: string;
}

interface CatalogData {
  categories: Category[];
  brands: { _id: string; name: string; slug: string }[];
}

// Item renderizado na navbar: pode ser uma categoria (com _id/slug/image)
// ou um item especial (ex.: Promoção, sem categoria associada).
interface NavItem {
  label: string;
  href: string;
  slug?: string;
  _id?: string;
  image?: string;
  megaImage?: string;
  highlight?: boolean;
}

// ═══════════════════════════════════════════════════════════════
// IMAGENS DOS MEGA-MENUS (fallback)
// ═══════════════════════════════════════════════════════════════
// A imagem do mega-menu vem agora da IMAGEM DA CATEGORIA-RAIZ
// (campo `image`, carregado no admin /admin/categorias).
// Este mapa serve só de FALLBACK para as categorias antigas, enquanto
// não tiverem imagem carregada no admin. Assim que a raiz tiver `image`,
// essa imagem do admin tem prioridade.

interface MegaPromo {
  image: string;
  title: string;
  subtitle?: string;
  cta: string;
}

const megaPromosFallback: Record<string, MegaPromo> = {
  pranchas: {
    image: '/images/mega-pranchas.jpg',
    title: 'Pranchas em destaque',
    subtitle: 'Performance que muda tudo',
    cta: 'Ver coleção',
  },
  quilhas: {
    image: '/images/mega-quilhas.jpg',
    title: 'Tecnologia FCS II',
    subtitle: 'Encaixe perfeito, troca rápida',
    cta: 'Ver quilhas',
  },
  wetsuits: {
    image: '/images/mega-wetsuits.jpg',
    title: 'Inverno chegando',
    subtitle: 'Wetsuits para o ano todo',
    cta: 'Ver wetsuits',
  },
  capas: {
    image: '/images/mega-capas.jpg',
    title: 'Proteção essencial',
    subtitle: 'Para tua prancha durar mais',
    cta: 'Ver capas',
  },
};

// ═══════════════════════════════════════════════════════════════
// LARGURAS E HEADERS DOS MEGA-MENUS POR CATEGORIA (com defaults)
// ═══════════════════════════════════════════════════════════════
// Categorias novas que não estejam nestes mapas usam os valores default.

const MEGA_MENU_WIDTHS: Record<string, number> = {
  pranchas: 560,
  quilhas: 560,
  wetsuits: 680, // mais largo para 2 colunas de links + promo
  capas: 560,
  decks: 560,
  leashes: 560,
};

const DEFAULT_MENU_WIDTH = 560;

export default function Navbar() {
  const { data: session } = useSession();
  const pathname = usePathname();

  // v3: clicar no logo leva sempre ao topo. Fora da home, o Link navega
  // para "/" (nova página já abre no topo). Na própria home, o Next não
  // faz scroll porque a rota não muda — forçamos o scroll suave ao topo.
  const handleLogoClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    setMobileMenuOpen(false);
    if (pathname === '/') {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [expandedMobile, setExpandedMobile] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const isLoggedIn = !!session?.user;
  const firstName = session?.user?.name?.split(' ')[0] || '';
  // Admin entra pelo login normal e vê o atalho para o painel no lugar
  // de "Minha Conta".
  const isAdmin =
    (session?.user as { role?: string } | undefined)?.role === 'admin';
  const accountHref = isAdmin ? '/admin' : '/minha-conta';

  useEffect(() => {
    const fetchCatalog = async () => {
      try {
        const res = await fetch('/api/catalog', { cache: 'no-store' });
        const data = await res.json();
        if (data.success) setCatalog(data);
      } catch {
        console.error('Erro ao carregar catálogo');
      }
    };
    fetchCatalog();
  }, []);

  // ═══════════════════════════════════════════════════════════════
  // STICKY NAVBAR: elevação (sombra) só depois de iniciar o scroll.
  // ═══════════════════════════════════════════════════════════════
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      window.location.href = `/busca?q=${encodeURIComponent(searchQuery.trim())}`;
    }
  };

  // ═══════════════════════════════════════════════════════════════
  // DEPARTAMENTOS DINÂMICOS
  // ═══════════════════════════════════════════════════════════════
  // Raízes (categorias sem parent) vindas do catálogo, já ordenadas
  // por `order` no endpoint. Os itens especiais (Promoção) são sempre
  // anexados no fim. Se o catálogo ainda não carregou (ou falhou),
  // usa o fallback para a navbar nunca ficar vazia.
  const roots = (catalog?.categories ?? []).filter(c => !c.parent);
  const departments: NavItem[] =
    roots.length > 0
      ? roots.map(r => ({
          label: r.name,
          href: `/categoria/${r.slug}`,
          slug: r.slug,
          _id: r._id,
          image: r.image,
          megaImage: r.megaImage,
        }))
      : fallbackCategories.map(f => ({ label: f.label, href: f.href }));

  const navItems: NavItem[] = [
    ...departments,
    ...specialNavItems.map(s => ({
      label: s.label,
      href: s.href,
      highlight: s.highlight,
    })),
  ];

  const getSubcategories = (parentId?: string): Category[] => {
    if (!catalog || !parentId) return [];
    return catalog.categories.filter(c => c.parent === parentId);
  };

  // Constrói o promo do mega-menu: imagem dedicada do mega-menu
  // (megaImage, carregada no admin na categoria-raiz) tem prioridade;
  // senão usa o fallback antigo por slug; senão não mostra promo.
  const buildPromo = (item: NavItem): MegaPromo | undefined => {
    const fallback = item.slug ? megaPromosFallback[item.slug] : undefined;
    const image = item.megaImage || fallback?.image;
    if (!image) return undefined;
    return {
      image,
      title: fallback?.title ?? item.label,
      subtitle: fallback?.subtitle,
      cta: fallback?.cta ?? `Ver ${item.label}`,
    };
  };

  const handleMouseEnter = (key: string) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setActiveMenu(key);
  };

  const handleMouseLeave = () => {
    timeoutRef.current = setTimeout(() => {
      setActiveMenu(null);
    }, 150);
  };

  const closeMega = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setActiveMenu(null);
  };

  return (
    <>
      <header
        className={`bg-white border-b border-gray-200 sticky top-0 z-50 transition-shadow duration-300 ${
          scrolled ? 'shadow-lg' : 'shadow-none'
        }`}
      >
        <div className='max-w-7xl mx-auto px-4'>
          <div className='flex items-center justify-between h-16 md:h-20 gap-4'>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className='md:hidden p-2 text-gray-600'
              aria-label='Abrir menu'
            >
              {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>

            <Link
              href='/'
              onClick={handleLogoClick}
              className='flex-shrink-0'
              aria-label='Pro-Lite — página inicial'
            >
              <Image
                src='/images/logo_nav_origin.png'
                alt='Pro-Lite'
                width={5246}
                height={1094}
                priority
                sizes='(min-width: 768px) 212px, 154px'
                className='h-8 md:h-11 w-auto object-contain'
              />
            </Link>

            <form
              onSubmit={handleSearch}
              className='hidden md:flex flex-1 max-w-xl mx-8'
            >
              <div className='relative w-full'>
                <input
                  type='text'
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder='O que você procura?'
                  className='w-full pl-4 pr-12 py-2.5 border-2 border-gray-300 rounded-lg focus:outline-none focus:border-brand transition-colors'
                />
                <button
                  type='submit'
                  className='absolute right-0 top-0 h-full px-4 bg-brand text-white rounded-r-lg hover:bg-brand-dark transition-colors'
                  aria-label='Buscar'
                >
                  <Search size={18} />
                </button>
              </div>
            </form>

            <div className='flex items-center gap-3 sm:gap-5'>
              {/* v4: Fale Conosco na barra superior (desktop) */}
              <Link
                href='/contato'
                className='hidden md:flex items-center gap-2 text-sm text-gray-600 hover:text-brand transition-colors'
              >
                <MessageCircle size={20} />
                <div className='hidden lg:block'>
                  <p className='text-xs text-gray-400'>Precisa de ajuda?</p>
                  <p className='font-medium text-xs'>FALE CONOSCO</p>
                </div>
              </Link>

              {isLoggedIn ? (
                <Link
                  href={accountHref}
                  className='hidden sm:flex items-center gap-2 text-sm text-gray-600 hover:text-brand transition-colors'
                >
                  <div className='w-8 h-8 bg-brand text-white rounded-full flex items-center justify-center text-xs font-bold'>
                    {firstName.charAt(0).toUpperCase()}
                  </div>
                  <div className='hidden lg:block'>
                    <p className='text-xs text-gray-400'>Olá, {firstName}!</p>
                    <p className='font-medium text-xs'>
                      {isAdmin ? 'PAINEL ADMIN' : 'MINHA CONTA'}
                    </p>
                  </div>
                </Link>
              ) : (
                <Link
                  href='/login'
                  className='hidden sm:flex items-center gap-2 text-sm text-gray-600 hover:text-brand transition-colors'
                >
                  <User size={20} />
                  <div className='hidden lg:block'>
                    <p className='text-xs text-gray-400'>
                      Olá, seja bem vindo!
                    </p>
                    <p className='font-medium text-xs'>ENTRAR | CADASTRE-SE</p>
                  </div>
                </Link>
              )}
              <WishlistIcon />
              <CartIcon />
            </div>
          </div>

          <form onSubmit={handleSearch} className='md:hidden pb-3'>
            <div className='relative'>
              <input
                type='text'
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder='O que você procura?'
                className='w-full pl-4 pr-12 py-2 border-2 border-gray-300 rounded-lg focus:outline-none focus:border-brand text-sm'
              />
              <button
                type='submit'
                className='absolute right-0 top-0 h-full px-3 bg-brand text-white rounded-r-lg'
                aria-label='Buscar'
              >
                <Search size={16} />
              </button>
            </div>
          </form>
        </div>

        {/* ═══ CATEGORY NAV BAR WITH MEGA-MENU ═══ */}
        <nav className='bg-chumbo hidden md:block relative'>
          <div className='max-w-7xl mx-auto px-4'>
            <div className='flex items-center'>
              {/* Espaçador espelhando o CTA — mantém as categorias
                  visualmente centradas em ecrãs largos */}
              <div
                className='hidden xl:block w-[190px] shrink-0'
                aria-hidden='true'
              />
              <ul className='flex items-center justify-center gap-0 flex-1 min-w-0'>
                {navItems.map((cat, idx) => {
                  const menuKey = cat.slug ?? cat.href;
                  const subcategories = getSubcategories(cat._id);
                  const hasSubmenu = subcategories.length > 0;
                  const isActive = activeMenu === menuKey;
                  const showDropdown = isActive && hasSubmenu;
                  // Alinhar à direita nas 2 últimas para não cortar nas bordas
                  const alignRight = idx >= navItems.length - 2;
                  const menuWidth =
                    (cat.slug && MEGA_MENU_WIDTHS[cat.slug]) ||
                    DEFAULT_MENU_WIDTH;
                  const promo = buildPromo(cat);

                  return (
                    <li
                      key={cat.href}
                      className='relative'
                      onMouseEnter={() =>
                        hasSubmenu && handleMouseEnter(menuKey)
                      }
                      onMouseLeave={handleMouseLeave}
                    >
                      <Link
                        href={cat.href}
                        className={`flex items-center gap-1 px-4 py-3 text-sm font-medium transition-colors ${
                          cat.highlight
                            ? 'text-brand hover:text-white'
                            : isActive
                              ? 'text-white bg-chumbo-light'
                              : 'text-gray-300 hover:text-white hover:bg-chumbo-light'
                        }`}
                      >
                        {cat.label}
                        {hasSubmenu && (
                          <ChevronDown
                            size={12}
                            className={`opacity-50 transition-transform ${isActive ? 'rotate-180' : ''}`}
                          />
                        )}
                      </Link>

                      {/* Dropdown ancorado ao botão */}
                      {showDropdown && (
                        <div
                          className={`absolute top-full bg-white border-t-2 border-brand shadow-2xl rounded-b-lg overflow-hidden ${
                            alignRight ? 'right-0' : 'left-0'
                          }`}
                          style={{ width: `${menuWidth}px` }}
                        >
                          <div className='p-6'>
                            <MegaMenuContent
                              categorySlug={cat.slug ?? ''}
                              subcategories={subcategories}
                              promo={promo}
                              onLinkClick={closeMega}
                            />
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>

              {/* v4: CTA Seja um Revendedor — botão contrastante, destacado
                  dos links de navegação, no extremo direito (caminho do olhar) */}
              <Link
                href='/revendedores'
                className='shrink-0 inline-flex items-center gap-1.5 bg-brand text-white text-xs font-bold uppercase tracking-wide px-3.5 py-2 my-1 rounded-md hover:bg-brand-dark transition-colors'
              >
                <Store size={14} />
                <span className='hidden lg:inline'>Seja um Revendedor</span>
                <span className='lg:hidden'>Revenda</span>
              </Link>
            </div>
          </div>
        </nav>
      </header>

      {/* ═══ MOBILE MENU ═══ */}
      {mobileMenuOpen && (
        <div className='fixed inset-0 z-40 md:hidden'>
          <div
            className='absolute inset-0 bg-black/50'
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className='absolute left-0 top-0 bottom-0 w-72 bg-white shadow-xl overflow-y-auto'>
            <div className='p-4 border-b bg-chumbo'>
              <p className='text-white font-bold font-[family-name:var(--font-original-surfer)]'>
                PRO-LITE
              </p>
              <p className='text-gray-400 text-xs'>
                Equipamentos de Surf desde 1984
              </p>
            </div>

            {isLoggedIn && (
              <div className='p-4 border-b border-gray-100 bg-brand-50'>
                <Link
                  href={accountHref}
                  onClick={() => setMobileMenuOpen(false)}
                  className='flex items-center gap-3'
                >
                  <div className='w-9 h-9 bg-brand text-white rounded-full flex items-center justify-center text-sm font-bold'>
                    {firstName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className='text-sm font-medium text-gray-900'>
                      Olá, {firstName}!
                    </p>
                    <p className='text-xs text-brand'>
                      {isAdmin ? 'Painel Admin' : 'Minha Conta'}
                    </p>
                  </div>
                </Link>
              </div>
            )}

            <nav className='py-2'>
              {navItems.map(cat => {
                const menuKey = cat.slug ?? cat.href;
                const subcategories = getSubcategories(cat._id);
                const hasSubmenu = subcategories.length > 0;
                const isExpanded = expandedMobile === menuKey;

                return (
                  <div key={cat.href}>
                    <div className='flex items-center border-b border-gray-100'>
                      <Link
                        href={cat.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex-1 px-4 py-3 text-sm font-medium ${
                          cat.highlight
                            ? 'text-brand'
                            : 'text-gray-700 hover:text-brand'
                        } hover:bg-gray-50`}
                      >
                        {cat.label}
                      </Link>
                      {hasSubmenu && (
                        <button
                          onClick={() =>
                            setExpandedMobile(isExpanded ? null : menuKey)
                          }
                          className='px-4 py-3 text-gray-400'
                          aria-label={`Expandir ${cat.label}`}
                        >
                          <ChevronDown
                            size={14}
                            className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                          />
                        </button>
                      )}
                    </div>
                    {isExpanded && subcategories.length > 0 && (
                      <div className='bg-gray-50'>
                        {subcategories.map(sub => (
                          <Link
                            key={sub._id}
                            href={`/categoria/${sub.slug}`}
                            onClick={() => setMobileMenuOpen(false)}
                            className='block pl-8 pr-4 py-2.5 text-sm text-gray-500 hover:text-brand border-b border-gray-100'
                          >
                            {sub.name}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              {/* v4: CTA Seja um Revendedor + Fale Conosco no menu mobile */}
              <div className='border-t border-gray-200 mt-2 pt-2'>
                <Link
                  href='/revendedores'
                  onClick={() => setMobileMenuOpen(false)}
                  className='flex items-center gap-2 mx-4 my-2 px-4 py-3 text-sm font-bold text-white bg-brand rounded-md hover:bg-brand-dark transition-colors'
                >
                  <Store size={16} />
                  Seja um Revendedor
                </Link>
                <Link
                  href='/contato'
                  onClick={() => setMobileMenuOpen(false)}
                  className='flex items-center gap-2 px-4 py-3 text-sm text-gray-700 hover:bg-gray-50'
                >
                  <MessageCircle size={16} className='text-gray-400' />
                  Fale Conosco
                </Link>
              </div>
              {!isLoggedIn && (
                <div className='border-t border-gray-200 pt-2'>
                  <Link
                    href='/login'
                    onClick={() => setMobileMenuOpen(false)}
                    className='block px-4 py-3 text-sm text-gray-700 hover:bg-gray-50'
                  >
                    Entrar / Cadastre-se
                  </Link>
                </div>
              )}
            </nav>
          </div>
        </div>
      )}
    </>
  );
}

// ═══════════════════════════════════════════════════════════════
// COMPONENTE INTERNO: Conteúdo do Mega-Menu
// ═══════════════════════════════════════════════════════════════

interface MegaMenuContentProps {
  categorySlug: string;
  subcategories: Category[];
  promo?: MegaPromo;
  onLinkClick: () => void;
}

// Labels customizados por slug (categorias novas usam o default).
const SECTION_HEADERS: Record<string, string> = {
  pranchas: 'Por tipo',
  quilhas: 'Por sistema',
  wetsuits: 'Por tipo',
  capas: 'Por modelo',
  decks: 'Por modelo',
  leashes: 'Por modelo',
};

function MegaMenuContent({
  categorySlug,
  subcategories,
  promo,
  onLinkClick,
}: MegaMenuContentProps) {
  if (subcategories.length === 0) {
    return (
      <div className='py-4'>
        <p className='text-sm text-gray-500'>
          Nenhuma subcategoria disponível.
        </p>
      </div>
    );
  }

  const sectionHeader = SECTION_HEADERS[categorySlug] || 'Categorias';
  const hasPromo = !!promo;

  const needsTwoColumns = subcategories.length > 5;
  const columns: Category[][] = [];

  if (needsTwoColumns) {
    const half = Math.ceil(subcategories.length / 2);
    columns.push(subcategories.slice(0, half));
    columns.push(subcategories.slice(half));
  } else {
    columns.push(subcategories);
  }

  let linksColSpan = '';
  let promoColSpan = '';

  if (hasPromo) {
    if (needsTwoColumns) {
      linksColSpan = 'col-span-6';
      promoColSpan = 'col-span-6';
    } else {
      linksColSpan = 'col-span-5';
      promoColSpan = 'col-span-7';
    }
  }

  return (
    <div className={hasPromo ? 'grid grid-cols-12 gap-5' : ''}>
      {/* ═══ COLUNA(S) DE LINKS ═══ */}
      <div
        className={`${linksColSpan} ${
          needsTwoColumns ? 'grid grid-cols-2 gap-5' : ''
        }`}
      >
        {columns.map((column, ci) => (
          <div key={ci}>
            {ci === 0 && (
              <h3 className='text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-3 pb-2 border-b border-gray-100'>
                {sectionHeader}
              </h3>
            )}
            {ci > 0 && <div className='h-[29px]' aria-hidden='true' />}

            <ul className='space-y-0'>
              {column.map(sub => (
                <li key={sub._id}>
                  <Link
                    href={`/categoria/${sub.slug}`}
                    onClick={onLinkClick}
                    className='group flex items-center justify-between py-1.5 text-sm text-gray-700 hover:text-brand transition-colors'
                  >
                    <span className='border-b border-transparent group-hover:border-brand transition-colors'>
                      {sub.name}
                    </span>
                    <ArrowRight
                      size={12}
                      className='opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-brand flex-shrink-0 ml-2'
                    />
                  </Link>
                </li>
              ))}
            </ul>

            {ci === columns.length - 1 && categorySlug && (
              <Link
                href={`/categoria/${categorySlug}`}
                onClick={onLinkClick}
                className='inline-flex items-center gap-1.5 mt-3 pt-3 border-t border-gray-100 text-[11px] font-bold text-brand hover:text-brand-dark uppercase tracking-wide transition-colors'
              >
                Ver todos
                <ArrowRight size={12} />
              </Link>
            )}
          </div>
        ))}
      </div>

      {/* ═══ COLUNA DE IMAGEM PROMO ═══ */}
      {hasPromo && promo && (
        <div className={promoColSpan}>
          <Link
            href={categorySlug ? `/categoria/${categorySlug}` : '#'}
            onClick={onLinkClick}
            className='group relative block rounded-lg overflow-hidden bg-gray-100 aspect-[4/3]'
          >
            <Image
              src={promo.image}
              alt={promo.title}
              fill
              sizes='320px'
              className='object-cover group-hover:scale-105 transition-transform duration-500'
            />
            <div className='absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent' />
            <div className='absolute inset-x-0 bottom-0 p-4 text-white'>
              {promo.subtitle && (
                <p className='text-[10px] uppercase tracking-widest opacity-90 mb-1'>
                  {promo.subtitle}
                </p>
              )}
              <h4 className='text-base font-bold mb-2.5 leading-tight'>
                {promo.title}
              </h4>
              <span className='inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide bg-brand text-white px-2.5 py-1.5 rounded group-hover:bg-white group-hover:text-brand transition-colors'>
                {promo.cta}
                <ArrowRight size={11} />
              </span>
            </div>
          </Link>
        </div>
      )}
    </div>
  );
}
