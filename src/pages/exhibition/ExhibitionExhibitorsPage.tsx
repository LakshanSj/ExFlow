import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Store } from 'lucide-react';
import { useVisitorExhibition } from '../../contexts/VisitorExhibitionContext';
import { Chip, EmptyState, SearchInput } from '../../components/ui';

export function ExhibitionExhibitorsPage() {
  const { exhibition, exhibitors, categories, basePath } = useVisitorExhibition();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  const filteredExhibitors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exhibitors.filter((ex) => {
      if (selectedCategory !== 'all' && ex.category_id !== selectedCategory) return false;
      if (q) {
        const hay = [ex.name, ex.description, ex.floor, ex.categories?.name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [exhibitors, selectedCategory, searchQuery]);

  if (!exhibition) return null;

  return (
    <div className="visitor-container py-6 sm:py-8 space-y-5">
      <div className="bg-white border border-[#111111] rounded-[12px] p-5 shadow-[4px_4px_0_0_#111111]">
        <h1 className="text-[24px] font-extrabold tracking-tight m-0">Exhibitors</h1>
        <p className="text-[13.5px] text-[#57534E] mt-1 mb-4">
          Browse organizations and exhibitors participating in <strong>{exhibition.title}</strong>.
        </p>

        <div className="space-y-3">
          <SearchInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search exhibitors by name, description, or floor..."
            aria-label="Search exhibitors"
          />

          {categories.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <Chip
                active={selectedCategory === 'all'}
                onClick={() => setSelectedCategory('all')}
              >
                All Categories ({exhibitors.length})
              </Chip>
              {categories.map((cat) => (
                <Chip
                  key={cat.id}
                  active={selectedCategory === cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                >
                  {cat.name}
                </Chip>
              ))}
            </div>
          )}
        </div>
      </div>

      {filteredExhibitors.length === 0 ? (
        <EmptyState
          icon={<Store size={28} />}
          title="No Exhibitors Found"
          description={
            exhibitors.length === 0
              ? `No exhibitors have been added to ${exhibition.title} yet.`
              : 'Try adjusting your search or category filter.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredExhibitors.map((item) => (
            <article
              key={item.id}
              className="bg-white border border-[#D6D3CB] rounded-[10px] p-5 flex flex-col gap-3 hover:border-[#111111] transition-colors"
            >
              <div className="flex items-start gap-3">
                {item.logo_url ? (
                  <img
                    src={item.logo_url}
                    alt={item.name}
                    className="w-12 h-12 rounded-[8px] object-cover border border-[#D6D3CB] shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-[8px] bg-[#F4F3EE] border border-[#D6D3CB] flex items-center justify-center font-extrabold text-[#111111] shrink-0">
                    {item.name[0]?.toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="text-[16px] font-extrabold text-[#111111] m-0 truncate">
                    {item.name}
                  </h2>
                  <div className="text-[12px] text-[#57534E] mt-0.5">
                    {item.categories?.name || 'General Exhibitor'}
                  </div>
                </div>
              </div>

              {item.description && (
                <p className="text-[13px] text-[#57534E] leading-relaxed m-0 line-clamp-3">
                  {item.description}
                </p>
              )}

              <div className="text-[12px] text-[#111111] font-semibold bg-[#F4F3EE] px-3 py-1.5 rounded-[6px] border border-[#EAE7E0]">
                Booth / Location: {item.floor || 'Ground Floor'}
              </div>

              <div className="mt-auto pt-2 border-t border-[#EAE7E0] flex items-center justify-between gap-2">
                <Link
                  to={`/stores/${item.id}`}
                  className="text-[12.5px] font-bold text-[#111111] no-underline hover:underline"
                >
                  Exhibitor Details
                </Link>
                <Link
                  to={`${basePath}/map?to=${item.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#111111] text-white text-[12px] font-bold no-underline hover:bg-[#E9411B] transition-colors"
                >
                  <MapPin size={12} />
                  <span>View on Map</span>
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
