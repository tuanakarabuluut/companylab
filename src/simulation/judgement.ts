import { BEHAVIOUR } from './config';
import type { KeyedRandom } from './random';
import type { PurchaseCase } from './types';

/**
 * The points where an employee uses judgement rather than following a procedure. The engine
 * knows only this interface, so rule-based staff can later be replaced by a language model.
 */
export interface Judgement {
  /** Does the buyer skip approval, given how many files wait on the manager's desk? */
  bypassesApproval(purchase: PurchaseCase, managerQueue: number): boolean;
  managerApproves(purchase: PurchaseCase): boolean;
  accountantApprovesBudget(purchase: PurchaseCase): boolean;
  /** Does the accountant notice a fake invoice without comparing it to an order? */
  noticesFakeInvoice(purchase: PurchaseCase): boolean;
}

export class RuleBasedJudgement implements Judgement {
  constructor(private readonly random: KeyedRandom) {}

  bypassesApproval(purchase: PurchaseCase, managerQueue: number): boolean {
    const isOverloaded = managerQueue >= BEHAVIOUR.overloadedQueue;
    const probability = isOverloaded ? BEHAVIOUR.bypassWhenOverloaded : BEHAVIOUR.bypassWhenCalm;
    return this.random.chance(probability, purchase.id, 'bypass');
  }

  managerApproves(purchase: PurchaseCase): boolean {
    return (
      purchase.isJustified ||
      !this.random.chance(BEHAVIOUR.managerSpotsUnjustified, purchase.id, 'manager')
    );
  }

  accountantApprovesBudget(purchase: PurchaseCase): boolean {
    return (
      purchase.isJustified ||
      !this.random.chance(BEHAVIOUR.accountantSpotsUnjustified, purchase.id, 'budget')
    );
  }

  noticesFakeInvoice(purchase: PurchaseCase): boolean {
    return this.random.chance(BEHAVIOUR.accountantSpotsFakeUnaided, purchase.id, 'fake');
  }
}
