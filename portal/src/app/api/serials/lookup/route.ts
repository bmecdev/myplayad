import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { parseHubQrPayload } from '@/lib/serialQr';

export const dynamic = 'force-dynamic';

const SCREEN_INCLUDE = {
  user: {
    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      isActive: true,
      planStartsAt: true,
      planEndsAt: true,
    },
  },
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
};

function computeAccountStatus(user: {
  isActive: boolean;
  planStartsAt: Date | null;
  planEndsAt: Date | null;
} | null) {
  if (!user) return 'UNASSIGNED' as const;
  if (user.isActive === false) return 'INACTIVE' as const;
  const now = new Date();
  if (user.planEndsAt && new Date(user.planEndsAt) < now) return 'EXPIRED' as const;
  if (user.planStartsAt && new Date(user.planStartsAt) > now) return 'PENDING' as const;
  return 'ACTIVE' as const;
}

/**
 * GET /api/serials/lookup?hw=<hardwareSerial>&id=<screenId>&q=<rawQrOrSearch>
 * Solo SUPER_ADMIN. Prioriza hardwareSerial (CPU) sobre screenId.
 */
export async function GET(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }
    if (currentUser.role !== 'SUPER_ADMIN') {
      return NextResponse.json(
        { error: 'Acceso denegado. Solo Super Admin puede consultar seriales físicos.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q')?.trim() || '';
    const parsedFromQ = q ? parseHubQrPayload(q) : { hw: null, id: null, raw: '' };

    const hw = searchParams.get('hw')?.trim() || parsedFromQ.hw || null;
    const id = searchParams.get('id')?.trim() || parsedFromQ.id || null;

    if (!hw && !id) {
      return NextResponse.json(
        { error: 'Debes indicar hw (serial CPU), id (ID del Hub) o q (código escaneado).' },
        { status: 400 }
      );
    }

    let screen = null;
    let matchedBy: 'hardwareSerial' | 'screenId' | 'consoleId' | null = null;

    // 1. Prioridad absoluta: serial físico de CPU (no cambia al reasignar el Hub)
    if (hw) {
      screen = await prisma.screen.findFirst({
        where: { hardwareSerial: { equals: hw, mode: 'insensitive' } },
        include: SCREEN_INCLUDE,
      });
      if (screen) matchedBy = 'hardwareSerial';
    }

    // 2. Fallback: ID del Hub (útil si se imprimió la etiqueta antes del primer arranque)
    if (!screen && id) {
      screen = await prisma.screen.findUnique({
        where: { id },
        include: SCREEN_INCLUDE,
      });
      if (screen) matchedBy = 'screenId';
    }

    // 3. Fallback adicional: búsqueda por consoleId o fragmento de serial
    if (!screen && hw) {
      screen = await prisma.screen.findFirst({
        where: {
          OR: [
            { consoleId: { equals: hw, mode: 'insensitive' } },
            { hardwareSerial: { contains: hw, mode: 'insensitive' } },
          ],
        },
        include: SCREEN_INCLUDE,
      });
      if (screen) {
        matchedBy = screen.consoleId?.toLowerCase() === hw.toLowerCase() ? 'consoleId' : 'hardwareSerial';
      }
    }

    if (!screen) {
      return NextResponse.json(
        {
          found: false,
          error: 'No se encontró ningún Hub registrado con ese serial o código QR.',
          searched: { hw, id },
        },
        { status: 404 }
      );
    }

    const accountStatus = computeAccountStatus(screen.user);
    const isOnline = screen.lastSeen
      ? Date.now() - new Date(screen.lastSeen).getTime() < 5 * 60 * 1000
      : false;

    return NextResponse.json({
      found: true,
      matchedBy,
      screen: {
        id: screen.id,
        name: screen.name,
        location: screen.location,
        consoleId: screen.consoleId,
        hardwareSerial: screen.hardwareSerial,
        hardwareType: screen.hardwareType || 'OWN',
        hardwareMonthlyPrice: screen.hardwareMonthlyPrice || 0,
        orientation: screen.orientation,
        displayState: screen.displayState,
        lastSeen: screen.lastSeen,
        isOnline,
        planBillingCycle: screen.planBillingCycle || 'MONTHLY',
        plan: screen.plan,
      },
      client: screen.user
        ? {
            id: screen.user.id,
            name: screen.user.name,
            username: screen.user.username,
            isActive: screen.user.isActive,
            planStartsAt: screen.user.planStartsAt,
            planEndsAt: screen.user.planEndsAt,
            accountStatus,
          }
        : null,
      accountStatus,
    });
  } catch (error) {
    console.error('Error en GET /api/serials/lookup:', error);
    return NextResponse.json({ error: 'Error interno consultando serial' }, { status: 500 });
  }
}
