import {
  COMPANY,
  CRISIS,
  DAY,
  DEFAULT_POLICY,
  MOST_STAFF,
  TASK_MINUTES,
  TASK_OWNER,
  UNCHECKED_PAYMENT_MINUTES,
} from './config';
import { RuleBasedJudgement, type Judgement } from './judgement';
import { KeyedRandom } from './random';
import { Schedule } from './schedule';
import {
  WORKERS,
  type ActiveTask,
  type Activity,
  type Actor,
  type Crisis,
  type Desk,
  type LogEntry,
  type Loss,
  type LossKind,
  type Minutes,
  type Policy,
  type PurchaseCase,
  type Reason,
  type Seat,
  type SupplierId,
  type Task,
  type TaskKind,
  type Worker,
} from './types';

type FutureEvent =
  | { kind: 'request' }
  | { kind: 'fakeInvoice' }
  | { kind: 'managerReturn' }
  | { kind: 'taskDone'; worker: Worker; seat: Seat }
  | { kind: 'delivery' | 'invoice'; caseId: string; orderVersion: number };

export interface SimulationOptions {
  seed: number;
  policy?: Policy;
  judgement?: Judgement;
}

/**
 * Discrete-event simulation of a purchase-to-pay process with one or more people at each desk.
 * It has no notion of wall-clock time or rendering: callers decide how far to advance it.
 */
export class Simulation {
  readonly cases = new Map<string, PurchaseCase>();
  readonly desks: Record<Worker, Desk>;
  readonly log: LogEntry[] = [];
  readonly losses: Loss[] = [];
  readonly crisisHistory: { time: Minutes; crisis: Crisis }[] = [];
  /** Every policy with the moment it took effect, oldest first. */
  readonly policyHistory: { since: Minutes; policy: Policy }[];

  private readonly random: KeyedRandom;
  private readonly judgement: Judgement;
  private readonly schedule = new Schedule<FutureEvent>();
  private clock: Minutes = 0;
  private requestCount = 0;
  private fakeCount = 0;
  private surgeEndsAt: Minutes = 0;
  private managerReturnsAt: Minutes = 0;
  private mainSupplierFailedAt: Minutes | null = null;
  private contractMinutes: Minutes = 0;
  private addedStaffMinutes: Minutes = 0;

  constructor({ seed, policy = DEFAULT_POLICY, judgement }: SimulationOptions) {
    this.random = new KeyedRandom(seed);
    this.judgement = judgement ?? new RuleBasedJudgement(this.random);
    this.policyHistory = [{ since: 0, policy }];
    this.desks = {
      manager: createDesk(),
      buyer: createDesk(),
      warehouse: createDesk(),
      accountant: createDesk(),
    };
    this.scheduleNextRequest();
  }

  get now(): Minutes {
    return this.clock;
  }

  get policy(): Policy {
    return (this.policyHistory.at(-1) as { policy: Policy }).policy;
  }

  get hasMainSupplierFailed(): boolean {
    return this.mainSupplierFailedAt !== null;
  }

  get isDemandSurging(): boolean {
    return this.clock < this.surgeEndsAt;
  }

  get isManagerAway(): boolean {
    return this.clock < this.managerReturnsAt;
  }

  /**
   * The first person at a desk also has duties outside this process, so only their time on
   * purchases counts. Added employees and the backup contract cost the same every day.
   */
  get processCost(): number {
    const firstSeats = WORKERS.reduce(
      (sum, worker) => sum + (this.desks[worker].seats[0]?.busyMinutes ?? 0),
      0,
    );
    return (
      (firstSeats + this.addedStaffMinutes) * COMPANY.labourCostPerMinute +
      (this.contractMinutes / DAY) * COMPANY.backupContractPerDay
    );
  }

  advanceTo(time: Minutes): void {
    while (this.schedule.nextTime <= time) {
      this.moveClock(this.schedule.nextTime);
      const event = this.schedule.take();
      if (event) this.handle(event);
    }
    this.moveClock(Math.max(time, this.clock));
  }

  changePolicy(change: Partial<Policy>): void {
    this.policyHistory.push({ since: this.clock, policy: { ...this.policy, ...change } });
    // Someone who has just joined takes a waiting file at once.
    for (const worker of WORKERS) this.startTasks(worker);
  }

  trigger(crisis: Crisis): void {
    this.crisisHistory.push({ time: this.clock, crisis });
    switch (crisis) {
      case 'supplierFailure':
        this.failMainSupplier();
        break;
      case 'fakeInvoices': {
        const { count, spreadDays } = CRISIS.fakeInvoices;
        for (let i = 0; i < count; i++) {
          this.schedule.add(this.clock + (i * spreadDays * DAY) / count, { kind: 'fakeInvoice' });
        }
        break;
      }
      case 'demandSurge':
        this.surgeEndsAt = this.clock + CRISIS.surge.days * DAY;
        break;
      case 'managerLeave':
        this.managerReturnsAt = this.clock + CRISIS.managerLeaveDays * DAY;
        this.schedule.add(this.managerReturnsAt, { kind: 'managerReturn' });
        break;
    }
  }

  private moveClock(time: Minutes): void {
    const elapsed = time - this.clock;
    if (this.policy.backupSupplier) this.contractMinutes += elapsed;
    this.addedStaffMinutes += elapsed * this.countAddedStaff();
    this.clock = time;
  }

  private handle(event: FutureEvent): void {
    switch (event.kind) {
      case 'request':
        this.openRequest();
        this.scheduleNextRequest();
        break;
      case 'fakeInvoice':
        this.openFakeInvoice();
        break;
      case 'managerReturn':
        this.startTasks('manager');
        break;
      case 'taskDone':
        this.finishTask(event.worker, event.seat);
        break;
      case 'delivery':
      case 'invoice': {
        const purchase = this.find(event.caseId);
        if (purchase.orderVersion !== event.orderVersion) return;
        if (event.kind === 'delivery') this.acceptDelivery(purchase);
        else this.acceptInvoice(purchase);
        break;
      }
    }
  }

  // Opening cases

  private scheduleNextRequest(): void {
    const surgeFactor = this.isDemandSurging ? CRISIS.surge.factor : 1;
    const averageGap = DAY / (COMPANY.requestsPerDay * surgeFactor);
    const gap = this.random.exponential(averageGap, 'arrival', this.requestCount);
    this.schedule.add(this.clock + gap, { kind: 'request' });
  }

  private openRequest(): void {
    const id = `SAT-${String(++this.requestCount).padStart(4, '0')}`;
    const { median, sigma } = COMPANY.amount;
    const amount = roundToHundred(this.random.logNormal(median, sigma, id, 'amount'));
    const { min, max } = COMPANY.overbilledBy;
    const isOverbilled = this.random.chance(COMPANY.overbilledShare, id, 'isOverbilled');

    const purchase = this.open({
      id,
      amount,
      isFake: false,
      isJustified: !this.random.chance(COMPANY.unjustifiedShare, id, 'isUnjustified'),
      overbilled: isOverbilled
        ? roundToHundred(amount * this.random.between(min, max, id, 'overbilled'))
        : 0,
      supplier: this.random.chance(COMPANY.mainSupplierShare, id, 'supplier') ? 'main' : 'second',
    });
    this.record(purchase, 'requested', 'requester', 'newNeed');

    const needsApproval = amount >= this.policy.approvalLimit;
    const managerQueue = this.desks.manager.queue.length;
    if (needsApproval && !this.judgement.bypassesApproval(purchase, managerQueue)) {
      this.assign('approve', purchase);
    } else {
      this.assign('order', purchase);
    }
  }

  private openFakeInvoice(): void {
    const id = `FTR-${String(++this.fakeCount).padStart(4, '0')}`;
    const { minAmount, maxAmount } = CRISIS.fakeInvoices;
    const purchase = this.open({
      id,
      amount: roundToHundred(this.random.between(minAmount, maxAmount, id, 'amount')),
      isFake: true,
      isJustified: false,
      overbilled: 0,
      supplier: 'main',
    });
    purchase.isInvoiced = true;
    this.record(purchase, 'invoiced', 'supplier', 'invoiceArrived');
    this.startSettling(purchase);
  }

  private open(
    attributes: Pick<
      PurchaseCase,
      'id' | 'amount' | 'isFake' | 'isJustified' | 'overbilled' | 'supplier'
    >,
  ): PurchaseCase {
    const purchase: PurchaseCase = {
      ...attributes,
      createdAt: this.clock,
      place: 'buyer',
      lastActivity: 'requested',
      orderVersion: 0,
      isAwaitingDelivery: false,
      isReceived: false,
      isInvoiced: false,
      isSettling: false,
      isPaid: false,
      closedAt: null,
      outcome: null,
    };
    this.cases.set(purchase.id, purchase);
    return purchase;
  }

  // Desk work

  private assign(kind: TaskKind, purchase: PurchaseCase): void {
    const worker = TASK_OWNER[kind];
    purchase.place = worker;
    this.desks[worker].queue.push({
      kind,
      caseId: purchase.id,
      orderVersion: purchase.orderVersion,
      queuedAt: this.clock,
    });
    this.startTasks(worker);
  }

  private startTasks(worker: Worker): void {
    // The first manager may be on leave. A second one, if there is one, keeps approving.
    const firstSeat = worker === 'manager' && this.isManagerAway ? 1 : 0;
    const present = this.desks[worker].seats.slice(firstSeat, this.policy.staff[worker]);
    for (const seat of present) this.startNextTask(worker, seat);
  }

  private startNextTask(worker: Worker, seat: Seat): void {
    if (seat.active) return;
    const task = this.desks[worker].queue.shift();
    if (!task) return;

    const duration = this.durationOf(task);
    seat.active = {
      ...task,
      startedAt: this.clock,
      finishesAt: this.clock + duration,
      policy: this.policy,
    };
    this.schedule.add(this.clock + duration, { kind: 'taskDone', worker, seat });
  }

  private durationOf({ kind, caseId, orderVersion }: Task): Minutes {
    const isUncheckedPayment = kind === 'settle' && !this.policy.threeWayMatch;
    const average = isUncheckedPayment ? UNCHECKED_PAYMENT_MINUTES : TASK_MINUTES[kind];
    return average * this.random.between(0.6, 1.4, caseId, kind, orderVersion);
  }

  private finishTask(worker: Worker, seat: Seat): void {
    const task = seat.active;
    if (!task) return;
    seat.active = null;
    seat.busyMinutes += task.finishesAt - task.startedAt;

    const purchase = this.find(task.caseId);
    const isStale = purchase.orderVersion !== task.orderVersion;
    if (!isStale) this.complete(task, purchase);
    this.startTasks(worker);
  }

  private complete(task: ActiveTask, purchase: PurchaseCase): void {
    switch (task.kind) {
      case 'approve':
        return this.finishApproval(task, purchase);
      case 'checkBudget':
        return this.finishBudgetCheck(task, purchase);
      case 'order':
        return this.placeOrder(task, purchase);
      case 'receive':
        return this.finishReceipt(task, purchase);
      case 'settle':
        return this.settleInvoice(task, purchase);
      case 'clarify':
        purchase.overbilled = 0;
        this.record(purchase, 'clarified', 'buyer', 'priceCorrected', task);
        return this.assign('settle', purchase);
    }
  }

  private finishApproval(task: ActiveTask, purchase: PurchaseCase): void {
    if (!this.judgement.managerApproves(purchase)) {
      this.record(purchase, 'rejected', 'manager', 'needNotJustified', task);
      this.close(purchase, 'rejected');
      return;
    }
    this.record(purchase, 'approved', 'manager', 'needConfirmed', task);
    const needsBudget = task.policy.budgetCheck && purchase.amount >= COMPANY.budgetCheckFrom;
    this.assign(needsBudget ? 'checkBudget' : 'order', purchase);
  }

  private finishBudgetCheck(task: ActiveTask, purchase: PurchaseCase): void {
    if (this.judgement.accountantApprovesBudget(purchase)) {
      this.record(purchase, 'budgetApproved', 'accountant', 'withinBudget', task);
      this.assign('order', purchase);
    } else {
      this.record(purchase, 'rejected', 'accountant', 'needNotJustified', task);
      this.close(purchase, 'rejected');
    }
  }

  private placeOrder(task: ActiveTask, purchase: PurchaseCase): void {
    const reason = this.reasonForOrder(purchase);
    const { min, max } = COMPANY.deliveryDays;
    const { orderVersion } = purchase;
    const usualDays = this.random.between(min, max, purchase.id, 'delivery', orderVersion);
    const { supplier, deliveryDays } = this.chooseSupplier(purchase.supplier, usualDays);
    const offset = COMPANY.invoiceOffsetDays;
    const invoiceDays =
      deliveryDays + this.random.between(-offset, offset, purchase.id, 'invoice', orderVersion);

    purchase.supplier = supplier;
    purchase.isAwaitingDelivery = true;
    purchase.place = 'supplier';
    this.record(purchase, 'ordered', 'buyer', reason, task);

    const message = { caseId: purchase.id, orderVersion };
    this.schedule.add(this.clock + deliveryDays * DAY, { kind: 'delivery', ...message });
    this.schedule.add(this.clock + invoiceDays * DAY, { kind: 'invoice', ...message });
  }

  private reasonForOrder(purchase: PurchaseCase): Reason {
    if (purchase.orderVersion > 0) return 'reorderAfterFailure';
    if (purchase.lastActivity !== 'requested') return 'approvedOrder';
    const { approvalLimit } = this.policyAt(purchase.createdAt);
    return purchase.amount < approvalLimit ? 'belowApprovalLimit' : 'managerOverloaded';
  }

  private chooseSupplier(
    preferred: SupplierId,
    usualDays: number,
  ): { supplier: SupplierId; deliveryDays: number } {
    if (preferred !== 'main' || this.mainSupplierFailedAt === null) {
      return { supplier: preferred, deliveryDays: usualDays };
    }
    if (this.policy.backupSupplier) {
      return { supplier: 'backup', deliveryDays: usualDays * CRISIS.backupDeliveryFactor };
    }
    const daysSinceFailure = (this.clock - this.mainSupplierFailedAt) / DAY;
    const searchDaysLeft = Math.max(0, CRISIS.supplierSearchDays - daysSinceFailure);
    return { supplier: 'second', deliveryDays: searchDaysLeft + usualDays };
  }

  private finishReceipt(task: ActiveTask, purchase: PurchaseCase): void {
    purchase.isReceived = true;
    this.record(purchase, 'received', 'warehouse', 'goodsCounted', task);
    if (purchase.isPaid) this.close(purchase, 'completed');
    else if (!purchase.isInvoiced) purchase.place = 'supplier';
    else if (purchase.isSettling) purchase.place = 'accountant';
    else this.startSettling(purchase);
  }

  private settleInvoice(task: ActiveTask, purchase: PurchaseCase): void {
    const isChecked = task.policy.threeWayMatch;

    if (purchase.isFake && (isChecked || this.judgement.noticesFakeInvoice(purchase))) {
      this.record(purchase, 'invoiceBlocked', 'accountant', 'noMatchingOrder', task);
      this.close(purchase, 'blocked');
      return;
    }
    if (isChecked && !purchase.isReceived) {
      // The check was switched on while this invoice was queued: hold it until the goods arrive.
      purchase.isSettling = false;
      purchase.place = purchase.isAwaitingDelivery ? 'supplier' : 'warehouse';
      return;
    }
    if (isChecked && purchase.overbilled > 0) {
      this.record(purchase, 'queried', 'accountant', 'priceMismatch', task);
      this.assign('clarify', purchase);
      return;
    }

    purchase.isSettling = false;
    purchase.isPaid = true;
    this.record(
      purchase,
      'paid',
      'accountant',
      isChecked ? 'threeWayMatched' : 'paidUnchecked',
      task,
    );
    if (purchase.isFake) this.lose('fraud', purchase, purchase.amount);
    else if (!purchase.isJustified) this.lose('unneededPurchase', purchase, purchase.amount);
    if (purchase.overbilled > 0) this.lose('overpayment', purchase, purchase.overbilled);

    if (purchase.isFake || purchase.isReceived) this.close(purchase, 'completed');
    else purchase.place = purchase.isAwaitingDelivery ? 'supplier' : 'warehouse';
  }

  private startSettling(purchase: PurchaseCase): void {
    purchase.isSettling = true;
    this.assign('settle', purchase);
  }

  // Messages from outside

  private acceptDelivery(purchase: PurchaseCase): void {
    purchase.isAwaitingDelivery = false;
    this.assign('receive', purchase);
  }

  private acceptInvoice(purchase: PurchaseCase): void {
    purchase.isInvoiced = true;
    this.record(purchase, 'invoiced', 'supplier', 'invoiceArrived');
    const mustWaitForGoods = this.policy.threeWayMatch && !purchase.isReceived;
    if (!mustWaitForGoods) this.startSettling(purchase);
  }

  private failMainSupplier(): void {
    if (this.hasMainSupplierFailed) return;
    this.mainSupplierFailedAt = this.clock;

    for (const purchase of this.cases.values()) {
      if (purchase.supplier !== 'main' || !purchase.isAwaitingDelivery) continue;
      if (purchase.isPaid) this.lose('prepaidToFailedSupplier', purchase, purchase.amount);
      purchase.orderVersion++;
      purchase.isAwaitingDelivery = false;
      purchase.isInvoiced = false;
      purchase.isSettling = false;
      purchase.isPaid = false;
      this.record(purchase, 'orderCancelled', 'supplier', 'supplierFailed');
      this.assign('order', purchase);
    }
    this.dropStaleTasks();
  }

  /** Invoices of cancelled orders may still lie on the accountant's desk. */
  private dropStaleTasks(): void {
    for (const worker of WORKERS) {
      const desk = this.desks[worker];
      desk.queue = desk.queue.filter(
        (task) => this.find(task.caseId).orderVersion === task.orderVersion,
      );
    }
  }

  // Bookkeeping

  /** Someone who leaves finishes the file in hand and is paid until then. */
  private countAddedStaff(): number {
    return WORKERS.reduce((sum, worker) => {
      const present = this.desks[worker].seats.filter(
        (seat, index) => index > 0 && (index < this.policy.staff[worker] || seat.active),
      );
      return sum + present.length;
    }, 0);
  }

  private close(purchase: PurchaseCase, outcome: NonNullable<PurchaseCase['outcome']>): void {
    purchase.place = 'archive';
    purchase.closedAt = this.clock;
    purchase.outcome = outcome;
  }

  private lose(kind: LossKind, purchase: PurchaseCase, amount: number): void {
    this.losses.push({ time: this.clock, caseId: purchase.id, kind, amount });
  }

  private record(
    purchase: PurchaseCase,
    activity: Activity,
    actor: Actor,
    reason: Reason,
    task?: ActiveTask,
  ): void {
    purchase.lastActivity = activity;
    this.log.push({
      time: this.clock,
      caseId: purchase.id,
      activity,
      actor,
      reason,
      amount: purchase.amount,
      waited: task ? task.startedAt - task.queuedAt : 0,
      worked: task ? task.finishesAt - task.startedAt : 0,
    });
  }

  private policyAt(time: Minutes): Policy {
    return this.policyHistory.findLast(({ since }) => since <= time)?.policy ?? this.policy;
  }

  private find(caseId: string): PurchaseCase {
    const purchase = this.cases.get(caseId);
    if (!purchase) throw new Error(`Unknown purchase case: ${caseId}`);
    return purchase;
  }
}

function createDesk(): Desk {
  const seats = Array.from({ length: MOST_STAFF }, () => ({ active: null, busyMinutes: 0 }));
  return { queue: [], seats };
}

function roundToHundred(value: number): number {
  return Math.round(value / 100) * 100;
}
