/** Simulated time counts working minutes only: nights and weekends do not exist. */
export type Minutes = number;

export const WORKERS = ['manager', 'buyer', 'warehouse', 'accountant'] as const;
export type Worker = (typeof WORKERS)[number];

export type Actor = Worker | 'requester' | 'supplier';

/** Where a purchase file physically is, which is also where the 3D scene draws it. */
export type Place = Worker | 'supplier' | 'archive';

export type SupplierId = 'main' | 'second' | 'backup';

export type Activity =
  | 'requested'
  | 'approved'
  | 'rejected'
  | 'budgetApproved'
  | 'ordered'
  | 'orderCancelled'
  | 'received'
  | 'invoiced'
  | 'queried'
  | 'clarified'
  | 'invoiceBlocked'
  | 'paid';

export type Reason =
  | 'newNeed'
  | 'needConfirmed'
  | 'needNotJustified'
  | 'withinBudget'
  | 'approvedOrder'
  | 'belowApprovalLimit'
  | 'managerOverloaded'
  | 'reorderAfterFailure'
  | 'supplierFailed'
  | 'goodsCounted'
  | 'invoiceArrived'
  | 'priceMismatch'
  | 'priceCorrected'
  | 'noMatchingOrder'
  | 'threeWayMatched'
  | 'paidUnchecked';

export interface Policy {
  /** Requests at or above this amount need the manager's approval. */
  approvalLimit: number;
  /** Large purchases also need a budget check by accounting. */
  budgetCheck: boolean;
  /** Pay only when order, goods receipt and invoice agree. */
  threeWayMatch: boolean;
  /** Keep a framework contract with a backup supplier. */
  backupSupplier: boolean;
  /** People at each desk, at least one. */
  staff: Readonly<Record<Worker, number>>;
}

export type Crisis = 'supplierFailure' | 'fakeInvoices' | 'demandSurge' | 'managerLeave';

export interface LogEntry {
  time: Minutes;
  caseId: string;
  activity: Activity;
  actor: Actor;
  reason: Reason;
  amount: number;
  /** Time the file waited on the desk before the work began. */
  waited: Minutes;
  worked: Minutes;
}

export type LossKind = 'unneededPurchase' | 'overpayment' | 'fraud' | 'prepaidToFailedSupplier';

export interface Loss {
  time: Minutes;
  caseId: string;
  kind: LossKind;
  amount: number;
}

export interface PurchaseCase {
  readonly id: string;
  readonly createdAt: Minutes;
  readonly amount: number;
  readonly isFake: boolean;
  readonly isJustified: boolean;
  /** Amount billed on top of the agreed price, zero for a correct invoice. */
  overbilled: number;
  supplier: SupplierId;
  place: Place;
  lastActivity: Activity;
  /** Increases with every reorder, so messages about a cancelled order can be ignored. */
  orderVersion: number;
  isAwaitingDelivery: boolean;
  isReceived: boolean;
  isInvoiced: boolean;
  /** The invoice is being handled, by accounting or by the buyer who clarifies it. */
  isSettling: boolean;
  isPaid: boolean;
  closedAt: Minutes | null;
  outcome: 'completed' | 'rejected' | 'blocked' | null;
}

export type TaskKind = 'approve' | 'checkBudget' | 'order' | 'receive' | 'settle' | 'clarify';

export interface Task {
  kind: TaskKind;
  caseId: string;
  orderVersion: number;
  queuedAt: Minutes;
}

export interface ActiveTask extends Task {
  startedAt: Minutes;
  finishesAt: Minutes;
  /** Rules that applied when the work began, so a change never alters work in progress. */
  policy: Policy;
}

/** One person's place at a desk. */
export interface Seat {
  active: ActiveTask | null;
  busyMinutes: Minutes;
}

export interface Desk {
  /** One shared queue: whoever is free takes the next file. */
  queue: Task[];
  seats: Seat[];
}
