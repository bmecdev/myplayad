import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { publishIdentifyEvent } from '@/lib/mqttPublisher';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { id: screenId } = await params;

    const screen = await prisma.screen.findUnique({
      where: { id: screenId },
      select: { id: true, userId: true },
    });

    if (!screen) {
      return NextResponse.json({ error: 'Hub no encontrado' }, { status: 404 });
    }

    if (currentUser.role === 'CLIENT' && screen.userId !== currentUser.id) {
      return NextResponse.json(
        { error: 'Acceso denegado. No tienes permisos sobre este Hub.' },
        { status: 403 }
      );
    }

    await publishIdentifyEvent(screenId);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error triggering identify:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
