const TOKEN_KEY = 'apex_hrms_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null, remember = true) {
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  if (token) {
    if (remember) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      sessionStorage.setItem(TOKEN_KEY, token);
    }
  }
}

export const IST_TIMEZONE = 'Asia/Kolkata';

let serverClockOffsetMs = 0;

export function syncServerClock(serverTimeIso?: string | null): void {
  if (!serverTimeIso) return;
  const parsed = Date.parse(serverTimeIso);
  if (!Number.isNaN(parsed)) {
    serverClockOffsetMs = parsed - Date.now();
  }
}

export function getAuthoritativeNow(): Date {
  return new Date(Date.now() + serverClockOffsetMs);
}

const istPartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: IST_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export function getIstParts(dateInput: Date | string = getAuthoritativeNow()) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const parts = istPartsFormatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  return {
    year: map.year || '2026',
    month: map.month || '01',
    day: map.day || '01',
    hour: map.hour === '24' ? '00' : map.hour || '00',
    minute: map.minute || '00',
    second: map.second || '00',
  };
}

export function getTodayLocalDate(): string {
  const { year, month, day } = getIstParts(getAuthoritativeNow());
  return `${year}-${month}-${day}`;
}

export function getCurrentMonth(): string {
  return getTodayLocalDate().slice(0, 7);
}

export function formatIstTime12(
  input?: string | Date | null,
  includeSeconds = true
): string {
  if (!input) return '';
  if (input instanceof Date || /T|\d{4}-\d{2}-\d{2}/.test(String(input))) {
    const parsed = input instanceof Date ? input : new Date(input);
    if (!Number.isNaN(parsed.getTime())) {
      const { hour, minute, second } = getIstParts(parsed);
      const h = Number(hour);
      const suffix = h >= 12 ? 'PM' : 'AM';
      const hour12 = h % 12 === 0 ? 12 : h % 12;
      const base = `${String(hour12).padStart(2, '0')}:${minute}`;
      return includeSeconds ? `${base}:${second} ${suffix}` : `${base} ${suffix}`;
    }
  }
  const parts = String(input).trim().split(':').map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return String(input);
  }
  const [h, m, s] = parts;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  const base = `${String(hour12).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  if (includeSeconds && parts.length >= 3 && !Number.isNaN(s)) {
    return `${base}:${String(s).padStart(2, '0')} ${suffix}`;
  }
  return `${base} ${suffix}`;
}

export function formatDurationSeconds(
  totalSeconds: number,
  includeSeconds = false
): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (includeSeconds) {
    return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  }
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatDurationMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`/api${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (data && typeof data.serverTime === 'string') {
    syncServerClock(data.serverTime);
  }
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data as T;
}

export async function apiDownloadExcel(path: string, fallbackFilename: string): Promise<void> {
  const token = getStoredToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`/api${path}`, { headers });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Export failed (${response.status})`);
  }

  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match ? match[1] : fallbackFilename;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function apiUploadAvatar(file: File): Promise<{ avatarUrl: string }> {
  const token = getStoredToken();
  const formData = new FormData();
  formData.append('avatar', file);

  const response = await fetch('/api/profile/avatar', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Upload failed (${response.status})`);
  }
  return data;
}

export async function apiUploadDocument(formData: FormData): Promise<{ document: unknown }> {
  const token = getStoredToken();
  const response = await fetch('/api/documents/upload', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Document upload failed (${response.status})`);
  }
  return data;
}
