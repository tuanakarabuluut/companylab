import type { CompanyRunner } from '../companyRunner';
import { useLanguage } from '../i18n/language';
import { ADDED_EMPLOYEE_PER_DAY, MOST_STAFF } from '../simulation/config';
import { WORKERS, type Crisis } from '../simulation/types';

const SWITCHES = ['threeWayMatch', 'budgetCheck', 'backupSupplier'] as const;

export function RulesPanel({ runner }: { runner: CompanyRunner }) {
  const { texts, money } = useLanguage();
  const { rules, crises, staffing } = texts;
  const { policy, hasMainSupplierFailed, isDemandSurging, isManagerAway } = runner.simulation;

  const crisisButtons: { crisis: Crisis; hint: string; isDisabled: boolean }[] = [
    {
      crisis: 'supplierFailure',
      hint: hasMainSupplierFailed ? crises.supplierFailureDone : crises.supplierFailureHint,
      isDisabled: hasMainSupplierFailed,
    },
    { crisis: 'fakeInvoices', hint: crises.fakeInvoicesHint, isDisabled: false },
    {
      crisis: 'demandSurge',
      hint: isDemandSurging ? crises.demandSurgeActive : crises.demandSurgeHint,
      isDisabled: isDemandSurging,
    },
    {
      crisis: 'managerLeave',
      hint: isManagerAway ? crises.managerLeaveActive : crises.managerLeaveHint,
      isDisabled: isManagerAway,
    },
  ];

  return (
    <>
      <section>
        <h2>{crises.title}</h2>
        <div className="crises">
          {crisisButtons.map(({ crisis, hint, isDisabled }) => (
            <button
              key={crisis}
              type="button"
              disabled={isDisabled}
              onClick={() => runner.trigger(crisis)}
            >
              <strong>{crises[crisis]}</strong>
              <span>{hint}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2>{rules.title}</h2>
        <p className="hint">{rules.hint}</p>
        <div className="rule">
          <label htmlFor="approval-limit">
            <strong>{rules.approvalLimit}</strong>
            <output htmlFor="approval-limit">{money(policy.approvalLimit)}</output>
          </label>
          <input
            id="approval-limit"
            type="range"
            min={0}
            max={150_000}
            step={5_000}
            value={policy.approvalLimit}
            onChange={(event) => runner.changePolicy({ approvalLimit: Number(event.target.value) })}
          />
          <p>{rules.approvalLimitHint}</p>
        </div>
        {SWITCHES.map((rule) => (
          <label key={rule} className="rule switch">
            <input
              type="checkbox"
              role="switch"
              checked={policy[rule]}
              onChange={(event) => runner.changePolicy({ [rule]: event.target.checked })}
            />
            <strong>{rules[rule]}</strong>
            <p>{rules[`${rule}Hint`]}</p>
          </label>
        ))}
      </section>
      <section>
        <h2>{staffing.title}</h2>
        <p className="hint">{staffing.hint(money(ADDED_EMPLOYEE_PER_DAY))}</p>
        {WORKERS.map((worker) => {
          const count = policy.staff[worker];
          const change = (step: number) =>
            runner.changePolicy({ staff: { ...policy.staff, [worker]: count + step } });
          return (
            <div
              key={worker}
              className="rule stepper"
              role="group"
              aria-label={texts.workers[worker]}
            >
              <strong>{texts.workers[worker]}</strong>
              <button
                type="button"
                aria-label={staffing.remove(texts.workers[worker])}
                disabled={count === 1}
                onClick={() => change(-1)}
              >
                −
              </button>
              <output>{count}</output>
              <button
                type="button"
                aria-label={staffing.add(texts.workers[worker])}
                disabled={count === MOST_STAFF}
                onClick={() => change(1)}
              >
                +
              </button>
            </div>
          );
        })}
      </section>
      <p className="footnote">{texts.footnote}</p>
    </>
  );
}
