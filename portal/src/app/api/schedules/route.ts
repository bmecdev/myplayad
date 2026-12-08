import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { publishSyncEvent } from '@/lib/mqttPublisher';
import { getCurrentUser } from '@/lib/auth';

export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const isClient = currentUser.role === 'CLIENT';

    const schedules = await prisma.schedule.findMany({
      where: isClient ? { screen: { userId: currentUser.id } } : undefined,
      orderBy: { startDate: 'desc' },
      include: {
        screen: true,
        game: true,
        video: true,
      },
    });
    return NextResponse.json(schedules);
  } catch (error) {
    return NextResponse.json({ error: 'Error fetching schedules' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const body = await request.json();
    const { 
      screenId, 
      gameId, 
      videoId, 
      startDate, 
      endDate, 
      isActive,
      rewardEnabled,
      rewardMinScore,
      rewardTitle,
      rewardExpireMinutes
    } = body;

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

    // Si es CLIENT, verificar que la pantalla le pertenezca
    if (currentUser.role === 'CLIENT' && screen.userId !== currentUser.id) {
      return NextResponse.json(
        { error: 'Acceso denegado a esta pantalla' },
        { status: 403 }
      );
    }

    // Si programa un juego, verificar que el plan de ESTA pantalla lo permita
    if (currentUser.role === 'CLIENT' && gameId) {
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
              `El plan de esta pantalla (${screen.plan.name}) no incluye el módulo de Premios y Leads.`,
          },
          { status: 403 }
        );
      }
    }

    // Si programa un video, verificar límites del plan y segmentación estricta por cliente
    if (videoId) {
      const video = await prisma.video.findUnique({ where: { id: videoId } });
      if (!video) {
        return NextResponse.json({ error: 'Video no encontrado' }, { status: 404 });
      }

      // Segmentación estricta de videos por cliente:
      // Si la pantalla pertenece a un cliente, el video DEBE pertenecer a ese mismo cliente
      if (!video.userId && screen.userId && currentUser.role === 'SUPER_ADMIN') {
        // Si el video fue subido por Super Admin sin asignar (global), auto-asignarlo al cliente de esta pantalla
        await prisma.video.update({
          where: { id: video.id },
          data: { userId: screen.userId },
        });
      } else if (screen.userId !== video.userId) {
        return NextResponse.json(
          {
            error:
              'Segmentación estricta: Los videos de un cliente solo pueden asignarse a pantallas de ese mismo cliente.',
          },
          { status: 403 }
        );
      }

      // Si el usuario es CLIENT, verificar que el video le pertenezca
      if (currentUser.role === 'CLIENT' && video.userId !== currentUser.id) {
        return NextResponse.json(
          { error: 'Acceso denegado: No puedes programar un video que no te pertenece.' },
          { status: 403 }
        );
      }

      if (currentUser.role === 'CLIENT') {
        const maxAllowed = screen.plan?.maxVideosPerScreen ?? 15;
        const currentVideosCount = await prisma.schedule.count({
          where: {
            screenId,
            videoId: { not: null },
            isActive: true,
          },
        });

        if (currentVideosCount >= maxAllowed) {
          return NextResponse.json(
            {
              error: `Has alcanzado el límite de ${maxAllowed} videos para esta pantalla según tu plan (${currentUser.plan?.name || 'Básico'}). Mejora tu plan o desasigna un video previo para continuar.`,
            },
            { status: 403 }
          );
        }
      }
    }

    const schedule = await prisma.schedule.create({
      data: { 
        screenId, 
        gameId: gameId || null, 
        videoId: videoId || null, 
        startDate: new Date(startDate), 
        endDate: endDate ? new Date(endDate) : null,
        isActive: isActive !== undefined ? isActive : true,
        rewardEnabled: Boolean(rewardEnabled),
        rewardMinScore: rewardMinScore ? parseInt(String(rewardMinScore), 10) : 100,
        rewardTitle: rewardTitle ? String(rewardTitle).trim() : null,
        rewardExpireMinutes: rewardExpireMinutes ? parseInt(String(rewardExpireMinutes), 10) : 15,
      },
      include: {
        game: true,
        video: true,
        screen: true
      }
    });

    // Notificar a la pantalla por MQTT
    await publishSyncEvent(screenId);

    return NextResponse.json(schedule, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Error creating schedule' }, { status: 500 });
  }
}
