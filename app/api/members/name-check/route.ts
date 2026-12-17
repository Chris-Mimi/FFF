import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireAuth, isAuthError } from '@/lib/auth-api';
import { isMemberNameTaken } from '@/lib/memberNames';

// S444: is this name already used by another member? Returns only a boolean.
// Used by the family editor, the profile tab and coach trial-name entry.
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  try {
    const { name, excludeId } = await request.json();
    if (typeof name !== 'string' || !name.trim()) {
      return NextResponse.json({ error: 'Name required' }, { status: 400 });
    }
    const db = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );
    const taken = await isMemberNameTaken(db, name, typeof excludeId === 'string' ? excludeId : null);
    return NextResponse.json({ taken });
  } catch (error) {
    console.error('name-check error:', error);
    return NextResponse.json({ error: 'Failed to check name' }, { status: 500 });
  }
}
