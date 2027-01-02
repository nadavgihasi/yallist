import { createContext, useContext, type ReactNode } from 'react';

type Ground = 'paper' | 'white';

const SurfaceContext = createContext<Ground>('paper');

/** Says what its children are drawn on, so a pill on white isn't white. */
export function Surface({ on, children }: { on: Ground; children: ReactNode }) {
  return <SurfaceContext.Provider value={on}>{children}</SurfaceContext.Provider>;
}

export const useSurface = () => useContext(SurfaceContext);
