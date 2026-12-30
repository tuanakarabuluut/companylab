import { measure } from '../analysis/metrics';
import { useLanguage } from '../i18n/language';
import type { Simulation } from '../simulation/simulation';

export function KeyFigures({ simulation }: { simulation: Simulation }) {
  const { texts, money, number } = useLanguage();
  const metrics = measure(simulation);
  const figures = [
    [texts.metrics.open, number(metrics.open)],
    [texts.metrics.averageDays, texts.days(number(metrics.averageDays, 1))],
    [texts.metrics.losses, money(metrics.losses)],
    [texts.metrics.breaches, number(metrics.breaches)],
  ] as const;

  return (
    <div className="figures">
      <dl>
        {figures.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <ul className="papers">
        {(['request', 'order', 'receipt', 'invoice'] as const).map((paper) => (
          <li key={paper} className={paper}>
            {texts.papers[paper]}
          </li>
        ))}
      </ul>
    </div>
  );
}
