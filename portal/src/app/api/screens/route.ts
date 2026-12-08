import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { calculateProratedPrice } from '@/lib/billing';

export async function GET(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const userIdFilter = searchParams.get('userId');

    const isClient = currentUser.role === 'CLIENT';

    let whereClause: any = undefined;
    if (isClient) {
      whereClause = { userId: currentUser.id };
    } else if (userIdFilter) {
      if (userIdFilter === 'UNASSIGNED') {
        whereClause = { userId: null };
      } else if (userIdFilter !== 'ALL') {
        whereClause = { userId: userIdFilter };
      }
    }

    const screens = await prisma.screen.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      include: {
        plan: {
          select: {
            id: true,
            name: true,
            slug: true,
            monthlyPrice: true,
            maxVideosPerScreen: true,
            maxGames: true,
            allowRewards: true,
          },
        },
        selectedGames: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            planStartsAt: true,
            planEndsAt: true,
            plan: {
              select: {
                id: true,
                name: true,
                maxVideosPerScreen: true,
              },
            },
          },
        },
        schedules: {
          include: {
            game: true,
            video: true,
          },
        },
      },
    });

    return NextResponse.json(screens);
  } catch (error) {
    const details = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: 'Error fetching screens', details }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    // Los administradores de clientes NO pueden crear pantallas
    if (currentUser.role !== 'SUPER_ADMIN') {
      return NextResponse.json(
        { error: 'Acceso denegado. Solo el Super Administrador puede crear nuevas pantallas.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const {
      name,
      location,
      description,
      userId,
      planId,
      consoleId,
      orientation,
      autoPowerEnabled,
      powerOnTime,
      powerOffTime,
    } = body;

    const normalizedOrientation =
      orientation === 'LANDSCAPE' || orientation === 'HORIZONTAL' ? 'LANDSCAPE' : 'PORTRAIT';

    const cleanUserId = userId && userId !== 'none' ? userId : null;
    const cleanPlanId = planId && planId !== 'none' ? planId : null;

    const screen = await prisma.screen.create({
      data: {
        name,
        location,
        description,
        consoleId: consoleId && consoleId.trim() ? consoleId.trim() : null,
        userId: cleanUserId,
        planId: cleanPlanId,
        orientation: normalizedOrientation,
        autoPowerEnabled: autoPowerEnabled !== undefined ? Boolean(autoPowerEnabled) : true,
        powerOnTime: powerOnTime && String(powerOnTime).trim() ? String(powerOnTime).trim() : '08:00',
        powerOffTime: powerOffTime && String(powerOffTime).trim() ? String(powerOffTime).trim() : '22:00',
      },
      include: {
        plan: true,
        selectedGames: { select: { id: true, name: true, slug: true } },
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            planStartsAt: true,
            planEndsAt: true,
          },
        },
      },
    });

    const proration =
      screen.plan && screen.user
        ? calculateProratedPrice(
            screen.plan.monthlyPrice,
            screen.user.planStartsAt,
            screen.user.planEndsAt
          )
        : null;

    return NextResponse.json({ ...screen, proration }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Error creating screen' }, { status: 500 });
  }
}
