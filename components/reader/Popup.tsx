'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SiteTarget } from '@/src/site/types';
import { TargetCard } from './TargetCard';

export interface PopupState {
  targets: SiteTarget[];
  rect: { left: number; top: number; bottom: number };
  pinned: boolean;
}

/** Pop-up do dispositivo citado: aparece ao passar o mouse; ao clicar/tocar, fica fixo até fechar. */
export default function Popup({ state, onClose, onGo, onHoverIn, onHoverOut }: {
  state: PopupState | null;
  onClose: () => void;
  onGo: (t: SiteTarget) => void;
  onHoverIn: () => void;
  onHoverOut: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!state || !ref.current) return setPos(null);
    const W = ref.current.offsetWidth, H = ref.current.offsetHeight;
    const left = Math.min(Math.max(8, state.rect.left), window.innerWidth - W - 8);
    let top = state.rect.bottom + 8;
    if (top + H > window.innerHeight - 8) top = Math.max(8, state.rect.top - H - 8);
    setPos({ left, top });
  }, [state]);

  useEffect(() => {
    if (!state) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    if (state.pinned) ref.current?.focus();
    return () => window.removeEventListener('keydown', key);
  }, [state, onClose]);

  if (!state) return null;
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Dispositivo citado"
      tabIndex={-1}
      onMouseEnter={onHoverIn}
      onMouseLeave={onHoverOut}
      className="fixed z-50 max-h-[60vh] w-[min(440px,calc(100vw-24px))] overflow-auto rounded-[14px] border border-line bg-paper p-2.5 shadow-[0_18px_50px_rgba(0,0,0,.18)]"
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
    >
      {state.pinned && (
        <button onClick={onClose} className="float-right -mt-1 min-h-[36px] min-w-[36px] rounded-full text-lg text-mut" aria-label="Fechar">
          ×
        </button>
      )}
      <div className="flex flex-col gap-2">
        {state.targets.map((t, i) => (
          <TargetCard key={i} t={t} onGo={onGo} />
        ))}
      </div>
    </div>
  );
}
