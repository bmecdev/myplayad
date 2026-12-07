import prisma from '@/lib/prisma';
import { publishSyncEvent } from '@/lib/mqttPublisher';

/**
 * Sincroniza la selección de juegos y las pantallas activas de un cliente
 * cuando quita un juego, cambia de plan o se reduce el cupo de su plan.
 * Desactiva automáticamente cualquier Schedule de juego que ya no esté habilitado
 * para ese cliente y notifica a las pantallas afectadas por MQTT.
 */
export async function syncUserScreenGames(userId: string): Promise<{ disabledSchedules: number; affectedScreens: string[] }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      plan: true,
      selectedGames: { select: { id: true } },
      screens: { select: { id: true } },
    },
  });

  if (!user || user.role !== 'CLIENT') {
    return { disabledSchedules: 0, affectedScreens: [] };
  }

  const screenIds = user.screens.map((s) => s.id);
  let allowedGameIds: string[] | null = null; // null = ilimitados

  if (!user.plan) {
    // Sin plan: no puede tener juegos seleccionados ni activos
    allowedGameIds = [];
    if (user.selectedGames.length > 0) {
      await prisma.user.update({
        where: { id: userId },
        data: { selectedGames: { set: [] } },
      });
    }
  } else if (user.plan.maxGames !== null) {
    // Plan con cupo finito: recortar excedentes si supera maxGames
    const maxGames = Math.max(0, user.plan.maxGames);
    if (user.selectedGames.length > maxGames) {
      const kept = user.selectedGames.slice(0, maxGames);
      await prisma.user.update({
        where: { id: userId },
        data: {
          selectedGames: {
            set: kept.map((g) => ({ id: g.id })),
          },
        },
      });
      allowedGameIds = kept.map((g) => g.id);
    } else {
      allowedGameIds = user.selectedGames.map((g) => g.id);
    }
  }

  // Si es ilimitado o no tiene pantallas, no hay horarios que desactivar
  if (allowedGameIds === null || screenIds.length === 0) {
    return { disabledSchedules: 0, affectedScreens: [] };
  }

  const whereDisallowed: any = {
    screenId: { in: screenIds },
    gameId: allowedGameIds.length > 0 ? { notIn: allowedGameIds, not: null } : { not: null },
    isActive: true,
  };

  const disallowedSchedules = await prisma.schedule.findMany({
    where: whereDisallowed,
    select: { id: true, screenId: true },
  });

  if (disallowedSchedules.length === 0) {
    return { disabledSchedules: 0, affectedScreens: [] };
  }

  await prisma.schedule.updateMany({
    where: { id: { in: disallowedSchedules.map((s) => s.id) } },
    data: { isActive: false },
  });

  const affectedScreens = Array.from(new Set(disallowedSchedules.map((s) => s.screenId)));
  await Promise.all(affectedScreens.map((sid) => publishSyncEvent(sid)));

  return {
    disabledSchedules: disallowedSchedules.length,
    affectedScreens,
  };
}
