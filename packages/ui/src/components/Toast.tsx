'use client';

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { cn } from '../cn';

type Tone = 'ok' | 'bad' | 'info';
type ToastItem = { id: number; tone: Tone; text: ReactNode };

const ToastContext = createContext<(text: ReactNode, tone?: Tone) => void>(() => {});

const tones: Record<Tone, string> = {
  ok: '[&>span]:bg-ok',
  bad: '[&>span]:bg-bad',
  info: '[&>span]:bg-pri',
};

/** Short confirmations ("Class created"). Announced to screen readers, gone after 5 s. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const show = useCallback((text: ReactNode, tone: Tone = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs.slice(-2), { id, tone, text }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 5000);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-20 z-50 flex flex-col items-center gap-2 md:inset-x-auto md:bottom-6 md:end-6 md:items-end"
      >
        {items.map((t) => (
          <div
            key={t.id}
            className={cn(
              'pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-ctl border border-line bg-panel px-3.5 py-2.5 text-body text-ink shadow-card',
              tones[t.tone],
            )}
          >
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" />
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
