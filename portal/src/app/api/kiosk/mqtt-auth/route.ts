import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

const SERIAL_REGEX = /^[a-zA-Z0-9._-]{6,64}$/;

/**
 * Endpoint Zero-Trust para Hubs físicos (sin guardar MQTT_PASS en la MicroSD).
 * - Recibe { screenId, hardwareSerial } (serial único de CPU de la Raspberry Pi).
 * - TOFU (Trust On First Use): en el primer arranque vincula hardwareSerial en DB.
 * - Si la SD se clona en otra RPi o se consulta desde un PC con otro serial -> 403.
 * - Si el cliente dueño está deshabilitado -> 403.
 * - Entrega credenciales MQTT únicamente en RAM con Cache-Control: no-store.
 */
export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`kiosk-mqtt-auth:${ip}`, 20, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Demasiadas solicitudes de autenticación. Intenta en un minuto.' },
        { status: 429, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    let body: { screenId?: unknown; hardwareSerial?: unknown; hubVersion?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'JSON inválido' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const screenId = typeof body.screenId === 'string' ? body.screenId.trim() : '';
    const hardwareSerial = typeof body.hardwareSerial === 'string' ? body.hardwareSerial.trim() : '';
    const hubVersion =
      typeof body.hubVersion === 'string' && body.hubVersion.trim().length > 0
        ? body.hubVersion.trim().slice(0, 32)
        : undefined;

    if (!screenId || !hardwareSerial || !SERIAL_REGEX.test(hardwareSerial)) {
      return NextResponse.json(
        { error: 'screenId y hardwareSerial válidos son obligatorios' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const screen = await prisma.screen.findUnique({
      where: { id: screenId },
      include: {
        user: {
          select: { id: true, isActive: true },
        },
      },
    });

    if (!screen) {
      return NextResponse.json(
        { error: 'Hub no encontrado' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (screen.user && screen.user.isActive === false) {
      return NextResponse.json(
        { error: 'Cuenta deshabilitada. Acceso MQTT revocado.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (!screen.hardwareSerial) {
      // Primer arranque (TOFU): vincular este Hub al serial físico de la Raspberry Pi
      await prisma.screen.update({
        where: { id: screen.id },
        data: { hardwareSerial, lastSeen: new Date(), ...(hubVersion ? { hubVersion } : {}) },
      });
    } else if (screen.hardwareSerial !== hardwareSerial) {
      // Hardware distinto (SD clonada o leída en otro equipo) -> bloquear
      return NextResponse.json(
        {
          error:
            'Hardware no autorizado para este Hub. Si reemplazaste la Raspberry Pi, desvincula el hardware desde el Portal.',
        },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      );
    } else {
      await prisma.screen.update({
        where: { id: screen.id },
        data: { lastSeen: new Date(), ...(hubVersion ? { hubVersion } : {}) },
      });
    }

    const mqttUrl = process.env.NEXT_PUBLIC_MQTT_WS_URL || 'wss://videos.myplayad.com/mqtt';
    const username = process.env.MQTT_HUB_USER || 'myplayad_hub';
    const password = process.env.MQTT_HUB_PASS || '';

    return NextResponse.json(
      {
        url: mqttUrl,
        username,
        password,
        bound: true,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, private',
          Pragma: 'no-cache',
        },
      }
    );
  } catch (error) {
    console.error('Error en POST /api/kiosk/mqtt-auth:', error);
    return NextResponse.json(
      { error: 'Error interno al autenticar Hub' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
