// 📄 src/lib/types/rental.ts
// LOCAÇÃO DE CAPAS SARCÓFAGO
//   • RentalItem    — capa disponível para alugar (gerida em /admin/locacao)
//   • RentalRequest — pedido de reserva feito em /locacao (sem pagamento
//                     online: a equipe confirma datas e cobra na retirada)
import { Types } from 'mongoose';

export interface IRentalItem {
  _id: Types.ObjectId;
  name: string; // ex.: Capa Sarcófago Tripla 6'6
  slug: string;
  shortDescription: string; // 1 linha no card
  description: string; // texto completo (parágrafos separados por linha vazia)
  images: string[];
  boardCapacity: number; // nº de pranchas
  maxBoardSize: string; // ex.: 6'6
  hasWheels: boolean;
  features: string[]; // bullets (alça de ombro, zíper duplo, …)
  dailyRate: number; // R$ por dia
  minDays: number; // mínimo de dias (10)
  deposit: number; // caução por capa (R$ 2.500)
  maxInstallments: number; // parcelas sem juros mostradas na página
  quantity: number; // unidades para alugar (controla disponibilidade)
  isActive: boolean;
  sortOrder: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export type RentalStatus =
  | 'pending' // pedido recebido, equipe ainda não falou com o cliente
  | 'confirmed' // datas combinadas, capa reservada
  | 'picked_up' // cliente retirou a capa
  | 'returned' // devolvida — locação concluída
  | 'cancelled';

/** Estados que ocupam uma unidade nas datas do pedido */
export const RENTAL_BLOCKING_STATUSES: RentalStatus[] = [
  'confirmed',
  'picked_up',
];

export interface IRentalRequest {
  _id: Types.ObjectId;
  code: string; // ex.: LOC-261208-4821
  item: Types.ObjectId;
  itemSnapshot: {
    name: string;
    image: string;
    dailyRate: number;
    deposit: number;
  };
  days: number;
  pickupDate: Date; // meia-noite UTC do dia (formatar sempre em UTC)
  returnDate: Date;
  total: number;

  customer: {
    name: string;
    email: string;
    phone: string; // só dígitos
  };
  destination?: string; // para onde vai a trip (opcional)
  message?: string;
  acceptedTerms: boolean;
  user?: Types.ObjectId | null;

  status: RentalStatus;
  adminNotes?: string;
  statusHistory: { status: RentalStatus; at: Date }[];

  ip?: string;
  userAgent?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

/** Forma serializada (JSON) usada no cliente */
export interface RentalItemDTO {
  _id: string;
  name: string;
  slug: string;
  shortDescription: string;
  description: string;
  images: string[];
  boardCapacity: number;
  maxBoardSize: string;
  hasWheels: boolean;
  features: string[];
  dailyRate: number;
  minDays: number;
  deposit: number;
  maxInstallments: number;
  quantity: number;
  isActive: boolean;
  sortOrder: number;
}
