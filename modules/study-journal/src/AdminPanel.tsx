import { useEffect, useState } from 'react';
import { usePlatformHost } from '@linearbits/sdk';
import { Badge, Button, Card, cn, StatCard } from '@linearbits/sdk/ui';
import { STUDY_JOURNAL_FLAG } from './flag';
import { formatDateTime, formatTime } from './format';
import { CardGrid, ITEM_GAP, PAGE_PAD, PANEL_PAD, SECTION_GAP, Toolbar } from './ui';

interface Probe {
  readonly healthy: boolean;
  /** ISO timestamp of the answer. */
  readonly checkedAt: string;
}

export default function AdminPanel() {
  const host = usePlatformHost();
  const { fetch: fetchApi } = host;
  const [probe, setProbe] = useState<Probe | null>(null);
  const [probing, setProbing] = useState(true);
  const [probeRun, setProbeRun] = useState(0);

  useEffect(() => {
    let live = true;
    void fetchApi('/api/ext/study-journal/_health')
      .then(
        (res) => res.ok,
        () => false,
      )
      .then((ok) => {
        if (!live) return;
        setProbe({ healthy: ok, checkedAt: new Date().toISOString() });
        setProbing(false);
      });
    return () => {
      live = false;
    };
  }, [fetchApi, probeRun]);

  const reprobe = () => {
    setProbing(true);
    setProbeRun((run) => run + 1);
  };

  const flagOn = host.isFlagEnabled(STUDY_JOURNAL_FLAG);
  const healthy = probe?.healthy ?? null;

  return (
    <div className={cn('mx-auto flex w-full max-w-4xl flex-col', PAGE_PAD, SECTION_GAP)}>
      <Card
        className={PANEL_PAD}
        eyebrow="Owner diagnostics · study-journal"
        title="Study Journal module operations"
        subtitle="Probes GET /api/ext/study-journal/_health and reports live module state."
        actions={
          <span role="status" aria-live="polite">
            <Badge tone={healthy === false ? 'bad' : healthy ? 'good' : 'neutral'}>
              {healthy === null ? 'Checking…' : healthy ? 'API healthy' : 'API unreachable'}
            </Badge>
          </span>
        }
      >
        <div className={cn('flex flex-col', ITEM_GAP)}>
          <CardGrid min="13rem" fit>
            <StatCard
              label="Feature flag"
              value={flagOn ? 'Enabled' : 'Disabled'}
              hint={STUDY_JOURNAL_FLAG}
              tone={flagOn ? 'good' : 'neutral'}
              className="min-w-0 [overflow-wrap:anywhere]"
            />
            <StatCard
              label="API namespace"
              value="/api/ext/study-journal/*"
              hint="Isolated Go ServeMux"
              className="min-w-0 [overflow-wrap:anywhere]"
            />
            <StatCard
              label="GDPR storage"
              value="ext_study_journal_entries"
              hint="Art. 17 erasure & Art. 20 export"
              className="min-w-0 [overflow-wrap:anywhere]"
            />
          </CardGrid>
          <Toolbar
            label="Module operations"
            start={
              <>
                <Button size="sm" variant="ghost" loading={probing} onClick={reprobe}>
                  {probing ? 'Probing…' : 'Re-probe _health'}
                </Button>
                {probe ? (
                  <span className="text-xs tabular-nums text-ink3">
                    Checked{' '}
                    <time
                      dateTime={probe.checkedAt}
                      title={formatDateTime(probe.checkedAt) ?? undefined}
                    >
                      {formatTime(probe.checkedAt)}
                    </time>
                  </span>
                ) : null}
              </>
            }
            end={
              <Button size="sm" variant="quiet" onClick={() => host.navigate('/admin/extensions')}>
                Open platform modules
              </Button>
            }
          />
        </div>
      </Card>
    </div>
  );
}
