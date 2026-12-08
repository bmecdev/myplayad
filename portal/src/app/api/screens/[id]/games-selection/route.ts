import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { syncScreenGames } from '@/lib/gameQuota';

// POST /api/screens/[id]/games-selection -> Activar o desactivar un juego en el cupo de UNA pantalla
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { id: screenId } = await params;
    const screen = await prisma.screen.findUnique({
      where: { id: screenId },
      include: {
        plan: true,
        selectedGames: { select: { id: true, name: true, slug: true } },
      },
    });

    if (!screen) {
      return NextResponse.json({ error: 'Pantalla no encontrada' }, { status: 404 });
    }

    if (currentUser.role === 'CLIENT' && screen.userId !== currentUser.id) {
      return NextResponse.json({ error: 'Acceso denegado a esta pantalla' }, { status: 403 });
    }

    if (!screen.plan) {
      return NextResponse.json(
        { error: 'Esta pantalla no tiene un plan asignado. Contacta al administrador.' },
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

    if (screen.plan.maxGames === null) {
      return NextResponse.json({
        success: true,
        unlimited: true,
        message: `El plan de "${screen.name}" ya incluye todos los juegos de forma ilimitada.`,
      });
    }

    const game = await prisma.game.findUnique({ where: { id: gameId } });
    if (!game) {
      return NextResponse.json({ error: 'Juego no encontrado' }, { status: 404 });
    }

    const currentSelected = screen.selectedGames || [];
    const alreadySelected = currentSelected.some((g) => g.id === gameId);

    if (action === 'ADD') {
      if (alreadySelected) {
        return NextResponse.json({
          success: true,
          selectedGameIds: currentSelected.map((g) => g.id),
        });
      }

      const maxGames = screen.plan.maxGames;
      if (currentSelected.length >= maxGames) {
        return NextResponse.json(
          {
            error: `La pantalla "${screen.name}" alcanzó su límite de ${maxGames} juego(s) (Plan ${screen.plan.name}). Quita uno para activar "${game.name}".`,
          },
          { status: 400 }
        );
      }

      const updated = await prisma.screen.update({
        where: { id: screenId },
        data: {
          selectedGames: {
            connect: { id: gameId },
          },
        },
        include: { selectedGames: { select: { id: true } } },
      });

      return NextResponse.json({
        success: true,
        selectedGameIds: updated.selectedGames.map((g) => g.id),
      });
    } else {
      const updated = await prisma.screen.update({
        where: { id: screenId },
        data: {
          selectedGames: {
            disconnect: { id: gameId },
          },
        },
        include: { selectedGames: { select: { id: true } } },
      });

      const syncResult = await syncScreenGames(screenId);

      return NextResponse.json({
        success: true,
        selectedGameIds: updated.selectedGames.map((g) => g.id),
        disabledSchedules: syncResult.disabledSchedules,
      });
    }
  } catch (error) {
    console.error('Error updating screen game selection:', error);
    return NextResponse.json(
      { error: 'Error al actualizar la selección de juegos de la pantalla' },
      { status: 500 }
    );
  }
}
