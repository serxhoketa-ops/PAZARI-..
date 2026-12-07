/* Pazari — llojet e përbashkëta (përdoren nga aplikacioni dhe nga serveri) */

export type ModuleKey =
  | 'veshje_femrash'
  | 'kostume_meshkuj'
  | 'kepuce'
  | 'canta'
  | 'aksesore'
  | 'pajisje'
  | 'dasma'
  | 'evente'
  | 'dj'
  | 'fotograf';

export type PlanKey = '1m' | '3m' | '6m' | '1y' | '2y';

export const PLAN_LABELS: Record<PlanKey, { label: string; months: number; price: number }> = {
  '1m': { label: '1 muaj', months: 1, price: 1500 },
  '3m': { label: '3 muaj', months: 3, price: 4000 },
  '6m': { label: '6 muaj', months: 6, price: 7500 },
  '1y': { label: '1 vit', months: 12, price: 14000 },
  '2y': { label: '2 vite', months: 24, price: 25000 }
};

export type ItemStatus = 'lire' | 'rezervuar' | 'me_qira' | 'pastrim' | 'mirembajtje';
export type ReservationStatus = 'rezervuar' | 'dorezuar' | 'kthyer' | 'anuluar';

export interface Item {
  id: string;
  code: string;
  name: string;
  size: string;
  color: string;
  kind: string;
  designer: string;
  price: number;
  salePrice: number;
  status: ItemStatus;
  photo: string;
  notes: string;
  createdAt: string;
}

export interface Payment {
  id: string;
  date: string;
  amount: number;
  method: string;
  note: string;
}

export interface Reservation {
  id: string;
  number: string;
  clientName: string;
  clientPhone: string;
  itemIds: string[];
  itemLabel: string;
  pickupDate: string;
  returnDate: string;
  fittingDate: string;
  description: string;
  accessories: string;
  value: number;
  extra: number;
  paid: number;
  deposit: number;
  status: ReservationStatus;
  payments: Payment[];
  invoiceNo: string;
  invoiceAt: string;
  notes: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  from: 'klient' | 'ai' | 'dyqan';
  text: string;
  at: string;
}

export interface ChatThread {
  id: string;
  name: string;
  phone: string;
  channel: 'instagram' | 'whatsapp' | 'faqja';
  avatar: string;
  unread: number;
  autoReply: boolean;
  messages: ChatMessage[];
  createdAt: string;
}

export type PostKind = 'manual' | 'auto-produkt' | 'auto-kombinim' | 'auto-promo';
export type PostStatus = 'draft' | 'planifikuar' | 'publikuar' | 'demo';

export interface Post {
  id: string;
  kind: PostKind;
  image: string;
  caption: string;
  status: PostStatus;
  scheduledAt: string;
  publishedAt: string;
  likes: number;
  comments: number;
  igMediaId: string;
  itemIds: string[];
}

export interface ShopSettings {
  ownerName: string;
  phone: string;
  address: string;
  currency: string;
  whatsappCode: string;
  instagram: string;
  color: string;
  logo: string;
}

/** Pagesa e abonimit (faturë AB-xxxxx) */
export interface SubPayment {
  id: string;
  invoiceNo: string;
  amount: number;
  date: string;
  method: string;
  periodFrom: string;
  periodTo: string;
}

export interface Subscription {
  plan: PlanKey;
  price: number;
  startedAt: string;
  expiresAt: string;
  payments: SubPayment[];
}

export interface Shop {
  id: string;
  name: string;
  module: ModuleKey;
  username: string;
  active: boolean;
  suspended?: boolean;
  createdAt: string;
  subscription: Subscription;
  settings: ShopSettings;
  items: Item[];
  reservations: Reservation[];
  chats: ChatThread[];
  posts: Post[];
  aiEnabled: boolean;
  aiAutoPost: boolean;
  aiKey: string;
  igToken: string;
  igUserId: string;
}

export type SyncStatus = 'ok' | 'sinkronizim' | 'gabim' | 'offline';

export interface SyncState {
  mode: 'cloud' | 'local';
  status: SyncStatus;
  lastSync: string;
  pending: number;
  error: string;
  /** mbetur për përputhshmëri me kodin e vjetër — nuk përdoren më */
  supabaseUrl: string;
  supabaseKey: string;
}

export interface Session {
  token: string;
  role: 'admin' | 'shop';
  shopId: string;
  username: string;
}

export interface DB {
  shops: Shop[];
  sync: SyncState;
  adminDefaultPassword: boolean;
}
