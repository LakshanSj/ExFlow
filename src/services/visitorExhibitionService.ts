import {
  supabase,
  type Announcement,
  type Category,
  type Exhibition,
  type ExhibitionEvent,
  type NavigationEdge,
  type NavigationNode,
  type Store as StoreType,
  type Venue,
} from '../lib/supabase';
import { isExhibitionPubliclyVisible } from '../utils/exhibitionPermissions';
import { findExhibitionBySlugOrId } from '../utils/exhibitionSlug';
import { isFacilityStore } from '../utils/facilities';
import { isUserFacingAnnouncement } from '../components/RealtimeAnnouncements';

export interface ExhibitionVisitorBundle {
  exhibition: Exhibition;
  venue: Venue | null;
  allStores: StoreType[];
  exhibitors: StoreType[];
  facilityStores: StoreType[];
  events: ExhibitionEvent[];
  categories: Category[];
  announcements: Announcement[];
  nodes: NavigationNode[];
  edges: NavigationEdge[];
}

export async function fetchPublishedExhibitions(searchQuery?: string): Promise<Exhibition[]> {
  const { data, error } = await supabase
    .from('exhibitions')
    .select('*')
    .eq('is_active', true)
    .order('is_featured', { ascending: false })
    .order('start_date', { ascending: true });

  if (error) throw error;

  let list = ((data || []) as Exhibition[]).filter(isExhibitionPubliclyVisible);

  // Best-effort venue enrichment if venues table exists
  const venueIds = Array.from(new Set(list.map((e) => e.venue_id).filter(Boolean) as string[]));
  if (venueIds.length > 0) {
    const { data: venuesData, error: vErr } = await supabase
      .from('venues')
      .select('id, name, location')
      .in('id', venueIds);

    if (!vErr && venuesData) {
      const venueMap = new Map(
        (venuesData as Array<Pick<Venue, 'id' | 'name' | 'location'>>).map((v) => [v.id, v])
      );
      list = list.map((ex) => ({
        ...ex,
        venues: ex.venue_id ? venueMap.get(ex.venue_id) || null : null,
      }));
    }
  }

  if (searchQuery && searchQuery.trim()) {
    const q = searchQuery.trim().toLowerCase();
    list = list.filter((ex) =>
      [ex.title, ex.description, ex.location, ex.venues?.name, ex.venues?.location]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }

  return list;
}

export async function fetchPublishedExhibitionBySlug(slugOrId: string): Promise<Exhibition | null> {
  const published = await fetchPublishedExhibitions();
  return findExhibitionBySlugOrId(published, slugOrId) || null;
}

export function scopeNodesForExhibition(
  allNodes: NavigationNode[],
  allEdges: NavigationEdge[],
  exhibition: Pick<Exhibition, 'id' | 'venue_id' | 'selected_floors'>,
  exhibitionStoreIds: Set<string>
): { nodes: NavigationNode[]; edges: NavigationEdge[] } {
  const scopedNodes = allNodes.filter((n) => {
    // Exclude nodes explicitly belonging to another exhibition
    if (n.exhibition_id && n.exhibition_id !== exhibition.id) return false;
    // Exclude store nodes linked to another exhibition's store
    if (n.type === 'store' && n.store_id && !exhibitionStoreIds.has(n.store_id)) return false;
    // If exhibition has a venue_id and node has a venue_id, require match
    if (exhibition.venue_id && n.venue_id && n.venue_id !== exhibition.venue_id) return false;
    // If exhibition selects specific floors, keep nodes matching those floors (or floorless nodes)
    if (
      Array.isArray(exhibition.selected_floors) &&
      exhibition.selected_floors.length > 0 &&
      n.floor &&
      n.type === 'store'
    ) {
      return exhibition.selected_floors.some(
        (f) => f.toLowerCase() === n.floor!.toLowerCase() || n.floor!.toLowerCase().includes(f.toLowerCase())
      );
    }
    return true;
  });

  const allowedNodeIds = new Set(scopedNodes.map((n) => n.id));
  const scopedEdges = allEdges.filter(
    (e) => allowedNodeIds.has(e.from_node_id) && allowedNodeIds.has(e.to_node_id)
  );

  return { nodes: scopedNodes, edges: scopedEdges };
}

export async function fetchExhibitionBundle(exhibition: Exhibition): Promise<ExhibitionVisitorBundle> {
  const [storesRes, eventsRes, categoriesRes, announcementsRes, nodesRes, edgesRes, venueRes] =
    await Promise.all([
      supabase
        .from('stores')
        .select(`
          *,
          categories:category_id (id, name, color),
          exhibitions:exhibition_id (id, title)
        `)
        .eq('exhibition_id', exhibition.id)
        .eq('is_active', true)
        .order('name'),
      supabase
        .from('exhibition_events')
        .select('*')
        .eq('exhibition_id', exhibition.id)
        .order('start_time', { ascending: true }),
      supabase.from('categories').select('*').order('name'),
      supabase
        .from('announcements')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      supabase.from('navigation_nodes').select('*'),
      supabase.from('navigation_edges').select('*'),
      exhibition.venue_id
        ? supabase.from('venues').select('*').eq('id', exhibition.venue_id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

  const allStores = (storesRes.data || []) as StoreType[];
  const exhibitors = allStores.filter((s) => !isFacilityStore(s));
  const facilityStores = allStores.filter((s) => isFacilityStore(s));
  const events = (eventsRes.data || []) as ExhibitionEvent[];

  const allCategories = (categoriesRes.data || []) as Category[];
  const usedCatIds = new Set(allStores.map((s) => s.category_id).filter(Boolean));
  const categories = allCategories.filter(
    (c) =>
      c.exhibition_id === exhibition.id ||
      (!c.exhibition_id && (usedCatIds.size === 0 || usedCatIds.has(c.id)))
  );

  const rawAnnouncements = (announcementsRes.data || []) as Announcement[];
  const announcements = rawAnnouncements.filter((a) => {
    if (!isUserFacingAnnouncement(a)) return false;
    if (a.exhibition_id) return a.exhibition_id === exhibition.id;
    return true;
  });

  const storeIdSet = new Set(allStores.map((s) => s.id));
  const { nodes, edges } = scopeNodesForExhibition(
    (nodesRes.data || []) as NavigationNode[],
    (edgesRes.data || []) as NavigationEdge[],
    exhibition,
    storeIdSet
  );

  const venue = !venueRes.error && venueRes.data ? (venueRes.data as Venue) : null;

  return {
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
  };
}
