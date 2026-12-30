import type { Policy, TaskKind, Worker } from './types';

export const DAY = 480;

export const MOST_STAFF = 3;

export const DEFAULT_POLICY: Policy = {
  approvalLimit: 25_000,
  budgetCheck: true,
  threeWayMatch: true,
  backupSupplier: false,
  staff: { manager: 1, buyer: 1, warehouse: 1, accountant: 1 },
};

/**
 * Assumptions of the fictional company. None of them is measured data; they are chosen so
 * that each desk is busy but copes on a normal day. All amounts are in Turkish lira.
 */
export const COMPANY = {
  requestsPerDay: 6,
  amount: { median: 40_000, sigma: 0.8 },
  unjustifiedShare: 0.06,
  overbilledShare: 0.08,
  overbilledBy: { min: 0.05, max: 0.2 },
  mainSupplierShare: 0.55,
  budgetCheckFrom: 100_000,
  deliveryDays: { min: 2, max: 6 },
  /** The invoice reaches accounting up to this many days before or after the goods. */
  invoiceOffsetDays: 1,
  labourCostPerMinute: 9,
  backupContractPerDay: 1_500,
} as const;

/** An added employee works full time for this process and is paid for idle hours too. */
export const ADDED_EMPLOYEE_PER_DAY = DAY * COMPANY.labourCostPerMinute;

export const BEHAVIOUR = {
  managerSpotsUnjustified: 0.9,
  accountantSpotsUnjustified: 0.7,
  accountantSpotsFakeUnaided: 0.15,
  bypassWhenCalm: 0.02,
  bypassWhenOverloaded: 0.15,
  overloadedQueue: 8,
} as const;

export const CRISIS = {
  /** Finding and vetting a replacement when no backup contract exists. */
  supplierSearchDays: 8,
  backupDeliveryFactor: 1.2,
  fakeInvoices: { count: 6, spreadDays: 3, minAmount: 30_000, maxAmount: 90_000 },
  surge: { days: 5, factor: 3 },
  managerLeaveDays: 5,
} as const;

/** Average handling time in minutes; the actual time varies by up to 40% either way. */
export const TASK_MINUTES: Record<TaskKind, number> = {
  approve: 70,
  checkBudget: 25,
  order: 50,
  receive: 40,
  settle: 55,
  clarify: 30,
};

/** Paying without the three-way match only takes a bank transfer. */
export const UNCHECKED_PAYMENT_MINUTES = 15;

export const TASK_OWNER: Record<TaskKind, Worker> = {
  approve: 'manager',
  checkBudget: 'accountant',
  order: 'buyer',
  receive: 'warehouse',
  settle: 'accountant',
  clarify: 'buyer',
};
