import type { AkunKredensial, LoginAccount, PejabatConfig, Personel } from '../types/index.ts';

export const DEFAULT_INITIAL_PASSWORD = 'wasdal';

export const PEJABAT_KEPALA_DINAS_ID = 'pejabat_kepala_dinas';
export const PEJABAT_KEPALA_BIDANG_ID = 'pejabat_kepala_bidang';
export const PEJABAT_KETUA_TIM_ID = 'pejabat_ketua_tim';

/**
 * Membangun daftar akun login dropdown berdasarkan daftar Ketua Tim, Administrator,
 * dan Staf Wasdal yang terdaftar pada aplikasi (Kepala Dinas dan Kepala Bidang tidak disertakan).
 */
export function buildLoginAccounts(
  pejabatConfig: PejabatConfig,
  personelList: Personel[]
): LoginAccount[] {
  const accounts: LoginAccount[] = [];
  const seenIds = new Set<string>();

  const pushUnique = (acc: LoginAccount) => {
    if (!acc.nama.trim() || seenIds.has(acc.id)) return;
    seenIds.add(acc.id);
    accounts.push(acc);
  };

  // Ketua Tim dari personelList diprioritaskan agar ID akun konsisten dengan ID personel
  const ketuaPersonel = personelList.filter(
    (p) => p.peran === 'ketua_tim' || Boolean(p.isKetuaTim)
  );
  if (ketuaPersonel.length > 0) {
    for (const kp of ketuaPersonel) {
      pushUnique({
        id: kp.id,
        nama: kp.nama.trim(),
        nip: kp.nip?.trim() || undefined,
        jabatan: kp.jabatan?.trim() || 'Ketua Tim Pengawasan dan Pengendalian Perumahan',
        kategori: 'ketua_tim',
        peran: 'ketua_tim',
        displayRole: 'Ketua Tim',
      });
    }
  } else if (pejabatConfig.ketuaTim?.nama?.trim()) {
    pushUnique({
      id: PEJABAT_KETUA_TIM_ID,
      nama: pejabatConfig.ketuaTim.nama.trim(),
      nip: pejabatConfig.ketuaTim.nip?.trim() || undefined,
      jabatan: pejabatConfig.ketuaTim.jabatan?.trim() || 'Ketua Tim Pengawasan dan Pengendalian Perumahan',
      kategori: 'ketua_tim',
      peran: 'ketua_tim',
      displayRole: 'Ketua Tim',
    });
  }

  // Administrator (akses penuh setara Ketua Tim)
  const adminPersonel = personelList.filter(
    (p) => p.peran === 'administrator' && !p.isKetuaTim
  );
  for (const admin of adminPersonel) {
    pushUnique({
      id: admin.id,
      nama: admin.nama.trim(),
      nip: admin.nip?.trim() || undefined,
      jabatan: admin.jabatan?.trim() || 'Administrator Sistem',
      kategori: 'administrator',
      peran: 'administrator',
      displayRole: 'Administrator',
    });
  }

  // Staf Wasdal
  const stafList = personelList.filter(
    (p) => p.peran !== 'ketua_tim' && p.peran !== 'administrator' && !p.isKetuaTim
  );
  for (const staf of stafList) {
    pushUnique({
      id: staf.id,
      nama: staf.nama.trim(),
      nip: staf.nip?.trim() || undefined,
      jabatan: staf.jabatan?.trim() || 'Staf Wasdal',
      kategori: 'staf',
      peran: 'staf',
      displayRole: 'Staf Wasdal',
    });
  }

  return accounts;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const codeA = i < a.length ? a.charCodeAt(i) : 0;
    const codeB = i < b.length ? b.charCodeAt(i) : 0;
    diff |= codeA ^ codeB;
  }
  return diff === 0;
}

function generateSaltHex(byteLength = 16): string {
  if (!globalThis.crypto || typeof globalThis.crypto.getRandomValues !== 'function') {
    throw new Error('CSPRNG Web Crypto tidak tersedia pada lingkungan ini.');
  }
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

const PBKDF2_ITERATIONS = 100_000;
const PBKDF2_PREFIX = 'pbkdf2_sha256';

async function derivePbkdf2Hex(
  password: string,
  saltBytes: Uint8Array,
  iterations: number
): Promise<string> {
  const encoder = new TextEncoder();
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: new Uint8Array(saltBytes),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

async function computeLegacySaltedSha256(password: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${salt}:${password}`);
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
  const digestHex = bytesToHex(new Uint8Array(hashBuffer));
  return `${salt}:${digestHex}`;
}

/**
 * Menghasilkan hash PBKDF2-HMAC-SHA256 (100.000 iterasi) tersalt:
 * "pbkdf2_sha256$100000$<saltHex32>$<digestHex64>"
 */
export async function hashPassword(password: string, existingSaltHex?: string): Promise<string> {
  const saltHex = existingSaltHex || generateSaltHex(16);
  const saltBytes = hexToBytes(saltHex);
  if (!saltBytes || saltBytes.length < 8) {
    throw new Error('Salt kriptografi tidak valid.');
  }
  const digestHex = await derivePbkdf2Hex(password, saltBytes, PBKDF2_ITERATIONS);
  return `${PBKDF2_PREFIX}$${PBKDF2_ITERATIONS}$${saltHex}$${digestHex}`;
}

export function isUsingDefaultPassword(storedCredential?: AkunKredensial | null): boolean {
  return !storedCredential || !storedCredential.passwordHash || Boolean(storedCredential.isDefaultReset);
}

/**
 * Memverifikasi password input terhadap kredensial tersimpan (PBKDF2-SHA256 atau SHA-256 legacy).
 * Bila akun belum pernah mengganti password (atau di-reset ke default), password awal adalah "wasdal".
 */
export async function verifyAccountPassword(
  passwordInput: string,
  storedCredential?: AkunKredensial | null
): Promise<boolean> {
  if (!passwordInput) return false;

  if (isUsingDefaultPassword(storedCredential)) {
    return constantTimeEqual(passwordInput, DEFAULT_INITIAL_PASSWORD);
  }

  const stored = storedCredential!.passwordHash;
  if (stored.startsWith(`${PBKDF2_PREFIX}$`)) {
    const parts = stored.split('$');
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]);
    const saltBytes = hexToBytes(parts[2]);
    const expectedHex = parts[3];
    if (
      !Number.isInteger(iterations) ||
      iterations < 10_000 ||
      iterations > 1_000_000 ||
      !saltBytes ||
      !/^[0-9a-fA-F]{64}$/.test(expectedHex)
    ) {
      return false;
    }
    const recomputedHex = await derivePbkdf2Hex(passwordInput, saltBytes, iterations);
    return constantTimeEqual(recomputedHex, expectedHex.toLowerCase());
  }

  // Backward compatibility for legacy "<saltHex>:<sha256Hex>" credentials
  const separatorIdx = stored.indexOf(':');
  if (separatorIdx <= 0) return false;

  const salt = stored.slice(0, separatorIdx);
  const recomputedLegacy = await computeLegacySaltedSha256(passwordInput, salt);
  return constantTimeEqual(recomputedLegacy, stored);
}

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_LOGIN_ATTEMPTS_BEFORE_LOCK = 5;

export function getLoginLockoutDurationMs(failedAttempts: number): number {
  if (!Number.isFinite(failedAttempts) || failedAttempts < MAX_LOGIN_ATTEMPTS_BEFORE_LOCK) {
    return 0;
  }
  const extraSteps = Math.min(2, failedAttempts - MAX_LOGIN_ATTEMPTS_BEFORE_LOCK);
  return 30_000 * Math.pow(2, extraSteps); // 30s -> 60s -> 120s
}

export async function validatePasswordChange(params: {
  currentPasswordInput: string;
  newPassword: string;
  confirmPassword: string;
  storedCredential?: AkunKredensial | null;
}): Promise<{ valid: boolean; error?: string }> {
  const { currentPasswordInput, newPassword, confirmPassword, storedCredential } = params;

  if (!currentPasswordInput) {
    return { valid: false, error: 'Masukkan password saat ini terlebih dahulu.' };
  }

  const matchesCurrent = await verifyAccountPassword(currentPasswordInput, storedCredential);
  if (!matchesCurrent) {
    return { valid: false, error: 'Password saat ini tidak sesuai.' };
  }

  if (newPassword.trim().length < MIN_PASSWORD_LENGTH) {
    return { valid: false, error: `Password baru minimal ${MIN_PASSWORD_LENGTH} karakter.` };
  }

  if (newPassword.trim().toLowerCase() === DEFAULT_INITIAL_PASSWORD) {
    return {
      valid: false,
      error: 'Password baru tidak boleh menggunakan password standar awal.',
    };
  }

  if (newPassword.length > 100) {
    return { valid: false, error: 'Password baru maksimal 100 karakter.' };
  }

  if (newPassword !== confirmPassword) {
    return { valid: false, error: 'Konfirmasi password baru tidak cocok.' };
  }

  if (newPassword === currentPasswordInput) {
    return { valid: false, error: 'Password baru harus berbeda dari password saat ini.' };
  }

  return { valid: true };
}

export const IDLE_TIMEOUT_MINUTES = 30;
export const IDLE_TIMEOUT_MS = IDLE_TIMEOUT_MINUTES * 60 * 1000;
export const IDLE_WARNING_THRESHOLD_MS = 60 * 1000;

export function parseStoredTimestamp(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

export function getIdleRemainingMs(
  lastActivityAt: number,
  nowMs: number,
  timeoutMs: number = IDLE_TIMEOUT_MS
): number {
  if (!Number.isFinite(lastActivityAt) || lastActivityAt <= 0) return timeoutMs;
  const elapsed = Math.max(0, nowMs - lastActivityAt);
  return Math.max(0, timeoutMs - elapsed);
}

export function isSessionIdleExpired(
  lastActivityAt: number | null | undefined,
  nowMs: number,
  timeoutMs: number = IDLE_TIMEOUT_MS
): boolean {
  if (typeof lastActivityAt !== 'number' || !Number.isFinite(lastActivityAt) || lastActivityAt <= 0) {
    return false;
  }
  return nowMs - lastActivityAt >= timeoutMs;
}

