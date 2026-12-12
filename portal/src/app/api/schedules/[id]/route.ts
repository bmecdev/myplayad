import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { publishSyncEvent } from '@/lib/mqttPublisher';

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { id } = await params;

    const schedule = await prisma.schedule.findUnique({
      where: { id },
      include: {
        screen: { select: { id: true, userId: true } },
      },
    });
    if (!schedule) {
      return NextResponse.json({ error: 'Programación no encontrada' }, { status: 404 });
    }

    if (currentUser.role === 'CLIENT' && schedule.screen?.userId !== currentUser.id) {
      return NextResponse.json(
        { error: 'Acceso denegado. No tienes permisos sobre este Hub.' },
        { status: 403 }
      );
    }

    await prisma.schedule.delete({
      where: { id },
    });

    await publishSyncEvent(schedule.screenId);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting schedule:', error);
    return NextResponse.json({ error: 'Error eliminando la programación' }, { status: 500 });
  }
}
