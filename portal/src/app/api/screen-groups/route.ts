import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

// GET /api/screen-groups -> Lista los grupos del cliente (o todos/filtrados para Super Admin)
export async function GET(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const filterUserId = searchParams.get('userId');
    const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';

    const where: any = isSuperAdmin
      ? filterUserId && filterUserId !== 'ALL'
        ? { userId: filterUserId }
        : {}
      : { userId: currentUser.id };

    const groups = await prisma.screenGroup.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            plan: {
              select: {
                id: true,
                name: true,
                maxVideosPerScreen: true,
                maxGames: true,
                allowRewards: true,
              },
            },
          },
        },
        screens: {
          select: {
            id: true,
            name: true,
            location: true,
            orientation: true,
            displayState: true,
            lastSeen: true,
          },
          orderBy: { name: 'asc' },
        },
      },
    });

    return NextResponse.json(groups);
  } catch (error) {
    console.error('Error fetching screen groups:', error);
    return NextResponse.json({ error: 'Error al obtener grupos de pantallas' }, { status: 500 });
  }
}

// POST /api/screen-groups -> Crear un nuevo grupo de pantallas
export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const body = await request.json();
    const { name, description, screenIds, userId } = body as {
      name?: string;
      description?: string;
      screenIds?: string[];
      userId?: string;
    };

    if (!name || !String(name).trim()) {
      return NextResponse.json({ error: 'El nombre del grupo es obligatorio.' }, { status: 400 });
    }

    const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';
    const ownerId = isSuperAdmin && userId ? userId : currentUser.id;

    // Validar que todas las pantallas seleccionadas pertenezcan al dueño del grupo (multi-tenant)
    const validScreenIds: string[] = [];
    if (Array.isArray(screenIds) && screenIds.length > 0) {
      const ownedScreens = await prisma.screen.findMany({
        where: {
          id: { in: screenIds },
          userId: ownerId,
        },
        select: { id: true },
      });

      if (ownedScreens.length !== screenIds.length) {
        return NextResponse.json(
          { error: 'Algunas pantallas seleccionadas no pertenecen al cliente propietario del grupo.' },
          { status: 403 }
        );
      }
      validScreenIds.push(...ownedScreens.map((s) => s.id));
    }

    const group = await prisma.screenGroup.create({
      data: {
        name: String(name).trim(),
        description: description ? String(description).trim() : null,
        userId: ownerId,
        screens: validScreenIds.length > 0
          ? { connect: validScreenIds.map((id) => ({ id })) }
          : undefined,
      },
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

    return NextResponse.json(group, { status: 201 });
  } catch (error) {
    console.error('Error creating screen group:', error);
    return NextResponse.json({ error: 'Error al crear grupo de pantallas' }, { status: 500 });
  }
}
