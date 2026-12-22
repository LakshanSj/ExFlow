import { useEffect } from 'react';
import { AlertTriangle, Info, Megaphone, Radio, Volume2, VolumeX } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useVisitorExhibition } from '../../contexts/VisitorExhibitionContext';
import { useLiveBroadcast } from '../../contexts/LiveBroadcastContext';
import { EmptyState } from '../../components/ui';

export function ExhibitionAnnouncementsPage() {
  const { exhibition, announcements, refreshExhibition } = useVisitorExhibition();
  const { activeBroadcast, isPlaying, handleListen, handleMute } = useLiveBroadcast();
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

      {/* Live Voice Broadcast Player Card */}
      <section
        className="rounded-[12px] p-5 border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        style={{
          borderColor: activeBroadcast ? '#111111' : '#D6D3CB',
          backgroundColor: activeBroadcast ? '#FFF5F2' : '#FFFFFF',
          boxShadow: activeBroadcast ? '3px 3px 0 0 #111111' : undefined,
        }}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 rounded-[10px] flex items-center justify-center shrink-0"
            style={{
              backgroundColor: activeBroadcast ? '#E9411B' : '#F4F3EE',
              color: activeBroadcast ? '#FFFFFF' : '#57534E',
            }}
          >
            <Radio size={18} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-[16px] font-extrabold text-[#111111] m-0">
                Live Voice Broadcast
              </h2>
              {activeBroadcast ? (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#E9411B] text-white text-[10.5px] font-bold uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                  Live Now
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#F4F3EE] border border-[#D6D3CB] text-[#57534E] text-[10.5px] font-bold uppercase tracking-wider">
                  Offline
                </span>
              )}
            </div>
            <p className="text-[13px] text-[#57534E] mt-1 mb-0">
              {activeBroadcast
                ? isPlaying
                  ? `Playing live organizer audio for ${exhibition.title}.`
                  : `Organizer voice broadcast is live for ${exhibition.title}. Tap Listen Live to hear it.`
                : `No live voice broadcast is active for ${exhibition.title} right now.`}
            </p>
          </div>
        </div>

        {activeBroadcast && (
          <button
            type="button"
            onClick={isPlaying ? handleMute : handleListen}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[8px] text-[13px] font-bold transition-colors cursor-pointer shrink-0 border-0"
            style={{
              backgroundColor: isPlaying ? '#111111' : '#E9411B',
              color: '#FFFFFF',
            }}
          >
            {isPlaying ? <VolumeX size={16} /> : <Volume2 size={16} />}
            <span>{isPlaying ? 'Mute Audio' : 'Listen Live'}</span>
          </button>
        )}
      </section>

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
