import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { syncUserScreenGames } from '@/lib/gameQuota';

// POST /api/games/selection -> Activar o desactivar un juego en el cupo del cliente
export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    if (currentUser.role !== 'CLIENT') {
      return NextResponse.json(
        { error: 'Solo los clientes gestionan su cupo de juegos seleccionados.' },
        { status: 400 }
      );
    }

    if (!currentUser.plan) {
      return NextResponse.json(
        { error: 'No tienes un plan asignado. Contacta al administrador.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { gameId, action } = body as { gameId?: string; action?: 'ADD' | 'REMOVE' };

    if (!gameId || (action !== 'ADD' && action !== 'REMOVE')) {
      return NextResponse.json(
        { error: 'Parámetros inválidos. Se requiere gameId y action (ADD | REMOVE).' },
        { status: 400 }
      );
    }

    // Si el plan tiene juegos ilimitados (maxGames === null), todos los juegos ya están habilitados
    if (currentUser.plan.maxGames === null) {
      return NextResponse.json({
        success: true,
        unlimited: true,
        message: 'Tu plan ya incluye todos los juegos de forma ilimitada.',
      });
    }

    const game = await prisma.game.findUnique({ where: { id: gameId } });
    if (!game) {
      return NextResponse.json({ error: 'Juego no encontrado' }, { status: 404 });
    }

    const currentSelected = currentUser.selectedGames || [];
    const alreadySelected = currentSelected.some((g) => g.id === gameId);

    if (action === 'ADD') {
      if (alreadySelected) {
        return NextResponse.json({
          success: true,
          selectedGameIds: currentSelected.map((g) => g.id),
        });
      }

      const maxGames = currentUser.plan.maxGames;
      if (currentSelected.length >= maxGames) {
        return NextResponse.json(
          {
            error: `Has alcanzado el límite de ${maxGames} juego(s) de tu plan (${currentUser.plan.name}). Quita uno para activar "${game.name}".`,
          },
          { status: 400 }
        );
      }

      const updated = await prisma.user.update({
        where: { id: currentUser.id },
        data: {
          selectedGames: {
            connect: { id: gameId },
          },
        },
        include: { selectedGames: true },
      });

      return NextResponse.json({
        success: true,
        selectedGameIds: updated.selectedGames.map((g) => g.id),
      });
    } else {
      // REMOVE: desconectar juego de la selección del cliente y desactivarlo de sus pantallas
      const updated = await prisma.user.update({
        where: { id: currentUser.id },
        data: {
          selectedGames: {
            disconnect: { id: gameId },
          },
        },
        include: { selectedGames: true },
      });

      const syncResult = await syncUserScreenGames(currentUser.id);

      return NextResponse.json({
        success: true,
        selectedGameIds: updated.selectedGames.map((g) => g.id),
        disabledSchedules: syncResult.disabledSchedules,
        affectedScreens: syncResult.affectedScreens,
      });
    }
  } catch (error) {
    console.error('Error updating game selection:', error);
    return NextResponse.json({ error: 'Error actualizando selección de juegos' }, { status: 500 });
  }
}
