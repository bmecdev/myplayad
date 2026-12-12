import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import prisma from '@/lib/prisma';
import {
  verifyPassword,
  createSessionToken,
  ensureSuperAdminAndDefaultPlans,
  hashPassword,
} from '@/lib/auth';

export async function POST(req: Request) {
  try {
    let body: { username?: string; password?: string };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: 'Solicitud inválida. Verifica el formato JSON.' },
        { status: 400 }
      );
    }
    const { username, password } = body || {};

    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      return NextResponse.json(
        { error: 'Usuario y contraseña son requeridos' },
        { status: 400 }
      );
    }

    // Asegurar que exista el Super Admin y planes por defecto
    await ensureSuperAdminAndDefaultPlans();

    const cleanUsername = String(username).trim();

    // 1. Buscar usuario en base de datos
    let user = await prisma.user.findFirst({
      where: {
        OR: [
          { username: { equals: cleanUsername, mode: 'insensitive' } },
          { email: { equals: cleanUsername, mode: 'insensitive' } },
        ],
      },
      include: {
        plan: true,
      },
    });

    const expectedAdminUser = process.env.ADMIN_USER || 'admin';
    const expectedAdminPass = process.env.ADMIN_PASSWORD || 'myplayad123';

    // Si coincide con las credenciales de entorno del Super Admin y aún no está en la BD
    if (!user && cleanUsername.toLowerCase() === expectedAdminUser.toLowerCase()) {
      if (password === expectedAdminPass) {
        user = await prisma.user.upsert({
          where: { username: expectedAdminUser },
          update: {
            password: hashPassword(expectedAdminPass),
            role: 'SUPER_ADMIN',
          },
          create: {
            username: expectedAdminUser,
            password: hashPassword(expectedAdminPass),
            name: 'Super Administrador',
            role: 'SUPER_ADMIN',
          },
          include: { plan: true },
        });
      }
    }

    if (!user) {
      return NextResponse.json(
        { error: 'Credenciales inválidas. Verifica tu usuario y contraseña.' },
        { status: 401 }
      );
    }

    // 2. Verificar contraseña
    const isValid = verifyPassword(password, user.password);
    if (!isValid) {
      // Reintento de sincronización si es el admin de entorno
      if (user.role === 'SUPER_ADMIN' && password === expectedAdminPass) {
        await prisma.user.update({
          where: { id: user.id },
          data: { password: hashPassword(expectedAdminPass) },
        });
      } else {
        return NextResponse.json(
          { error: 'Credenciales inválidas. Verifica tu usuario y contraseña.' },
          { status: 401 }
        );
      }
    }

    // 2.5. Bloquear acceso a clientes deshabilitados o con suscripción vencida
    if (user.role === 'CLIENT') {
      const now = new Date();
      if (user.planEndsAt && user.planEndsAt < now) {
        if (user.isActive) {
          await prisma.user.update({
            where: { id: user.id },
            data: { isActive: false },
          });
        }
        return NextResponse.json(
          { error: 'Tu suscripción ha vencido y tu cuenta fue suspendida. Contacta al administrador.' },
          { status: 403 }
        );
      }
      if (!user.isActive) {
        return NextResponse.json(
          { error: 'Tu cuenta se encuentra deshabilitada. Contacta al administrador.' },
          { status: 403 }
        );
      }
    }

    // 3. Crear token de sesión
    const token = createSessionToken({
      userId: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      planId: user.planId,
      planName: user.plan?.name || null,
    });

    const isHttps = req.headers.get('x-forwarded-proto') === 'https' || req.url.startsWith('https://');
    const cookieStore = await cookies();
    cookieStore.set('myplayad_session', token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7, // 7 días
    });

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        plan: user.plan ? { id: user.plan.id, name: user.plan.name } : null,
      },
    });
  } catch (error: any) {
    console.error('Error en /api/auth/login:', error);
    return NextResponse.json(
      {
        error: 'Error procesando la solicitud de inicio de sesión',
      },
      { status: 500 }
    );
  }
}
