import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { publishSyncEvent } from '@/lib/mqttPublisher';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { id: screenId } = await params;
    const body = await request.json();
    const { 
      gameId, 
      startDate, 
      endDate,
      rewardEnabled,
      rewardMinScore,
      rewardTitle,
      rewardExpireMinutes
    } = body;

    if (!gameId) {
      return NextResponse.json({ error: 'Missing gameId' }, { status: 400 });
    }

    // 1. Verificar existencia de la pantalla y su plan
    const screen = await prisma.screen.findUnique({
      where: { id: screenId },
      include: {
        plan: true,
        selectedGames: { select: { id: true } },
      },
    });

    if (!screen) {
      return NextResponse.json({ error: 'Pantalla no encontrada' }, { status: 404 });
    }

    // 2. Si es CLIENT, validar pertenencia de la pantalla
    if (currentUser.role === 'CLIENT' && screen.userId !== currentUser.id) {
      return NextResponse.json(
        { error: 'Acceso denegado. No tienes permisos para gestionar esta pantalla.' },
        { status: 403 }
      );
    }

    // 3. Si es CLIENT, validar que ESTA pantalla tenga plan y que el juego esté en su selección (o plan ilimitado)
    if (currentUser.role === 'CLIENT') {
      if (!screen.plan) {
        return NextResponse.json(
          { error: 'Esta pantalla no tiene un plan asignado. Contacta al administrador.' },
          { status: 403 }
        );
      }
      if (screen.plan.maxGames !== null) {
        const selectedGameIds = (screen.selectedGames || []).map(g => g.id);
        if (!selectedGameIds.includes(gameId)) {
          return NextResponse.json(
            {
              error: `Este juego no está activado para "${screen.name}". Actívalo primero en "Juegos" (límite del plan ${screen.plan.name}: ${screen.plan.maxGames} juegos).`,
            },
            { status: 403 }
          );
        }
      }
      if (Boolean(rewardEnabled) && !screen.plan.allowRewards) {
        return NextResponse.json(
          {
            error:
              `El plan de esta pantalla (${screen.plan.name}) no incluye el módulo de Premios y Leads. Contacta al administrador para habilitarlo.`,
          },
          { status: 403 }
        );
      }
    }

    const now = new Date();
    // Desactivar juegos activos previamente en esta pantalla
    await prisma.schedule.updateMany({
      where: {
        screenId,
        gameId: { not: null },
        isActive: true,
        startDate: { lte: now },
        OR: [
          { endDate: null },
          { endDate: { gt: now } },
        ],
      },
      data: {
        isActive: false,
      },
    });

    // Crear la nueva programación de juego
    const schedule = await prisma.schedule.create({
      data: {
        screenId,
        gameId,
        startDate: startDate ? new Date(startDate) : new Date(),
        endDate: endDate ? new Date(endDate) : null,
        isActive: true,
        rewardEnabled: Boolean(rewardEnabled),
        rewardMinScore: rewardMinScore ? parseInt(String(rewardMinScore), 10) : 100,
        rewardTitle: rewardTitle ? String(rewardTitle).trim() : null,
        rewardExpireMinutes: rewardExpireMinutes ? parseInt(String(rewardExpireMinutes), 10) : 15,
      },
    });

    await publishSyncEvent(screenId);

    return NextResponse.json({ success: true, schedule });
  } catch (error) {
    console.error('Error assigning game:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { id: screenId } = await params;

    const screen = await prisma.screen.findUnique({
      where: { id: screenId },
    });

    if (!screen) {
      return NextResponse.json({ error: 'Pantalla no encontrada' }, { status: 404 });
    }

    if (currentUser.role === 'CLIENT' && screen.userId !== currentUser.id) {
      return NextResponse.json(
        { error: 'Acceso denegado. No tienes permisos para gestionar esta pantalla.' },
        { status: 403 }
      );
    }

    const now = new Date();
    await prisma.schedule.updateMany({
      where: {
        screenId,
        gameId: { not: null },
        isActive: true,
        startDate: { lte: now },
        OR: [
          { endDate: null },
          { endDate: { gt: now } },
        ],
      },
      data: {
        isActive: false,
      },
    });

    await publishSyncEvent(screenId);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error removing game:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { id: screenId } = await params;
    const body = await request.json();
    const { rewardEnabled, rewardMinScore, rewardTitle, rewardExpireMinutes } = body;

    const screen = await prisma.screen.findUnique({
      where: { id: screenId },
      include: { plan: true },
    });

    if (!screen) {
      return NextResponse.json({ error: 'Pantalla no encontrada' }, { status: 404 });
    }

    if (currentUser.role === 'CLIENT' && screen.userId !== currentUser.id) {
      return NextResponse.json(
        { error: 'Acceso denegado. No tienes permisos para gestionar esta pantalla.' },
        { status: 403 }
      );
    }

    if (currentUser.role === 'CLIENT' && Boolean(rewardEnabled) && (!screen.plan || !screen.plan.allowRewards)) {
      return NextResponse.json(
        {
          error:
            `El plan de esta pantalla (${screen.plan?.name || 'Sin plan'}) no incluye el módulo de Premios y Leads.`,
        },
        { status: 403 }
      );
    }

    const now = new Date();
    const activeSchedule = await prisma.schedule.findFirst({
      where: {
        screenId,
        gameId: { not: null },
        isActive: true,
        startDate: { lte: now },
        OR: [{ endDate: null }, { endDate: { gt: now } }],
      },
      orderBy: { startDate: 'desc' },
    });

    if (!activeSchedule) {
      return NextResponse.json(
        { error: 'No hay ningún juego activo en esta pantalla para configurar un premio.' },
        { status: 404 }
      );
    }

    if (Boolean(rewardEnabled) && (!rewardTitle || !String(rewardTitle).trim())) {
      return NextResponse.json(
        { error: 'Debes indicar el título o descripción del premio.' },
        { status: 400 }
      );
    }

    const parsedMinScore = Math.max(1, parseInt(String(rewardMinScore ?? 100), 10) || 100);
    const parsedExpireMinutes = Math.min(120, Math.max(1, parseInt(String(rewardExpireMinutes ?? 15), 10) || 15));

    const updated = await prisma.schedule.update({
      where: { id: activeSchedule.id },
      data: {
        rewardEnabled: Boolean(rewardEnabled),
        rewardMinScore: parsedMinScore,
        rewardTitle: rewardTitle ? String(rewardTitle).trim() : null,
        rewardExpireMinutes: parsedExpireMinutes,
      },
      include: { game: true },
    });

    await publishSyncEvent(screenId);

    return NextResponse.json({ success: true, schedule: updated });
  } catch (error) {
    console.error('Error updating reward config:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
