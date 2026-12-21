import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Clock,
  Coffee,
  Grid,
  Mail,
  Map as MapIcon,
  MapPin,
  Megaphone,
  Phone,
  Store,
} from 'lucide-react';
import { useVisitorExhibition } from '../../contexts/VisitorExhibitionContext';
import { parseEventDescription } from '../../utils/events';

function formatDateRange(start?: string | null, end?: string | null): string {
  if (!start && !end) return 'Dates TBA';
  const fmt = (d: string) =>
    new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  if (start && end && start !== end) return `${fmt(start)} – ${fmt(end)}`;
  return fmt((start || end)!);
}

export function ExhibitionHomePage() {
  const {
    exhibition,
    venue,
    exhibitors,
    facilityStores,
    events,
    announcements,
    basePath,
  } = useVisitorExhibition();

  if (!exhibition) return null;

  const venueLabel = venue
    ? `${venue.name}${venue.location ? ` · ${venue.location}` : ''}`
    : exhibition.location || 'Venue TBA';

  const hoursLabel =
    exhibition.opening_time || exhibition.closing_time
      ? `${exhibition.opening_time || '09:00'} – ${exhibition.closing_time || '18:00'}`
      : 'Standard Exhibition Hours';

  const featuredExhibitors = exhibitors.slice(0, 6);
  const featuredEvents = events.slice(0, 4);
  const latestAnnouncements = announcements.slice(0, 3);

  return (
    <div className="visitor-container py-6 sm:py-8 space-y-6">
      {/* Exhibition Hero */}
      <section className="bg-white border border-[#111111] rounded-[12px] overflow-hidden shadow-[5px_5px_0_0_#111111]">
        <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr]">
          <div className="p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <span
                  className="w-3 h-3 rounded-[2px]"
                  style={{ backgroundColor: exhibition.brand_color || '#E9411B' }}
                />
                <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#57534E]">
                  Exhibition Guide
                </span>
              </div>
              <h1 className="text-[28px] sm:text-[36px] font-extrabold tracking-[-0.03em] text-[#111111] leading-[1.06] m-0">
                {exhibition.title}
              </h1>
              <div className="w-12 h-1 bg-[#E9411B] my-3.5" />
              <p className="text-[14px] sm:text-[15px] text-[#57534E] leading-relaxed m-0">
                {exhibition.description ||
                  'Explore exhibitors, booths, live schedule sessions, facilities, and turn-by-turn indoor navigation.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px] pt-2 border-t border-[#EAE7E0]">
              <div className="flex items-center gap-2 text-[#111111] font-medium">
                <MapPin size={15} className="text-[#E9411B] shrink-0" />
                <span>{venueLabel}</span>
              </div>
              <div className="flex items-center gap-2 text-[#111111] font-medium">
                <Calendar size={15} className="text-[#E9411B] shrink-0" />
                <span>{formatDateRange(exhibition.start_date, exhibition.end_date)}</span>
              </div>
              <div className="flex items-center gap-2 text-[#57534E]">
                <Clock size={15} className="shrink-0" />
                <span>{hoursLabel}</span>
              </div>
              {(exhibition.contact_email || exhibition.contact_phone) && (
                <div className="flex flex-wrap items-center gap-3 text-[#57534E]">
                  {exhibition.contact_email && (
                    <span className="inline-flex items-center gap-1">
                      <Mail size={13} /> {exhibition.contact_email}
                    </span>
                  )}
                  {exhibition.contact_phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone size={13} /> {exhibition.contact_phone}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Quick Access Actions */}
            <div className="flex flex-wrap gap-2.5">
              <Link
                to={`${basePath}/map`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#E9411B] text-white text-[13px] font-bold no-underline hover:bg-[#D13614] transition-colors"
              >
                <MapIcon size={15} />
                <span>Open Interactive Map</span>
              </Link>
              <Link
                to={`${basePath}/exhibitors`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#111111] text-white text-[13px] font-bold no-underline hover:bg-[#27272A] transition-colors"
              >
                <Store size={15} />
                <span>Exhibitors ({exhibitors.length})</span>
              </Link>
              <Link
                to={`${basePath}/booths`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[8px] border border-[#111111] bg-white text-[#111111] text-[13px] font-bold no-underline hover:bg-[#F4F3EE] transition-colors"
              >
                <Grid size={15} />
                <span>Booths</span>
              </Link>
              <Link
                to={`${basePath}/facilities`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[8px] border border-[#D6D3CB] bg-[#F4F3EE] text-[#111111] text-[13px] font-bold no-underline hover:border-[#111111] transition-colors"
              >
                <Coffee size={15} />
                <span>Facilities ({facilityStores.length})</span>
              </Link>
            </div>
          </div>

          <div className="min-h-[220px] bg-[#F4F3EE] border-t lg:border-t-0 lg:border-l border-[#D6D3CB] flex items-center justify-center overflow-hidden">
            {exhibition.image_url ? (
              <img
                src={exhibition.image_url}
                alt={exhibition.title}
                className="w-full h-full object-cover max-h-[360px]"
              />
            ) : (
              <div className="p-8 text-center">
                <div className="w-16 h-16 mx-auto mb-3 rounded-[10px] bg-white border border-[#111111] flex items-center justify-center shadow-[3px_3px_0_0_#111111]">
                  <MapIcon size={28} className="text-[#E9411B]" />
                </div>
                <div className="text-[14px] font-extrabold text-[#111111]">{venueLabel}</div>
                <div className="text-[12px] text-[#57534E] mt-1">
                  {exhibitors.length} Exhibitors · {events.length} Schedule Sessions
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Important Announcements for this Exhibition */}
      {latestAnnouncements.length > 0 && (
        <section className="bg-white border border-[#111111] rounded-[12px] p-5">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <Megaphone size={17} className="text-[#E9411B]" />
              <h2 className="text-[16px] font-extrabold m-0">Exhibition Announcements</h2>
            </div>
            <Link
              to={`${basePath}/announcements`}
              className="text-[12.5px] font-bold text-[#E9411B] no-underline hover:underline inline-flex items-center gap-1"
            >
              <span>View All</span>
              <ArrowRight size={13} />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {latestAnnouncements.map((ann) => (
              <div
                key={ann.id}
                className="p-3.5 rounded-[8px] border border-[#D6D3CB] bg-[#FAF9F6]"
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#E9411B] mb-1">
                  {ann.type}
                </div>
                <div className="text-[14px] font-bold text-[#111111]">{ann.title}</div>
                <p className="text-[12.5px] text-[#57534E] mt-1 mb-0 line-clamp-2">
                  {ann.message}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Featured Exhibitors & Booths */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[20px] font-extrabold tracking-tight m-0">
            Featured Exhibitors &amp; Booths
          </h2>
          <Link
            to={`${basePath}/exhibitors`}
            className="text-[13px] font-bold text-[#E9411B] no-underline hover:underline inline-flex items-center gap-1"
          >
            <span>All Exhibitors</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        {featuredExhibitors.length === 0 ? (
          <div className="bg-white border border-[#D6D3CB] rounded-[10px] p-6 text-center text-[13px] text-[#57534E]">
            Exhibitors and booths for {exhibition.title} will appear here once added by the organizer.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {featuredExhibitors.map((store) => (
              <article
                key={store.id}
                className="bg-white border border-[#D6D3CB] rounded-[10px] p-4 flex flex-col gap-3 hover:border-[#111111] transition-colors"
              >
                <div className="flex items-start gap-3">
                  {store.logo_url ? (
                    <img
                      src={store.logo_url}
                      alt={store.name}
                      className="w-12 h-12 rounded-[8px] object-cover border border-[#D6D3CB] shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-[8px] bg-[#F4F3EE] border border-[#D6D3CB] flex items-center justify-center shrink-0 font-extrabold text-[#111111]">
                      {store.name[0]?.toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-bold text-[#111111] m-0 truncate">
                      {store.name}
                    </h3>
                    <div className="text-[12px] text-[#57534E] mt-0.5">
                      {store.categories?.name || 'Exhibitor'} · {store.floor || 'Main Floor'}
                    </div>
                  </div>
                </div>

                {store.description && (
                  <p className="text-[12.5px] text-[#57534E] m-0 line-clamp-2">
                    {store.description}
                  </p>
                )}

                <div className="mt-auto pt-2 border-t border-[#EAE7E0] flex items-center justify-between">
                  <Link
                    to={`/stores/${store.id}`}
                    className="text-[12.5px] font-bold text-[#111111] no-underline hover:underline"
                  >
                    Details
                  </Link>
                  <Link
                    to={`${basePath}/map?to=${store.id}`}
                    className="inline-flex items-center gap-1 text-[12.5px] font-bold text-[#E9411B] no-underline hover:underline"
                  >
                    <MapPin size={13} />
                    <span>View on Map</span>
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Upcoming Events & Activities */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[20px] font-extrabold tracking-tight m-0">
            Upcoming Events &amp; Schedule
          </h2>
          <Link
            to={`${basePath}/events`}
            className="text-[13px] font-bold text-[#E9411B] no-underline hover:underline inline-flex items-center gap-1"
          >
            <span>Full Schedule</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        {featuredEvents.length === 0 ? (
          <div className="bg-white border border-[#D6D3CB] rounded-[10px] p-6 text-center text-[13px] text-[#57534E]">
            No schedule sessions published yet for {exhibition.title}.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {featuredEvents.map((ev) => {
              const parsed = parseEventDescription(ev.description);
              return (
                <article
                  key={ev.id}
                  className="bg-white border border-[#D6D3CB] rounded-[10px] overflow-hidden flex flex-col"
                >
                  {parsed.imageUrl && (
                    <img
                      src={parsed.imageUrl}
                      alt={ev.title}
                      className="w-full h-36 object-cover border-b border-[#D6D3CB]"
                    />
                  )}
                  <div className="p-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#E9411B]">
                      {new Date(ev.start_time).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {ev.location && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#F4F3EE] border border-[#D6D3CB]">
                        {ev.location}
                      </span>
                    )}
                  </div>
                  <h3 className="text-[15px] font-bold text-[#111111] m-0">{ev.title}</h3>
                  {parsed.description && (
                    <p className="text-[12.5px] text-[#57534E] m-0 line-clamp-2">{parsed.description}</p>
                  )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
