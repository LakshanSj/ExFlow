import { supabase } from '../lib/supabase';
import { ALL_EXHIBITION_PERMISSIONS } from '../utils/exhibitionPermissions';

const ASSIGNMENTS_KEY = 'exhibition_admin_assignments';

export type ExhibitionAssignmentsMap = Record<string, string[]>;

export async function fetchExhibitionAssignments(): Promise<ExhibitionAssignmentsMap> {
  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', ASSIGNMENTS_KEY)
      .maybeSingle();

    if (error || !data?.value || typeof data.value !== 'object') {
      return {};
    }
    return data.value as ExhibitionAssignmentsMap;
  } catch {
    return {};
  }
}

export async function assignExhibitionAdministrator(
  userId: string,
  exhibitionId: string,
  schemaReady: boolean
): Promise<void> {
  if (!userId || !exhibitionId) return;

  // 1. Persist in app_settings so assignments work before & after §12 migration
  const current = await fetchExhibitionAssignments();
  const next: ExhibitionAssignmentsMap = {
    ...current,
    [userId]: [exhibitionId],
  };

  await supabase.from('app_settings').upsert(
    {
      key: ASSIGNMENTS_KEY,
      value: next,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );

  // 2. When §12 schema is migrated, also sync exhibition_members for backend RLS
  if (schemaReady) {
    await supabase.from('exhibition_members').delete().eq('user_id', userId);
    await supabase.from('exhibition_members').upsert(
      {
        exhibition_id: exhibitionId,
        user_id: userId,
        role: 'manager',
        permissions: ALL_EXHIBITION_PERMISSIONS,
      },
      { onConflict: 'exhibition_id,user_id' }
    );
  }
}
