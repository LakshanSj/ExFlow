import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Grid, MapPin, Navigation } from 'lucide-react';
import { useVisitorExhibition } from '../../contexts/VisitorExhibitionContext';
import { Chip, EmptyState, SearchInput } from '../../components/ui';
import { parseBlockAndFloor } from '../../utils/blocks';

export function ExhibitionBoothsPage() {
  const { exhibition, exhibitors, basePath } = useVisitorExhibition();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFloor, setSelectedFloor] = useState('all');

  const floorOptions = useMemo(() => {
    return Array.from(
      new Set(exhibitors.map((s) => s.floor || 'Ground Floor'))
    );
  }, [exhibitors]);

  const filteredBooths = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exhibitors.filter((booth) => {
      const floorVal = booth.floor || 'Ground Floor';
      if (selectedFloor !== 'all' && floorVal !== selectedFloor) return false;
      if (q) {
        const hay = [booth.name, booth.description, floorVal, booth.categories?.name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [exhibitors, selectedFloor, searchQuery]);

  if (!exhibition) return null;

  return (
    <div className="visitor-container py-6 sm:py-8 space-y-5">
      <div className="bg-white border border-[#111111] rounded-[12px] p-5 shadow-[4px_4px_0_0_#111111]">
        <h1 className="text-[24px] font-extrabold tracking-tight m-0">Booths &amp; Stalls</h1>
        <p className="text-[13.5px] text-[#57534E] mt-1 mb-4">
          Locate individual booths, building floors, and get direct walking directions inside <strong>{exhibition.title}</strong>.
        </p>

        <div className="space-y-3">
          <SearchInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search booths by number, exhibitor, or floor..."
            aria-label="Search booths"
          />

          {floorOptions.length > 1 && (
            <div className="flex flex-wrap gap-2">
              <Chip active={selectedFloor === 'all'} onClick={() => setSelectedFloor('all')}>
                All Floors ({exhibitors.length})
              </Chip>
              {floorOptions.map((fl) => (
                <Chip
                  key={fl}
                  active={selectedFloor === fl}
                  onClick={() => setSelectedFloor(fl)}
                >
                  {fl}
                </Chip>
              ))}
            </div>
          )}
        </div>
      </div>

      {filteredBooths.length === 0 ? (
        <EmptyState
          icon={<Grid size={28} />}
          title="No Booths Found"
          description={
            exhibitors.length === 0
              ? `No booths or stalls have been assigned to ${exhibition.title} yet.`
              : 'Try adjusting your search or floor filter.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredBooths.map((booth, idx) => {
            const parsedFloor = parseBlockAndFloor(booth.floor);
            const boothCode = `B-${String(idx + 1).padStart(2, '0')}`;

            return (
              <article
                key={booth.id}
                className="bg-white border border-[#D6D3CB] rounded-[10px] p-5 flex flex-col gap-3 hover:border-[#111111] transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-[4px] bg-[#111111] text-white text-[11px] font-extrabold tracking-wider">
                    {boothCode}
                  </span>
                  <span className="text-[11.5px] font-semibold text-[#57534E]">
                    {booth.categories?.name || 'Exhibition Booth'}
                  </span>
                </div>

                <div>
                  <h2 className="text-[16px] font-extrabold text-[#111111] m-0">
                    {booth.name}
                  </h2>
                  <div className="text-[12px] text-[#57534E] mt-1 flex items-center gap-1.5">
                    <MapPin size={12} className="text-[#E9411B]" />
                    <span>
                      {parsedFloor.blockName
                        ? `${parsedFloor.blockName} · ${parsedFloor.floorLevel}`
                        : booth.floor || 'Main Floor'}
                    </span>
                  </div>
                </div>

                {booth.description && (
                  <p className="text-[12.5px] text-[#57534E] m-0 line-clamp-2">
                    {booth.description}
                  </p>
                )}

                <div className="mt-auto pt-3 border-t border-[#EAE7E0] flex items-center justify-between gap-2">
                  <Link
                    to={`/stores/${booth.id}`}
                    className="text-[12.5px] font-bold text-[#111111] no-underline hover:underline"
                  >
                    Booth Info
                  </Link>
                  <Link
                    to={`${basePath}/map?to=${booth.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#E9411B] text-white text-[12px] font-bold no-underline hover:bg-[#D13614] transition-colors"
                  >
                    <Navigation size={12} />
                    <span>Directions</span>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
