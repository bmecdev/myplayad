import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

// PATCH /api/rewards/leads/[id] -> Permite al cliente (o Super Admin) corregir nombre, email o WhatsApp de un lead
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { id } = await params;
    const existing = await prisma.rewardLead.findUnique({ where: { id } });

    if (!existing) {
      return NextResponse.json({ error: 'Jugador no encontrado' }, { status: 404 });
    }

    // Aislamiento Multi-tenant estricto
    if (currentUser.role === 'CLIENT' && existing.userId !== currentUser.id) {
      return NextResponse.json(
        { error: 'Acceso denegado. No tienes permisos para modificar este registro.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { name, email, whatsapp } = body as {
      name?: string;
      email?: string;
      whatsapp?: string;
    };

    const cleanName = String(name ?? '').trim();
    const cleanEmail = String(email ?? '').trim().toLowerCase();
    const cleanWhatsapp = String(whatsapp ?? '').trim();

    if (!cleanName || !cleanEmail || !cleanWhatsapp) {
      return NextResponse.json(
        { error: 'Nombre, correo electrónico y WhatsApp son obligatorios.' },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json(
        { error: 'El correo electrónico ingresado no tiene un formato válido.' },
        { status: 400 }
      );
    }

    const updated = await prisma.rewardLead.update({
      where: { id },
      data: {
        name: cleanName,
        email: cleanEmail,
        whatsapp: cleanWhatsapp,
      },
      include: {
        screen: {
          select: { id: true, name: true, location: true },
        },
        user: {
          select: { id: true, name: true, username: true },
        },
      },
    });

    return NextResponse.json({ success: true, lead: updated });
  } catch (error) {
    console.error('Error updating reward lead:', error);
    return NextResponse.json({ error: 'Error al actualizar los datos del jugador' }, { status: 500 });
  }
}
