import type { ProblemPlugin } from '@linearbits/runtime';

export async function loadAnimation(_id: string): Promise<ProblemPlugin | null> {
  return null;
}

export function invalidateAnimation(_id?: string): void {}
