import { useLanguage } from '../i18n/language';
import { DAY } from '../simulation/config';
import type { Simulation } from '../simulation/simulation';

const VISIBLE_DAYS = 30;

/** Files still open at the end of each day, with the days on which a crisis began. */
export function OpenFilesChart({ simulation }: { simulation: Simulation }) {
  const { texts } = useLanguage();
  const { cases, crisisHistory, now } = simulation;
  const today = Math.floor(now / DAY);
  const firstDay = Math.max(0, today - VISIBLE_DAYS + 1);

  const days = Array.from({ length: today - firstDay + 1 }, (_, i) => {
    const day = firstDay + i;
    const end = Math.min(now, (day + 1) * DAY);
    let open = 0;
    for (const { createdAt, closedAt } of cases.values()) {
      if (createdAt <= end && (closedAt === null || closedAt > end)) open++;
    }
    const crises = crisisHistory.filter(({ time }) => Math.floor(time / DAY) === day);
    return { day, open, crises };
  });
  const highest = Math.max(...days.map(({ open }) => open));
  const crisisDays = days.filter(({ crises }) => crises.length > 0);

  return (
    <figure className="open-files">
      <figcaption>
        <h3>{texts.openFiles.title}</h3>
        <span>{texts.openFiles.peak(highest)}</span>
      </figcaption>
      <div className="columns">
        {days.map(({ day, open, crises }) => (
          <i
            key={day}
            className={crises.length > 0 ? 'crisis' : undefined}
            style={{ height: `${(open / (highest || 1)) * 100}%` }}
            title={texts.openFiles.day(texts.day(day + 1), open)}
          />
        ))}
      </div>
      {crisisDays.map(({ day, crises }) => (
        <p key={day}>
          <b>{texts.day(day + 1)}</b>{' '}
          {[...new Set(crises.map(({ crisis }) => texts.crises[crisis]))].join(', ')}
        </p>
      ))}
    </figure>
  );
}
