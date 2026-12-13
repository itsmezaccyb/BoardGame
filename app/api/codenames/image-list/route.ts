import { NextRequest, NextResponse } from 'next/server';
import { supabaseLive } from '@/lib/supabase-live';

export const dynamic = 'force-dynamic';

// GET /api/codenames/image-list?folder=<folder>
// One image list and its pictures, newest first, always fresh. Used by the
// shareable "add pictures" page, which polls it to show others' uploads.
export async function GET(request: NextRequest) {
  const folder = new URL(request.url).searchParams.get('folder');
  if (!folder) return NextResponse.json({ error: 'folder is required' }, { status: 400 });

  const { data: list, error: listError } = await supabaseLive
    .from('image_lists')
    .select('id, name, folder, is_user_created')
    .eq('folder', folder)
    .maybeSingle();
  if (listError) return NextResponse.json({ error: 'Could not load the list' }, { status: 500 });
  if (!list) return NextResponse.json({ error: 'That picture list no longer exists' }, { status: 404 });

  const { data: images, error } = await supabaseLive
    .from('images')
    .select('id, image_path, created_at')
    .eq('image_list_id', list.id)
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: 'Could not load pictures' }, { status: 500 });

  return NextResponse.json(
    { list: { name: list.name, folder: list.folder, canAdd: !!list.is_user_created }, images: images || [] },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
