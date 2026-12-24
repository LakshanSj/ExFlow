import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  Clock,
  Grid,
  Map as MapIcon,
  MapPin,
  Megaphone,
  Navigation,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useVisitorExhibition } from '../../contexts/VisitorExhibitionContext';
import { parseEventDescription } from '../../utils/events';

function formatDateRange(start?: string | null, end?: string | null): string {
  if (!start && !end) return 'Dates TBA';
  try {
    const fmt = (d: string) =>
      new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    if (start && end && start !== end) return `${fmt(start)} – ${fmt(end)}`;
    return fmt((start || end)!);
  } catch {
    return start || end || 'Dates TBA';
  }
}

export function PreviewExhibitionOverviewPage() {
  const { exhibition, venue, exhibitors, facilityStores, events, announcements, basePath } =
    useVisitorExhibition();
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const toggleSpeakAnnouncement = (id: string, title: string, message: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(`${title}. ${message}`);
    utterance.onend = () => setSpeakingId((curr) => (curr === id ? null : curr));
    utterance.onerror = () => setSpeakingId((curr) => (curr === id ? null : curr));
    setSpeakingId(id);
    window.speechSynthesis.speak(utterance);
  };

  if (!exhibition) return null;
  const cover = exhibition.image_url || null;
  const venueLabel = venue
    ? `${venue.name}${venue.location ? ` · ${venue.location}` : ''}`
    : exhibition.location || 'Venue TBA';
  const hoursLabel =
    exhibition.opening_time || exhibition.closing_time
      ? `${exhibition.opening_time || '09:00'} – ${exhibition.closing_time || '18:00'}`
      : 'Standard Exhibition Hours';

  const featuredExhibitors = exhibitors.slice(0, 6);
  const inlineAnnouncements = announcements.slice(0, 3);

  return (
    <div>
      {/* Distinct "Venue Pass" Dark Ink Header Band */}
      <section className="bg-[#111111] text-white">
        <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-9 lg:grid lg:grid-cols-[1.25fr_1fr] lg:items-end lg:gap-10">
          <div>
            <div className="mb-3 flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-[2px]"
                style={{ backgroundColor: exhibition.brand_color || '#E9411B' }}
                aria-hidden="true"
              />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-white/70">
                Venue Pass
              </span>
            </div>
            <h1 className="m-0 text-[26px] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-[36px] lg:text-[42px]">
              {exhibition.title}
            </h1>
            <p className="m-0 mt-3 max-w-xl text-[14px] leading-relaxed text-white/75 sm:text-[15px]">
              {exhibition.description ||
                'Navigate booths, check upcoming schedule sessions, and find venue facilities.'}
            </p>

            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[12.5px] text-white/85">
              <span className="inline-flex items-center gap-1.5">
                <MapPin size={14} className="text-[#E9411B]" />
                {venueLabel}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays size={14} className="text-[#0F9D92]" />
                {formatDateRange(exhibition.start_date, exhibition.end_date)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock size={14} className="text-white/60" />
                {hoursLabel}
              </span>
            </div>

            {/* Primary Wayfinding Actions */}
            <div className="mt-6 grid grid-cols-2 gap-2.5 sm:flex">
              <Link
                to={`${basePath}/map`}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-[8px] bg-[#E9411B] px-4 text-[13.5px] font-bold text-white no-underline hover:bg-[#D13612] transition-colors sm:px-6 sm:text-[14px]"
              >
                <MapIcon size={16} />
                <span>Open Indoor Map</span>
              </Link>
              <Link
                to={`${basePath}/explore`}
                className={
                  exhibitors.length > 0
                    ? 'inline-flex h-11 items-center justify-center gap-2 rounded-[8px] bg-[#0F9D92] px-4 text-[13.5px] font-bold text-white no-underline hover:bg-[#0B7A71] transition-colors sm:px-6 sm:text-[14px]'
                    : 'inline-flex h-11 items-center justify-center gap-2 rounded-[8px] border border-white/25 bg-white/10 px-4 text-[13.5px] font-semibold text-white no-underline hover:bg-white/15 transition-colors sm:px-6 sm:text-[14px]'
                }
              >
                <Grid size={15} />
                <span>{exhibitors.length > 0 ? `Explore (${exhibitors.length})` : 'Explore'}</span>
              </Link>
            </div>
          </div>

          {cover && (
            <div className="mt-6 overflow-hidden rounded-[8px] border border-white/15 lg:mt-0">
              <img
                src={cover}
                alt={exhibition.title}
                className="aspect-[16/9] w-full object-cover"
              />
            </div>
          )}
        </div>
      </section>

      {/* Body Content — Asymmetric Desktop Layout */}
      <div className="mx-auto max-w-[1200px] space-y-8 px-4 py-6 sm:px-6 sm:py-10">
        {/* Inline Announcements (with Listen / Stop button) */}
        {inlineAnnouncements.length > 0 && (
          <section className="space-y-2">
            {inlineAnnouncements.map((ann) => {
              const isSpeaking = speakingId === ann.id;
              return (
                <aside
                  key={ann.id}
                  className="flex flex-col gap-3 border-l-[3px] border-[#E9411B] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <Megaphone size={16} className="mt-0.5 shrink-0 text-[#E9411B]" />
                    <div className="min-w-0">
                      <p className="m-0 text-[13.5px] font-bold text-[#111111]">
                        {ann.title}
                      </p>
                      <p className="m-0 mt-0.5 text-[13px] text-[#57534E]">
                        {ann.message}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleSpeakAnnouncement(ann.id, ann.title, ann.message)}
                    aria-pressed={isSpeaking}
                    className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[6px] border px-3 text-[12px] font-bold transition-colors"
                    style={{
                      borderColor: isSpeaking ? '#111111' : '#D6D3CB',
                      backgroundColor: isSpeaking ? '#111111' : '#F4F3EE',
                      color: isSpeaking ? '#FFFFFF' : '#111111',
                    }}
                  >
                    {isSpeaking ? <VolumeX size={13} /> : <Volume2 size={13} />}
                    <span>{isSpeaking ? 'Stop' : 'Listen'}</span>
                  </button>
                </aside>
              );
            })}

            <Link
              to={`${basePath}/announcements`}
              className="inline-flex items-center gap-1 text-[12px] font-bold text-[#E9411B] no-underline hover:underline"
            >
              <span>All announcements &amp; live broadcasts ({announcements.length})</span>
              <ArrowRight size={12} />
            </Link>
          </section>
        )}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.35fr_1fr] lg:gap-12">
          {/* First: Schedule Highlights */}
          <section>
            <div className="mb-3 flex items-baseline justify-between border-b border-[#111111] pb-2">
              <h2 className="m-0 text-[13px] font-extrabold uppercase tracking-[0.08em] text-[#111111]">
                Schedule Highlights
              </h2>
              <Link
                to={`${basePath}/schedule`}
                className="inline-flex items-center gap-1 text-[12.5px] font-bold text-[#E9411B] no-underline hover:underline"
              >
                <span>Full schedule</span>
                <ArrowRight size={13} />
              </Link>
            </div>

            {events.length === 0 ? (
              <p className="m-0 py-6 text-[13.5px] text-[#57534E]">
                No schedule sessions published yet.
              </p>
            ) : (
              <ul className="m-0 list-none divide-y divide-[#E2DFD7] p-0">
                {events.map((ev) => {
                  const parsed = parseEventDescription(ev.description);
                  const startLabel = ev.start_time
                    ? new Date(ev.start_time).toLocaleString('en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })
                    : 'Time TBA';
                  const endLabel = ev.end_time
                    ? new Date(ev.end_time).toLocaleTimeString('en-US', {
                        hour: 'numeric',
                        minute: '2-digit',
                      })
                    : '';
                  return (
                    <li key={ev.id} className="py-3.5">
                      <div className="flex items-start gap-3">
                        {parsed.imageUrl && (
                          <img
                            src={parsed.imageUrl}
                            alt={ev.title}
                            loading="lazy"
                            className="h-14 w-20 shrink-0 rounded-[4px] border border-[#E2DFD7] object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="m-0 text-[15px] font-bold text-[#111111]">
                            {ev.title}
                          </p>
                          <p className="m-0 mt-1 font-mono text-[11px] font-semibold uppercase tracking-[0.04em] text-[#E9411B]">
                            {startLabel}
                            {endLabel ? ` – ${endLabel}` : ''}
                          </p>
                          {ev.speaker && (
                            <p className="m-0 mt-0.5 text-[12.5px] font-semibold text-[#0B7A71]">
                              {ev.speaker}
                            </p>
                          )}
                          <p className="m-0 mt-0.5 inline-flex items-center gap-1 text-[12.5px] text-[#57534E]">
                            <MapPin size={12} className="shrink-0 text-[#0F9D92]" />
                            <span>{ev.location || 'Main Venue'}</span>
                          </p>
                          {parsed.description && (
                            <p className="m-0 mt-1 text-[12.5px] leading-relaxed text-[#57534E]">
                              {parsed.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* After: Exhibitors & Booths */}
          <section>
            <div className="mb-3 flex items-baseline justify-between border-b border-[#111111] pb-2">
              <h2 className="m-0 text-[13px] font-extrabold uppercase tracking-[0.08em] text-[#111111]">
                Exhibitors &amp; Booths
              </h2>
              <Link
                to={`${basePath}/explore`}
                className="inline-flex items-center gap-1 text-[12.5px] font-bold text-[#E9411B] no-underline hover:underline"
              >
                <span>View all ({exhibitors.length})</span>
                <ArrowRight size={13} />
              </Link>
            </div>

            {featuredExhibitors.length === 0 ? (
              <p className="m-0 py-6 text-[13.5px] text-[#57534E]">
                No exhibitors published for this exhibition yet.
              </p>
            ) : (
              <ul className="m-0 list-none divide-y divide-[#E2DFD7] p-0">
                {featuredExhibitors.map((st) => (
                  <li
                    key={st.id}
                    className="flex items-center justify-between gap-3 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="m-0 truncate text-[15px] font-bold text-[#111111]">
                        {st.name}
                      </p>
                      <p className="m-0 mt-0.5 text-[12.5px] text-[#57534E]">
                        {st.categories?.name || 'Exhibitor'}
                        {st.floor ? ` · Floor ${st.floor}` : ''}
                      </p>
                    </div>
                    <Link
                      to={`${basePath}/map?to=${st.id}`}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[6px] border border-[#0F9D92] bg-[#EBF7F6] px-3 text-[12px] font-bold text-[#0B7A71] no-underline hover:bg-[#0F9D92] hover:text-white transition-colors"
                    >
                      <Navigation size={12} />
                      <span>Route</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {facilityStores.length > 0 && (
              <div className="mt-5 pt-4 border-t border-[#E2DFD7] flex items-center justify-between text-[13px]">
                <span className="text-[#57534E]">
                  <strong className="text-[#111111]">{facilityStores.length}</strong> venue facilities mapped
                </span>
                <Link
                  to={`${basePath}/explore?tab=facilities`}
                  className="font-bold text-[#0B7A71] no-underline hover:underline"
                >
                  Find facilities →
                </Link>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
