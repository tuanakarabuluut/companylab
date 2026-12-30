import { SPEEDS, type CompanyRunner } from '../companyRunner';
import { useLanguage } from '../i18n/language';
import { DAY } from '../simulation/config';

interface Props {
  runner: CompanyRunner;
  onRestart: () => void;
  onSwitchLanguage: () => void;
}

export function Header({ runner, onRestart, onSwitchLanguage }: Props) {
  const { texts } = useLanguage();
  const day = Math.floor(runner.simulation.now / DAY) + 1;

  return (
    <header className="header">
      <div className="title">
        <h1>CompanyLab</h1>
        <p>{texts.intro}</p>
      </div>
      <div className="controls">
        <span className="day">{texts.day(day)}</span>
        <button type="button" className="play" onClick={() => runner.toggleRunning()}>
          {runner.isRunning ? texts.pause : texts.resume}
        </button>
        <div className="speeds">
          {SPEEDS.map((speed) => (
            <button
              key={speed}
              type="button"
              aria-label={texts.speed(speed)}
              aria-pressed={runner.speed === speed}
              onClick={() => runner.setSpeed(speed)}
            >
              {speed}×
            </button>
          ))}
        </div>
        <button type="button" onClick={onRestart}>
          {texts.restart}
        </button>
        <button type="button" onClick={onSwitchLanguage}>
          {texts.otherLanguage}
        </button>
      </div>
    </header>
  );
}
