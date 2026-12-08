// 📄 src/app/(institutional)/locacao/RentalPageClient.tsx
// "Aluguel de capa sarcófago" — landing + reserva numa só página.
//
// Estrutura: hero → comprar × alugar → RESERVA (1. capa · 2. período e
// retirada · 3. seus dados, com resumo fixo à direita) → como funciona →
// incluso e condições → acessórios → FAQ → chamada final.
//
// • Sem pagamento online: o pedido vai para POST /api/rentals (status
//   pending); a equipe confirma pelo WhatsApp e cobra na retirada.
// • Preço = diária × dias (servidor recalcula). Períodos 10/15/20 ou mais.
// • Disponibilidade verificada ao mudar capa/data/período
//   (GET /api/rentals/availability) — o POST volta a verificar.
// • Utilizador logado: nome e e-mail preenchidos.
// • ?capa=<slug> pré-seleciona a capa.
'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  Home,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  Plane,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  Waves,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  company,
  getFormattedAddress,
  getWhatsAppUrl,
} from '@/lib/config/company';
import { getRentalFaq } from '@/lib/rental/content';
import {
  addDays,
  brl,
  earliestPickup,
  formatRentalDate,
  formatRentalDateLong,
  parseISODate,
  rentalInstallment,
  rentalTotal,
  toISODate,
  RENTAL_MAX_DAYS,
  RENTAL_PERIODS,
} from '@/lib/rental/pricing';
import type { RentalItemDTO } from '@/lib/types/rental';
import { isValidEmail, isValidPhone } from '@/lib/utils/validators';

// ───────────────────────── helpers ─────────────────────────

const maskPhone = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 10)
    return d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2');
  return d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
};

const inputCls =
  'w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-brand';
const labelCls = 'mb-1.5 block text-sm font-medium text-gray-700';

type Availability = 'idle' | 'checking' | 'available' | 'unavailable';

// Ilustração usada quando a capa ainda não tem foto no admin
function BoardBagArt({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 320 140'
      className={className}
      aria-hidden='true'
      xmlns='http://www.w3.org/2000/svg'
    >
      <defs>
        <linearGradient id='bagFill' x1='0' y1='0' x2='0' y2='1'>
          <stop offset='0%' stopColor='#3d4047' />
          <stop offset='100%' stopColor='#1e2024' />
        </linearGradient>
      </defs>
      <path
        d='M18 70 C 40 22, 230 18, 300 58 C 312 66, 312 74, 300 82 C 230 122, 40 118, 18 70 Z'
        fill='url(#bagFill)'
      />
      <path
        d='M30 70 C 60 36, 220 32, 290 66'
        fill='none'
        stroke='#1e90ff'
        strokeWidth='3'
        strokeDasharray='6 6'
      />
      <rect x='120' y='34' width='70' height='10' rx='5' fill='#1e90ff' />
      <path
        d='M30 74 C 60 106, 220 108, 290 76'
        fill='none'
        stroke='#ffffff22'
        strokeWidth='2'
      />
      <text
        x='150'
        y='82'
        textAnchor='middle'
        fill='#ffffff'
        fontSize='18'
        fontWeight='900'
        fontFamily='Arial, sans-serif'
        letterSpacing='2'
      >
        PRO-LITE
      </text>
    </svg>
  );
}

function ItemImage({
  item,
  className = '',
  sizes,
  priority,
}: {
  item: RentalItemDTO;
  className?: string;
  sizes: string;
  priority?: boolean;
}) {
  const src = item.images[0];
  if (!src) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-brand-50 to-gray-100 ${className}`}
      >
        <BoardBagArt className='w-4/5' />
      </div>
    );
  }
  return (
    <div className={`relative overflow-hidden bg-gray-50 ${className}`}>
      <Image
        src={src}
        alt={item.name}
        fill
        sizes={sizes}
        priority={priority}
        className='object-contain p-2'
      />
    </div>
  );
}

function SectionTitle({
  eyebrow,
  title,
  text,
  center,
}: {
  eyebrow?: string;
  title: string;
  text?: string;
  center?: boolean;
}) {
  return (
    <div className={`mb-8 max-w-2xl ${center ? 'mx-auto text-center' : ''}`}>
      {eyebrow && (
        <p className='mb-2 text-xs font-bold uppercase tracking-widest text-brand'>
          {eyebrow}
        </p>
      )}
      <h2 className='text-2xl font-black leading-tight text-gray-900 md:text-4xl'>
        {title}
      </h2>
      {text && <p className='mt-3 text-gray-600 md:text-lg'>{text}</p>}
    </div>
  );
}

const STEPS = [
  {
    icon: ShoppingBag,
    title: 'Faça o pedido no site',
    text: 'Escolha a capa, o período e o dia em que quer retirar.',
  },
  {
    icon: MessageCircle,
    title: 'Combinamos as datas',
    text: 'A equipe chama você no WhatsApp para agendar retirada e devolução.',
  },
  {
    icon: Store,
    title: 'Retire na loja',
    text: 'Busque a capa no nosso endereço no dia combinado.',
  },
  {
    icon: Plane,
    title: 'Faça a sua surf trip',
    text: 'Pranchas protegidas no carro, no avião e no aeroporto.',
  },
  {
    icon: Home,
    title: 'Devolva a capa',
    text: 'Entregue no nosso endereço no dia combinado. Simples e fácil!',
  },
];

const ACCESSORIES = [
  { label: 'Leashes', href: '/categoria/leashes' },
  { label: 'Decks', href: '/categoria/decks' },
  { label: 'Quilhas', href: '/categoria/quilhas' },
  { label: 'Parafina e acessórios', href: '/categoria/acessorios' },
];

// ───────────────────────── página ─────────────────────────

export default function RentalPageClient({
  items,
}: {
  items: RentalItemDTO[];
}) {
  const searchParams = useSearchParams();
  const { data: session } = useSession();

  const initialItem =
    items.find(i => i.slug === searchParams.get('capa')) ?? items[0] ?? null;

  const [itemId, setItemId] = useState<string>(initialItem?._id ?? '');
  const [days, setDays] = useState<number>(
    Math.max(RENTAL_PERIODS[0], initialItem?.minDays ?? 0),
  );
  const [customDays, setCustomDays] = useState(false);
  const minPickupISO = useMemo(() => toISODate(earliestPickup()), []);
  const [pickupISO, setPickupISO] = useState('');
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    destination: '',
    message: '',
    website_url: '', // honeypot
  });
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [availability, setAvailability] = useState<Availability>('idle');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<null | {
    code: string;
    total: number;
    pickupDate: string;
    returnDate: string;
  }>(null);

  const item = items.find(i => i._id === itemId) ?? null;
  const cheapest = items.reduce<RentalItemDTO | null>(
    (min, i) => (!min || i.dailyRate < min.dailyRate ? i : min),
    null,
  );
  const fromDaily = cheapest?.dailyRate ?? 18;
  const minDays = item?.minDays ?? RENTAL_PERIODS[0];
  const deposit = item?.deposit ?? cheapest?.deposit ?? 2500;

  // Pré-preencher com a conta
  useEffect(() => {
    const u = session?.user;
    if (!u) return;
    setForm(f => ({
      ...f,
      name: f.name || u.name || '',
      email: f.email || u.email || '',
    }));
  }, [session?.user]);

  // Período nunca abaixo do mínimo da capa escolhida
  useEffect(() => {
    if (days < minDays) setDays(minDays);
  }, [minDays, days]);

  const pickup = parseISODate(pickupISO);
  const returnDate = pickup ? addDays(pickup, days) : null;
  const total = item ? rentalTotal(item.dailyRate, days) : 0;
  const inst = item
    ? rentalInstallment(total, item.maxInstallments)
    : { count: 1, value: total };

  // Disponibilidade (debounce)
  useEffect(() => {
    if (!itemId || !pickupISO || !parseISODate(pickupISO)) {
      setAvailability('idle');
      return;
    }
    setAvailability('checking');
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const qs = new URLSearchParams({
          itemId,
          pickupDate: pickupISO,
          days: String(days),
        });
        const res = await fetch(`/api/rentals/availability?${qs}`, {
          signal: ctrl.signal,
        });
        const data = await res.json();
        setAvailability(data.available === false ? 'unavailable' : 'available');
      } catch {
        if (!ctrl.signal.aborted) setAvailability('idle');
      }
    }, 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [itemId, pickupISO, days]);

  const set = (key: keyof typeof form, value: string) =>
    setForm(f => ({ ...f, [key]: value }));

  const scrollToBooking = () =>
    document
      .getElementById('reservar')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const pickItem = (id: string) => {
    setItemId(id);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item) return toast.error('Escolha uma capa.');
    if (!pickup) return toast.error('Escolha a data de retirada.');
    if (pickupISO < minPickupISO)
      return toast.error('A retirada precisa de pelo menos 2 dias de antecedência.');
    if (availability === 'unavailable')
      return toast.error('Esta capa está reservada nessas datas.');
    if (form.name.trim().length < 3) return toast.error('Informe o seu nome.');
    if (!isValidEmail(form.email.trim())) return toast.error('E-mail inválido.');
    if (!isValidPhone(form.phone))
      return toast.error('Informe o WhatsApp com DDD.');
    if (!acceptedTerms)
      return toast.error('Aceite as condições de locação para continuar.');

    setSending(true);
    try {
      const res = await fetch('/api/rentals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId: item._id,
          days,
          pickupDate: pickupISO,
          ...form,
          acceptedTerms: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        if (res.status === 409) setAvailability('unavailable');
        toast.error(data.error || 'Não foi possível enviar o pedido.');
        return;
      }
      setDone({
        code: data.code,
        total: data.total,
        pickupDate: data.pickupDate,
        returnDate: data.returnDate,
      });
      requestAnimationFrame(scrollToBooking);
    } catch {
      toast.error('Falha de conexão. Tente novamente.');
    } finally {
      setSending(false);
    }
  };

  const faq = getRentalFaq(deposit);
  const waGeneral = getWhatsAppUrl(
    'Olá! Tenho interesse no aluguel de capa sarcófago da Pro-Lite.',
  );
  const buySavings = 2000 - rentalTotal(fromDaily, 10);

  return (
    <main className='bg-gray-50'>
      {/* ═══════════════ HERO ═══════════════ */}
      <section className='relative isolate overflow-hidden bg-chumbo-dark text-white'>
        {/* Só a metade esquerda do banner (carro + capa): o texto do
            banner fica fora do enquadramento */}
        <div className='absolute inset-y-0 right-0 -z-20 w-full md:w-[58%]'>
          <Image
            src='/images/banner_capas.jpg'
            alt=''
            fill
            priority
            sizes='(min-width: 768px) 58vw, 100vw'
            className='object-cover object-left opacity-50 md:opacity-80'
          />
        </div>
        <div className='absolute inset-0 -z-10 bg-gradient-to-r from-chumbo-dark via-chumbo-dark/95 to-chumbo-dark/40 md:via-45% md:to-transparent' />
        <div className='mx-auto max-w-6xl px-4 py-14 md:py-24'>
          <nav className='mb-6 text-xs text-gray-400'>
            <Link href='/' className='hover:text-white'>
              Início
            </Link>
            <span className='mx-2'>/</span>
            <span className='text-gray-200'>Aluguel de capa sarcófago</span>
          </nav>

          <p className='mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold backdrop-blur'>
            <span className='rounded-full bg-brand px-2 py-0.5 text-[10px] font-black uppercase tracking-wider'>
              Novo
            </span>
            Aluguel de capas para surf trip
          </p>
          <h1 className='max-w-3xl text-4xl font-black leading-[1.05] md:text-6xl'>
            Alugue o sarcófago.
            <span className='block text-brand-300'>Gaste na trip.</span>
          </h1>
          <p className='mt-5 max-w-xl text-base text-gray-300 md:text-lg'>
            A proteção de uma capa sarcófago Pro-Lite para as suas pranchas no
            carro, no avião e no aeroporto, sem gastar o preço de uma nova.
            O que sobra vira mais dias de viagem.
          </p>

          <div className='mt-8 flex flex-wrap items-end gap-x-8 gap-y-5'>
            <div>
              <p className='text-xs uppercase tracking-widest text-gray-400'>
                A partir de
              </p>
              <p className='text-4xl font-black'>
                {brl(fromDaily)}
                <span className='text-lg font-semibold text-gray-300'>/dia</span>
              </p>
            </div>
            <div className='flex flex-wrap gap-3'>
              <button
                type='button'
                onClick={scrollToBooking}
                className='inline-flex items-center gap-2 rounded-full bg-brand px-7 py-3.5 font-bold text-white shadow-lg shadow-brand/30 transition hover:bg-brand-dark'
              >
                Reservar minha capa <ArrowRight size={18} />
              </button>
              <a
                href={waGeneral}
                target='_blank'
                rel='noopener noreferrer'
                className='inline-flex items-center gap-2 rounded-full border border-white/25 px-6 py-3.5 font-semibold text-white transition hover:bg-white/10'
              >
                <MessageCircle size={18} /> Tirar dúvidas
              </a>
            </div>
          </div>

          <ul className='mt-10 flex flex-wrap gap-x-6 gap-y-3 text-sm text-gray-200'>
            {[
              { icon: CalendarDays, t: '10, 15, 20 dias ou mais' },
              { icon: ShieldCheck, t: 'Seguro contra avarias incluso' },
              { icon: MapPin, t: `Retirada em ${company.address.city}` },
            ].map(c => (
              <li key={c.t} className='flex items-center gap-2'>
                <c.icon size={16} className='text-brand-300' /> {c.t}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ═══════════════ COMPRAR × ALUGAR ═══════════════ */}
      <section className='mx-auto max-w-6xl px-4 py-16 md:py-20'>
        <SectionTitle
          eyebrow='Por que alugar'
          title='Quantas trips por ano você faz?'
          text='Para a maioria dos surfistas é uma. Um sarcófago novo de boa marca custa quase o preço de uma prancha e passa o resto do ano ocupando espaço em casa.'
        />
        <div className='grid gap-4 md:grid-cols-2'>
          <div className='rounded-3xl border border-gray-200 bg-white p-6 md:p-8'>
            <p className='text-sm font-semibold text-gray-500'>
              Comprar um sarcófago novo
            </p>
            <p className='mt-2 text-3xl font-black text-gray-400 line-through decoration-2'>
              R$ 2.000 a R$ 3.500
            </p>
            <ul className='mt-6 space-y-3 text-sm text-gray-600'>
              {[
                'Usado poucas vezes por ano',
                'Ocupa muito espaço, sobretudo em apartamento',
                'Dinheiro que podia ir para a viagem',
              ].map(t => (
                <li key={t} className='flex gap-2'>
                  <XCircle size={18} className='shrink-0 text-gray-300' /> {t}
                </li>
              ))}
            </ul>
          </div>
          <div className='relative overflow-hidden rounded-3xl bg-chumbo p-6 text-white md:p-8'>
            <div className='pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand/30 blur-3xl' />
            <p className='text-sm font-semibold text-brand-300'>
              Alugar na Pro-Lite
            </p>
            <p className='mt-2 text-3xl font-black'>
              10 dias por {brl(rentalTotal(fromDaily, 10))}
            </p>
            <ul className='mt-6 space-y-3 text-sm text-gray-200'>
              {[
                'Mesma proteção para as suas pranchas',
                'Seguro contra avarias incluso',
                'Nada para guardar em casa depois',
              ].map(t => (
                <li key={t} className='flex gap-2'>
                  <CheckCircle2 size={18} className='shrink-0 text-brand-300' />{' '}
                  {t}
                </li>
              ))}
            </ul>
            {buySavings > 0 && (
              <p className='mt-6 rounded-2xl bg-white/10 px-4 py-3 text-sm'>
                <CircleDollarSign size={16} className='mr-1 inline -translate-y-px text-brand-300' />
                Pelo menos <strong>{brl(buySavings)}</strong> a mais para
                gastar na trip.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* ═══════════════ RESERVA ═══════════════ */}
      <section
        id='reservar'
        className='scroll-mt-24 border-y border-gray-200 bg-white py-16 md:py-20'
      >
        <div className='mx-auto max-w-6xl px-4'>
          {done && item ? (
            <SuccessCard
              item={item}
              done={done}
              days={days}
              name={form.name}
              whatsappUrl={getWhatsAppUrl(
                `Olá! Acabei de fazer o pedido de locação ${done.code} no site.`,
              )}
            />
          ) : items.length === 0 ? (
            <div className='mx-auto max-w-2xl rounded-3xl bg-gray-50 p-8 text-center md:p-12'>
              <Waves className='mx-auto mb-4 text-brand' size={40} />
              <h2 className='text-2xl font-black text-gray-900'>
                As capas para locação estão chegando
              </h2>
              <p className='mt-3 text-gray-600'>
                Estamos preparando os modelos. Já quer reservar para a sua
                trip? Fale com a gente pelo WhatsApp.
              </p>
              <a
                href={waGeneral}
                target='_blank'
                rel='noopener noreferrer'
                className='mt-6 inline-flex items-center gap-2 rounded-full bg-[#25D366] px-6 py-3 font-bold text-white hover:bg-[#1ebe5b]'
              >
                <MessageCircle size={18} /> Reservar pelo WhatsApp
              </a>
            </div>
          ) : (
            <>
              <SectionTitle
                eyebrow='Reserva'
                title='Monte a sua locação'
                text='Escolha a capa, o período e o dia da retirada. Nada é cobrado agora: confirmamos tudo com você pelo WhatsApp.'
              />
              <form
                onSubmit={handleSubmit}
                noValidate
                className='grid gap-8 lg:grid-cols-[1fr_360px]'
              >
                <div className='space-y-10'>
                  {/* honeypot */}
                  <div
                    className='absolute -left-[9999px] opacity-0'
                    aria-hidden='true'
                  >
                    <label htmlFor='website_url'>Não preencha</label>
                    <input
                      id='website_url'
                      tabIndex={-1}
                      autoComplete='off'
                      value={form.website_url}
                      onChange={e => set('website_url', e.target.value)}
                    />
                  </div>

                  {/* 1. Capa */}
                  <fieldset>
                    <StepLegend n={1} title='Escolha a capa' />
                    <div
                      role='radiogroup'
                      aria-label='Capas disponíveis'
                      className={`grid gap-4 ${items.length > 1 ? 'sm:grid-cols-2' : ''}`}
                    >
                      {items.map(i => {
                        const active = i._id === itemId;
                        return (
                          <button
                            key={i._id}
                            type='button'
                            role='radio'
                            aria-checked={active}
                            onClick={() => pickItem(i._id)}
                            className={`group relative overflow-hidden rounded-2xl border-2 bg-white text-left transition ${
                              active
                                ? 'border-brand shadow-lg shadow-brand/10'
                                : 'border-gray-200 hover:border-gray-300'
                            } ${items.length === 1 ? 'sm:grid sm:grid-cols-[220px_1fr]' : ''}`}
                          >
                            <ItemImage
                              item={i}
                              sizes='(min-width: 640px) 320px, 100vw'
                              className='aspect-[16/9] sm:aspect-auto sm:min-h-40'
                            />
                            <div className='p-4 md:p-5'>
                              <div className='flex items-start justify-between gap-3'>
                                <h3 className='font-black text-gray-900'>
                                  {i.name}
                                </h3>
                                <span
                                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition ${
                                    active
                                      ? 'border-brand bg-brand text-white'
                                      : 'border-gray-300'
                                  }`}
                                >
                                  {active && <Check size={14} strokeWidth={3} />}
                                </span>
                              </div>
                              {i.shortDescription && (
                                <p className='mt-1 text-sm text-gray-500'>
                                  {i.shortDescription}
                                </p>
                              )}
                              <div className='mt-3 flex flex-wrap gap-2 text-xs'>
                                <span className='rounded-full bg-gray-100 px-2.5 py-1 font-medium text-gray-700'>
                                  Até {i.boardCapacity}{' '}
                                  {i.boardCapacity === 1 ? 'prancha' : 'pranchas'}
                                </span>
                                {i.maxBoardSize && (
                                  <span className='rounded-full bg-gray-100 px-2.5 py-1 font-medium text-gray-700'>
                                    Pranchas até {i.maxBoardSize}
                                  </span>
                                )}
                                <span className='rounded-full bg-gray-100 px-2.5 py-1 font-medium text-gray-700'>
                                  {i.hasWheels ? 'Com rodinhas' : 'Sem rodinhas'}
                                </span>
                              </div>
                              <p className='mt-4 text-sm text-gray-500'>
                                <span className='text-2xl font-black text-gray-900'>
                                  {brl(i.dailyRate)}
                                </span>
                                /dia
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {item && (item.features.length > 0 || item.description) && (
                      <details className='group mt-4 rounded-2xl border border-gray-200 bg-gray-50 px-5 py-4'>
                        <summary className='flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-gray-900'>
                          Detalhes da {item.name}
                          <ChevronDown
                            size={18}
                            className='transition group-open:rotate-180'
                          />
                        </summary>
                        {item.features.length > 0 && (
                          <ul className='mt-4 grid gap-2 sm:grid-cols-2'>
                            {item.features.map(f => (
                              <li
                                key={f}
                                className='flex gap-2 text-sm text-gray-700'
                              >
                                <Check
                                  size={16}
                                  className='mt-0.5 shrink-0 text-brand'
                                />
                                {f}
                              </li>
                            ))}
                          </ul>
                        )}
                        {item.description && (
                          <div className='mt-4 space-y-3 text-sm leading-relaxed text-gray-600'>
                            {item.description
                              .split(/\n\s*\n/)
                              .map((p, idx) => (
                                <p key={idx}>{p}</p>
                              ))}
                          </div>
                        )}
                      </details>
                    )}
                  </fieldset>

                  {/* 2. Período e retirada */}
                  <fieldset>
                    <StepLegend n={2} title='Período e retirada' />
                    <p className={labelCls}>Quantos dias?</p>
                    <div className='flex flex-wrap gap-2'>
                      {RENTAL_PERIODS.filter(p => p >= minDays).map(p => {
                        const active = !customDays && days === p;
                        return (
                          <button
                            key={p}
                            type='button'
                            onClick={() => {
                              setCustomDays(false);
                              setDays(p);
                            }}
                            aria-pressed={active}
                            className={`min-w-[104px] rounded-2xl border-2 px-4 py-3 text-left transition ${
                              active
                                ? 'border-brand bg-brand-50'
                                : 'border-gray-200 bg-white hover:border-gray-300'
                            }`}
                          >
                            <span className='block text-lg font-black text-gray-900'>
                              {p} dias
                            </span>
                            {item && (
                              <span className='block text-xs text-gray-500'>
                                {brl(rentalTotal(item.dailyRate, p))}
                              </span>
                            )}
                          </button>
                        );
                      })}
                      <button
                        type='button'
                        onClick={() => {
                          setCustomDays(true);
                          setDays(d =>
                            Math.max(
                              d,
                              RENTAL_PERIODS[RENTAL_PERIODS.length - 1] + 1,
                              minDays,
                            ),
                          );
                        }}
                        aria-pressed={customDays}
                        className={`min-w-[104px] rounded-2xl border-2 px-4 py-3 text-left transition ${
                          customDays
                            ? 'border-brand bg-brand-50'
                            : 'border-gray-200 bg-white hover:border-gray-300'
                        }`}
                      >
                        <span className='block text-lg font-black text-gray-900'>
                          + dias
                        </span>
                        <span className='block text-xs text-gray-500'>
                          você escolhe
                        </span>
                      </button>
                    </div>

                    {customDays && (
                      <div className='mt-4 inline-flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-2'>
                        <button
                          type='button'
                          onClick={() => setDays(d => Math.max(minDays, d - 1))}
                          className='flex h-10 w-10 items-center justify-center rounded-xl bg-gray-100 text-gray-700 hover:bg-gray-200'
                          aria-label='Menos um dia'
                        >
                          <Minus size={16} />
                        </button>
                        <label className='flex items-baseline gap-1'>
                          <span className='sr-only'>Número de dias</span>
                          <input
                            type='number'
                            inputMode='numeric'
                            min={minDays}
                            max={RENTAL_MAX_DAYS}
                            value={days}
                            onChange={e => {
                              const n = Math.floor(Number(e.target.value));
                              if (Number.isFinite(n))
                                setDays(
                                  Math.min(RENTAL_MAX_DAYS, Math.max(1, n)),
                                );
                            }}
                            onBlur={() =>
                              setDays(d => Math.max(minDays, d))
                            }
                            className='w-14 bg-transparent text-center text-xl font-black text-gray-900 outline-none'
                          />
                          <span className='text-sm text-gray-500'>dias</span>
                        </label>
                        <button
                          type='button'
                          onClick={() =>
                            setDays(d => Math.min(RENTAL_MAX_DAYS, d + 1))
                          }
                          className='flex h-10 w-10 items-center justify-center rounded-xl bg-gray-100 text-gray-700 hover:bg-gray-200'
                          aria-label='Mais um dia'
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    )}

                    <div className='mt-6 grid gap-4 sm:grid-cols-2'>
                      <div>
                        <label htmlFor='pickup' className={labelCls}>
                          Data de retirada
                        </label>
                        <input
                          id='pickup'
                          type='date'
                          min={minPickupISO}
                          value={pickupISO}
                          onChange={e => setPickupISO(e.target.value)}
                          className={inputCls}
                          required
                        />
                        <p className='mt-1.5 text-xs text-gray-500'>
                          Com pelo menos 2 dias de antecedência. O horário é
                          combinado pelo WhatsApp.
                        </p>
                      </div>
                      <div>
                        <p className={labelCls}>Devolução</p>
                        <div className='flex min-h-[46px] items-center rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 text-sm text-gray-700'>
                          {returnDate
                            ? formatRentalDateLong(returnDate)
                            : 'Escolha a data de retirada'}
                        </div>
                      </div>
                    </div>

                    <AvailabilityNote state={availability} />
                  </fieldset>

                  {/* 3. Seus dados */}
                  <fieldset>
                    <StepLegend n={3} title='Seus dados' />
                    <div className='grid gap-4 sm:grid-cols-2'>
                      <div className='sm:col-span-2'>
                        <label htmlFor='name' className={labelCls}>
                          Nome completo
                        </label>
                        <input
                          id='name'
                          autoComplete='name'
                          value={form.name}
                          onChange={e => set('name', e.target.value)}
                          className={inputCls}
                          required
                        />
                      </div>
                      <div>
                        <label htmlFor='email' className={labelCls}>
                          E-mail
                        </label>
                        <input
                          id='email'
                          type='email'
                          autoComplete='email'
                          value={form.email}
                          onChange={e => set('email', e.target.value)}
                          className={inputCls}
                          required
                        />
                      </div>
                      <div>
                        <label htmlFor='phone' className={labelCls}>
                          WhatsApp
                        </label>
                        <input
                          id='phone'
                          type='tel'
                          inputMode='tel'
                          autoComplete='tel-national'
                          placeholder='(11) 99999-9999'
                          value={form.phone}
                          onChange={e => set('phone', maskPhone(e.target.value))}
                          className={inputCls}
                          required
                        />
                      </div>
                      <div className='sm:col-span-2'>
                        <label htmlFor='destination' className={labelCls}>
                          Para onde vai a trip?{' '}
                          <span className='font-normal text-gray-400'>
                            (opcional)
                          </span>
                        </label>
                        <input
                          id='destination'
                          placeholder='Ex.: Indonésia, Peru, Fernando de Noronha…'
                          value={form.destination}
                          onChange={e => set('destination', e.target.value)}
                          className={inputCls}
                          maxLength={120}
                        />
                      </div>
                      <div className='sm:col-span-2'>
                        <label htmlFor='message' className={labelCls}>
                          Alguma observação?{' '}
                          <span className='font-normal text-gray-400'>
                            (opcional)
                          </span>
                        </label>
                        <textarea
                          id='message'
                          rows={3}
                          value={form.message}
                          onChange={e => set('message', e.target.value)}
                          className={`${inputCls} resize-y`}
                          maxLength={1000}
                          placeholder='Tamanho das pranchas, melhor horário para retirar…'
                        />
                      </div>
                    </div>
                  </fieldset>
                </div>

                {/* Resumo fixo */}
                <aside className='lg:sticky lg:top-36 lg:self-start'>
                  <div className='overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-xl shadow-gray-200/60'>
                    <div className='bg-chumbo px-5 py-4 text-white'>
                      <p className='text-xs uppercase tracking-widest text-gray-400'>
                        Resumo da locação
                      </p>
                      <p className='mt-1 font-bold'>
                        {item?.name ?? 'Escolha uma capa'}
                      </p>
                    </div>
                    <div className='space-y-4 p-5'>
                      <dl className='space-y-2 text-sm'>
                        <SummaryRow label='Período' value={`${days} dias`} />
                        <SummaryRow
                          label='Retirada'
                          value={pickup ? formatRentalDate(pickup) : '—'}
                        />
                        <SummaryRow
                          label='Devolução'
                          value={returnDate ? formatRentalDate(returnDate) : '—'}
                        />
                        {item && (
                          <SummaryRow
                            label='Diária'
                            value={`${brl(item.dailyRate)} × ${days}`}
                          />
                        )}
                      </dl>
                      <div className='border-t border-dashed border-gray-200 pt-4'>
                        <div className='flex items-end justify-between'>
                          <span className='text-sm font-semibold text-gray-700'>
                            Total
                          </span>
                          <span className='text-3xl font-black text-gray-900'>
                            {brl(total)}
                          </span>
                        </div>
                        {inst.count > 1 && (
                          <p className='mt-1 text-right text-xs text-gray-500'>
                            ou em até {inst.count}x sem juros de{' '}
                            {brl(inst.value)}
                          </p>
                        )}
                      </div>
                      <p className='rounded-2xl bg-brand-50 px-4 py-3 text-xs leading-relaxed text-brand-darker'>
                        <ShieldCheck size={14} className='mr-1 inline -translate-y-px' />
                        Seguro contra avarias incluso. Na retirada é feita
                        uma caução de {brl(deposit)} no cartão, estornada na
                        devolução.
                      </p>

                      <label className='flex cursor-pointer items-start gap-3 text-xs text-gray-600'>
                        <input
                          type='checkbox'
                          checked={acceptedTerms}
                          onChange={e => setAcceptedTerms(e.target.checked)}
                          className='mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-brand focus:ring-brand'
                        />
                        <span>
                          Li e aceito as{' '}
                          <a
                            href='#condicoes'
                            className='font-semibold text-brand underline-offset-2 hover:underline'
                          >
                            condições de locação
                          </a>
                          .
                        </span>
                      </label>

                      <button
                        type='submit'
                        disabled={
                          sending || !item || availability === 'unavailable'
                        }
                        className='flex w-full items-center justify-center gap-2 rounded-full bg-brand px-6 py-4 font-bold text-white shadow-lg shadow-brand/25 transition hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-50'
                      >
                        {sending ? (
                          <>
                            <Loader2 size={18} className='animate-spin' />{' '}
                            Enviando…
                          </>
                        ) : (
                          <>
                            Solicitar reserva <ArrowRight size={18} />
                          </>
                        )}
                      </button>
                      <p className='text-center text-xs text-gray-500'>
                        Nada é cobrado agora.
                      </p>
                    </div>
                  </div>
                </aside>
              </form>
            </>
          )}
        </div>
      </section>

      {/* ═══════════════ COMO FUNCIONA ═══════════════ */}
      <section className='mx-auto max-w-6xl px-4 py-16 md:py-20'>
        <SectionTitle
          eyebrow='Como funciona'
          title='Simples, seguro e rápido'
          center
        />
        <ol className='grid gap-4 sm:grid-cols-2 lg:grid-cols-5'>
          {STEPS.map((s, i) => (
            <li
              key={s.title}
              className='relative rounded-3xl bg-white p-5 shadow-sm ring-1 ring-gray-100'
            >
              <span className='absolute right-5 top-4 text-4xl font-black text-gray-100'>
                {i + 1}
              </span>
              <span className='mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand'>
                <s.icon size={20} />
              </span>
              <h3 className='font-bold text-gray-900'>{s.title}</h3>
              <p className='mt-1 text-sm leading-relaxed text-gray-500'>
                {s.text}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {/* ═══════════════ INCLUSO E CONDIÇÕES ═══════════════ */}
      <section
        id='condicoes'
        className='scroll-mt-24 bg-chumbo py-16 text-white md:py-20'
      >
        <div className='mx-auto grid max-w-6xl gap-10 px-4 lg:grid-cols-[1fr_1.2fr]'>
          <div>
            <p className='mb-2 text-xs font-bold uppercase tracking-widest text-brand-300'>
              Condições gerais
            </p>
            <h2 className='text-2xl font-black leading-tight md:text-4xl'>
              Tudo claro antes de você reservar
            </h2>
            <p className='mt-4 text-gray-300'>
              Retirada e devolução no nosso endereço:
            </p>
            <p className='mt-2 flex items-start gap-2 font-semibold'>
              <MapPin size={18} className='mt-0.5 shrink-0 text-brand-300' />
              {getFormattedAddress()}
            </p>
          </div>
          <ul className='space-y-4'>
            <ConditionCard
              icon={ShieldCheck}
              title='Seguro total incluso'
              text='Cobre avarias em alças, puxadores, zíperes, riscos e arranhões.'
            />
            <ConditionCard
              icon={CircleDollarSign}
              title={`Caução de ${brl(deposit)} por capa`}
              text='Na retirada, como no aluguel de um carro, são feitas duas operações no cartão: a cobrança da locação e a caução, cancelada/estornada automaticamente na devolução. A caução garante o contrato caso a capa não seja devolvida no prazo combinado ou volte danificada sem possibilidade de reparo.'
            />
            <ConditionCard
              icon={CalendarDays}
              title='Datas combinadas com a equipe'
              text='Depois do pedido, a equipe confirma a disponibilidade e agenda com você o dia da retirada e o da devolução.'
            />
            <ConditionCard
              icon={Waves}
              title='Imagens ilustrativas'
              text='Imagens dos produtos meramente ilustrativas. Sujeito à disponibilidade no estoque.'
            />
          </ul>
        </div>
      </section>

      {/* ═══════════════ ACESSÓRIOS ═══════════════ */}
      <section className='mx-auto max-w-6xl px-4 py-16'>
        <div className='flex flex-col items-start justify-between gap-6 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-gray-100 md:flex-row md:items-center md:p-8'>
          <div>
            <h2 className='text-xl font-black text-gray-900 md:text-2xl'>
              Aproveite a retirada para completar o kit da trip
            </h2>
            <p className='mt-1 text-gray-600'>
              Parafina, deck, leash e o que mais faltar, na nossa loja.
            </p>
          </div>
          <div className='flex flex-wrap gap-2'>
            {ACCESSORIES.map(a => (
              <Link
                key={a.href}
                href={a.href}
                className='rounded-full border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 transition hover:border-brand hover:text-brand'
              >
                {a.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════ FAQ ═══════════════ */}
      <section className='mx-auto max-w-3xl px-4 pb-16 md:pb-20'>
        <SectionTitle eyebrow='Dúvidas' title='Perguntas frequentes' center />
        <div className='divide-y divide-gray-200 rounded-3xl bg-white px-6 shadow-sm ring-1 ring-gray-100'>
          {faq.map(f => (
            <details key={f.question} className='group py-5'>
              <summary className='flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-gray-900'>
                {f.question}
                <ChevronDown
                  size={18}
                  className='shrink-0 text-gray-400 transition group-open:rotate-180'
                />
              </summary>
              <p className='mt-3 text-sm leading-relaxed text-gray-600'>
                {f.answer}
              </p>
            </details>
          ))}
        </div>
      </section>

      {/* ═══════════════ CHAMADA FINAL ═══════════════ */}
      {!done && items.length > 0 && (
        <section className='px-4 pb-20'>
          <div className='relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-brand px-6 py-12 text-center text-white md:py-16'>
            <div className='pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-white/10 blur-2xl' />
            <h2 className='text-2xl font-black md:text-4xl'>
              A trip já tem data? A capa também pode ter.
            </h2>
            <p className='mx-auto mt-3 max-w-xl text-brand-50'>
              Reserve em menos de um minuto e combine a retirada pelo
              WhatsApp.
            </p>
            <button
              type='button'
              onClick={scrollToBooking}
              className='mt-8 inline-flex items-center gap-2 rounded-full bg-white px-8 py-4 font-bold text-brand transition hover:bg-brand-50'
            >
              Reservar minha capa <ArrowRight size={18} />
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

// ───────────────────────── subcomponentes ─────────────────────────

function StepLegend({ n, title }: { n: number; title: string }) {
  return (
    <legend className='mb-4 flex items-center gap-3'>
      <span className='flex h-8 w-8 items-center justify-center rounded-full bg-chumbo text-sm font-bold text-white'>
        {n}
      </span>
      <span className='text-lg font-black text-gray-900'>{title}</span>
    </legend>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className='flex items-center justify-between gap-4'>
      <dt className='text-gray-500'>{label}</dt>
      <dd className='text-right font-medium text-gray-900'>
        {value}
      </dd>
    </div>
  );
}

function AvailabilityNote({ state }: { state: Availability }) {
  if (state === 'idle') return null;
  const map = {
    checking: {
      cls: 'bg-gray-50 text-gray-600',
      icon: <Loader2 size={16} className='animate-spin' />,
      text: 'Verificando disponibilidade…',
    },
    available: {
      cls: 'bg-green-50 text-green-700',
      icon: <CheckCircle2 size={16} />,
      text: 'Capa disponível para essas datas.',
    },
    unavailable: {
      cls: 'bg-amber-50 text-amber-800',
      icon: <XCircle size={16} />,
      text: 'Esta capa já está reservada nessas datas. Tente outra data, outro modelo ou fale conosco no WhatsApp.',
    },
  }[state];
  return (
    <p
      role='status'
      className={`mt-4 flex items-start gap-2 rounded-xl px-4 py-3 text-sm ${map.cls}`}
    >
      <span className='mt-0.5 shrink-0'>{map.icon}</span>
      {map.text}
    </p>
  );
}

function ConditionCard({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof ShieldCheck;
  title: string;
  text: string;
}) {
  return (
    <li className='flex gap-4 rounded-2xl bg-white/5 p-5 ring-1 ring-white/10'>
      <span className='flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand/20 text-brand-300'>
        <Icon size={20} />
      </span>
      <div>
        <h3 className='font-bold'>{title}</h3>
        <p className='mt-1 text-sm leading-relaxed text-gray-300'>{text}</p>
      </div>
    </li>
  );
}

function SuccessCard({
  item,
  done,
  days,
  name,
  whatsappUrl,
}: {
  item: RentalItemDTO;
  done: { code: string; total: number; pickupDate: string; returnDate: string };
  days: number;
  name: string;
  whatsappUrl: string;
}) {
  const first = name.trim().split(' ')[0];
  return (
    <div className='mx-auto max-w-2xl overflow-hidden rounded-3xl bg-white shadow-xl ring-1 ring-gray-100'>
      <div className='bg-chumbo px-6 py-10 text-center text-white md:px-10'>
        <span className='mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-500/15 text-green-400'>
          <CheckCircle2 size={36} />
        </span>
        <h2 className='text-2xl font-black md:text-3xl'>
          Pedido enviado{first ? `, ${first}` : ''}!
        </h2>
        <p className='mx-auto mt-2 max-w-md text-gray-300'>
          A nossa equipe vai chamar você no WhatsApp para confirmar a
          disponibilidade e agendar a retirada. Enviamos também um resumo
          para o seu e-mail.
        </p>
        <p className='mt-4 inline-block rounded-full bg-white/10 px-4 py-1.5 font-mono text-sm tracking-wider'>
          {done.code}
        </p>
      </div>
      <div className='p-6 md:p-8'>
        <dl className='space-y-2 text-sm'>
          <SummaryRow label='Capa' value={item.name} />
          <SummaryRow label='Período' value={`${days} dias`} />
          <SummaryRow
            label='Retirada'
            value={formatRentalDateLong(done.pickupDate)}
          />
          <SummaryRow
            label='Devolução'
            value={formatRentalDateLong(done.returnDate)}
          />
          <SummaryRow label='Total' value={brl(done.total)} />
        </dl>
        <a
          href={whatsappUrl}
          target='_blank'
          rel='noopener noreferrer'
          className='mt-8 flex w-full items-center justify-center gap-2 rounded-full bg-[#25D366] px-6 py-4 font-bold text-white transition hover:bg-[#1ebe5b]'
        >
          <MessageCircle size={18} /> Falar agora no WhatsApp
        </a>
        <Link
          href='/categoria/acessorios'
          className='mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-gray-200 px-6 py-3.5 text-sm font-semibold text-gray-700 hover:bg-gray-50'
        >
          Ver acessórios para a trip
        </Link>
      </div>
    </div>
  );
}
