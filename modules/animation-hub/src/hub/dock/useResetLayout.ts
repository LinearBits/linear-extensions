import { useCallback } from 'react';
import { announce } from '@linearbits/sdk/ui';
import { useDock } from './DockProvider';
import { useHubDensity } from '../ui/density';

/** Back to the default dock arrangement and spacing. */
export function useResetLayout(): () => void {
  const { dispatch } = useDock();
  const [, setDensity] = useHubDensity();
  return useCallback(() => {
    dispatch({ type: 'reset' });
    setDensity('comfortable');
    announce('Layout reset');
  }, [dispatch, setDensity]);
}
