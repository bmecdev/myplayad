import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

function setCorsHeaders(res: NextResponse) {
  res.headers.set('Access-Control-Allow-Origin', '*');
  res.headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.headers.set('Access-Control-Allow-Headers', 'Content-Type');
  return res;
}

export async function OPTIONS() {
  return setCorsHeaders(new NextResponse(null, { status: 200 }));
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: screenId } = await params;
    const body = await request.json().catch(() => ({}));
    const { consoleId, wifiCurrentSsid, wifiSignal, wifiNetworks } = body || {};

    const updateData: {
      lastSeen: Date;
      consoleId?: string;
      wifiCurrentSsid?: string | null;
      wifiSignal?: number | null;
      wifiNetworksJson?: string;
    } = {
      lastSeen: new Date(),
    };

    if (consoleId && typeof consoleId === 'string' && consoleId.trim()) {
      updateData.consoleId = consoleId.trim();
    }

    if (typeof wifiCurrentSsid === 'string') {
      updateData.wifiCurrentSsid = wifiCurrentSsid.trim() || null;
    }

    if (typeof wifiSignal === 'number' && !isNaN(wifiSignal)) {
      updateData.wifiSignal = Math.min(100, Math.max(0, Math.round(wifiSignal)));
    }

    if (Array.isArray(wifiNetworks)) {
      const sanitized = wifiNetworks
        .filter((n: any) => n && typeof n.ssid === 'string' && n.ssid.trim())
        .slice(0, 25)
        .map((n: any) => ({
          ssid: String(n.ssid).trim(),
          signal: typeof n.signal === 'number' ? Math.min(100, Math.max(0, Math.round(n.signal))) : 0,
          security: typeof n.security === 'string' ? n.security.trim() : '',
        }));
      updateData.wifiNetworksJson = JSON.stringify(sanitized);
    }

    await prisma.screen.update({
      where: { id: screenId },
      data: updateData,
    });

    return setCorsHeaders(NextResponse.json({ success: true }));
  } catch (error) {
    console.error('Error updating screen heartbeat:', error);
    return setCorsHeaders(NextResponse.json({ error: 'Internal Server Error' }, { status: 500 }));
  }
}
