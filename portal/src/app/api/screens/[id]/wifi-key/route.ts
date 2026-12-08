import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { createWifiKeyPayload, WIFI_KEY_FILENAME } from '@/lib/wifiKey';
import { publishWifiKeyCommand } from '@/lib/mqttPublisher';

// GET /api/screens/[id]/wifi-key -> Descarga el archivo myplayad-wifi.key ya generado
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { id: screenId } = await params;
    const screen = await prisma.screen.findUnique({
      where: { id: screenId },
      select: {
        id: true,
        userId: true,
        wifiKeyPayload: true,
      },
    });

    if (!screen) {
      return NextResponse.json({ error: 'Pantalla no encontrada' }, { status: 404 });
    }

    if (currentUser.role === 'CLIENT' && screen.userId !== currentUser.id) {
      return NextResponse.json(
        { error: 'Acceso denegado. No tienes permisos sobre esta pantalla.' },
        { status: 403 }
      );
    }

    if (!screen.wifiKeyPayload) {
      return NextResponse.json(
        { error: 'Esta pantalla aún no tiene una llave de conexión Wi-Fi creada.' },
        { status: 404 }
      );
    }

    return new NextResponse(screen.wifiKeyPayload, {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${WIFI_KEY_FILENAME}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('Error downloading Wi-Fi key:', error);
    return NextResponse.json({ error: 'Error descargando la llave Wi-Fi' }, { status: 500 });
  }
}

// POST /api/screens/[id]/wifi-key -> Genera y guarda una nueva llave cifrada AES-256-GCM
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { id: screenId } = await params;
    const screen = await prisma.screen.findUnique({
      where: { id: screenId },
      select: { id: true, userId: true, name: true },
    });

    if (!screen) {
      return NextResponse.json({ error: 'Pantalla no encontrada' }, { status: 404 });
    }

    if (currentUser.role === 'CLIENT' && screen.userId !== currentUser.id) {
      return NextResponse.json(
        { error: 'Acceso denegado. No tienes permisos sobre esta pantalla.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { ssid, password } = body as { ssid?: string; password?: string };

    const cleanSsid = String(ssid ?? '').trim();
    const cleanPassword = String(password ?? '');

    if (!cleanSsid) {
      return NextResponse.json(
        { error: 'Debes indicar el nombre de la red Wi-Fi (SSID).' },
        { status: 400 }
      );
    }

    if (cleanSsid.length > 64) {
      return NextResponse.json(
        { error: 'El nombre de la red Wi-Fi es demasiado largo.' },
        { status: 400 }
      );
    }

    if (cleanPassword.length > 0 && cleanPassword.length < 8) {
      return NextResponse.json(
        { error: 'La clave Wi-Fi WPA/WPA2 debe tener al menos 8 caracteres (o dejarse vacía para red abierta).' },
        { status: 400 }
      );
    }

    const { content, keyId, createdAt } = createWifiKeyPayload(screenId, cleanSsid, cleanPassword);

    await prisma.screen.update({
      where: { id: screenId },
      data: {
        wifiSsid: cleanSsid,
        wifiKeyPayload: content,
        wifiKeyUpdatedAt: new Date(createdAt),
      },
    });

    // Enviar la llave cifrada inmediatamente por MQTT por si el Hub ya está en línea (Ethernet o Wi-Fi actual)
    await publishWifiKeyCommand({
      screenId,
      keyPayload: content,
      triggeredBy: currentUser.email || currentUser.username || 'portal',
    });

    return NextResponse.json({
      success: true,
      sentViaMqtt: true,
      filename: WIFI_KEY_FILENAME,
      ssid: cleanSsid,
      keyId,
      updatedAt: createdAt,
      content,
    });
  } catch (error) {
    console.error('Error generating Wi-Fi key:', error);
    return NextResponse.json({ error: 'Error generando la llave de conexión Wi-Fi' }, { status: 500 });
  }
}
