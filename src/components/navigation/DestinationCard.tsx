import type { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Heart, Navigation, Star, Store } from 'lucide-react';
import type { Store as StoreType } from '../../lib/supabase';

export interface DestinationCardProps {
  store: StoreType;
  stallNumber?: string;
  blockName: string;
  floorLevel: string;
  blockColor?: string;
  ratingAverage?: number;
  ratingVotes?: number;
  rank?: number;
  distanceLabel?: string;
  isFavorite?: boolean;
  onToggleFavorite?: (storeId: string) => void;
  onOpen?: (store: StoreType) => void;
}

/**
 * Reusable destination/stall card for Explore, Search, and Directory views.
 */
export function DestinationCard({
  store,
  stallNumber,
  blockName,
  floorLevel,
  blockColor = '#2563EB',
  ratingAverage,
  ratingVotes,
  rank,
  distanceLabel,
  isFavorite = false,
  onToggleFavorite,
  onOpen,
}: DestinationCardProps) {
  const handleFavoriteClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onToggleFavorite?.(store.id);
  };

  return (
    <Link
      to={`/stores/${store.id}`}
      onClick={() => onOpen?.(store)}
      className="group relative flex flex-col justify-between p-4 rounded-[16px] bg-white border border-[#E4E7EC] shadow-[0_1px_2px_rgba(16,24,40,0.05)] hover:border-[#CBD5E1] hover:shadow-[0_4px_12px_rgba(16,24,40,0.06)] transition-all no-underline text-[#101828]"
    >
      <div>
        {/* Top Row: Logo/Icon + Rank/Stall Tag + Favorite Button */}
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-11 h-11 rounded-[12px] bg-[#F6F8FB] border border-[#E4E7EC] flex items-center justify-center shrink-0 overflow-hidden">
              {store.logo_url ? (
                <img
                  src={store.logo_url}
                  alt={store.name}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Store size={20} style={{ color: store.categories?.color || blockColor }} />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                {rank !== undefined && (
                  <span
                    className={[
                      'inline-flex items-center px-1.5 py-0.5 rounded-[6px] text-[11px] font-bold leading-none',
                      rank === 1
                        ? 'bg-[#FEF3C7] text-[#B45309]'
                        : rank === 2
                          ? 'bg-[#F1F5F9] text-[#334155]'
                          : rank === 3
                            ? 'bg-[#FFEDD5] text-[#C2410C]'
                            : 'bg-[#EFF6FF] text-[#2563EB]',
                    ].join(' ')}
                  >
                    #{rank}
                  </span>
                )}
                {stallNumber && (
                  <span className="text-[11px] font-semibold text-[#475467] bg-[#F1F5F9] px-2 py-0.5 rounded-full">
                    Stall #{stallNumber}
                  </span>
                )}
              </div>
              <h3 className="text-[15px] font-semibold text-[#101828] truncate mt-1 group-hover:text-[#2563EB] transition-colors">
                {store.name}
              </h3>
            </div>
          </div>

          {onToggleFavorite && (
            <button
              type="button"
              onClick={handleFavoriteClick}
              aria-label={isFavorite ? `Remove ${store.name} from favorites` : `Save ${store.name} to favorites`}
              aria-pressed={isFavorite}
              className={[
                'w-10 h-10 -mr-1 -mt-1 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0',
                isFavorite
                  ? 'text-[#E11D48] bg-[#FFF1F2]'
                  : 'text-[#667085] hover:bg-[#F1F5F9] hover:text-[#101828]',
              ].join(' ')}
            >
              <Heart size={18} fill={isFavorite ? '#E11D48' : 'none'} />
            </button>
          )}
        </div>

        {/* Location & Distance */}
        <div className="flex items-center gap-1.5 text-[12px] text-[#475467] mb-2.5">
          <Building2 size={13} className="shrink-0 text-[#475467]" />
          <span className="truncate font-medium">{blockName}</span>
          <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
          <span className="shrink-0">{floorLevel}</span>
          {distanceLabel && (
            <>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span className="shrink-0 text-[#0F766E] font-semibold">{distanceLabel}</span>
            </>
          )}
        </div>
      </div>

      {/* Bottom Row: Category, Rating, Quick Route */}
      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#F1F5F9]">
        <div className="flex items-center gap-2 min-w-0">
          {store.categories && (
            <span
              className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium truncate max-w-[130px]"
              style={{
                backgroundColor: store.categories.color ? `${store.categories.color}18` : '#EFF6FF',
                color: store.categories.color || '#2563EB',
              }}
            >
              {store.categories.name}
            </span>
          )}
          {typeof ratingAverage === 'number' && (ratingVotes ?? 0) > 0 && (
            <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#101828] shrink-0">
              <Star size={12} fill="#F59E0B" color="#F59E0B" />
              <span>{ratingAverage.toFixed(1)}</span>
              <span className="text-[#475467] font-normal">({ratingVotes})</span>
            </span>
          )}
        </div>

        <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#2563EB] shrink-0">
          <Navigation size={12} />
          Details
        </span>
      </div>
    </Link>
  );
}
