import { WORKERS, type Policy } from './types';

export function haveSameRules(a: Policy, b: Policy): boolean {
  return (
    a.approvalLimit === b.approvalLimit &&
    a.budgetCheck === b.budgetCheck &&
    a.threeWayMatch === b.threeWayMatch &&
    a.backupSupplier === b.backupSupplier &&
    WORKERS.every((worker) => a.staff[worker] === b.staff[worker])
  );
}
