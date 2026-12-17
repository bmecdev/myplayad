import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { createVideoUploadToken } from '@/lib/uploadToken';

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveVideoServerUrl(request: Request): string {
  if (process.env.NEXT_PUBLIC_VIDEO_SERVER_URL) {
    return process.env.NEXT_PUBLIC_VIDEO_SERVER_URL.replace(/\/$/, '');
  }
  const host = (request.headers.get('host') || '').toLowerCase();
  if (host.includes('localhost') || host.includes('127.0.0.1')) {
    return 'http://localhost:8090';
  }
  if (host.includes('dev-') || host.includes('staging')) {
    return 'https://dev-videos.myplayad.com';
  }
  return 'https://videos.myplayad.com';
}

export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const rawScreenId = typeof body?.screenId === 'string' ? body.screenId.trim() : 'pool';
    const screenId = !rawScreenId || rawScreenId === 'none' ? 'pool' : rawScreenId;

    if (screenId !== 'pool' && !GUID_RE.test(screenId)) {
      return NextResponse.json({ error: 'screenId inválido' }, { status: 400 });
    }

    // RBAC: Si un CLIENT solicita token para una pantalla específica, debe ser suya
    if (screenId !== 'pool' && currentUser.role === 'CLIENT') {
      const screen = await prisma.screen.findUnique({
        where: { id: screenId },
        select: { userId: true },
      });
      if (!screen) {
        return NextResponse.json({ error: 'Hub no encontrado' }, { status: 404 });
      }
      if (screen.userId !== currentUser.id) {
        return NextResponse.json(
          { error: 'Acceso denegado. No tienes permisos para subir videos a este Hub.' },
          { status: 403 }
        );
      }
    }

    const secret = process.env.VIDEO_UPLOAD_SECRET || '';
    const uploadUrl = resolveVideoServerUrl(request);

    if (!secret) {
      // Modo dev sin secreto configurado
      return NextResponse.json({ token: '', uploadUrl, expiresAt: Date.now() + 300_000 });
    }

    const { token, expiresAt } = createVideoUploadToken(screenId, secret);
    return NextResponse.json(
      { token, uploadUrl, expiresAt },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('Error generating upload token:', error);
    return NextResponse.json({ error: 'Error generando autorización de carga' }, { status: 500 });
  }
}
