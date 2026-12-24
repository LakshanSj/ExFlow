import { useMemo, useState } from 'react';
import { CalendarDays, MapPin, Search } from 'lucide-react';
import { useVisitorExhibition } from '../../contexts/VisitorExhibitionContext';
import { parseEventDescription } from '../../utils/events';
import { EmptyState } from '../../components/ui';

export function PreviewSchedulePage() {
  const { exhibition, events } = useVisitorExhibition();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return events;
    return events.filter((ev) =>
      [ev.title, ev.location, ev.speaker, ev.description]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [events, query]);

  if (!exhibition) return null;

  return (
    <div className="mx-auto max-w-[920px] px-4 py-6 sm:px-6 sm:py-8">
      <header className="mb-5 border-b border-[#E2DFD7] pb-4">
        <p className="m-0 text-[11px] font-bold uppercase tracking-[0.1em] text-[#57534E]">
          Program Timeline
        </p>
        <h1 className="m-0 mt-1 text-[24px] font-extrabold tracking-[-0.03em] text-[#111111] sm:text-[30px]">
          Schedule &amp; Sessions
        </h1>
        <div className="relative mt-4">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#57534E]"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search sessions, speakers, or stages"
            aria-label="Search schedule"
            className="h-11 w-full rounded-[8px] border border-[#D6D3CB] bg-white pl-9 pr-4 text-[14px] text-[#111111]"
          />
        </div>
      </header>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<CalendarDays size={26} />}
          title="No schedule sessions found"
          description="Published talks, demos, and activities for this exhibition will appear here."
        />
      ) : (
        <ol className="m-0 list-none divide-y divide-[#E2DFD7] border-t border-b border-[#E2DFD7] bg-white p-0">
          {filtered.map((ev) => {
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
            return (
              <li
                key={ev.id}
                className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-start sm:gap-6 sm:px-5"
              >
                <div className="shrink-0 sm:w-44">
                  <p className="m-0 font-mono text-[11.5px] font-bold uppercase tracking-[0.04em] text-[#E9411B]">
                    {startLabel}
                  </p>
                  {ev.location && (
                    <p className="m-0 mt-1 inline-flex items-center gap-1 text-[12px] text-[#57534E]">
                      <MapPin size={12} className="shrink-0 text-[#0F9D92]" />
                      {ev.location}
                    </p>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-3">
                    {parsed.imageUrl && (
                      <img
                        src={parsed.imageUrl}
                        alt={ev.title}
                        loading="lazy"
                        className="h-16 w-24 shrink-0 rounded-[4px] border border-[#E2DFD7] object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <h2 className="m-0 text-[16px] font-bold text-[#111111]">
                        {ev.title}
                      </h2>
                      {ev.speaker && (
                        <p className="m-0 mt-0.5 text-[12.5px] font-semibold text-[#0B7A71]">
                          {ev.speaker}
                        </p>
                      )}
                      {parsed.description && (
                        <p className="m-0 mt-1 text-[13.5px] leading-relaxed text-[#57534E]">
                          {parsed.description}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
