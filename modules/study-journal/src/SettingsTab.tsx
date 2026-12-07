import { useEffect, useState } from 'react';
import { usePlatformHost } from '@linearbits/sdk';
import { Card } from '@linearbits/sdk/ui';
import { JournalSwitch } from './controls';
import { PANEL_PAD } from './ui';

const NOTIFY_ON_SOLVE_KEY = 'notifyOnSolve';

export default function SettingsTab() {
  const host = usePlatformHost();
  const { state } = host;
  const [notifyOnSolve, setNotifyOnSolve] = useState(() =>
    state.getLocal<boolean>(NOTIFY_ON_SOLVE_KEY, false),
  );

  useEffect(() => {
    if (!state.available) return undefined;
    let active = true;
    state
      .readCloud<boolean>(NOTIFY_ON_SOLVE_KEY)
      .then((saved) => {
        if (active && typeof saved === 'boolean') setNotifyOnSolve(saved);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [state]);

  const update = (next: boolean) => {
    setNotifyOnSolve(next);
    state.setLocal(NOTIFY_ON_SOLVE_KEY, next);
    if (state.available) {
      state.writeCloud(NOTIFY_ON_SOLVE_KEY, next).catch(() => {
        host.notify('Could not sync Study Journal preference.', 'error');
      });
    }
  };

  return (
    <div className="p-4">
      <Card
        className={PANEL_PAD}
        title="Study Journal preferences"
        subtitle="Control reminders after verified problem runs."
      >
        <JournalSwitch
          label="Remind me to record an invariant after solving a problem"
          hint="A notice appears when a problem run is verified."
          checked={notifyOnSolve}
          onChange={update}
        />
      </Card>
    </div>
  );
}
