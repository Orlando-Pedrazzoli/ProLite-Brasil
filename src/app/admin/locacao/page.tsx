// 📄 src/app/admin/locacao/page.tsx
// LOCAÇÃO DE CAPAS — painel do Maurício.
//
// Aba "Pedidos": pedidos de reserva feitos em /locacao, por estado
//   (Aguardando contato → Confirmada → Retirada → Devolvida, ou Cancelada),
//   com busca. O detalhe mostra cliente, datas e valores, botão de
//   WhatsApp, mudança de estado (confirmar pode enviar e-mail ao cliente),
//   remarcação de datas, anotações internas e exclusão.
//   ?id=<id> (link do e-mail de notificação) abre o detalhe.
// Aba "Capas": modelos para alugar (fotos, diária, mínimo de dias, caução,
//   estoque, ativo/inativo). Sem capas, oferece criar o modelo do e-mail
//   do Maurício (Tripla 6'6, R$ 18/dia).
'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Luggage,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { DEFAULT_RENTAL_ITEM } from '@/lib/rental/defaults';
import {
  brl,
  formatRentalDate,
  rentalTotal,
  RENTAL_PERIODS,
  RENTAL_STATUS_LABEL,
} from '@/lib/rental/pricing';
import type { RentalItemDTO, RentalStatus } from '@/lib/types/rental';
import { formatPhone } from '@/lib/utils/validators';

interface RentalRequestRow {
  _id: string;
  code: string;
  item: string;
  itemSnapshot: { name: string; image: string; dailyRate: number; deposit: number };
  days: number;
  pickupDate: string;
  returnDate: string;
  total: number;
  customer: { name: string; email: string; phone: string };
  destination?: string;
  message?: string;
  status: RentalStatus;
  adminNotes?: string;
  statusHistory: { status: RentalStatus; at: string }[];
  createdAt: string;
}

const STATUS_CLS: Record<RentalStatus, string> = {
  pending: 'bg-amber-100 text-amber-700',
  confirmed: 'bg-blue-100 text-blue-700',
  picked_up: 'bg-violet-100 text-violet-700',
  returned: 'bg-green-100 text-green-700',
  cancelled: 'bg-gray-100 text-gray-500',
};

const TABS: { key: RentalStatus | 'all'; label: string }[] = [
  { key: 'pending', label: 'Aguardando' },
  { key: 'confirmed', label: 'Confirmadas' },
  { key: 'picked_up', label: 'Retiradas' },
  { key: 'returned', label: 'Devolvidas' },
  { key: 'cancelled', label: 'Canceladas' },
  { key: 'all', label: 'Todas' },
];

const fmtDateTime = (v?: string) =>
  v
    ? new Date(v).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

const shortDate = (v: string) =>
  formatRentalDate(v, { day: '2-digit', month: '2-digit', year: '2-digit' });

export default function AdminLocacaoPage() {
  return (
    <Suspense>
      <AdminLocacaoInner />
    </Suspense>
  );
}

function AdminLocacaoInner() {
  const searchParams = useSearchParams();
  const [view, setView] = useState<'requests' | 'items'>('requests');

  return (
    <div>
      <div className='mb-6 flex flex-wrap items-center justify-between gap-3'>
        <div className='flex items-center gap-2'>
          <Luggage className='text-brand' size={24} />
          <h1 className='text-2xl font-bold'>Locação de capas</h1>
        </div>
        <a
          href='/locacao'
          target='_blank'
          rel='noopener noreferrer'
          className='inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-brand'
        >
          <ExternalLink size={14} /> Ver página pública
        </a>
      </div>

      <div className='mb-6 flex gap-6 border-b border-gray-200'>
        {[
          { key: 'requests' as const, label: 'Pedidos' },
          { key: 'items' as const, label: 'Capas para alugar' },
        ].map(t => (
          <button
            key={t.key}
            onClick={() => setView(t.key)}
            className={`-mb-px border-b-2 pb-3 text-sm font-semibold transition-colors ${
              view === t.key
                ? 'border-brand text-gray-900'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {view === 'requests' ? (
        <RequestsView deepLinkId={searchParams.get('id')} />
      ) : (
        <ItemsView />
      )}
    </div>
  );
}

// ═════════════════════════════ PEDIDOS ═════════════════════════════

function RequestsView({ deepLinkId }: { deepLinkId: string | null }) {
  const [tab, setTab] = useState<RentalStatus | 'all'>('pending');
  const [search, setSearch] = useState('');
  const [list, setList] = useState<RentalRequestRow[]>([]);
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<RentalRequestRow | null>(null);
  const [deepLinkDone, setDeepLinkDone] = useState(false);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (tab !== 'all') params.set('status', tab);
      if (search.trim()) params.set('search', search.trim());
      const res = await fetch(`/api/rentals/requests?${params}`);
      const data = await res.json();
      if (data.success) {
        setList(data.requests);
        setSummary(data.summary);
      } else toast.error(data.error || 'Erro ao carregar pedidos');
    } catch {
      toast.error('Erro de conexão');
    } finally {
      setLoading(false);
    }
  }, [tab, search]);

  useEffect(() => {
    const t = setTimeout(fetchList, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [fetchList, search]);

  // Link do e-mail: abre o pedido (procura em todos os estados)
  useEffect(() => {
    if (!deepLinkId || deepLinkDone) return;
    (async () => {
      try {
        const res = await fetch('/api/rentals/requests');
        const data = await res.json();
        const found = (data.requests as RentalRequestRow[] | undefined)?.find(
          r => r._id === deepLinkId,
        );
        if (found) setSelected(found);
      } finally {
        setDeepLinkDone(true);
      }
    })();
  }, [deepLinkId, deepLinkDone]);

  const total = Object.values(summary).reduce((a, b) => a + b, 0);

  const onUpdated = (r: RentalRequestRow | null) => {
    if (r) setSelected(r);
    else setSelected(null);
    fetchList();
  };

  return (
    <>
      <div className='mb-4 flex flex-col gap-3 xl:flex-row xl:items-center'>
        <div className='flex flex-wrap rounded-lg border border-gray-200 bg-white p-1 text-sm'>
          {TABS.map(t => {
            const n = t.key === 'all' ? total : summary[t.key] ?? 0;
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                  tab === t.key
                    ? 'bg-chumbo text-white'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {t.label}
                <span
                  className={`ml-1.5 text-xs ${tab === t.key ? 'text-gray-300' : 'text-gray-400'}`}
                >
                  {n}
                </span>
              </button>
            );
          })}
        </div>
        <div className='flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 xl:max-w-sm xl:flex-1'>
          <Search size={16} className='text-gray-400' />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder='Buscar por código, cliente, telefone ou capa'
            className='w-full text-sm outline-none'
          />
        </div>
      </div>

      <div className='overflow-x-auto rounded-lg border border-gray-200 bg-white'>
        <table className='w-full text-sm'>
          <thead className='border-b border-gray-200 bg-gray-50 text-left text-xs uppercase text-gray-500'>
            <tr>
              <th className='px-4 py-3'>Pedido</th>
              <th className='px-4 py-3'>Cliente</th>
              <th className='px-4 py-3'>Capa</th>
              <th className='px-4 py-3'>Retirada → Devolução</th>
              <th className='px-4 py-3 text-right'>Total</th>
              <th className='px-4 py-3'>Status</th>
            </tr>
          </thead>
          <tbody className='divide-y divide-gray-100'>
            {loading ? (
              <tr>
                <td colSpan={6} className='px-4 py-8 text-center text-gray-400'>
                  Carregando...
                </td>
              </tr>
            ) : list.length === 0 ? (
              <tr>
                <td colSpan={6} className='px-4 py-8 text-center text-gray-400'>
                  Nenhum pedido{' '}
                  {tab === 'pending' ? 'aguardando contato' : 'encontrado'}
                </td>
              </tr>
            ) : (
              list.map(r => (
                <tr
                  key={r._id}
                  onClick={() => setSelected(r)}
                  className='cursor-pointer hover:bg-gray-50'
                >
                  <td className='px-4 py-3'>
                    <p className='font-mono text-xs font-semibold text-gray-900'>
                      {r.code}
                    </p>
                    <p className='text-xs text-gray-400'>
                      {fmtDateTime(r.createdAt)}
                    </p>
                  </td>
                  <td className='px-4 py-3'>
                    <p className='text-gray-800'>{r.customer.name}</p>
                    <p className='text-xs text-gray-400'>
                      {formatPhone(r.customer.phone)}
                    </p>
                  </td>
                  <td className='px-4 py-3 text-gray-700'>
                    {r.itemSnapshot.name}
                  </td>
                  <td className='whitespace-nowrap px-4 py-3 text-gray-700'>
                    {shortDate(r.pickupDate)} → {shortDate(r.returnDate)}
                    <span className='ml-1 text-xs text-gray-400'>
                      ({r.days}d)
                    </span>
                  </td>
                  <td className='px-4 py-3 text-right font-semibold'>
                    {brl(r.total)}
                  </td>
                  <td className='px-4 py-3'>
                    <span
                      className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLS[r.status]}`}
                    >
                      {RENTAL_STATUS_LABEL[r.status]}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selected && (
        <RequestDetail
          key={selected._id}
          request={selected}
          onClose={() => setSelected(null)}
          onUpdated={onUpdated}
        />
      )}
    </>
  );
}

function RequestDetail({
  request: r,
  onClose,
  onUpdated,
}: {
  request: RentalRequestRow;
  onClose: () => void;
  onUpdated: (r: RentalRequestRow | null) => void;
}) {
  const [acting, setActing] = useState<string | null>(null);
  const [notes, setNotes] = useState(r.adminNotes || '');
  const [notify, setNotify] = useState(true);
  const [pickup, setPickup] = useState(r.pickupDate.slice(0, 10));
  const [days, setDays] = useState(r.days);

  const patch = async (
    body: Record<string, unknown>,
    key: string,
    okMsg: string,
  ) => {
    setActing(key);
    try {
      let res = await fetch(`/api/rentals/requests/${r._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      let data = await res.json();
      if (res.status === 409 && data.conflict) {
        if (
          !confirm(
            `${data.error}\n\nQuer continuar mesmo assim (ex.: tem outra unidade que ainda não está no estoque)?`,
          )
        )
          return;
        res = await fetch(`/api/rentals/requests/${r._id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...body, force: true }),
        });
        data = await res.json();
      }
      if (!data.success) {
        toast.error(data.error || 'Erro ao atualizar');
        return;
      }
      if (data.emailSent === false)
        toast.error('Estado salvo, mas o e-mail ao cliente falhou.');
      else toast.success(okMsg);
      onUpdated(data.request);
    } catch {
      toast.error('Erro de conexão');
    } finally {
      setActing(null);
    }
  };

  const setStatus = (status: RentalStatus, msg: string) =>
    patch(
      { action: 'status', status, notify: status === 'confirmed' && notify },
      status,
      msg,
    );

  const remove = async () => {
    if (!confirm(`Excluir o pedido ${r.code}? Esta ação não pode ser desfeita.`))
      return;
    setActing('delete');
    try {
      const res = await fetch(`/api/rentals/requests/${r._id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!data.success) return toast.error(data.error || 'Erro ao excluir');
      toast.success('Pedido excluído');
      onUpdated(null);
    } catch {
      toast.error('Erro de conexão');
    } finally {
      setActing(null);
    }
  };

  const waUrl = `https://wa.me/55${r.customer.phone}?text=${encodeURIComponent(
    `Olá ${r.customer.name.split(' ')[0]}! Aqui é da Pro-Lite, sobre o seu pedido de locação ${r.code} (${r.itemSnapshot.name}).`,
  )}`;

  const datesChanged = pickup !== r.pickupDate.slice(0, 10) || days !== r.days;

  return (
    <Modal isOpen onClose={onClose} title={`Pedido ${r.code}`}>
      <div className='space-y-5 text-sm'>
        <div className='flex items-center justify-between'>
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_CLS[r.status]}`}
          >
            {RENTAL_STATUS_LABEL[r.status]}
          </span>
          <span className='text-xs text-gray-400'>
            Recebido {fmtDateTime(r.createdAt)}
          </span>
        </div>

        <section className='rounded-lg bg-gray-50 p-4'>
          <p className='font-semibold text-gray-900'>{r.customer.name}</p>
          <p className='text-gray-600'>{r.customer.email}</p>
          <p className='text-gray-600'>{formatPhone(r.customer.phone)}</p>
          {r.destination && (
            <p className='mt-1 text-gray-600'>
              Destino: <strong>{r.destination}</strong>
            </p>
          )}
          {r.message && (
            <p className='mt-2 whitespace-pre-wrap rounded-md bg-white p-3 text-gray-700'>
              {r.message}
            </p>
          )}
          <a
            href={waUrl}
            target='_blank'
            rel='noopener noreferrer'
            className='mt-3 inline-flex items-center gap-2 rounded-md bg-[#25D366] px-3 py-2 text-xs font-bold text-white hover:bg-[#1ebe5b]'
          >
            <MessageCircle size={14} /> Chamar no WhatsApp
          </a>
        </section>

        <section className='space-y-1'>
          <Row k='Capa' v={r.itemSnapshot.name} />
          <Row
            k='Período'
            v={`${shortDate(r.pickupDate)} → ${shortDate(r.returnDate)} (${r.days} dias)`}
          />
          <Row
            k='Valor'
            v={`${brl(r.total)} (${brl(r.itemSnapshot.dailyRate)}/dia)`}
          />
          <Row k='Caução' v={brl(r.itemSnapshot.deposit)} />
        </section>

        {/* Estado */}
        <section>
          <p className='mb-2 text-xs font-semibold uppercase text-gray-500'>
            Atualizar estado
          </p>
          {r.status === 'pending' && (
            <label className='mb-2 flex items-center gap-2 text-xs text-gray-600'>
              <input
                type='checkbox'
                checked={notify}
                onChange={e => setNotify(e.target.checked)}
              />
              Enviar e-mail de confirmação ao cliente
            </label>
          )}
          <div className='flex flex-wrap gap-2'>
            {r.status === 'pending' && (
              <Button
                size='sm'
                loading={acting === 'confirmed'}
                onClick={() => setStatus('confirmed', 'Reserva confirmada')}
              >
                <CheckCircle2 size={14} className='mr-1' /> Confirmar reserva
              </Button>
            )}
            {r.status === 'confirmed' && (
              <Button
                size='sm'
                variant='secondary'
                loading={acting === 'picked_up'}
                onClick={() => setStatus('picked_up', 'Marcada como retirada')}
              >
                Cliente retirou
              </Button>
            )}
            {r.status === 'picked_up' && (
              <Button
                size='sm'
                variant='secondary'
                loading={acting === 'returned'}
                onClick={() => setStatus('returned', 'Marcada como devolvida')}
              >
                Capa devolvida
              </Button>
            )}
            {['pending', 'confirmed'].includes(r.status) && (
              <Button
                size='sm'
                variant='outline'
                loading={acting === 'cancelled'}
                onClick={() => setStatus('cancelled', 'Pedido cancelado')}
              >
                Cancelar
              </Button>
            )}
            {['cancelled', 'returned'].includes(r.status) && (
              <Button
                size='sm'
                variant='outline'
                loading={acting === 'pending'}
                onClick={() => setStatus('pending', 'Pedido reaberto')}
              >
                Reabrir
              </Button>
            )}
          </div>
        </section>

        {/* Remarcar */}
        {!['returned', 'cancelled'].includes(r.status) && (
          <section>
            <p className='mb-2 text-xs font-semibold uppercase text-gray-500'>
              Remarcar
            </p>
            <div className='flex flex-wrap items-end gap-2'>
              <label className='text-xs text-gray-600'>
                Retirada
                <input
                  type='date'
                  value={pickup}
                  onChange={e => setPickup(e.target.value)}
                  className='mt-1 block rounded-md border border-gray-300 px-2 py-1.5 text-sm'
                />
              </label>
              <label className='text-xs text-gray-600'>
                Dias
                <input
                  type='number'
                  min={1}
                  max={90}
                  value={days}
                  onChange={e => setDays(Math.floor(Number(e.target.value)) || 1)}
                  className='mt-1 block w-20 rounded-md border border-gray-300 px-2 py-1.5 text-sm'
                />
              </label>
              <Button
                size='sm'
                variant='outline'
                disabled={!datesChanged}
                loading={acting === 'dates'}
                onClick={() =>
                  patch(
                    { action: 'dates', pickupDate: pickup, days },
                    'dates',
                    'Datas atualizadas',
                  )
                }
              >
                <CalendarDays size={14} className='mr-1' /> Salvar datas
              </Button>
            </div>
            {datesChanged && (
              <p className='mt-1 text-xs text-gray-500'>
                Novo total: {brl(rentalTotal(r.itemSnapshot.dailyRate, days))}
              </p>
            )}
          </section>
        )}

        {/* Notas */}
        <section>
          <p className='mb-2 text-xs font-semibold uppercase text-gray-500'>
            Anotações internas
          </p>
          <textarea
            rows={3}
            value={notes}
            onChange={e => setNotes(e.target.value)}
            className='w-full rounded-md border border-gray-300 p-2 text-sm'
            placeholder='Ex.: retira sábado às 10h; caução feita no Visa final 1234'
          />
          <div className='mt-2 flex justify-between'>
            <Button
              size='sm'
              variant='outline'
              disabled={notes === (r.adminNotes || '')}
              loading={acting === 'notes'}
              onClick={() =>
                patch({ action: 'notes', notes }, 'notes', 'Anotações salvas')
              }
            >
              Salvar anotações
            </Button>
            <button
              onClick={remove}
              disabled={acting === 'delete'}
              className='inline-flex items-center gap-1 text-xs text-red-500 hover:text-red-700'
            >
              <Trash2 size={14} /> Excluir pedido
            </button>
          </div>
        </section>

        {r.statusHistory?.length > 0 && (
          <section className='border-t border-gray-100 pt-3 text-xs text-gray-400'>
            {r.statusHistory.map((h, i) => (
              <p key={i}>
                {fmtDateTime(h.at)} · {RENTAL_STATUS_LABEL[h.status]}
              </p>
            ))}
          </section>
        )}
      </div>
    </Modal>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className='flex justify-between gap-4'>
      <span className='text-gray-500'>{k}</span>
      <span className='text-right font-medium text-gray-900'>{v}</span>
    </div>
  );
}

// ═════════════════════════════ CAPAS ═════════════════════════════

type ItemForm = Omit<RentalItemDTO, '_id' | 'slug' | 'features'> & {
  features: string; // uma por linha no formulário
};

const emptyItem: ItemForm = {
  name: '',
  shortDescription: '',
  description: '',
  images: [],
  boardCapacity: 1,
  maxBoardSize: '',
  hasWheels: false,
  features: '',
  dailyRate: 18,
  minDays: 10,
  deposit: 2500,
  maxInstallments: 4,
  quantity: 1,
  isActive: true,
  sortOrder: 0,
};

function ItemsView() {
  const [items, setItems] = useState<RentalItemDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<{ id: string | null; form: ItemForm } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/rentals/items');
      const data = await res.json();
      if (data.success) setItems(data.items);
      else toast.error(data.error || 'Erro ao carregar capas');
    } catch {
      toast.error('Erro de conexão');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toForm = (i: RentalItemDTO): ItemForm => {
    const { _id: _ignoredId, slug: _ignoredSlug, ...rest } = i;
    void _ignoredId;
    void _ignoredSlug;
    return { ...rest, features: i.features.join('\n') };
  };

  const save = async (id: string | null, form: ItemForm) => {
    setSaving(true);
    try {
      const body = {
        ...form,
        features: form.features
          .split('\n')
          .map(f => f.trim())
          .filter(Boolean),
      };
      const res = await fetch(
        id ? `/api/rentals/items/${id}` : '/api/rentals/items',
        {
          method: id ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      );
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error || 'Erro ao salvar');
        return false;
      }
      toast.success(id ? 'Capa atualizada' : 'Capa criada');
      setEditing(null);
      load();
      return true;
    } catch {
      toast.error('Erro de conexão');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = (i: RentalItemDTO) =>
    save(i._id, { ...toForm(i), isActive: !i.isActive });

  const remove = async (i: RentalItemDTO) => {
    if (!confirm(`Excluir "${i.name}"?`)) return;
    try {
      const res = await fetch(`/api/rentals/items/${i._id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!data.success) return toast.error(data.error || 'Erro ao excluir');
      toast.success('Capa excluída');
      load();
    } catch {
      toast.error('Erro de conexão');
    }
  };

  const createDefault = () =>
    save(null, {
      ...DEFAULT_RENTAL_ITEM,
      images: [],
      features: DEFAULT_RENTAL_ITEM.features.join('\n'),
    });

  if (loading)
    return <p className='py-8 text-center text-gray-400'>Carregando...</p>;

  return (
    <>
      <div className='mb-4 flex items-center justify-between'>
        <p className='text-sm text-gray-500'>
          Só as capas ativas aparecem em /locacao. O estoque limita quantas
          reservas confirmadas podem coincidir nas mesmas datas.
        </p>
        <Button onClick={() => setEditing({ id: null, form: emptyItem })}>
          <Plus size={16} className='mr-1' /> Nova capa
        </Button>
      </div>

      {items.length === 0 ? (
        <div className='rounded-lg border-2 border-dashed border-gray-200 bg-white p-10 text-center'>
          <Luggage className='mx-auto mb-3 text-gray-300' size={40} />
          <p className='font-semibold text-gray-700'>Nenhuma capa cadastrada</p>
          <p className='mt-1 text-sm text-gray-500'>
            Comece pelo modelo do e-mail do Maurício: Capa Sarcófago Tripla
            6&apos;6, R$ 18/dia, mínimo 10 dias, caução R$ 2.500. Depois é só
            adicionar as fotos.
          </p>
          <Button className='mt-4' loading={saving} onClick={createDefault}>
            Criar Tripla 6&apos;6 (R$ 18/dia)
          </Button>
        </div>
      ) : (
        <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>
          {items.map(i => (
            <div
              key={i._id}
              className={`overflow-hidden rounded-lg border bg-white ${i.isActive ? 'border-gray-200' : 'border-dashed border-gray-300 opacity-70'}`}
            >
              <div className='relative aspect-[16/9] bg-gray-50'>
                {i.images[0] ? (
                  <Image
                    src={i.images[0]}
                    alt={i.name}
                    fill
                    sizes='400px'
                    className='object-contain p-2'
                  />
                ) : (
                  <div className='flex h-full items-center justify-center text-xs text-gray-400'>
                    Sem foto — adicione na edição
                  </div>
                )}
                {!i.isActive && (
                  <span className='absolute left-2 top-2 rounded-full bg-gray-800 px-2 py-0.5 text-xs font-semibold text-white'>
                    Inativa
                  </span>
                )}
              </div>
              <div className='space-y-2 p-4 text-sm'>
                <p className='font-bold text-gray-900'>{i.name}</p>
                <p className='text-gray-500'>
                  {brl(i.dailyRate)}/dia · mín. {i.minDays} dias · estoque{' '}
                  {i.quantity}
                </p>
                <p className='text-xs text-gray-400'>
                  {RENTAL_PERIODS.map(
                    p => `${p}d ${brl(rentalTotal(i.dailyRate, p))}`,
                  ).join(' · ')}
                </p>
                <div className='flex gap-1 pt-2'>
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() => setEditing({ id: i._id, form: toForm(i) })}
                  >
                    <Pencil size={14} className='mr-1' /> Editar
                  </Button>
                  <Button
                    size='sm'
                    variant='ghost'
                    onClick={() => toggleActive(i)}
                    title={i.isActive ? 'Desativar' : 'Ativar'}
                  >
                    {i.isActive ? <EyeOff size={14} /> : <Eye size={14} />}
                  </Button>
                  <Button
                    size='sm'
                    variant='ghost'
                    onClick={() => remove(i)}
                    title='Excluir'
                  >
                    <Trash2 size={14} className='text-red-500' />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <ItemEditor
          initial={editing.form}
          isNew={!editing.id}
          saving={saving}
          onClose={() => setEditing(null)}
          onSave={form => save(editing.id, form)}
        />
      )}
    </>
  );
}

function ItemEditor({
  initial,
  isNew,
  saving,
  onClose,
  onSave,
}: {
  initial: ItemForm;
  isNew: boolean;
  saving: boolean;
  onClose: () => void;
  onSave: (f: ItemForm) => void;
}) {
  const [f, setF] = useState<ItemForm>(initial);
  const [uploading, setUploading] = useState(false);
  const set = <K extends keyof ItemForm>(k: K, v: ItemForm[K]) =>
    setF(prev => ({ ...prev, [k]: v }));

  // Esc fecha + trava o scroll
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      for (const file of files) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('folder', 'prolite-brasil/locacao');
        const res = await fetch('/api/upload', { method: 'POST', body: fd });
        const data = await res.json();
        if (data.success) setF(prev => ({ ...prev, images: [...prev.images, data.url] }));
        else toast.error(data.error || `Erro ao enviar ${file.name}`);
      }
    } catch {
      toast.error('Erro ao enviar imagem');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const moveImage = (idx: number, dir: -1 | 1) =>
    setF(prev => {
      const imgs = [...prev.images];
      const j = idx + dir;
      if (j < 0 || j >= imgs.length) return prev;
      [imgs[idx], imgs[j]] = [imgs[j], imgs[idx]];
      return { ...prev, images: imgs };
    });

  const input =
    'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand';
  const label = 'mb-1 block text-xs font-semibold text-gray-600';

  return (
    <div
      className='fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4'
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <form
        onSubmit={e => {
          e.preventDefault();
          onSave(f);
        }}
        className='my-8 w-full max-w-3xl rounded-xl bg-white shadow-xl'
      >
        <div className='flex items-center justify-between border-b px-6 py-4'>
          <h2 className='text-lg font-semibold'>
            {isNew ? 'Nova capa para alugar' : 'Editar capa'}
          </h2>
          <button
            type='button'
            onClick={onClose}
            className='text-gray-400 hover:text-gray-600'
            aria-label='Fechar'
          >
            <X size={20} />
          </button>
        </div>

        <div className='grid gap-5 p-6 md:grid-cols-2'>
          <div className='md:col-span-2'>
            <label className={label}>Nome</label>
            <input
              className={input}
              value={f.name}
              onChange={e => set('name', e.target.value)}
              placeholder="Capa Sarcófago Tripla 6'6"
              required
            />
          </div>
          <div className='md:col-span-2'>
            <label className={label}>Descrição curta (aparece no card)</label>
            <input
              className={input}
              value={f.shortDescription}
              onChange={e => set('shortDescription', e.target.value)}
              maxLength={200}
            />
          </div>

          {/* Fotos */}
          <div className='md:col-span-2'>
            <label className={label}>
              Fotos (a primeira é a principal)
            </label>
            <div className='flex flex-wrap gap-3'>
              {f.images.map((src, idx) => (
                <div
                  key={src}
                  className='group relative h-24 w-32 overflow-hidden rounded-md border border-gray-200 bg-gray-50'
                >
                  <Image src={src} alt='' fill sizes='128px' className='object-contain' />
                  {idx === 0 && (
                    <span className='absolute left-1 top-1 rounded bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white'>
                      <Star size={10} className='mr-0.5 inline' />
                      Principal
                    </span>
                  )}
                  <div className='absolute inset-x-0 bottom-0 flex justify-between bg-black/50 p-1 opacity-0 transition group-hover:opacity-100'>
                    <button
                      type='button'
                      onClick={() => moveImage(idx, -1)}
                      className='text-white disabled:opacity-30'
                      disabled={idx === 0}
                      aria-label='Mover para a esquerda'
                    >
                      <ArrowLeft size={14} />
                    </button>
                    <button
                      type='button'
                      onClick={() =>
                        set(
                          'images',
                          f.images.filter((_, j) => j !== idx),
                        )
                      }
                      className='text-white'
                      aria-label='Remover foto'
                    >
                      <Trash2 size={14} />
                    </button>
                    <button
                      type='button'
                      onClick={() => moveImage(idx, 1)}
                      className='text-white disabled:opacity-30'
                      disabled={idx === f.images.length - 1}
                      aria-label='Mover para a direita'
                    >
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              ))}
              <label className='flex h-24 w-32 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-gray-300 text-xs text-gray-500 hover:border-brand hover:text-brand'>
                {uploading ? (
                  <Loader2 size={18} className='animate-spin' />
                ) : (
                  <ImagePlus size={18} />
                )}
                {uploading ? 'Enviando…' : 'Adicionar fotos'}
                <input
                  type='file'
                  accept='image/*'
                  multiple
                  className='hidden'
                  onChange={upload}
                  disabled={uploading}
                />
              </label>
            </div>
            <p className='mt-1 text-xs text-gray-400'>
              Recomendado: fundo claro, formato horizontal (ex.: 1600 × 900 px).
            </p>
          </div>

          <div>
            <label className={label}>Diária (R$)</label>
            <input
              type='number'
              step='0.01'
              min='0'
              className={input}
              value={f.dailyRate}
              onChange={e => set('dailyRate', Number(e.target.value))}
              required
            />
            <p className='mt-1 text-xs text-gray-400'>
              {RENTAL_PERIODS.map(
                p => `${p} dias = ${brl(rentalTotal(f.dailyRate || 0, p))}`,
              ).join(' · ')}
            </p>
          </div>
          <div>
            <label className={label}>Mínimo de dias</label>
            <input
              type='number'
              min='1'
              className={input}
              value={f.minDays}
              onChange={e => set('minDays', Number(e.target.value))}
            />
          </div>
          <div>
            <label className={label}>Caução por capa (R$)</label>
            <input
              type='number'
              step='0.01'
              min='0'
              className={input}
              value={f.deposit}
              onChange={e => set('deposit', Number(e.target.value))}
            />
          </div>
          <div>
            <label className={label}>Parcelas sem juros (na página)</label>
            <input
              type='number'
              min='1'
              max='12'
              className={input}
              value={f.maxInstallments}
              onChange={e => set('maxInstallments', Number(e.target.value))}
            />
          </div>
          <div>
            <label className={label}>Nº de pranchas</label>
            <input
              type='number'
              min='1'
              max='10'
              className={input}
              value={f.boardCapacity}
              onChange={e => set('boardCapacity', Number(e.target.value))}
            />
          </div>
          <div>
            <label className={label}>Tamanho máximo da prancha</label>
            <input
              className={input}
              value={f.maxBoardSize}
              onChange={e => set('maxBoardSize', e.target.value)}
              placeholder="6'6"
            />
          </div>
          <div>
            <label className={label}>Unidades em estoque</label>
            <input
              type='number'
              min='0'
              className={input}
              value={f.quantity}
              onChange={e => set('quantity', Number(e.target.value))}
            />
          </div>
          <div>
            <label className={label}>Ordem na página</label>
            <input
              type='number'
              className={input}
              value={f.sortOrder}
              onChange={e => set('sortOrder', Number(e.target.value))}
            />
          </div>
          <div className='flex items-center gap-6 md:col-span-2'>
            <label className='flex items-center gap-2 text-sm'>
              <input
                type='checkbox'
                checked={f.hasWheels}
                onChange={e => set('hasWheels', e.target.checked)}
              />
              Com rodinhas
            </label>
            <label className='flex items-center gap-2 text-sm'>
              <input
                type='checkbox'
                checked={f.isActive}
                onChange={e => set('isActive', e.target.checked)}
              />
              Ativa (aparece no site)
            </label>
          </div>
          <div className='md:col-span-2'>
            <label className={label}>Características (uma por linha)</label>
            <textarea
              rows={4}
              className={input}
              value={f.features}
              onChange={e => set('features', e.target.value)}
              placeholder={'Alça de mão e alça de ombro\nZíper com duplo cursor'}
            />
          </div>
          <div className='md:col-span-2'>
            <label className={label}>
              Descrição completa (deixe uma linha em branco entre parágrafos)
            </label>
            <textarea
              rows={6}
              className={input}
              value={f.description}
              onChange={e => set('description', e.target.value)}
            />
          </div>
        </div>

        <div className='flex justify-end gap-2 border-t px-6 py-4'>
          <Button type='button' variant='outline' onClick={onClose}>
            Cancelar
          </Button>
          <Button type='submit' loading={saving || uploading}>
            {isNew ? 'Criar capa' : 'Salvar'}
          </Button>
        </div>
      </form>
    </div>
  );
}

