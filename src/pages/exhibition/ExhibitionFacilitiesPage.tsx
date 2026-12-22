import { Link } from 'react-router-dom';
import { Coffee, MapPin, Navigation } from 'lucide-react';
import { useVisitorExhibition } from '../../contexts/VisitorExhibitionContext';
import { EmptyState } from '../../components/ui';

export function ExhibitionFacilitiesPage() {
  const { exhibition, venue, facilityStores, nodes, basePath } = useVisitorExhibition();

  if (!exhibition) return null;

  const facilityNodes = nodes.filter(
    (n) => n.type === 'poi' || n.type === 'entrance' || n.type === 'emergency'
  );

  const hasAny = facilityStores.length > 0 || facilityNodes.length > 0;

  return (
    <div className="visitor-container py-6 sm:py-8 space-y-5">
      <div className="bg-white border border-[#111111] rounded-[12px] p-5 shadow-[4px_4px_0_0_#111111]">
        <h1 className="text-[24px] font-extrabold tracking-tight m-0">Facilities &amp; Amenities</h1>
        <p className="text-[13.5px] text-[#57534E] mt-1 mb-0">
          Restrooms, entrances, help desks, and amenities available for{' '}
          <strong>{exhibition.title}</strong>
          {venue ? ` at ${venue.name}` : ''}.
        </p>
      </div>

      {!hasAny ? (
        <EmptyState
          icon={<Coffee size={28} />}
          title="No Facilities Listed"
          description="Facilities for this exhibition and its venue will appear here once configured."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {facilityStores.map((fac) => (
            <article
              key={fac.id}
              className="bg-white border border-[#D6D3CB] rounded-[10px] p-5 flex flex-col gap-3 hover:border-[#111111] transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="px-2 py-0.5 rounded bg-[#F4F3EE] border border-[#D6D3CB] text-[10.5px] font-bold uppercase tracking-wider text-[#111111]">
                  {fac.categories?.name || 'Facility'}
                </span>
                <span className="text-[12px] text-[#57534E]">{fac.floor || 'Ground Floor'}</span>
              </div>
              <h2 className="text-[16px] font-extrabold text-[#111111] m-0 flex items-center gap-2">
                {fac.logo_url?.startsWith('emoji:') && (
                  <span aria-hidden="true">{fac.logo_url.slice(6)}</span>
                )}
                <span>{fac.name}</span>
              </h2>
              {fac.description && (
                <p className="text-[12.5px] text-[#57534E] m-0 line-clamp-2">{fac.description}</p>
              )}
              <div className="mt-auto pt-3 border-t border-[#EAE7E0]">
                <Link
                  to={`${basePath}/map?to=${fac.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#111111] text-white text-[12px] font-bold no-underline hover:bg-[#E9411B] transition-colors"
                >
                  <Navigation size={12} />
                  <span>Directions</span>
                </Link>
              </div>
            </article>
          ))}

          {facilityNodes.map((node) => (
            <article
              key={node.id}
              className="bg-white border border-[#D6D3CB] rounded-[10px] p-5 flex flex-col gap-3 hover:border-[#111111] transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="px-2 py-0.5 rounded bg-[#F4F3EE] border border-[#D6D3CB] text-[10.5px] font-bold uppercase tracking-wider text-[#111111]">
                  {node.type}
                </span>
                <span className="text-[12px] text-[#57534E]">{node.floor || 'Venue Level'}</span>
              </div>
              <h2 className="text-[16px] font-extrabold text-[#111111] m-0 flex items-center gap-1.5">
                <MapPin size={14} className="text-[#E9411B]" />
                <span>{node.label}</span>
              </h2>
              <div className="mt-auto pt-3 border-t border-[#EAE7E0]">
                <Link
                  to={`${basePath}/map?toNode=${node.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#111111] text-white text-[12px] font-bold no-underline hover:bg-[#E9411B] transition-colors"
                >
                  <Navigation size={12} />
                  <span>Navigate Here</span>
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
