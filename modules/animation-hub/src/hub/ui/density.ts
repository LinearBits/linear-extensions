import type { CSSProperties } from 'react';
import { useHubPref } from '../model/useHubPref';

export const DENSITIES = ['compact', 'comfortable', 'spacious'] as const;
type HubDensity = (typeof DENSITIES)[number];

export const DENSITY_LABELS: Record<HubDensity, string> = {
  compact: 'Compact',
  comfortable: 'Comfortable',
  spacious: 'Spacious',
};

// Panel padding, the gap between items in a grid or list, and the gap between
// sections. Panels read them as px-(--hub-pad), gap-(--hub-gap) and
// gap-(--hub-section-gap), so one choice re-spaces every docked panel.
const SPACING: Record<HubDensity, { pad: string; gap: string; section: string }> = {
  compact: { pad: '0.75rem', gap: '0.75rem', section: '1rem' },
  comfortable: { pad: 'clamp(1rem, 2.5vw, 1.25rem)', gap: '1rem', section: '1.5rem' },
  spacious: { pad: 'clamp(1.25rem, 3vw, 1.75rem)', gap: '1.25rem', section: '2rem' },
};

export function densityStyle(density: HubDensity): CSSProperties {
  const { pad, gap, section } = SPACING[density];
  return {
    '--hub-pad': pad,
    '--hub-gap': gap,
    '--hub-section-gap': section,
  } as CSSProperties;
}

/** The Hub-wide spacing choice, remembered like every other Hub presentation pref. */
export function useHubDensity() {
  return useHubPref<HubDensity>('density', 'comfortable', DENSITIES);
}
