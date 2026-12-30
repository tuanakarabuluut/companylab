import type { LogEntry, Minutes, Policy } from '../simulation/types';

export type BrokenRule = 'orderWithoutApproval' | 'paymentWithoutOrder' | 'paymentBeforeReceipt';

export interface Breach {
  rule: BrokenRule;
  entry: LogEntry;
}

interface CaseHistory {
  neededApproval: boolean;
  isApproved: boolean;
  isOrdered: boolean;
  isReceived: boolean;
}

/**
 * Finds broken control rules by reading the event log alone. The simulation never labels its
 * own breaches, so the same check would work on a log exported from a real system.
 */
export function findBreaches(
  log: readonly LogEntry[],
  policyHistory: readonly { since: Minutes; policy: Policy }[],
): Breach[] {
  const histories = new Map<string, CaseHistory>();
  const breaches: Breach[] = [];

  for (const entry of log) {
    const history = histories.get(entry.caseId) ?? {
      neededApproval: false,
      isApproved: false,
      isOrdered: false,
      isReceived: false,
    };
    histories.set(entry.caseId, history);

    switch (entry.activity) {
      case 'requested': {
        const inForce = policyHistory.findLast(({ since }) => since <= entry.time);
        history.neededApproval = !!inForce && entry.amount >= inForce.policy.approvalLimit;
        break;
      }
      case 'approved':
        history.isApproved = true;
        break;
      case 'ordered':
        // A reorder repeats an order that has already been judged.
        if (!history.isOrdered && history.neededApproval && !history.isApproved) {
          breaches.push({ rule: 'orderWithoutApproval', entry });
        }
        history.isOrdered = true;
        break;
      case 'received':
        history.isReceived = true;
        break;
      case 'paid':
        if (!history.isOrdered) breaches.push({ rule: 'paymentWithoutOrder', entry });
        else if (!history.isReceived) breaches.push({ rule: 'paymentBeforeReceipt', entry });
        break;
    }
  }
  return breaches;
}
