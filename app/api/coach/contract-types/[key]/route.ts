import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireCoach, isAuthError } from '@/lib/auth-api';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

// PATCH /api/coach/contract-types/[key] — Body: { label }
// Rename only: changing months would contradict end dates already saved.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ key: string }> },
) {
  const coach = await requireCoach(request);
  if (isAuthError(coach)) return coach;

  const { key } = await params;
  const body = (await request.json()) as { label?: unknown };
  const label = typeof body.label === 'string' ? body.label.trim() : '';
  if (!label) {
    return NextResponse.json({ error: 'Enter a name' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from('gym_contract_types')
    .update({ label })
    .eq('key', key)
    .select('key, label, months')
    .maybeSingle();

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json({ error: 'A contract type with this name already exists' }, { status: 409 });
    }
    console.error('Contract type rename failed:', error);
    return NextResponse.json({ error: 'Failed to rename contract type' }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: 'Contract type not found' }, { status: 404 });
  }
  return NextResponse.json({ contractType: data });
}

// DELETE /api/coach/contract-types/[key]
// The foreign key on gym_memberships refuses this while any membership uses the type.
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ key: string }> },
) {
  const coach = await requireCoach(request);
  if (isAuthError(coach)) return coach;

  const { key } = await params;
  const { error } = await supabaseAdmin
    .from('gym_contract_types')
    .delete()
    .eq('key', key);

  if (error) {
    if (error.code === '23503') {
      return NextResponse.json(
        { error: 'In use by a membership (active, expired or cancelled) — cannot be deleted' },
        { status: 409 },
      );
    }
    console.error('Contract type delete failed:', error);
    return NextResponse.json({ error: 'Failed to delete contract type' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
