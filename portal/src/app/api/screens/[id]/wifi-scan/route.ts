import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { publishWifiScanCommand } from '@/lib/mqttPublisher';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { id } = await params;
    const screen = await prisma.screen.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });

    if (!screen) {
      return NextResponse.json({ error: 'Pantalla no encontrada' }, { status: 404 });
    }

    if (currentUser.role !== 'SUPER_ADMIN' && screen.userId !== currentUser.id) {
      return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 });
    }

    await publishWifiScanCommand({
      screenId: screen.id,
      triggeredBy: currentUser.email || currentUser.username || 'portal',
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error triggering Wi-Fi scan:', error);
    return NextResponse.json({ error: 'Error al solicitar escaneo Wi-Fi' }, { status: 500 });
  }
}
