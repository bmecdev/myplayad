import prisma from '@/lib/prisma';
import { publishSyncEvent } from '@/lib/mqttPublisher';

/**
 * Sincroniza la selección de juegos y el juego activo de una PANTALLA específica
 * cuando cambia su plan, se reduce el cupo maxGames de su plan o se quita un juego.
 * Desactiva automáticamente cualquier Schedule de juego que ya no esté permitido
 * en esa pantalla y notifica por MQTT.
 */
export async function syncScreenGames(
  screenId: string
): Promise<{ disabledSchedules: number; affectedScreens: string[] }> {
  const screen = await prisma.screen.findUnique({
    where: { id: screenId },
    include: {
      plan: true,
      selectedGames: { select: { id: true } },
    },
  });

  if (!screen) {
    return { disabledSchedules: 0, affectedScreens: [] };
  }

  let allowedGameIds: string[] | null = null; // null = ilimitados

  if (!screen.plan) {
    allowedGameIds = [];
    if (screen.selectedGames.length > 0) {
      await prisma.screen.update({
        where: { id: screenId },
        data: { selectedGames: { set: [] } },
      });
    }
  } else if (screen.plan.maxGames !== null) {
    const maxGames = Math.max(0, screen.plan.maxGames);
    if (screen.selectedGames.length > maxGames) {
      const kept = screen.selectedGames.slice(0, maxGames);
      await prisma.screen.update({
        where: { id: screenId },
        data: {
          selectedGames: {
            set: kept.map((g) => ({ id: g.id })),
          },
        },
      });
      allowedGameIds = kept.map((g) => g.id);
    } else {
      allowedGameIds = screen.selectedGames.map((g) => g.id);
    }
  }

  if (allowedGameIds === null) {
    return { disabledSchedules: 0, affectedScreens: [] };
  }

  const whereDisallowed: any = {
    screenId,
    gameId: allowedGameIds.length > 0 ? { notIn: allowedGameIds, not: null } : { not: null },
    isActive: true,
  };

  const disallowedSchedules = await prisma.schedule.findMany({
    where: whereDisallowed,
    select: { id: true },
  });

  if (disallowedSchedules.length === 0) {
    return { disabledSchedules: 0, affectedScreens: [] };
  }

  await prisma.schedule.updateMany({
    where: { id: { in: disallowedSchedules.map((s) => s.id) } },
    data: { isActive: false },
  });

  await publishSyncEvent(screenId);

  return {
    disabledSchedules: disallowedSchedules.length,
    affectedScreens: [screenId],
  };
}

/**
 * Sincroniza todas las pantallas de un cliente.
 */
export async function syncUserScreenGames(
  userId: string
): Promise<{ disabledSchedules: number; affectedScreens: string[] }> {
  const screens = await prisma.screen.findMany({
    where: { userId },
    select: { id: true },
  });

  let disabledSchedules = 0;
  const affectedScreens: string[] = [];

  for (const s of screens) {
    const res = await syncScreenGames(s.id);
    disabledSchedules += res.disabledSchedules;
    affectedScreens.push(...res.affectedScreens);
  }

  return {
    disabledSchedules,
    affectedScreens: Array.from(new Set(affectedScreens)),
  };
}
