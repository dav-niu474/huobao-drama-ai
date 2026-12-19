import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { parseSceneBible, bibleSummary } from '@/lib/asset-bible';

// GET /api/dramas/[id]/scenes - List scenes for a drama
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: dramaId } = await params;
    const scenes = await db.scene.findMany({
      where: { dramaId },
      orderBy: { createdAt: 'asc' },
    });

    return NextResponse.json({ scenes });
  } catch (error) {
    console.error('Failed to list scenes:', error);
    return NextResponse.json({ error: 'Failed to list scenes' }, { status: 500 });
  }
}

// POST /api/dramas/[id]/scenes - Create scene
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: dramaId } = await params;
    const body = await request.json();
    const { location, timeOfDay, description, prompt } = body;

    if (!location) {
      return NextResponse.json({ error: 'Location is required' }, { status: 400 });
    }

    const scene = await db.scene.create({
      data: {
        dramaId,
        location,
        timeOfDay: timeOfDay || 'day',
        description: description || '',
        prompt: prompt || '',
      },
    });

    return NextResponse.json(scene, { status: 201 });
  } catch (error) {
    console.error('Failed to create scene:', error);
    return NextResponse.json({ error: 'Failed to create scene' }, { status: 500 });
  }
}

// PATCH /api/dramas/[id]/scenes - Update a scene belonging to this drama
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: dramaId } = await params;
    const body = await request.json();
    const { sceneId, description, timeOfDay, prompt, bible } = body;

    if (!sceneId) {
      return NextResponse.json({ error: 'sceneId is required' }, { status: 400 });
    }

    const scene = await db.scene.findUnique({ where: { id: sceneId } });
    if (!scene || scene.dramaId !== dramaId) {
      return NextResponse.json({ error: 'Scene not found in this drama' }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (description !== undefined) data.description = String(description);
    if (timeOfDay !== undefined) data.timeOfDay = String(timeOfDay);
    if (prompt !== undefined) data.prompt = String(prompt);
    if (bible !== undefined) {
      if (!bible || typeof bible !== 'object' || Array.isArray(bible)) {
        return NextResponse.json({ error: 'bible must be an object' }, { status: 400 });
      }
      // 与存量圣经合并后 normalize，版本 +1，description 同步为圣经摘要。
      const existing = parseSceneBible((scene as any).bible ?? '{}');
      const normalized = parseSceneBible({ ...existing, ...(bible as Record<string, unknown>) });
      data.bible = JSON.stringify(normalized);
      data.bibleVersion = (((scene as any).bibleVersion as number) || 0) + 1;
      const summary = bibleSummary(normalized);
      if (summary) data.description = summary;
    }
    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    const updated = await (db.scene.update as any)({ where: { id: sceneId }, data });
    return NextResponse.json(updated);
  } catch (error) {
    console.error('Failed to update scene:', error);
    return NextResponse.json({ error: 'Failed to update scene' }, { status: 500 });
  }
}
