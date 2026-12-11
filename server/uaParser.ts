import crypto from 'crypto';
import type { Request } from 'express';

export function extractClientIp(req: Request): string {
  const candidate =
    typeof req.ip === 'string' && req.ip.trim()
      ? req.ip.trim()
      : req.socket?.remoteAddress || '0.0.0.0';
  let ip = candidate.split(',')[0].trim();
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  return ip || '0.0.0.0';
}

export interface ParsedUserAgent {
  deviceType: 'Desktop' | 'Mobile' | 'Tablet' | 'Unknown';
  deviceName: string;
  osName: string;
  osVersion: string;
  browserName: string;
  browserVersion: string;
  browserMajor: string;
  userAgent: string;
}

export function parseUserAgentDetails(uaRaw: string | undefined): ParsedUserAgent {
  const ua = String(uaRaw || '').trim().slice(0, 512) || 'Unknown';

  let osName = 'Unknown OS';
  let osVersion = '';
  if (/Windows NT 10\.0/i.test(ua)) {
    osName = 'Windows';
    osVersion = '10/11';
  } else if (/Windows NT 6\.3/i.test(ua)) {
    osName = 'Windows';
    osVersion = '8.1';
  } else if (/Windows NT 6\.1/i.test(ua)) {
    osName = 'Windows';
    osVersion = '7';
  } else if (/Windows/i.test(ua)) {
    osName = 'Windows';
  } else if (/iPad/i.test(ua)) {
    osName = 'iPadOS';
    const m = ua.match(/OS (\d+[_\d]*)/i);
    if (m) osVersion = m[1].replace(/_/g, '.');
  } else if (/iPhone|iPod/i.test(ua)) {
    osName = 'iOS';
    const m = ua.match(/OS (\d+[_\d]*)/i);
    if (m) osVersion = m[1].replace(/_/g, '.');
  } else if (/Android/i.test(ua)) {
    osName = 'Android';
    const m = ua.match(/Android\s+([0-9.]+)/i);
    if (m) osVersion = m[1];
  } else if (/CrOS/i.test(ua)) {
    osName = 'ChromeOS';
  } else if (/Mac OS X/i.test(ua)) {
    osName = 'macOS';
    const m = ua.match(/Mac OS X (\d+[_\d]*)/i);
    if (m) osVersion = m[1].replace(/_/g, '.');
  } else if (/Ubuntu/i.test(ua)) {
    osName = 'Ubuntu Linux';
  } else if (/Linux/i.test(ua)) {
    osName = 'Linux';
  }

  let browserName = 'Unknown Browser';
  let browserVersion = '';
  const edgeMatch = ua.match(/Edg(?:A|iOS)?\/([0-9.]+)/);
  const operaMatch = ua.match(/(?:OPR|Opera)\/([0-9.]+)/);
  const firefoxMatch = ua.match(/(?:Firefox|FxiOS)\/([0-9.]+)/);
  const chromeMatch = ua.match(/(?:Chrome|CriOS)\/([0-9.]+)/);
  const safariMatch = ua.match(/Version\/([0-9.]+).*Safari/);
  const curlMatch = ua.match(/curl\/([0-9.]+)/i);

  if (edgeMatch) {
    browserName = 'Microsoft Edge';
    browserVersion = edgeMatch[1];
  } else if (operaMatch) {
    browserName = 'Opera';
    browserVersion = operaMatch[1];
  } else if (firefoxMatch) {
    browserName = 'Firefox';
    browserVersion = firefoxMatch[1];
  } else if (chromeMatch) {
    browserName = 'Google Chrome';
    browserVersion = chromeMatch[1];
  } else if (safariMatch) {
    browserName = 'Safari';
    browserVersion = safariMatch[1];
  } else if (curlMatch) {
    browserName = 'cURL';
    browserVersion = curlMatch[1];
  } else if (/Safari/i.test(ua)) {
    browserName = 'Safari';
  }

  let deviceType: ParsedUserAgent['deviceType'] = 'Unknown';
  let deviceName = 'Unknown Device';

  if (/iPad|Tablet|SM-T|Kindle|PlayBook/i.test(ua)) {
    deviceType = 'Tablet';
    deviceName = /iPad/i.test(ua) ? 'Apple iPad' : 'Android Tablet';
  } else if (/Mobile|iPhone|iPod|Android.*Mobile/i.test(ua)) {
    deviceType = 'Mobile';
    if (/iPhone/i.test(ua)) {
      deviceName = 'Apple iPhone';
    } else {
      const androidModel = ua.match(/Android[^;]*;\s*([^;)]+?)\s*(?:Build|\))/i);
      deviceName = androidModel ? androidModel[1].trim() : 'Mobile Phone';
    }
  } else if (osName !== 'Unknown OS' || browserName !== 'Unknown Browser') {
    deviceType = 'Desktop';
    if (osName === 'macOS') deviceName = 'Mac';
    else if (osName === 'Windows') deviceName = 'Windows PC';
    else if (osName.includes('Linux')) deviceName = 'Linux Workstation';
    else if (osName === 'ChromeOS') deviceName = 'Chromebook';
    else deviceName = 'Desktop Workstation';
  }

  const browserMajor = browserVersion ? browserVersion.split('.')[0] : '0';

  return {
    deviceType,
    deviceName,
    osName,
    osVersion,
    browserName,
    browserVersion,
    browserMajor,
    userAgent: ua,
  };
}

export interface ClientTelemetry {
  ipAddress: string;
  ua: ParsedUserAgent;
  deviceSignature: string;
  browserSignature: string;
}

export function extractClientTelemetry(req: Request): ClientTelemetry {
  const ua = parseUserAgentDetails(req.headers['user-agent']);
  const ipAddress = extractClientIp(req);

  const deviceSignature = crypto
    .createHash('sha256')
    .update(`devsig:${ua.deviceType}|${ua.osName}|${ua.deviceName || 'generic'}`)
    .digest('hex');

  const browserSignature = crypto
    .createHash('sha256')
    .update(`brwsig:${ua.browserName}|${ua.browserMajor}|${ua.osName}`)
    .digest('hex');

  return {
    ipAddress,
    ua,
    deviceSignature,
    browserSignature,
  };
}
