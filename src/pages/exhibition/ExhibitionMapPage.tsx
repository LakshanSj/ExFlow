import { MapPage } from '../MapPage';
import { useVisitorExhibition } from '../../contexts/VisitorExhibitionContext';

export function ExhibitionMapPage() {
  const { exhibition, allStores, nodes, edges, basePath } = useVisitorExhibition();

  if (!exhibition) return null;

  return (
    <MapPage
      scopedExhibition={{
        exhibitionId: exhibition.id,
        exhibitionTitle: exhibition.title,
        basePath,
        stores: allStores,
        nodes,
        edges,
      }}
    />
  );
}
