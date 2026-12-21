import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, MapPin, Mic, Navigation, Sparkles } from 'lucide-react';
import { useVisitorExhibition } from '../../contexts/VisitorExhibitionContext';
import { parseEventDescription } from '../../utils/events';
import { Chip, EmptyState, SearchInput } from '../../components/ui';

export function ExhibitionEventsPage() {
  const { exhibition, venue, events, exhibitors, nodes, basePath } = useVisitorExhibition();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStage, setSelectedStage] = useState('all');

  const stageOptions = useMemo(() => {
    const locs = Array.from(
      new Set(events.map((e) => e.location).filter((l): l is string => Boolean(l && l.trim())))
    );
    return locs;
  }, [events]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      if (selectedStage !== 'all' && ev.location !== selectedStage) return false;
      if (q) {
        const hay = [ev.title, ev.description, ev.location, ev.speaker]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, selectedStage, searchQuery]);

  const resolveMapTargetUrl = (locationText: string | null): string | null => {
    if (!locationText) return null;
    const locLower = locationText.toLowerCase();
    const matchedStore = exhibitors.find(
      (s) => s.name.toLowerCase().includes(locLower) || locLower.includes(s.name.toLowerCase())
    );
    if (matchedStore) return `${basePath}/map?to=${matchedStore.id}`;

    const matchedNode = nodes.find(
      (n) => n.label.toLowerCase().includes(locLower) || locLower.includes(n.label.toLowerCase())
    );
    if (matchedNode) return `${basePath}/map?toNode=${matchedNode.id}`;

    return `${basePath}/map`;
  };

  if (!exhibition) return null;

  return (
    <div className="visitor-container py-6 sm:py-8 space-y-5">
      <div className="bg-white border border-[#111111] rounded-[12px] p-5 shadow-[4px_4px_0_0_#111111]">
        <h1 className="text-[24px] font-extrabold tracking-tight m-0">Events &amp; Schedule</h1>
        <p className="text-[13.5px] text-[#57534E] mt-1 mb-4">
          Sessions, keynotes, and activities hosted inside <strong>{exhibition.title}</strong>.
        </p>

        <div className="space-y-3">
          <SearchInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search sessions, speakers, or stages..."
            aria-label="Search exhibition events"
          />
          {stageOptions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <Chip active={selectedStage === 'all'} onClick={() => setSelectedStage('all')}>
                All Locations ({events.length})
              </Chip>
              {stageOptions.map((loc) => (
                <Chip
                  key={loc}
                  active={selectedStage === loc}
                  onClick={() => setSelectedStage(loc)}
                >
                  {loc}
                </Chip>
              ))}
            </div>
          )}
        </div>
      </div>

      {filteredEvents.length === 0 ? (
        <EmptyState
          icon={<Calendar size={28} />}
          title="No Events Found"
          description={
            events.length === 0
              ? `No schedule sessions have been published for ${exhibition.title} yet.`
              : 'Try adjusting your search or stage filter.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredEvents.map((ev, index) => {
            const parsed = parseEventDescription(ev.description);
            const mapUrl = resolveMapTargetUrl(ev.location);
            const isFeatured = index === 0;

            return (
              <article
                key={ev.id}
                className="bg-white border border-[#D6D3CB] rounded-[10px] overflow-hidden flex flex-col hover:border-[#111111] transition-colors"
              >
                {parsed.imageUrl && (
                  <img
                    src={parsed.imageUrl}
                    alt={ev.title}
                    className="w-full h-40 object-cover border-b border-[#D6D3CB]"
                  />
                )}
                <div className="p-5 flex flex-col gap-3 flex-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#E9411B]">
                    <Clock size={13} />
                    {new Date(ev.start_time).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    –{' '}
                    {new Date(ev.end_time).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>

                  {isFeatured && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#111111] text-white text-[10px] font-bold uppercase tracking-wider">
                      <Sparkles size={10} className="text-[#E9411B]" />
                      Featured
                    </span>
                  )}
                </div>

                <h2 className="text-[17px] font-extrabold text-[#111111] m-0">{ev.title}</h2>

                {parsed.description && (
                  <p className="text-[13px] text-[#57534E] leading-relaxed m-0">{parsed.description}</p>
                )}

                <div className="flex flex-wrap gap-3 text-[12.5px] text-[#57534E] pt-1">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#111111]">
                    <MapPin size={13} className="text-[#E9411B]" />
                    {ev.location || venue?.name || exhibition.location || 'Main Hall'}
                  </span>
                  {ev.speaker && (
                    <span className="inline-flex items-center gap-1.5">
                      <Mic size={13} />
                      {ev.speaker}
                    </span>
                  )}
                </div>

                {mapUrl && (
                  <div className="mt-auto pt-3 border-t border-[#EAE7E0]">
                    <Link
                      to={mapUrl}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#111111] text-white text-[12px] font-bold no-underline hover:bg-[#E9411B] transition-colors"
                    >
                      <Navigation size={13} />
                      <span>View on Exhibition Map &amp; Directions</span>
                    </Link>
                  </div>
                )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
