import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { syncScreenGames } from '@/lib/gameQuota';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const plan = await prisma.plan.findUnique({
      where: { id },
      include: {
        games: true,
        users: {
          select: {
            id: true,
            name: true,
            username: true,
          },
        },
      },
    });

    if (!plan) {
      return NextResponse.json({ error: 'Plan no encontrado' }, { status: 404 });
    }

    return NextResponse.json(plan);
  } catch (error) {
    return NextResponse.json({ error: 'Error fetching plan' }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser || currentUser.role !== 'SUPER_ADMIN') {
      return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json();
    const { name, slug, description, monthlyPrice, annualPrice, annualDiscountPercent, maxVideosPerScreen, maxGames, allowRewards, gameIds } = body;

    const existingPlan = await prisma.plan.findUnique({ where: { id } });
    if (!existingPlan) {
      return NextResponse.json({ error: 'Plan no encontrado' }, { status: 404 });
    }

    const updateData: any = {};
    if (name) updateData.name = String(name).trim();
    if (description !== undefined) updateData.description = description ? String(description).trim() : null;
    if (monthlyPrice !== undefined) {
      const parsedPrice = Number(monthlyPrice);
      if (Number.isFinite(parsedPrice) && parsedPrice >= 0) updateData.monthlyPrice = parsedPrice;
    }
    if (annualPrice !== undefined) {
      const parsedAnnual = Number(annualPrice);
      if (Number.isFinite(parsedAnnual) && parsedAnnual >= 0) updateData.annualPrice = parsedAnnual;
    }
    if (annualDiscountPercent !== undefined) {
      const parsedDisc = Number(annualDiscountPercent);
      if (Number.isFinite(parsedDisc)) {
        updateData.annualDiscountPercent = Math.min(100, Math.max(0, parsedDisc));
      }
    }
    if (maxVideosPerScreen !== undefined) {
      const parsedMax = Number(maxVideosPerScreen);
      if (parsedMax > 0) updateData.maxVideosPerScreen = Math.floor(parsedMax);
    }
    if (maxGames !== undefined) {
      if (maxGames === null || maxGames === '') {
        updateData.maxGames = null;
      } else {
        const parsedMaxGames = Number(maxGames);
        if (parsedMaxGames > 0) updateData.maxGames = Math.floor(parsedMaxGames);
      }
    }
    if (allowRewards !== undefined) {
      updateData.allowRewards = Boolean(allowRewards);
    }
    if (slug) {
      const cleanSlug = String(slug).trim();
      const duplicate = await prisma.plan.findUnique({ where: { slug: cleanSlug } });
      if (duplicate && duplicate.id !== id) {
        return NextResponse.json({ error: 'El identificador de plan ya está en uso' }, { status: 400 });
      }
      updateData.slug = cleanSlug;
    }

    if (Array.isArray(gameIds)) {
      updateData.games = {
        set: gameIds.map((gameId: string) => ({ id: gameId })),
      };
    }

    const updated = await prisma.plan.update({
      where: { id },
      data: updateData,
      include: {
        games: true,
        screens: { select: { id: true } },
        _count: { select: { screens: true, users: true } },
      },
    });

    // Si cambió maxGames, sincronizar todos los Hubs que usan este plan
    if (maxGames !== undefined && updated.screens.length > 0) {
      await Promise.all(updated.screens.map((s) => syncScreenGames(s.id)));
    }

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error updating plan:', error);
    return NextResponse.json({ error: 'Error al actualizar plan' }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser || currentUser.role !== 'SUPER_ADMIN') {
      return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
    }

    const { id } = await params;

    // Desasociar Hubs y usuarios antes de borrar
    await prisma.screen.updateMany({
      where: { planId: id },
      data: { planId: null },
    });
    await prisma.user.updateMany({
      where: { planId: id },
      data: { planId: null },
    });

    await prisma.plan.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting plan:', error);
    return NextResponse.json({ error: 'Error al eliminar plan' }, { status: 500 });
  }
}
