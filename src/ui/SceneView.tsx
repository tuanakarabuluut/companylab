import { useEffect, useRef } from 'react';
import type { CompanyRunner } from '../companyRunner';
import { useLanguage } from '../i18n/language';
import { CompanyScene } from '../scene/companyScene';
import { WORKERS, type Worker } from '../simulation/types';

const COMPANY_NAME = 'Marmara Pompa';

interface Props {
  runner: CompanyRunner;
  selectedCase: string | null;
  onSelectCase: (caseId: string | null) => void;
}

export function SceneView({ runner, selectedCase, onSelectCase }: Props) {
  const { texts } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelRefs = useRef<Partial<Record<Worker, HTMLDivElement | null>>>({});

  // The scene outlives renders, so it reads the latest props through this ref.
  const latest = useRef({ selectedCase, onSelectCase });
  useEffect(() => {
    latest.current = { selectedCase, onSelectCase };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const { manager, buyer, warehouse, accountant } = labelRefs.current;
    if (!canvas || !manager || !buyer || !warehouse || !accountant) return;

    let scene: CompanyScene | null = null;
    let stopListening: (() => void) | null = null;
    let isCancelled = false;

    // The roof sign is painted onto a canvas, which needs the font to be ready.
    const fontReady = document.fonts.load('700 112px "Familjen Grotesk"').catch(() => []);
    void Promise.race([fontReady, wait(1500)]).then(() => {
      if (isCancelled) return;
      const labels = { manager, buyer, warehouse, accountant };
      const created = new CompanyScene(canvas, labels, {
        companyName: COMPANY_NAME,
        onSelectCase: (caseId) => latest.current.onSelectCase(caseId),
      });
      scene = created;
      stopListening = runner.onFrame((simulation, seconds) =>
        created.render(simulation, latest.current.selectedCase, seconds),
      );
    });

    return () => {
      isCancelled = true;
      stopListening?.();
      scene?.dispose();
    };
  }, [runner]);

  return (
    <div className="scene">
      <canvas ref={canvasRef} role="img" aria-label={texts.sceneLabel} />
      {WORKERS.map((worker) => (
        <div
          key={worker}
          className="room-label"
          ref={(element) => {
            labelRefs.current[worker] = element;
          }}
        >
          <strong>{texts.workers[worker]}</strong>
          <span className="wide-only">
            {texts.waiting(runner.simulation.desks[worker].queue.length)}
          </span>
          <span className="narrow-only">{runner.simulation.desks[worker].queue.length}</span>
        </div>
      ))}
    </div>
  );
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
