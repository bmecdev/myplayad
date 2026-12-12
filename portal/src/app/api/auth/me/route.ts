import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ user: null }, { status: 401 });
    }

    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        name: user.name,
        role: user.role,
        billingCycle: user.billingCycle || 'MONTHLY',
        planStartsAt: user.planStartsAt,
        planEndsAt: user.planEndsAt,
        plan: user.plan
          ? {
              id: user.plan.id,
              name: user.plan.name,
              slug: user.plan.slug,
              description: user.plan.description,
              monthlyPrice: user.plan.monthlyPrice,
              maxVideosPerScreen: user.plan.maxVideosPerScreen,
              maxGames: user.plan.maxGames,
              allowRewards: user.plan.allowRewards,
              games: user.plan.games.map(g => ({
                id: g.id,
                name: g.name,
                slug: g.slug,
              })),
            }
          : null,
        selectedGames: (user.selectedGames || []).map(g => ({
          id: g.id,
          name: g.name,
          slug: g.slug,
        })),
        screens: (user.screens || []).map(s => ({
          id: s.id,
          name: s.name,
          location: s.location,
          createdAt: s.createdAt,
          planId: s.planId,
          planBillingCycle: s.planBillingCycle || 'MONTHLY',
          pendingPlanId: s.pendingPlanId,
          pendingPlanBillingCycle: s.pendingPlanBillingCycle || null,
          hardwareType: s.hardwareType,
          hardwareMonthlyPrice: s.hardwareMonthlyPrice,
          plan: s.plan
            ? {
                id: s.plan.id,
                name: s.plan.name,
                slug: s.plan.slug,
                monthlyPrice: s.plan.monthlyPrice,
                annualPrice: s.plan.annualPrice,
                annualDiscountPercent: s.plan.annualDiscountPercent,
                maxVideosPerScreen: s.plan.maxVideosPerScreen,
                maxGames: s.plan.maxGames,
                allowRewards: s.plan.allowRewards,
              }
            : null,
          pendingPlan: s.pendingPlan
            ? {
                id: s.pendingPlan.id,
                name: s.pendingPlan.name,
                slug: s.pendingPlan.slug,
                monthlyPrice: s.pendingPlan.monthlyPrice,
                annualPrice: s.pendingPlan.annualPrice,
                annualDiscountPercent: s.pendingPlan.annualDiscountPercent,
                maxVideosPerScreen: s.pendingPlan.maxVideosPerScreen,
                maxGames: s.pendingPlan.maxGames,
                allowRewards: s.pendingPlan.allowRewards,
              }
            : null,
          selectedGames: (s.selectedGames || []).map(g => ({
            id: g.id,
            name: g.name,
            slug: g.slug,
          })),
        })),
      },
    });
  } catch (error) {
    return NextResponse.json({ error: 'Error fetching session user' }, { status: 500 });
  }
}
