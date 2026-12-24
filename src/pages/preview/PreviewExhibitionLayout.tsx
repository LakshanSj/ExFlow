import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { useVisitorExhibition } from '../../contexts/VisitorExhibitionContext';
import { PreviewShell } from './PreviewShell';
import { EmptyState, Skeleton } from '../../components/ui';

export function PreviewExhibitionLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { exhibition, venue, basePath, loading, error } = useVisitorExhibition();

  const isMapRoute = pathname.startsWith(`${basePath}/map`);

  if (loading) {
    return (
      <PreviewShell mode="global">
        <div className="mx-auto max-w-[1200px] space-y-4 px-4 py-8 sm:px-6">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </PreviewShell>
    );
  }

  if (error || !exhibition) {
    return (
      <PreviewShell mode="global">
        <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
          <EmptyState
            icon={<Compass size={28} />}
            title="Exhibition unavailable"
            description={
              error || 'This exhibition may be unpublished, archived, or missing.'
            }
            actionLabel="Back to Discover"
            onAction={() => navigate('/')}
          />
        </div>
      </PreviewShell>
    );
  }

  return (
    <PreviewShell
      mode="exhibition"
      fullBleed={isMapRoute}
      exhibition={exhibition}
      venue={venue}
      basePath={basePath}
    >
      <Outlet />
    </PreviewShell>
  );
}
