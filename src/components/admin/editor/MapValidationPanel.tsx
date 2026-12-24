import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { MapValidationReport, ValidationIssue } from '../../../engine/validation/mapValidator';

interface MapValidationPanelProps {
  report: MapValidationReport;
  onSelectIssue: (issue: ValidationIssue) => void;
}

export function MapValidationPanel({ report, onSelectIssue }: MapValidationPanelProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
      <div
        style={{
          padding: '0.65rem',
          borderRadius: '0.5rem',
          border: '1px solid var(--admin-border)',
          background: report.isPublishable ? 'rgba(16,185,129,0.08)' : 'rgba(225,29,72,0.08)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.45rem',
          fontSize: '0.78rem',
          fontWeight: 700,
          color: report.isPublishable ? '#047857' : '#BE123C',
        }}
      >
        {report.isPublishable ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
        <span>
          {report.isPublishable
            ? `Ready to publish (${report.warnings.length} advisory)`
            : `${report.errors.length} blocking error(s)`}
        </span>
      </div>

      {report.errors.length > 0 && (
        <div>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#BE123C', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
            Blocking Errors ({report.errors.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            {report.errors.map((issue) => (
              <button
                key={issue.id}
                type="button"
                onClick={() => onSelectIssue(issue)}
                style={{
                  textAlign: 'left',
                  padding: '0.45rem 0.55rem',
                  borderRadius: '0.4rem',
                  border: '1px solid rgba(225,29,72,0.25)',
                  background: '#fff',
                  fontSize: '0.73rem',
                  color: '#111111',
                  cursor: issue.targetId ? 'pointer' : 'default',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.35rem',
                }}
              >
                <XCircle size={13} color="#E11D48" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{issue.message}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {report.warnings.length > 0 && (
        <div>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#B45309', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
            Advisory Warnings ({report.warnings.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            {report.warnings.map((issue) => (
              <button
                key={issue.id}
                type="button"
                onClick={() => onSelectIssue(issue)}
                style={{
                  textAlign: 'left',
                  padding: '0.45rem 0.55rem',
                  borderRadius: '0.4rem',
                  border: '1px solid rgba(217,119,6,0.25)',
                  background: '#fff',
                  fontSize: '0.73rem',
                  color: '#111111',
                  cursor: issue.targetId ? 'pointer' : 'default',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.35rem',
                }}
              >
                <AlertTriangle size={13} color="#D97706" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{issue.message}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {report.errors.length === 0 && report.warnings.length === 0 && (
        <div style={{ fontSize: '0.78rem', color: 'var(--admin-text-muted)' }}>
          All checks passed. No geometry, calibration, or connectivity issues detected.
        </div>
      )}
    </div>
  );
}
