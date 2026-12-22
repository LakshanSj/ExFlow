import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useParams } from 'react-router-dom';
import type {
  Announcement,
  Category,
  Exhibition,
  ExhibitionEvent,
  NavigationEdge,
  NavigationNode,
  Store as StoreType,
  Venue,
} from '../lib/supabase';
import {
  fetchExhibitionBundle,
  fetchPublishedExhibitionBySlug,
} from '../services/visitorExhibitionService';
import { getExhibitionPublicPath } from '../utils/exhibitionSlug';
import { isExhibitionPubliclyVisible } from '../utils/exhibitionPermissions';
import { recordClientVisit } from '../services/visitorStatsService';
import { useTrackVisitorPresence } from '../services/presenceService';

interface VisitorExhibitionContextValue {
  exhibition: Exhibition | null;
  venue: Venue | null;
  allStores: StoreType[];
  exhibitors: StoreType[];
  facilityStores: StoreType[];
  events: ExhibitionEvent[];
  categories: Category[];
  announcements: Announcement[];
  nodes: NavigationNode[];
  edges: NavigationEdge[];
  basePath: string;
  loading: boolean;
  error: string | null;
  refreshExhibition: () => Promise<void>;
}

const VisitorExhibitionContext = createContext<VisitorExhibitionContextValue | null>(null);

export function VisitorExhibitionProvider({ children }: { children: ReactNode }) {
  const { slug, id } = useParams<{ slug?: string; id?: string }>();
  const routeKey = slug || id || '';

  const [exhibition, setExhibition] = useState<Exhibition | null>(null);
  const [venue, setVenue] = useState<Venue | null>(null);
  const [allStores, setAllStores] = useState<StoreType[]>([]);
  const [exhibitors, setExhibitors] = useState<StoreType[]>([]);
  const [facilityStores, setFacilityStores] = useState<StoreType[]>([]);
  const [events, setEvents] = useState<ExhibitionEvent[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [nodes, setNodes] = useState<NavigationNode[]>([]);
  const [edges, setEdges] = useState<NavigationEdge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useTrackVisitorPresence(exhibition?.id ?? null);

  const load = useCallback(async () => {
    if (!routeKey) {
      setExhibition(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const matched = await fetchPublishedExhibitionBySlug(routeKey);
      if (!matched) {
        setExhibition(null);
        setLoading(false);
        return;
      }

      if (isExhibitionPubliclyVisible(matched)) {
        recordClientVisit(matched.id);
      }

      const bundle = await fetchExhibitionBundle(matched);
      setExhibition(bundle.exhibition);
      setVenue(bundle.venue);
      setAllStores(bundle.allStores);
      setExhibitors(bundle.exhibitors);
      setFacilityStores(bundle.facilityStores);
      setEvents(bundle.events);
      setCategories(bundle.categories);
      setAnnouncements(bundle.announcements);
      setNodes(bundle.nodes);
      setEdges(bundle.edges);
    } catch (err) {
      console.error('Error loading visitor exhibition bundle:', err);
      setError('Unable to load exhibition details right now.');
    } finally {
      setLoading(false);
    }
  }, [routeKey]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const id = exhibition?.id ?? null;
    (window as Window & { __exflowActiveVisitorExhibitionId?: string | null }).__exflowActiveVisitorExhibitionId = id;
    window.dispatchEvent(
      new CustomEvent('visitor-exhibition-changed', { detail: { exhibitionId: id } })
    );
    return () => {
      (window as Window & { __exflowActiveVisitorExhibitionId?: string | null }).__exflowActiveVisitorExhibitionId = null;
      window.dispatchEvent(
        new CustomEvent('visitor-exhibition-changed', { detail: { exhibitionId: null } })
      );
    };
  }, [exhibition?.id]);

  const basePath = exhibition
    ? getExhibitionPublicPath(exhibition)
    : routeKey
      ? `/exhibitions/${routeKey}`
      : '/exhibitions';

  return (
    <VisitorExhibitionContext.Provider
      value={{
        exhibition,
        venue,
        allStores,
        exhibitors,
        facilityStores,
        events,
        categories,
        announcements,
        nodes,
        edges,
        basePath,
        loading,
        error,
        refreshExhibition: load,
      }}
    >
      {children}
    </VisitorExhibitionContext.Provider>
  );
}

export function useVisitorExhibition(): VisitorExhibitionContextValue {
  const ctx = useContext(VisitorExhibitionContext);
  if (!ctx) {
    throw new Error('useVisitorExhibition must be used within VisitorExhibitionProvider');
  }
  return ctx;
}
