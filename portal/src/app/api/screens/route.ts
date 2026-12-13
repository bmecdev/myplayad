import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { calculateProratedPrice, normalizeHardwareType } from '@/lib/billing';
import { applyDuePendingPlansForUser } from '@/lib/gameQuota';

export async function GET(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const userIdFilter = searchParams.get('userId');

    const isClient = currentUser.role === 'CLIENT';
    if (isClient) {
      await applyDuePendingPlansForUser(currentUser.id).catch(() => {});
    }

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
            annualPrice: true,
            annualDiscountPercent: true,
            maxVideosPerScreen: true,
            maxGames: true,
            allowRewards: true,
          },
        },
        pendingPlan: {
          select: {
            id: true,
            name: true,
            slug: true,
            monthlyPrice: true,
            annualPrice: true,
            annualDiscountPercent: true,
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
            isActive: true,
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

    // Los administradores de clientes NO pueden crear Hubs
    if (currentUser.role !== 'SUPER_ADMIN') {
      return NextResponse.json(
        { error: 'Acceso denegado. Solo el Super Administrador puede crear nuevos Hubs.' },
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
      planBillingCycle,
      hardwareType,
      hardwareMonthlyPrice,
      consoleId,
      orientation,
      autoPowerEnabled,
      powerOnTime,
      powerOffTime,
    } = body;

    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (!cleanName) {
      return NextResponse.json(
        { error: 'El nombre del Hub es obligatorio.' },
        { status: 400 }
      );
    }

    const normalizedOrientation =
      orientation === 'LANDSCAPE' || orientation === 'HORIZONTAL' ? 'LANDSCAPE' : 'PORTRAIT';

    const cleanUserId = userId && userId !== 'none' ? userId : null;
    const cleanPlanId = planId && planId !== 'none' ? planId : null;
    const cleanPlanCycle = planBillingCycle === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';
    const cleanHardwareType = normalizeHardwareType(hardwareType);
    const parsedHwPrice =
      cleanHardwareType === 'OWN'
        ? 0
        : Number(hardwareMonthlyPrice) >= 0 && Number.isFinite(Number(hardwareMonthlyPrice))
        ? Number(hardwareMonthlyPrice)
        : 0;

    const screen = await prisma.screen.create({
      data: {
        name: cleanName,
        location,
        description,
        consoleId: consoleId && consoleId.trim() ? consoleId.trim() : null,
        userId: cleanUserId,
        planId: cleanPlanId,
        planBillingCycle: cleanPlanCycle,
        hardwareType: cleanHardwareType,
        hardwareMonthlyPrice: parsedHwPrice,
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
            isActive: true,
            planStartsAt: true,
            planEndsAt: true,
          },
        },
      },
    });

    const totalMonthly = (screen.plan?.monthlyPrice || 0) + (screen.hardwareMonthlyPrice || 0);
    const proration =
      totalMonthly > 0 && screen.user
        ? calculateProratedPrice(
            totalMonthly,
            screen.user.planStartsAt,
            screen.user.planEndsAt
          )
        : null;

    return NextResponse.json({ ...screen, proration }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Error creating screen' }, { status: 500 });
  }
}
