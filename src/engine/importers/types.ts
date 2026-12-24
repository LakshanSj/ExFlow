import type { FloorAssetType } from '../../lib/supabase';
import type { ParsedDxfFeature } from './dxfImporter';

export interface ImportedFloorPlanAsset {
  format: Exclude<FloorAssetType, 'none'>;
  previewUrl: string;
  renderedBlob: Blob;
  originalFile: File;
  width: number;
  height: number;
  pageCount?: number;
  selectedPage?: number;
  vectorFeatures?: ParsedDxfFeature[];
  warnings: string[];
}

export interface FloorPlanImportAdapter {
  id: string;
  label: string;
  supportedExtensions: string[];
  isImplemented: boolean;
  importFile: (file: File, options?: { page?: number }) => Promise<ImportedFloorPlanAsset>;
}

/**
 * Future CAD (DWG) adapter placeholder.
 * Explicitly marked unimplemented until a server-side or WASM DWG converter is integrated.
 */
export const dwgPlaceholderAdapter: FloorPlanImportAdapter = {
  id: 'dwg-future',
  label: 'AutoCAD DWG (Coming Soon)',
  supportedExtensions: ['dwg'],
  isImplemented: false,
  async importFile() {
    throw new Error(
      'Native .dwg files are not yet supported directly in the browser. Please export as PDF, SVG, PNG, or ASCII DXF.'
    );
  },
};
