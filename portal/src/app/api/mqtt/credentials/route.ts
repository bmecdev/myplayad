import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/**
 * Entrega credenciales MQTT de SOLO LECTURA (myplayad_viewer) a sesiones autenticadas
 * del portal para suscribirse a telemetria screens/+/status y screens/+/info.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  return NextResponse.json({
    url: process.env.NEXT_PUBLIC_MQTT_WS_URL || 'wss://videos.myplayad.com/mqtt',
    username: process.env.MQTT_VIEWER_USER || '',
    password: process.env.MQTT_VIEWER_PASS || '',
  });
}
