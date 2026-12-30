import { useEffect, useState, useSyncExternalStore } from 'react';
import { CompanyRunner } from '../companyRunner';
import { getLocalisation, LanguageContext, loadLanguage, saveLanguage } from '../i18n/language';
import { ExperimentPanel } from './ExperimentPanel';
import { Header } from './Header';
import { ImportPanel } from './ImportPanel';
import { KeyFigures } from './KeyFigures';
import { LogPanel } from './LogPanel';
import { ProcessPanel } from './ProcessPanel';
import { RulesPanel } from './RulesPanel';
import { SceneView } from './SceneView';
import { Tabs, type Tab } from './Tabs';

export function App() {
  const [runner] = useState(() => new CompanyRunner());
  const [language, setLanguage] = useState(loadLanguage);
  const [tab, setTab] = useState<Tab>('rules');
  const [selectedCase, setSelectedCase] = useState<string | null>(null);
  useSyncExternalStore(runner.subscribe, runner.getVersion);

  useEffect(() => {
    runner.start();
    return () => runner.stop();
  }, [runner]);

  useEffect(() => {
    document.documentElement.lang = language;
    saveLanguage(language);
  }, [language]);

  const { simulation } = runner;

  function selectCase(caseId: string | null) {
    setSelectedCase(caseId);
    if (caseId) setTab('log');
  }

  function restart() {
    setSelectedCase(null);
    runner.restart();
  }

  return (
    <LanguageContext value={getLocalisation(language)}>
      <main className="layout">
        <section className="stage">
          <SceneView runner={runner} selectedCase={selectedCase} onSelectCase={selectCase} />
          <Header
            runner={runner}
            onRestart={restart}
            onSwitchLanguage={() => setLanguage(language === 'tr' ? 'en' : 'tr')}
          />
          <KeyFigures simulation={simulation} />
        </section>
        <aside className="sheet">
          <Tabs selected={tab} onSelect={setTab} />
          <div className="sheet-body" role="tabpanel" id="panel" aria-labelledby={`tab-${tab}`}>
            {tab === 'rules' && <RulesPanel runner={runner} />}
            {tab === 'process' && <ProcessPanel simulation={simulation} />}
            {tab === 'log' && (
              <LogPanel simulation={simulation} selectedCase={selectedCase} onSelect={selectCase} />
            )}
            {tab === 'experiment' && (
              <ExperimentPanel
                policy={simulation.policy}
                onApply={(policy) => runner.changePolicy(policy)}
              />
            )}
            {tab === 'data' && <ImportPanel />}
          </div>
        </aside>
      </main>
    </LanguageContext>
  );
}
