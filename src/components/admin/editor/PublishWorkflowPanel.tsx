import { useEffect, useState } from 'react';
import { Rocket, History, Eye, Save, AlertTriangle } from 'lucide-react';
import type { MapVersion } from '../../../lib/supabase';
import type { MapValidationReport } from '../../../engine/validation/mapValidator';
import { fetchMapVersions, upsertMapVersion } from '../../../services/indoorMapService';

interface PublishWorkflowPanelProps {
  venueId: string | null;
  exhibitionId: string | null;
  isDirty: boolean;
  validation: MapValidationReport;
  previewHref: string;
  onSaveDraft: () => Promise<void>;
  onPublishedMessage: (msg: string) => void;
}

export function PublishWorkflowPanel({
  venueId,
  exhibitionId,
  isDirty,
  validation,
  previewHref,
  onSaveDraft,
  onPublishedMessage,
}: PublishWorkflowPanelProps) {
  const [versions, setVersions] = useState<MapVersion[]>([]);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!venueId) return;
    fetchMapVersions(venueId, exhibitionId).then(setVersions);
  }, [venueId, exhibitionId]);

  const handlePublish = async () => {
    if (!validation.isPublishable) return;
    setBusy(true);
    try {
      if (isDirty) {
        await onSaveDraft();
      }
      if (venueId) {
        // Archive previous published versions
        for (const v of versions.filter((item) => item.status === 'published')) {
          await upsertMapVersion({ ...v, status: 'archived' });
        }
        const nextNum = versions.length > 0 ? Math.max(...versions.map((v) => v.version_number)) + 1 : 1;
        const published = await upsertMapVersion({
          venue_id: venueId,
          exhibition_id: exhibitionId,
          version_number: nextNum,
          status: 'published',
          notes: notes.trim() || `Published map v${nextNum}`,
          published_at: new Date().toISOString(),
        });
        setVersions((prev) => [published, ...prev.map((v) => (v.status === 'published' ? { ...v, status: 'archived' as const } : v))]);
        setNotes('');
        onPublishedMessage(`Published Map Version v${published.version_number} to visitors.`);
      } else {
        onPublishedMessage('Draft saved. Assign a venue to track published map versions.');
      }
    } catch (err) {
      onPublishedMessage(err instanceof Error ? err.message : 'Failed to publish map version.');
    } finally {
      setBusy(false);
    }
  };

  const handleRollback = async (target: MapVersion) => {
    if (!venueId) return;
    setBusy(true);
    try {
      for (const v of versions.filter((item) => item.status === 'published')) {
        await upsertMapVersion({ ...v, status: 'archived' });
      }
      const restored = await upsertMapVersion({
        ...target,
        status: 'published',
        published_at: new Date().toISOString(),
      });
      setVersions((prev) =>
        prev.map((v) =>
          v.id === restored.id
            ? restored
            : v.status === 'published'
            ? { ...v, status: 'archived' as const }
            : v
        )
      );
      onPublishedMessage(`Rolled back live map to v${restored.version_number}.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div style={{ fontSize: '0.75rem', color: 'var(--admin-text-secondary)', lineHeight: 1.45 }}>
        Workflow: <strong>Draft</strong> → <strong>Validate</strong> → <strong>Preview</strong> → <strong>Publish</strong>
      </div>

      <div style={{ display: 'flex', gap: '0.4rem' }}>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ flex: 1 }}
          onClick={onSaveDraft}
          disabled={!isDirty || busy}
        >
          <Save size={13} /> Save Draft
        </button>
        <a
          href={previewHref}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-ghost btn-sm"
          style={{ flex: 1, textAlign: 'center' }}
        >
          <Eye size={13} /> Preview
        </a>
      </div>

      {!validation.isPublishable && (
        <div
          style={{
            padding: '0.55rem',
            borderRadius: '0.45rem',
            background: 'rgba(225,29,72,0.08)',
            border: '1px solid rgba(225,29,72,0.25)',
            fontSize: '0.73rem',
            color: '#BE123C',
            display: 'flex',
            gap: '0.35rem',
          }}
        >
          <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>Resolve {validation.errors.length} validation error(s) before publishing.</span>
        </div>
      )}

      <input
        type="text"
        className="form-input"
        placeholder="Release notes (e.g. Hall A booths finalized)"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />

      <button
        type="button"
        className="btn btn-primary btn-sm"
        disabled={busy || !validation.isPublishable}
        onClick={handlePublish}
      >
        <Rocket size={14} /> {busy ? 'Publishing...' : 'Publish Live Map'}
      </button>

      {versions.length > 0 && (
        <div style={{ marginTop: '0.25rem' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--admin-text-muted)', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <History size={12} /> Version History
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: 190, overflowY: 'auto' }}>
            {versions.map((v) => (
              <div
                key={v.id}
                style={{
                  padding: '0.45rem 0.55rem',
                  borderRadius: '0.4rem',
                  border: '1px solid var(--admin-border)',
                  background: '#fff',
                  fontSize: '0.73rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.4rem',
                }}
              >
                <div>
                  <strong>v{v.version_number}</strong>{' '}
                  <span style={{ color: v.status === 'published' ? '#047857' : 'var(--admin-text-muted)', fontWeight: 600 }}>
                    ({v.status})
                  </span>
                  {v.notes && <div style={{ fontSize: '0.68rem', color: 'var(--admin-text-muted)' }}>{v.notes}</div>}
                </div>
                {v.status !== 'published' && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={busy}
                    onClick={() => handleRollback(v)}
                    style={{ fontSize: '0.68rem', padding: '0.2rem 0.45rem' }}
                  >
                    Restore
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
