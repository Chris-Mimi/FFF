import type { SupabaseClient } from '@supabase/supabase-js';

// S444 (Chris): no two members may share a name, and a trial name may not equal a
// member's name — scores, trial links and whiteboard matching all go by name, so a
// second "Max" gets mixed up with the first. Compared trimmed, whitespace-collapsed,
// case-insensitive against both members.name and members.display_name.

export function normaliseName(name: string | null | undefined): string {
  return (name || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Returns true if `name` is already used by another member.
 * `excludeId` = the member being renamed: their own row never clashes, and if the
 * name is unchanged the check passes (so profiles that already share a legacy
 * duplicate name can still save other fields).
 * Needs a service-role client (members RLS hides other people's rows).
 */
export async function isMemberNameTaken(
  db: SupabaseClient,
  name: string,
  excludeId?: string | null
): Promise<boolean> {
  const wanted = normaliseName(name);
  if (!wanted) return false;

  const rows: { id: string; name: string | null; display_name: string | null }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from('members')
      .select('id, name, display_name')
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }

  if (excludeId) {
    const self = rows.find(r => r.id === excludeId);
    if (self && (normaliseName(self.name) === wanted || normaliseName(self.display_name) === wanted)) {
      return false; // unchanged name
    }
  }

  return rows.some(
    r => r.id !== excludeId &&
      (normaliseName(r.name) === wanted || normaliseName(r.display_name) === wanted)
  );
}
