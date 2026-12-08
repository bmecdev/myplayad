import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import fs from 'fs';
import path from 'path';
import { getCurrentUser } from '@/lib/auth';

export async function GET(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const prodGamesDir = '/srv/games';
    const localGamesDir = path.join(process.cwd(), '../games');
    const gamesDir = fs.existsSync(prodGamesDir) ? prodGamesDir : localGamesDir;
    let availableSlugs: string[] = [];
    
    if (fs.existsSync(gamesDir)) {
      availableSlugs = fs.readdirSync(gamesDir, { withFileTypes: true })
        .filter(dirent => dirent.isDirectory() && !dirent.name.startsWith('.'))
        .map(dirent => dirent.name);
    } else {
      console.warn(`Games directory not found at ${prodGamesDir} or ${localGamesDir}`);
    }

    // Auto-sync: registrar cada carpeta de juego en la BD si no existe
    for (const slug of availableSlugs) {
      const name = slug.charAt(0).toUpperCase() + slug.slice(1);
      await prisma.game.upsert({
        where: { slug },
        update: {},
        create: { slug, name, description: `Juego arcade de ${name}` },
      });
    }

    const allGames = await prisma.game.findMany({
      orderBy: { name: 'asc' },
    });

    const isClient = currentUser.role === 'CLIENT';
    const url = new URL(request.url);
    const showAll = url.searchParams.get('all') === 'true';
    const screenIdParam = url.searchParams.get('screenId');

    // Resolver la pantalla objetivo (si se especifica screenId o la primera pantalla del cliente)
    const userScreens = currentUser.screens || [];
    const targetScreen = screenIdParam
      ? userScreens.find((s) => s.id === screenIdParam) || null
      : userScreens[0] || null;

    const screenPlan = targetScreen?.plan || null;
    const hasPlan = Boolean(screenPlan);
    const isUnlimitedPlan = hasPlan && screenPlan?.maxGames === null;
    const selectedGameIds = new Set((targetScreen?.selectedGames || []).map((g) => g.id));

    // Si es CLIENT y no solicita catálogo completo, devolver juegos activos de esa pantalla (o unión de sus pantallas si no pasó screenId)
    if (isClient && !showAll) {
      if (screenIdParam) {
        if (!hasPlan) return NextResponse.json([]);
        if (isUnlimitedPlan) return NextResponse.json(allGames);
        return NextResponse.json(allGames.filter((g) => selectedGameIds.has(g.id)));
      }
      // Sin screenId: si alguna pantalla tiene plan ilimitado, devolver todos; si no, unión de selectedGames de todas sus pantallas
      const anyUnlimited = userScreens.some((s) => s.plan && s.plan.maxGames === null);
      if (anyUnlimited) return NextResponse.json(allGames);
      const unionIds = new Set<string>();
      for (const s of userScreens) {
        if (s.plan) {
          for (const g of s.selectedGames || []) unionIds.add(g.id);
        }
      }
      return NextResponse.json(allGames.filter((g) => unionIds.has(g.id)));
    }

    // Si solicita catálogo completo o es SUPER_ADMIN
    const responseGames = allGames.map((g) => ({
      ...g,
      isIncluded: !isClient || (hasPlan && (isUnlimitedPlan || selectedGameIds.has(g.id))),
    }));

    return NextResponse.json(responseGames);
  } catch (error) {
    console.error('Error auto-syncing games:', error);
    return NextResponse.json({ error: 'Error fetching games' }, { status: 500 });
  }
}
