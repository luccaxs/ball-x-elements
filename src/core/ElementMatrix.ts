import { ElementId } from './types';

export interface CounterResult {
  multiplier: number;
  ignoreShield: boolean;
  immune: boolean;
  label?: string;
}

const ADVANTAGES: Partial<Record<ElementId, Partial<Record<ElementId, CounterResult>>>> = {
  agua: {
    fogo: { multiplier: 1.45, ignoreShield: false, immune: false, label: 'EXTINÇÃO!' },
  },
  fogo: {
    vento: { multiplier: 1.45, ignoreShield: false, immune: false, label: 'TEMPESTADE!' },
    veneno: { multiplier: 1.3, ignoreShield: false, immune: false, label: 'COMBUSTÃO!' },
  },
  vento: {
    terra: { multiplier: 1.35, ignoreShield: false, immune: false, label: 'EROSÃO!' },
  },
  terra: {
    agua: { multiplier: 1.35, ignoreShield: false, immune: false, label: 'ABSORÇÃO!' },
    raio: { multiplier: 1.45, ignoreShield: false, immune: false, label: 'ATERRAMENTO!' },
  },
  raio: {
    agua: { multiplier: 1.5, ignoreShield: false, immune: false, label: 'CONDUÇÃO!' },
    terra: { multiplier: 0.55, ignoreShield: false, immune: false, label: 'ATERRADO!' },
  },
  luz: {
    sombra: { multiplier: 1.5, ignoreShield: false, immune: false, label: 'PURIFICAÇÃO!' },
  },
  sombra: {
    veneno: { multiplier: 1.4, ignoreShield: false, immune: false, label: 'SUPRESSÃO!' },
  },
  veneno: {
    terra: { multiplier: 1.45, ignoreShield: true, immune: false, label: 'CORROSÃO!' },
  },
};

export function evaluateCounter(
  attacker: ElementId,
  defender: ElementId,
  defenderWet = false
): CounterResult {
  // Raio contra alvo molhado causa condução crítica independente do elemento base
  if (attacker === 'raio' && defenderWet && defender !== 'terra') {
    return {
      multiplier: 1.55,
      ignoreShield: true,
      immune: false,
      label: 'ELETROCUÇÃO!',
    };
  }

  const rule = ADVANTAGES[attacker]?.[defender];
  if (rule) return rule;

  return {
    multiplier: 1.0,
    ignoreShield: attacker === 'raio',
    immune: false,
  };
}
