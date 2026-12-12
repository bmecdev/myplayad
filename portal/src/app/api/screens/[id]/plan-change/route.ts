import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

// POST /api/screens/[id]/plan-change -> El cliente programa un cambio de plan para la próxima fecha de corte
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
        user: { select: { id: true, planEndsAt: true } },
      },
    });

    if (!screen) {
      return NextResponse.json({ error: 'Hub no encontrado' }, { status: 404 });
    }

    if (currentUser.role === 'CLIENT' && screen.userId !== currentUser.id) {
      return NextResponse.json(
        { error: 'Acceso denegado. No tienes permisos sobre este Hub.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { pendingPlanId, pendingPlanBillingCycle } = body as {
      pendingPlanId?: string | null;
      pendingPlanBillingCycle?: 'MONTHLY' | 'ANNUAL' | string | null;
    };

    const normalizedCycle =
      pendingPlanBillingCycle === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';
    const currentCycle = screen.planBillingCycle === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';

    // Cancelar cambio programado si viene vacío o coincide exactamente con el plan + modalidad actual
    if (
      !pendingPlanId ||
      pendingPlanId === 'none' ||
      (pendingPlanId === screen.planId && normalizedCycle === currentCycle)
    ) {
      const updated = await prisma.screen.update({
        where: { id: screenId },
        data: { pendingPlanId: null, pendingPlanBillingCycle: null },
        include: { pendingPlan: true },
      });
      return NextResponse.json({
        success: true,
        pendingPlanId: null,
        pendingPlan: null,
        pendingPlanBillingCycle: null,
        effectiveDate: screen.user?.planEndsAt || null,
        screen: updated,
      });
    }

    const targetPlan = await prisma.plan.findUnique({
      where: { id: pendingPlanId },
    });

    if (!targetPlan) {
      return NextResponse.json({ error: 'El plan seleccionado no existe.' }, { status: 404 });
    }

    const updated = await prisma.screen.update({
      where: { id: screenId },
      data: {
        pendingPlanId: targetPlan.id,
        pendingPlanBillingCycle: normalizedCycle,
      },
      include: {
        plan: true,
        pendingPlan: true,
      },
    });

    return NextResponse.json({
      success: true,
      pendingPlanId: updated.pendingPlanId,
      pendingPlan: updated.pendingPlan,
      pendingPlanBillingCycle: updated.pendingPlanBillingCycle,
      effectiveDate: screen.user?.planEndsAt || null,
      message: `Cambio a "${targetPlan.name}" (${normalizedCycle === 'ANNUAL' ? 'Anual' : 'Mensual'}) programado para la próxima fecha de corte.`,
    });
  } catch (error) {
    console.error('Error scheduling plan change:', error);
    return NextResponse.json(
      { error: 'Error al programar el cambio de plan' },
      { status: 500 }
    );
  }
}
