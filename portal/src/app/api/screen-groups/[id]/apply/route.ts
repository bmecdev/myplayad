import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { publishSyncEvent } from '@/lib/mqttPublisher';

// POST /api/screen-groups/[id]/apply
// Aplica masivamente GAME, REWARD o VIDEOS a todas las pantallas del grupo
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { id } = await params;
    const group = await prisma.screenGroup.findUnique({
      where: { id },
      include: {
        user: {
          include: {
            plan: true,
            selectedGames: { select: { id: true } },
          },
        },
        screens: {
          select: {
            id: true,
            name: true,
            plan: true,
            selectedGames: { select: { id: true } },
          },
        },
      },
    });

    if (!group) {
      return NextResponse.json({ error: 'Grupo no encontrado' }, { status: 404 });
    }

    if (currentUser.role === 'CLIENT' && group.userId !== currentUser.id) {
      return NextResponse.json({ error: 'Acceso denegado a este grupo.' }, { status: 403 });
    }

    if (group.screens.length === 0) {
      return NextResponse.json(
        { error: 'Este grupo no tiene pantallas asociadas. Agrega al menos una pantalla primero.' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const { type } = body as { type?: 'GAME' | 'REWARD' | 'VIDEOS' };
    const screenIds = group.screens.map((s) => s.id);
    const now = new Date();
    const ownerPlan = group.user?.plan || null;

    // ---------------------------------------------------------
    // 1. APLICAR JUEGO (o quitar juego si gameId === null)
    // ---------------------------------------------------------
    if (type === 'GAME') {
      const {
        gameId,
        startDate,
        endDate,
        rewardEnabled,
        rewardMinScore,
        rewardTitle,
        rewardExpireMinutes,
      } = body;

      // Quitar juego de todas las pantallas del grupo
      if (!gameId) {
        await prisma.schedule.updateMany({
          where: {
            screenId: { in: screenIds },
            gameId: { not: null },
            isActive: true,
          },
          data: { isActive: false },
        });
        await Promise.all(screenIds.map((sid) => publishSyncEvent(sid)));
        return NextResponse.json({
          success: true,
          message: `Juego removido de ${screenIds.length} pantalla(s) del grupo "${group.name}".`,
          affectedScreens: screenIds.length,
        });
      }

      // Validar permisos por cada pantalla del grupo si es CLIENT
      if (currentUser.role === 'CLIENT') {
        for (const s of group.screens) {
          if (!s.plan) {
            return NextResponse.json(
              { error: `La pantalla "${s.name}" no tiene un plan asignado.` },
              { status: 403 }
            );
          }
          if (s.plan.maxGames !== null) {
            const allowedIds = (s.selectedGames || []).map((g) => g.id);
            if (!allowedIds.includes(gameId)) {
              return NextResponse.json(
                {
                  error: `Este juego no está activado en la pantalla "${s.name}". Actívalo primero en "Juegos".`,
                },
                { status: 403 }
              );
            }
          }
          if (Boolean(rewardEnabled) && !s.plan.allowRewards) {
            return NextResponse.json(
              { error: `El plan de la pantalla "${s.name}" (${s.plan.name}) no incluye Premios y Leads.` },
              { status: 403 }
            );
          }
        }
      }

      // Desactivar juegos activos previos en las pantallas del grupo
      await prisma.schedule.updateMany({
        where: {
          screenId: { in: screenIds },
          gameId: { not: null },
          isActive: true,
          startDate: { lte: now },
          OR: [{ endDate: null }, { endDate: { gt: now } }],
        },
        data: { isActive: false },
      });

      const parsedStart = startDate ? new Date(startDate) : now;
      const parsedEnd = endDate ? new Date(endDate) : null;
      const parsedMinScore = Math.max(1, parseInt(String(rewardMinScore ?? 100), 10) || 100);
      const parsedExpire = Math.min(120, Math.max(1, parseInt(String(rewardExpireMinutes ?? 15), 10) || 15));

      await prisma.schedule.createMany({
        data: screenIds.map((screenId) => ({
          screenId,
          gameId,
          startDate: parsedStart,
          endDate: parsedEnd,
          isActive: true,
          rewardEnabled: Boolean(rewardEnabled),
          rewardMinScore: parsedMinScore,
          rewardTitle: rewardTitle ? String(rewardTitle).trim() : null,
          rewardExpireMinutes: parsedExpire,
        })),
      });

      await Promise.all(screenIds.map((sid) => publishSyncEvent(sid)));

      return NextResponse.json({
        success: true,
        message: `Juego aplicado a ${screenIds.length} pantalla(s) del grupo "${group.name}".`,
        affectedScreens: screenIds.length,
      });
    }

    // ---------------------------------------------------------
    // 2. APLICAR PREMIO MASIVO A LOS JUEGOS ACTIVOS DEL GRUPO
    // ---------------------------------------------------------
    if (type === 'REWARD') {
      const { rewardEnabled, rewardMinScore, rewardTitle, rewardExpireMinutes } = body;

      if (currentUser.role === 'CLIENT' && Boolean(rewardEnabled)) {
        const blocked = group.screens.find((s) => !s.plan || !s.plan.allowRewards);
        if (blocked) {
          return NextResponse.json(
            { error: `El plan de la pantalla "${blocked.name}" no incluye el módulo de Premios y Leads.` },
            { status: 403 }
          );
        }
      }

      if (Boolean(rewardEnabled) && (!rewardTitle || !String(rewardTitle).trim())) {
        return NextResponse.json(
          { error: 'Debes indicar el título o descripción del premio.' },
          { status: 400 }
        );
      }

      const activeGameSchedules = await prisma.schedule.findMany({
        where: {
          screenId: { in: screenIds },
          gameId: { not: null },
          isActive: true,
          startDate: { lte: now },
          OR: [{ endDate: null }, { endDate: { gt: now } }],
        },
        select: { id: true, screenId: true },
      });

      if (activeGameSchedules.length === 0) {
        return NextResponse.json(
          {
            error:
              'Ninguna pantalla de este grupo tiene un juego activo actualmente. Asigna primero un juego al grupo.',
          },
          { status: 400 }
        );
      }

      const parsedMinScore = Math.max(1, parseInt(String(rewardMinScore ?? 100), 10) || 100);
      const parsedExpire = Math.min(120, Math.max(1, parseInt(String(rewardExpireMinutes ?? 15), 10) || 15));

      await prisma.schedule.updateMany({
        where: { id: { in: activeGameSchedules.map((s) => s.id) } },
        data: {
          rewardEnabled: Boolean(rewardEnabled),
          rewardMinScore: parsedMinScore,
          rewardTitle: rewardTitle ? String(rewardTitle).trim() : null,
          rewardExpireMinutes: parsedExpire,
        },
      });

      const affectedIds = Array.from(new Set(activeGameSchedules.map((s) => s.screenId)));
      await Promise.all(affectedIds.map((sid) => publishSyncEvent(sid)));

      return NextResponse.json({
        success: true,
        message: Boolean(rewardEnabled)
          ? `Premio "${String(rewardTitle).trim()}" aplicado a ${affectedIds.length} pantalla(s) con juego activo.`
          : `Premio desactivado en ${affectedIds.length} pantalla(s) del grupo "${group.name}".`,
        affectedScreens: affectedIds.length,
      });
    }

    // ---------------------------------------------------------
    // 3. APLICAR VIDEOS AL GRUPO (ADD o REPLACE)
    // ---------------------------------------------------------
    if (type === 'VIDEOS') {
      const { videoIds, mode } = body as { videoIds?: string[]; mode?: 'ADD' | 'REPLACE' };
      const applyMode = mode === 'REPLACE' ? 'REPLACE' : 'ADD';

      if (!Array.isArray(videoIds)) {
        return NextResponse.json({ error: 'Se requiere videoIds (arreglo).' }, { status: 400 });
      }

      if (applyMode === 'ADD' && videoIds.length === 0) {
        return NextResponse.json({ error: 'Selecciona al menos un video para asignar.' }, { status: 400 });
      }

      // Validar que todos los videos pertenezcan al dueño del grupo (multi-tenant estricto)
      if (videoIds.length > 0) {
        const ownedVideos = await prisma.video.findMany({
          where: {
            id: { in: videoIds },
            userId: group.userId,
          },
          select: { id: true },
        });
        if (ownedVideos.length !== videoIds.length) {
          return NextResponse.json(
            {
              error:
                'Segmentación estricta: Todos los videos asignados deben pertenecer al cliente dueño del grupo.',
            },
            { status: 403 }
          );
        }
      }

      if (currentUser.role === 'CLIENT' && applyMode === 'REPLACE') {
        for (const s of group.screens) {
          const maxForScreen = s.plan?.maxVideosPerScreen ?? 15;
          if (videoIds.length > maxForScreen) {
            return NextResponse.json(
              {
                error: `Has seleccionado ${videoIds.length} videos, pero la pantalla "${s.name}" (${s.plan?.name || 'Estándar'}) permite máximo ${maxForScreen} videos.`,
              },
              { status: 403 }
            );
          }
        }
      }

      if (applyMode === 'REPLACE') {
        await prisma.schedule.deleteMany({
          where: {
            screenId: { in: screenIds },
            videoId: { not: null },
          },
        });
      }

      for (const screenId of screenIds) {
        const existingSchedules = await prisma.schedule.findMany({
          where: {
            screenId,
            videoId: { not: null },
            isActive: true,
          },
          select: { videoId: true },
        });
        const existingVideoIds = new Set(existingSchedules.map((s) => s.videoId));
        const toInsert = videoIds.filter((vid) => !existingVideoIds.has(vid));

        const screenObj = group.screens.find((s) => s.id === screenId);
        const maxForScreen = screenObj?.plan?.maxVideosPerScreen ?? 15;
        if (currentUser.role === 'CLIENT' && existingVideoIds.size + toInsert.length > maxForScreen) {
          return NextResponse.json(
            {
              error: `La pantalla "${screenObj?.name || 'del grupo'}" superaría su límite de ${maxForScreen} videos (${screenObj?.plan?.name || 'Estándar'}). Usa el modo "Reemplazar" o selecciona menos videos.`,
            },
            { status: 403 }
          );
        }

        if (toInsert.length > 0) {
          await prisma.schedule.createMany({
            data: toInsert.map((videoId) => ({
              screenId,
              videoId,
              startDate: now,
              isActive: true,
            })),
          });
        }
      }

      await Promise.all(screenIds.map((sid) => publishSyncEvent(sid)));

      return NextResponse.json({
        success: true,
        message:
          applyMode === 'REPLACE'
            ? `Lista de videos reemplazada (${videoIds.length} video(s)) en ${screenIds.length} pantalla(s) del grupo "${group.name}".`
            : `${videoIds.length} video(s) agregados a ${screenIds.length} pantalla(s) del grupo "${group.name}".`,
        affectedScreens: screenIds.length,
      });
    }

    return NextResponse.json({ error: 'Tipo de acción no soportado (use GAME, REWARD o VIDEOS).' }, { status: 400 });
  } catch (error) {
    console.error('Error applying group action:', error);
    return NextResponse.json({ error: 'Error al aplicar acción al grupo' }, { status: 500 });
  }
}
