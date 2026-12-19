import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { publishOrientationCommand, normalizeOrientation, publishSyncEvent, publishVolumeCommand } from '@/lib/mqttPublisher';
import { syncScreenGames } from '@/lib/gameQuota';
import { normalizeHardwareType } from '@/lib/billing';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { id } = await params;
    const now = new Date();

    const screen = await prisma.screen.findUnique({
      where: { id },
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
            role: true,
            planStartsAt: true,
            planEndsAt: true,
          },
        },
        schedules: {
          include: {
            video: true,
            game: true,
          },
          orderBy: { startDate: 'desc' },
        },
      },
    });

    if (!screen) {
      return NextResponse.json({ error: 'Hub no encontrado' }, { status: 404 });
    }

    // Si es CLIENT, solo puede acceder si el Hub le fue asignada
    if (currentUser.role === 'CLIENT' && screen.userId !== currentUser.id) {
      return NextResponse.json(
        { error: 'Acceso denegado. No tienes permisos para gestionar este Hub.' },
        { status: 403 }
      );
    }

    // Videos asignados a este Hub vía programación
    const videos = screen.schedules
      .filter(s => s.videoId && s.video)
      .map(s => s.video)
      .filter((v, i, self) => i === self.findIndex((t) => t?.id === v?.id));

    // Validar qué juegos tiene permitidos ESTA pantalla según SU propio plan
    let allowedGameIds: Set<string> | null = null; // null = todos permitidos
    if (screen.user && screen.user.role === 'CLIENT') {
      if (!screen.plan) {
        allowedGameIds = new Set();
      } else if (screen.plan.maxGames !== null) {
        allowedGameIds = new Set((screen.selectedGames || []).map((g) => g.id));
      }
    }

    const isGameAllowed = (gameId?: string | null) => {
      if (!gameId) return false;
      if (allowedGameIds === null) return true;
      return allowedGameIds.has(gameId);
    };

    // Si existe algún schedule activo en BD con un juego ya no permitido, auto-limpiarlo y notificar MQTT
    const hasDisallowedActive =
      allowedGameIds !== null &&
      screen.schedules.some((s) => s.gameId && s.isActive && !isGameAllowed(s.gameId));
    if (hasDisallowedActive) {
      await syncScreenGames(screen.id);
    }

    // Juego activo actual (solo si está permitido para el cliente)
    const activeGameSchedule = screen.schedules.find(s => 
      s.gameId && 
      s.isActive && 
      isGameAllowed(s.gameId) &&
      (!s.endDate || s.endDate > now) &&
      s.startDate <= now
    );

    // Próximos juegos programados (solo si están permitidos para el cliente)
    const upcomingSchedules = screen.schedules.filter(s =>
      s.gameId &&
      s.isActive &&
      isGameAllowed(s.gameId) &&
      s.startDate > now
    ).sort((a, b) => a.startDate.getTime() - b.startDate.getTime());

    return NextResponse.json({
      screen: {
        id: screen.id,
        name: screen.name,
        location: screen.location,
        description: screen.description,
        consoleId: screen.consoleId,
        lastSeen: screen.lastSeen,
        hardwareSerial: screen.hardwareSerial || null,
        hubVersion: screen.hubVersion || null,
        userId: screen.userId,
        user: screen.user,
        planId: screen.planId,
        plan: screen.plan,
        planBillingCycle: screen.planBillingCycle || 'MONTHLY',
        pendingPlanId: screen.pendingPlanId,
        pendingPlan: screen.pendingPlan,
        pendingPlanBillingCycle: screen.pendingPlanBillingCycle || null,
        selectedGames: screen.selectedGames || [],
        hardwareType: screen.hardwareType || 'OWN',
        hardwareMonthlyPrice: screen.hardwareMonthlyPrice || 0,
        orientation: screen.orientation || 'PORTRAIT',
        displayState: screen.displayState,
        audioEnabled: Boolean(screen.audioEnabled),
        audioVolume: typeof screen.audioVolume === 'number' ? screen.audioVolume : 50,
        autoPowerEnabled: screen.autoPowerEnabled,
        powerOnTime: screen.powerOnTime,
        powerOffTime: screen.powerOffTime,
        wifiSsid: screen.wifiSsid,
        hasWifiKey: Boolean(screen.wifiKeyPayload),
        wifiKeyUpdatedAt: screen.wifiKeyUpdatedAt,
        wifiCurrentSsid: screen.wifiCurrentSsid,
        wifiSignal: screen.wifiSignal,
        wifiNetworks: (() => {
          try {
            return screen.wifiNetworksJson ? JSON.parse(screen.wifiNetworksJson) : [];
          } catch {
            return [];
          }
        })(),
      },
      videos,
      activeGameSchedule: activeGameSchedule || null,
      upcomingSchedules,
    });
  } catch (error) {
    console.error('Error fetching screen details:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { id } = await params;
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
      hardwareSerial,
      orientation,
      audioEnabled,
      audioVolume,
      cecVolumeAction,
      cecSteps,
      autoPowerEnabled,
      powerOnTime,
      powerOffTime,
    } = body;

    const existingScreen = await prisma.screen.findUnique({
      where: { id },
    });

    if (!existingScreen) {
      return NextResponse.json({ error: 'Hub no encontrado' }, { status: 404 });
    }

    // Verificar permisos
    if (currentUser.role === 'CLIENT' && existingScreen.userId !== currentUser.id) {
      return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 });
    }

    // Solo el Super Admin puede reasignar el cliente o el plan del Hub
    const updatedUserId =
      currentUser.role === 'SUPER_ADMIN' && userId !== undefined
        ? (userId === 'none' || !userId ? null : userId)
        : existingScreen.userId;

    const updatedPlanId =
      currentUser.role === 'SUPER_ADMIN' && planId !== undefined
        ? (planId === 'none' || !planId ? null : planId)
        : existingScreen.planId;

    const updatedPlanBillingCycle =
      currentUser.role === 'SUPER_ADMIN' && planBillingCycle !== undefined
        ? (planBillingCycle === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY')
        : existingScreen.planBillingCycle;

    // Solo el Super Admin puede gestionar el equipo en arriendo (Hub / Kiosco Mediano); el cliente solo visualiza
    const updatedHardwareType =
      currentUser.role === 'SUPER_ADMIN' && hardwareType !== undefined
        ? normalizeHardwareType(hardwareType)
        : existingScreen.hardwareType;

    const updatedHardwarePrice =
      currentUser.role === 'SUPER_ADMIN' && (hardwareMonthlyPrice !== undefined || hardwareType !== undefined)
        ? updatedHardwareType === 'OWN'
          ? 0
          : hardwareMonthlyPrice !== undefined && Number.isFinite(Number(hardwareMonthlyPrice)) && Number(hardwareMonthlyPrice) >= 0
          ? Number(hardwareMonthlyPrice)
          : existingScreen.hardwareMonthlyPrice
        : existingScreen.hardwareMonthlyPrice;

    const planChanged = updatedPlanId !== existingScreen.planId;

    if (cecVolumeAction === 'up' || cecVolumeAction === 'down' || cecVolumeAction === 'mute') {
      await publishVolumeCommand({
        screenId: id,
        cecAction: cecVolumeAction,
        steps: typeof cecSteps === 'number' ? cecSteps : 1,
        triggeredBy: currentUser.username || currentUser.name,
      });
      return NextResponse.json({
        success: true,
        cecVolumeAction,
        steps: typeof cecSteps === 'number' ? cecSteps : 1,
      });
    }

    const updated = await prisma.screen.update({
      where: { id },
      data: {
        name: name !== undefined ? name : existingScreen.name,
        location: location !== undefined ? location : existingScreen.location,
        description: description !== undefined ? description : existingScreen.description,
        consoleId:
          consoleId !== undefined
            ? consoleId && typeof consoleId === 'string' && consoleId.trim()
              ? consoleId.trim()
              : null
            : existingScreen.consoleId,
        hardwareSerial:
          currentUser.role === 'SUPER_ADMIN' && hardwareSerial !== undefined
            ? hardwareSerial && typeof hardwareSerial === 'string' && hardwareSerial.trim()
              ? hardwareSerial.trim()
              : null
            : existingScreen.hardwareSerial,
        userId: updatedUserId,
        planId: updatedPlanId,
        planBillingCycle: updatedPlanBillingCycle,
        ...(planChanged || planBillingCycle !== undefined
          ? { pendingPlanId: null, pendingPlanBillingCycle: null }
          : {}),
        hardwareType: updatedHardwareType,
        hardwareMonthlyPrice: updatedHardwarePrice,
        orientation:
          orientation !== undefined
            ? normalizeOrientation(orientation).orientation
            : existingScreen.orientation,
        audioEnabled:
          audioEnabled !== undefined ? Boolean(audioEnabled) : existingScreen.audioEnabled,
        audioVolume:
          audioVolume !== undefined && Number.isFinite(Number(audioVolume))
            ? Math.max(0, Math.min(100, Math.round(Number(audioVolume))))
            : existingScreen.audioVolume,
        autoPowerEnabled:
          autoPowerEnabled !== undefined ? Boolean(autoPowerEnabled) : existingScreen.autoPowerEnabled,
        powerOnTime:
          powerOnTime !== undefined
            ? powerOnTime && String(powerOnTime).trim()
              ? String(powerOnTime).trim()
              : null
            : existingScreen.powerOnTime,
        powerOffTime:
          powerOffTime !== undefined
            ? powerOffTime && String(powerOffTime).trim()
              ? String(powerOffTime).trim()
              : null
            : existingScreen.powerOffTime,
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

    if (planChanged) {
      await syncScreenGames(id);
    }

    if (audioVolume !== undefined && Number.isFinite(Number(audioVolume))) {
      const nextVolume = Math.max(0, Math.min(100, Math.round(Number(audioVolume))));
      await publishVolumeCommand({
        screenId: id,
        volume: nextVolume,
        previousVolume: existingScreen.audioVolume,
        triggeredBy: currentUser.username || currentUser.name,
      });
    }

    if (audioEnabled !== undefined || audioVolume !== undefined) {
      await publishSyncEvent(id);
    }

    if (orientation !== undefined) {
      const targetOrientation =
        orientation === 'LANDSCAPE' || orientation === 'HORIZONTAL' ? 'LANDSCAPE' : 'PORTRAIT';
      await publishOrientationCommand({
        screenId: existingScreen.id,
        orientation: targetOrientation,
        triggeredBy: currentUser.username || currentUser.name,
      });
    }

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error actualizando pantalla:', error);
    return NextResponse.json({ error: 'Error actualizando pantalla' }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    // Los administradores de clientes NO pueden borrar Hubs
    if (currentUser.role !== 'SUPER_ADMIN') {
      return NextResponse.json(
        { error: 'Acceso denegado. Solo el Super Administrador puede eliminar Hubs.' },
        { status: 403 }
      );
    }

    const { id } = await params;
    await prisma.screen.delete({
      where: { id },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: 'Error deleting screen' }, { status: 500 });
  }
}
