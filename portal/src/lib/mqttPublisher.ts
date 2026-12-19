import mqtt from 'mqtt';

// Use a global variable to keep a single MQTT connection in development/production
let mqttClient: mqtt.MqttClient | null = null;

function getClient(): mqtt.MqttClient {
  if (!mqttClient) {
    const mqttUrl = process.env.MQTT_URL || 'wss://videos.myplayad.com/mqtt';
    const mqttOpts: mqtt.IClientOptions = {
      reconnectPeriod: 5000,
    };
    if (process.env.MQTT_USER) {
      mqttOpts.username = process.env.MQTT_USER;
      mqttOpts.password = process.env.MQTT_PASS || '';
    }
    mqttClient = mqtt.connect(mqttUrl, mqttOpts);

    mqttClient.on('error', (err) => {
      console.error('[MQTT Publisher] Error:', err);
    });
  }
  return mqttClient;
}

export async function publishSyncEvent(screenId: string) {
  try {
    const client = getClient();
    const payload = JSON.stringify({ timestamp: Date.now() });

    if (client.connected) {
      client.publish(`screens/${screenId}/sync`, payload);
      console.log(`[MQTT Publisher] Published sync event for screen ${screenId}`);
    } else {
      client.publish(`screens/${screenId}/sync`, payload);
    }
  } catch (err) {
    console.error('[MQTT Publisher] Failed to publish sync:', err);
  }
}

export async function publishIdentifyEvent(screenId: string) {
  try {
    const client = getClient();
    const payload = JSON.stringify({ timestamp: Date.now() });

    if (client.connected) {
      client.publish(`screens/${screenId}/identify`, payload);
      console.log(`[MQTT Publisher] Published identify event for screen ${screenId}`);
    } else {
      client.publish(`screens/${screenId}/identify`, payload);
    }
  } catch (err) {
    console.error('[MQTT Publisher] Failed to publish identify:', err);
  }
}

export async function publishUpdateCommand(params: {
  screenId?: string;
  broadcast?: boolean;
  clientId?: string;
  triggeredBy?: string;
}) {
  try {
    const client = getClient();
    const payload = JSON.stringify({
      action: 'UPDATE_SOFTWARE',
      targetBranch: 'main',
      screenId: params.screenId,
      clientId: params.clientId,
      triggeredBy: params.triggeredBy || 'portal',
      timestamp: Date.now(),
    });

    if (params.broadcast) {
      client.publish('screens/broadcast/commands', payload, { qos: 1 });
      client.publish('screens/broadcast/update', payload, { qos: 1 });
      console.log(`[MQTT Publisher] Published broadcast update command by ${params.triggeredBy}`);
    } else if (params.screenId) {
      client.publish(`screens/${params.screenId}/commands`, payload, { qos: 1 });
      client.publish(`screens/${params.screenId}/update`, payload, { qos: 1 });
      console.log(`[MQTT Publisher] Published update command for screen ${params.screenId} by ${params.triggeredBy}`);
    }
  } catch (err) {
    console.error('[MQTT Publisher] Failed to publish update command:', err);
  }
}

export async function publishPowerCommand(params: {
  action: 'POWER_ON' | 'POWER_OFF' | 'REBOOT';
  screenId?: string;
  broadcast?: boolean;
  triggeredBy?: string;
}) {
  try {
    const client = getClient();
    const payload = JSON.stringify({
      action: params.action,
      screenId: params.screenId,
      triggeredBy: params.triggeredBy || 'portal',
      timestamp: Date.now(),
    });

    if (params.broadcast) {
      client.publish('screens/broadcast/commands', payload, { qos: 1 });
      console.log(`[MQTT Publisher] Published broadcast power command: ${params.action} by ${params.triggeredBy}`);
    } else if (params.screenId) {
      client.publish(`screens/${params.screenId}/commands`, payload, { qos: 1 });
      console.log(`[MQTT Publisher] Published power command: ${params.action} for screen ${params.screenId} by ${params.triggeredBy}`);
    }
  } catch (err) {
    console.error('[MQTT Publisher] Failed to publish power command:', err);
  }
}

export type ScreenOrientation = 'PORTRAIT' | 'PORTRAIT_INVERTED' | 'LANDSCAPE' | 'LANDSCAPE_INVERTED';

export function normalizeOrientation(value?: string | null): {
  orientation: ScreenOrientation;
  rotation: 0 | 90 | 180 | 270;
} {
  const v = String(value || '').trim().toUpperCase();
  if (v === 'LANDSCAPE' || v === 'HORIZONTAL' || v === '0' || v === 'NORMAL') {
    return { orientation: 'LANDSCAPE', rotation: 0 };
  }
  if (v === 'LANDSCAPE_INVERTED' || v === 'HORIZONTAL_INVERTED' || v === '180') {
    return { orientation: 'LANDSCAPE_INVERTED', rotation: 180 };
  }
  if (v === 'PORTRAIT_INVERTED' || v === 'VERTICAL_INVERTED' || v === '270' || v === 'INVERTED') {
    return { orientation: 'PORTRAIT_INVERTED', rotation: 270 };
  }
  return { orientation: 'PORTRAIT', rotation: 90 };
}

export async function publishOrientationCommand(params: {
  screenId: string;
  orientation: ScreenOrientation | string;
  triggeredBy?: string;
}) {
  try {
    const client = getClient();
    const { orientation: normalizedOrientation, rotation } = normalizeOrientation(params.orientation);

    const payload = JSON.stringify({
      action: 'SET_ORIENTATION',
      orientation: normalizedOrientation,
      rotation: rotation,
      screenId: params.screenId,
      triggeredBy: params.triggeredBy || 'portal',
      timestamp: Date.now(),
    });

    client.publish(`screens/${params.screenId}/commands`, payload, { qos: 1 });
    console.log(
      `[MQTT Publisher] Published orientation command (${normalizedOrientation} / ${rotation}deg) for screen ${params.screenId} by ${params.triggeredBy || 'portal'}`
    );
  } catch (err) {
    console.error('[MQTT Publisher] Failed to publish orientation command:', err);
  }
}

export async function publishWifiScanCommand(params: {
  screenId: string;
  triggeredBy?: string;
}) {
  try {
    const client = getClient();
    const payload = JSON.stringify({
      action: 'WIFI_SCAN',
      screenId: params.screenId,
      triggeredBy: params.triggeredBy || 'portal',
      timestamp: Date.now(),
    });

    client.publish(`screens/${params.screenId}/commands`, payload, { qos: 1 });
    console.log(
      `[MQTT Publisher] Published WIFI_SCAN command for screen ${params.screenId} by ${params.triggeredBy || 'portal'}`
    );
  } catch (err) {
    console.error('[MQTT Publisher] Failed to publish WIFI_SCAN command:', err);
  }
}

export async function publishWifiKeyCommand(params: {
  screenId: string;
  keyPayload: string;
  triggeredBy?: string;
}) {
  try {
    const client = getClient();
    const payload = JSON.stringify({
      action: 'APPLY_WIFI_KEY',
      screenId: params.screenId,
      keyPayload: params.keyPayload,
      triggeredBy: params.triggeredBy || 'portal',
      timestamp: Date.now(),
    });

    client.publish(`screens/${params.screenId}/commands`, payload, { qos: 1 });
    console.log(
      `[MQTT Publisher] Published APPLY_WIFI_KEY command for screen ${params.screenId} by ${params.triggeredBy || 'portal'}`
    );
  } catch (err) {
    console.error('[MQTT Publisher] Failed to publish APPLY_WIFI_KEY command:', err);
  }
}

export async function publishVolumeCommand(params: {
  screenId: string;
  volume?: number;
  previousVolume?: number;
  cecAction?: 'up' | 'down' | 'mute';
  steps?: number;
  triggeredBy?: string;
}) {
  try {
    const client = getClient();
    if (params.cecAction) {
      const safeSteps = Math.max(1, Math.min(15, Math.round(params.steps ?? 1)));
      const payload = JSON.stringify({
        action: 'CEC_VOLUME',
        screenId: params.screenId,
        cecAction: params.cecAction,
        steps: params.cecAction === 'mute' ? 1 : safeSteps,
        triggeredBy: params.triggeredBy || 'portal',
        timestamp: Date.now(),
      });
      client.publish(`screens/${params.screenId}/commands`, payload, { qos: 1 });
      console.log(
        `[MQTT Publisher] Published CEC_VOLUME (${params.cecAction} x${safeSteps}) for screen ${params.screenId} by ${params.triggeredBy || 'portal'}`
      );
      return;
    }

    const clampedVol = Math.max(0, Math.min(100, Math.round(params.volume ?? 50)));
    const prevVol =
      typeof params.previousVolume === 'number'
        ? Math.max(0, Math.min(100, Math.round(params.previousVolume)))
        : clampedVol;
    const payload = JSON.stringify({
      action: 'SET_VOLUME',
      screenId: params.screenId,
      volume: clampedVol,
      previousVolume: prevVol,
      triggeredBy: params.triggeredBy || 'portal',
      timestamp: Date.now(),
    });

    client.publish(`screens/${params.screenId}/commands`, payload, { qos: 1 });
    console.log(
      `[MQTT Publisher] Published SET_VOLUME (${prevVol}% -> ${clampedVol}%) for screen ${params.screenId} by ${params.triggeredBy || 'portal'}`
    );
  } catch (err) {
    console.error('[MQTT Publisher] Failed to publish volume command:', err);
  }
}
