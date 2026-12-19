import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { isScreenScheduledOn } from '@/lib/powerScheduler';

// Enable CORS for this public endpoint so screens can fetch it from other subdomains
function setCorsHeaders(res: NextResponse) {
  res.headers.set('Access-Control-Allow-Origin', '*');
  res.headers.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.headers.set('Access-Control-Allow-Headers', 'Content-Type');
  return res;
}

export async function OPTIONS() {
  return setCorsHeaders(new NextResponse(null, { status: 200 }));
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: screenId } = await params;
    const now = new Date();

    // Consultar estado del Hub y de su cliente propietario
    const screen = await prisma.screen.findUnique({
      where: { id: screenId },
      include: {
        plan: {
          select: {
            maxGames: true,
            allowRewards: true,
          },
        },
        selectedGames: {
          select: {
            id: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            role: true,
            isActive: true,
            planStartsAt: true,
            planEndsAt: true,
            selectedGames: {
              select: {
                id: true,
              },
            },
            plan: {
              select: {
                maxGames: true,
                allowRewards: true,
              },
            },
          },
        },
      },
    });

    // 1. Si el cliente propietario está inactivo o su plan no está vigente,
    // el Hub NO reproduce ni videos ni juegos (entra en standby suspendido)
    if (screen?.user) {
      const isClientInactive = screen.user.isActive === false;
      const isPlanExpired = screen.user.planEndsAt ? new Date(screen.user.planEndsAt) < now : false;
      const isPlanPending = screen.user.planStartsAt ? new Date(screen.user.planStartsAt) > now : false;

      if (isClientInactive || isPlanExpired || isPlanPending) {
        return setCorsHeaders(
          NextResponse.json({
            type: 'standby',
            url: null,
            clientActive: false,
            inactive: true,
            reason: isClientInactive
              ? 'CLIENT_INACTIVE'
              : isPlanExpired
              ? 'PLAN_EXPIRED'
              : 'PLAN_PENDING',
            message: isClientInactive
              ? 'Pantalla suspendida: Cliente inactivo'
              : isPlanExpired
              ? 'Pantalla suspendida: Plan expirado'
              : 'Pantalla en espera: Plan no iniciado',
            upcoming: [],
            orientation: screen?.orientation || 'PORTRAIT',
            audioEnabled: Boolean(screen?.audioEnabled),
            audioVolume: typeof screen?.audioVolume === 'number' ? screen.audioVolume : 50,
            power: {
              autoPowerEnabled: screen.autoPowerEnabled,
              powerOnTime: screen.powerOnTime,
              powerOffTime: screen.powerOffTime,
              displayState: screen.displayState,
              shouldBeOn: false,
            },
          })
        );
      }
    }

    // 2. Comprobar horario programado de encendido y apagado
    const isPowerOn = screen ? isScreenScheduledOn(screen, now) : true;
    if (screen && screen.autoPowerEnabled && !isPowerOn) {
      return setCorsHeaders(
        NextResponse.json({
          type: 'standby',
          url: null,
          clientActive: true,
          inactive: false,
          scheduledPowerOff: true,
          message: `Pantalla en horario de reposo nocturno (${screen.powerOffTime} - ${screen.powerOnTime})`,
          upcoming: [],
          orientation: screen?.orientation || 'PORTRAIT',
          audioEnabled: Boolean(screen?.audioEnabled),
          audioVolume: typeof screen?.audioVolume === 'number' ? screen.audioVolume : 50,
          power: {
            autoPowerEnabled: screen.autoPowerEnabled,
            powerOnTime: screen.powerOnTime,
            powerOffTime: screen.powerOffTime,
            displayState: screen.displayState,
            shouldBeOn: false,
          },
        })
      );
    }

    // Resolver el plan efectivo del Hub (Plan por Hub con fallback al plan legacy del cliente)
    const effectivePlan = screen?.plan || screen?.user?.plan || null;

    // First try to find an active GAME schedule (validando que el Hub tenga ese juego habilitado por su plan)
    let allowedGameIdsForScreen: string[] | null = null; // null = todos permitidos
    if (screen?.user && screen.user.role === 'CLIENT') {
      if (!effectivePlan) {
        allowedGameIdsForScreen = [];
      } else if (effectivePlan.maxGames !== null) {
        const hubGames = screen.selectedGames || [];
        const userGames = screen.user.selectedGames || [];
        const effectiveGames = hubGames.length > 0 ? hubGames : userGames;
        allowedGameIdsForScreen = effectiveGames.map((g) => g.id);
      }
    }

    let currentSchedule =
      allowedGameIdsForScreen !== null && allowedGameIdsForScreen.length === 0
        ? null
        : await prisma.schedule.findFirst({
            where: {
              screenId,
              gameId:
                allowedGameIdsForScreen !== null
                  ? { in: allowedGameIdsForScreen }
                  : { not: null },
              isActive: true,
              startDate: { lte: now },
              OR: [{ endDate: null }, { endDate: { gt: now } }],
            },
            orderBy: {
              startDate: 'desc',
            },
            include: {
              game: true,
              video: true,
            },
          });

    // If no active game, fall back to an active VIDEO schedule (con estricta segmentación por cliente)
    if (!currentSchedule) {
      currentSchedule = await prisma.schedule.findFirst({
        where: {
          screenId,
          videoId: { not: null },
          isActive: true,
          startDate: { lte: now },
          OR: [
            { endDate: null },
            { endDate: { gt: now } }
          ],
          ...(screen?.userId ? { video: { userId: screen.userId } } : {}),
        },
        orderBy: {
          startDate: 'desc'
        },
        include: {
          game: true,
          video: true,
        }
      });
    }

    const futureSchedules = await prisma.schedule.findMany({
      where: {
        screenId,
        isActive: true,
        startDate: { gt: now },
        ...(screen?.userId ? {
          OR: [
            { gameId: { not: null } },
            { video: { userId: screen.userId } }
          ]
        } : {}),
      },
      orderBy: {
        startDate: 'asc'
      },
      take: 5,
      include: {
        game: true,
        video: true,
      }
    });

    const upcoming = futureSchedules.map(schedule => {
      let type = 'standby';
      let name = '';
      if (schedule.game) {
        type = 'game';
        name = schedule.game.name;
      } else if (schedule.video) {
        type = 'video';
        name = schedule.video.title;
      }
      return {
        type,
        name,
        startDate: schedule.startDate,
      };
    }).filter(s => s.type !== 'standby');

    let responseData: { 
      type: string; 
      url: string | null; 
      upcoming: any[]; 
      orientation?: string; 
      audioEnabled?: boolean;
      audioVolume?: number;
      power?: any;
      reward?: {
        enabled: boolean;
        minScore: number;
        title: string | null;
        expireMinutes: number;
      } | null;
    } = { 
      type: 'standby', 
      url: null,
      upcoming,
      orientation: screen?.orientation || 'PORTRAIT',
      audioEnabled: Boolean(screen?.audioEnabled),
      audioVolume: typeof screen?.audioVolume === 'number' ? screen.audioVolume : 50,
      power: screen ? {
        autoPowerEnabled: screen.autoPowerEnabled,
        powerOnTime: screen.powerOnTime,
        powerOffTime: screen.powerOffTime,
        displayState: screen.displayState,
        shouldBeOn: isPowerOn,
      } : undefined,
      reward: null,
    };

    if (currentSchedule) {
      if (currentSchedule.game) {
        const reqHost = request.headers.get('host') || '';
        const isDevEnv = reqHost.includes('dev') || reqHost.includes('staging') || reqHost.includes('localhost');
        const gamesBase = isDevEnv ? 'https://dev.myplayad.com' : 'https://games.myplayad.com';
        responseData.type = 'game';
        responseData.url = `${gamesBase}/${currentSchedule.game.slug}/?screenId=${screenId}&v=44`;
        const planAllowsRewards = effectivePlan ? effectivePlan.allowRewards : true;
        if (planAllowsRewards && currentSchedule.rewardEnabled && currentSchedule.rewardTitle) {
          responseData.reward = {
            enabled: true,
            minScore: currentSchedule.rewardMinScore,
            title: currentSchedule.rewardTitle,
            expireMinutes: currentSchedule.rewardExpireMinutes,
          };
        }
      } else if (currentSchedule.video) {
        responseData.type = 'video';
        responseData.url = `https://videos.myplayad.com/${currentSchedule.video.filename}`;
      }
    }

    return setCorsHeaders(NextResponse.json(responseData));
  } catch (error) {
    console.error('Error fetching current screen schedule:', error);
    return setCorsHeaders(NextResponse.json({ error: 'Internal Server Error' }, { status: 500 }));
  }
}
