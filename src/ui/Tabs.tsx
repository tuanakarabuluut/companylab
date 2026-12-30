import type { KeyboardEvent } from 'react';
import { useLanguage } from '../i18n/language';

const TABS = ['rules', 'process', 'log', 'experiment', 'data'] as const;
export type Tab = (typeof TABS)[number];

interface Props {
  selected: Tab;
  onSelect: (tab: Tab) => void;
}

export function Tabs({ selected, onSelect }: Props) {
  const { texts } = useLanguage();

  function moveWithArrows(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    const next = TABS[(TABS.indexOf(selected) + step + TABS.length) % TABS.length] ?? selected;
    onSelect(next);
    document.getElementById(`tab-${next}`)?.focus();
  }

  return (
    <div className="tabs" role="tablist" onKeyDown={moveWithArrows}>
      {TABS.map((tab) => (
        <button
          key={tab}
          id={`tab-${tab}`}
          type="button"
          role="tab"
          aria-selected={tab === selected}
          aria-controls="panel"
          tabIndex={tab === selected ? 0 : -1}
          onClick={() => onSelect(tab)}
        >
          {texts.tabs[tab]}
        </button>
      ))}
    </div>
  );
}
