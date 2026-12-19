import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { isValidIdListJson, parseIdList, serializeIdList } from '@/lib/storyboard-asset-refs';

// PATCH /api/storyboards/[id] - Update storyboard
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    // Only allow updating specific fields
    const allowedFields = [
      'shotNumber', 'title', 'shotType', 'cameraAngle', 'cameraMovement',
      'action', 'description', 'dialogue', 'dialogueChar', 'duration', 'imagePrompt',
      'videoPrompt', 'atmosphere', 'firstFrameUrl', 'lastFrameUrl', 'videoUrl',
      'ttsAudioUrl', 'composedUrl', 'bgmPrompt', 'soundEffect', 'referenceImages', 'status',
    ];
    const data: Record<string, unknown> = {};
    for (const field of allowedFields) {
      if (field in body) {
        data[field] = body[field];
      }
    }

    // Per-shot cited assets: characterIds/propIds are JSON id lists,
    // sceneId is a single id or null. Validate + normalize (dedupe).
    for (const field of ['characterIds', 'propIds'] as const) {
      if (field in body) {
        if (!isValidIdListJson(body[field])) {
          return NextResponse.json({ error: `${field} 必须是 JSON 字符串数组` }, { status: 400 });
        }
        data[field] = serializeIdList(parseIdList(body[field]));
      }
    }
    if ('sceneId' in body) {
      if (body.sceneId !== null && typeof body.sceneId !== 'string') {
        return NextResponse.json({ error: 'sceneId 必须是字符串或 null' }, { status: 400 });
      }
      data.sceneId = body.sceneId || null;
    }

    const storyboard = await db.storyboard.update({
      where: { id },
      data,
    });

    return NextResponse.json(storyboard);
  } catch (error) {
    console.error('Failed to update storyboard:', error);
    return NextResponse.json({ error: 'Failed to update storyboard' }, { status: 500 });
  }
}
