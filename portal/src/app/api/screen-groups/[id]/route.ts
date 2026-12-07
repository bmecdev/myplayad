import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

// PUT /api/screen-groups/[id] -> Actualizar nombre, descripción y pantallas del grupo
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { id } = await params;
    const existing = await prisma.screenGroup.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Grupo no encontrado' }, { status: 404 });
    }

    if (currentUser.role === 'CLIENT' && existing.userId !== currentUser.id) {
      return NextResponse.json({ error: 'Acceso denegado a este grupo.' }, { status: 403 });
    }

    const body = await request.json();
    const { name, description, screenIds } = body as {
      name?: string;
      description?: string;
      screenIds?: string[];
    };

    const updateData: any = {};
    if (name !== undefined && String(name).trim()) {
      updateData.name = String(name).trim();
    }
    if (description !== undefined) {
      updateData.description = description ? String(description).trim() : null;
    }

    if (Array.isArray(screenIds)) {
      if (screenIds.length > 0) {
        const ownedScreens = await prisma.screen.findMany({
          where: {
            id: { in: screenIds },
            userId: existing.userId,
          },
          select: { id: true },
        });
        if (ownedScreens.length !== screenIds.length) {
          return NextResponse.json(
            { error: 'Todas las pantallas del grupo deben pertenecer al cliente propietario.' },
            { status: 403 }
          );
        }
        updateData.screens = {
          set: ownedScreens.map((s) => ({ id: s.id })),
        };
      } else {
        updateData.screens = { set: [] };
      }
    }

    const updated = await prisma.screenGroup.update({
      where: { id },
      data: updateData,
      include: {
        user: { select: { id: true, name: true, username: true } },
        screens: {
          select: {
            id: true,
            name: true,
            location: true,
            orientation: true,
            displayState: true,
            lastSeen: true,
          },
        },
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error updating screen group:', error);
    return NextResponse.json({ error: 'Error al actualizar el grupo' }, { status: 500 });
  }
}

// DELETE /api/screen-groups/[id] -> Eliminar el grupo (las pantallas NO se eliminan)
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { id } = await params;
    const existing = await prisma.screenGroup.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Grupo no encontrado' }, { status: 404 });
    }

    if (currentUser.role === 'CLIENT' && existing.userId !== currentUser.id) {
      return NextResponse.json({ error: 'Acceso denegado a este grupo.' }, { status: 403 });
    }

    await prisma.screenGroup.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting screen group:', error);
    return NextResponse.json({ error: 'Error al eliminar el grupo' }, { status: 500 });
  }
}
