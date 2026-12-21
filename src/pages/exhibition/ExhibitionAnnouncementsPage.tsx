import { useEffect } from 'react';
import { AlertTriangle, Info, Megaphone } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useVisitorExhibition } from '../../contexts/VisitorExhibitionContext';
import { EmptyState } from '../../components/ui';

export function ExhibitionAnnouncementsPage() {
  const { exhibition, announcements, refreshExhibition } = useVisitorExhibition();
  const exhibitionId = exhibition?.id;

  useEffect(() => {
    if (!exhibitionId) return;
    const channel = supabase
      .channel(`exhibition-announcements-${exhibitionId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'announcements' },
        () => {
          refreshExhibition();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [exhibitionId, refreshExhibition]);

  if (!exhibition) return null;

  return (
    <div className="visitor-container py-6 sm:py-8 space-y-5">
      <div className="bg-white border border-[#111111] rounded-[12px] p-5 shadow-[4px_4px_0_0_#111111]">
        <h1 className="text-[24px] font-extrabold tracking-tight m-0">
          Announcements &amp; Live Updates
        </h1>
        <p className="text-[13.5px] text-[#57534E] mt-1 mb-0">
          Official updates and emergency notices for <strong>{exhibition.title}</strong>.
        </p>
      </div>

      {announcements.length === 0 ? (
        <EmptyState
          icon={<Megaphone size={28} />}
          title="No Announcements Yet"
          description={`There are no active announcements for ${exhibition.title} right now.`}
        />
      ) : (
        <div className="space-y-3">
          {announcements.map((ann) => {
            const isEmergency = ann.type === 'emergency';
            const isWarning = ann.type === 'warning';
            return (
              <article
                key={ann.id}
                className="bg-white rounded-[10px] p-5 border"
                style={{
                  borderColor: isEmergency ? '#E9411B' : isWarning ? '#D97706' : '#D6D3CB',
                  backgroundColor: isEmergency ? '#FFF5F2' : '#FFFFFF',
                }}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span
                    className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider"
                    style={{
                      color: isEmergency ? '#E9411B' : isWarning ? '#B45309' : '#111111',
                    }}
                  >
                    {isEmergency || isWarning ? <AlertTriangle size={13} /> : <Info size={13} />}
                    <span>{ann.type}</span>
                  </span>
                  <span className="text-[11.5px] text-[#57534E]">
                    {new Date(ann.created_at).toLocaleString()}
                  </span>
                </div>
                <h2 className="text-[16px] font-extrabold text-[#111111] m-0">{ann.title}</h2>
                <p className="text-[13.5px] text-[#57534E] leading-relaxed mt-1.5 mb-0">
                  {ann.message}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
