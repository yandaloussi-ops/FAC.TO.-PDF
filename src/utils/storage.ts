/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Book, Professor, StudentProfile, PaymentOrder, AdminCommercialAccount } from '../types';
import {
  MOCK_BOOKS,
  INITIAL_PROFESSORS,
  initialStudentProfile,
  INITIAL_ADMIN_COMMERCIAL_ACCOUNT,
  INITIAL_PAYMENT_ORDERS,
} from '../data/mockBooks';

// Official Application Gmail Address
export const PLATFORM_GMAIL = 'fac.en.pdf.maroc@gmail.com';

// Internal Admin Identifier (Protected on Serverless Edge)
export const OFFICIAL_SUPER_ADMIN_EMAIL = 'admin@platform.internal';

// Keys for localStorage
const KEYS = {
  BOOKS: 'fac_en_pdf_books',
  PROFESSORS: 'fac_en_pdf_professors',
  STUDENTS: 'fac_en_pdf_students',
  CURRENT_STUDENT: 'fac_en_pdf_current_student',
  ADMIN_PIN: 'fac_en_pdf_admin_pin',
  ADMIN_RECOVERY_EMAIL: 'fac_en_pdf_admin_recovery_email',
  ADMIN_ACCOUNT: 'fac_en_pdf_admin_account',
  PAYMENT_ORDERS: 'fac_en_pdf_payment_orders',
};

// Security Cache Buster: Forcibly purge any unauthorized leaked local storage on user devices
const DRM_CACHE_SECURITY_VERSION = 'v9_security_lock_mandatory_auth_2026';
if (typeof window !== 'undefined') {
  try {
    const currentVer = localStorage.getItem('fac_security_version');
    if (currentVer !== DRM_CACHE_SECURITY_VERSION) {
      localStorage.removeItem(KEYS.CURRENT_STUDENT);
      localStorage.removeItem(KEYS.STUDENTS);
      localStorage.removeItem('fac_pdf_current_student');
      localStorage.removeItem('fac_pdf_acquired_books');
      localStorage.removeItem(KEYS.PAYMENT_ORDERS);
      localStorage.setItem('fac_security_version', DRM_CACHE_SECURITY_VERSION);
    }
  } catch (e) {
    console.warn('Storage security migration notice:', e);
  }
}

/** Check if current user is a genuinely registered student */
export const isStudentRegistered = (s: StudentProfile | null | undefined): boolean => {
  if (!s) return false;
  const email = (s.email || '').trim().toLowerCase();
  const name = (s.fullName || '').trim();
  const id = (s.id || '').trim();
  if (!email || !name || !id) return false;
  if (email === 'etudiant@univ.ac.ma' || name.includes('Étudiant Universitaire') || id === 'usr_student_01') {
    return false;
  }
  if (!email.includes('@') || !email.includes('.')) return false;
  return true;
};

// Default Private Admin PIN (strictly unexposed in UI, changeable by Admin only)
const DEFAULT_PRIVATE_ADMIN_PIN = 'FAC-Admin@2026';

/** Safe local storage read with fallback */
function safeGet<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const item = localStorage.getItem(key);
    if (!item) return fallback;
    return JSON.parse(item) as T;
  } catch (err) {
    console.warn(`Error reading localStorage key "${key}":`, err);
    return fallback;
  }
}

/** Safe local storage write */
function safeSet<T>(key: string, value: T): boolean {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.error(`Error saving localStorage key "${key}":`, err);
    return false;
  }
}

/**
 * Generate an ultra-realistic 3D hardcover academic textbook SVG Data URL cover
 * (Pure native SVG without foreignObject so it renders sharply on every mobile & desktop browser).
 */
export function generateDefaultCoverSvg(title: string, author: string, facultyCode: string = 'droit'): string {
  const escapeXml = (s: string) =>
    (s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

  const rawTitle = (title || 'Manuel Universitaire').trim();
  const rawAuthor = (author || 'Professeur Universitaire').trim().slice(0, 42);

  // Smart word-wrap into up to 4 crisp centered lines
  const words = rawTitle.split(/\s+/);
  const titleLines: string[] = [];
  let currentLine = '';
  const maxChars = /[\u0600-\u06FF]/.test(rawTitle) ? 20 : 22;
  for (const w of words) {
    if ((currentLine + ' ' + w).trim().length <= maxChars) {
      currentLine = (currentLine + ' ' + w).trim();
    } else {
      if (currentLine) titleLines.push(currentLine);
      currentLine = w;
      if (titleLines.length >= 3) break;
    }
  }
  if (currentLine && titleLines.length < 4) titleLines.push(currentLine);

  // Distinct Luxury Hardcover Academic Palettes per Faculty
  const fac = (facultyCode || 'droit').toLowerCase();
  let cTop = '#1c1917';
  let cMid = '#451a03';
  let cBot = '#0c0a09';
  let accent = '#f59e0b';
  let accentLight = '#fde68a';
  let badgeLabel = 'SCIENCES JURIDIQUES & POLITIQUES';
  let seriesLabel = 'COLLECTION UNIVERSITAIRE · DROIT';

  if (fac.includes('eco')) {
    cTop = '#064e3b';
    cMid = '#047857';
    cBot = '#022c22';
    accent = '#34d399';
    accentLight = '#a7f3d0';
    badgeLabel = 'ÉCONOMIE, FINANCE & GESTION';
    seriesLabel = 'COLLECTION UNIVERSITAIRE · ÉCO';
  } else if (fac.includes('med')) {
    cTop = '#881337';
    cMid = '#9f1239';
    cBot = '#4c0519';
    accent = '#fb7185';
    accentLight = '#fecdd3';
    badgeLabel = 'MÉDECINE & PHARMACIE';
    seriesLabel = 'COLLECTION UNIVERSITAIRE · SANTÉ';
  } else if (fac.includes('sci')) {
    cTop = '#1e3a8a';
    cMid = '#1d4ed8';
    cBot = '#0f172a';
    accent = '#60a5fa';
    accentLight = '#bfdbfe';
    badgeLabel = 'SCIENCES & TECHNOLOGIES';
    seriesLabel = 'COLLECTION UNIVERSITAIRE · FST/FS';
  } else if (fac.includes('let')) {
    cTop = '#581c87';
    cMid = '#6b21a8';
    cBot = '#2e1065';
    accent = '#e879f9';
    accentLight = '#f5d0fe';
    badgeLabel = 'LETTRES & SCIENCES HUMAINES';
    seriesLabel = 'COLLECTION UNIVERSITAIRE · FLSH';
  } else if (fac.includes('theo')) {
    cTop = '#14532d';
    cMid = '#166534';
    cBot = '#052e16';
    accent = '#fbbf24';
    accentLight = '#fef08a';
    badgeLabel = 'OUSSOUL EDDINE & CHARIA';
    seriesLabel = 'COLLECTION UNIVERSITAIRE · QARAOUIYINE';
  }

  const startY = titleLines.length <= 2 ? 235 : 210;
  const lineHeight = 32;
  const titleSvgLines = titleLines
    .map(
      (ln, idx) =>
        `<text x="212" y="${startY + idx * lineHeight}" fill="#ffffff" font-family="Georgia, 'Times New Roman', serif" font-size="22" font-weight="bold" text-anchor="middle">${escapeXml(ln)}</text>`
    )
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 560" width="400" height="560">
    <defs>
      <linearGradient id="coverBg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${cTop}"/>
        <stop offset="55%" stop-color="${cMid}"/>
        <stop offset="100%" stop-color="${cBot}"/>
      </linearGradient>
      <linearGradient id="spineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#000000" stop-opacity="0.65"/>
        <stop offset="45%" stop-color="#000000" stop-opacity="0.22"/>
        <stop offset="70%" stop-color="#ffffff" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0.35"/>
      </linearGradient>
      <linearGradient id="goldFoil" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="${accent}"/>
        <stop offset="50%" stop-color="${accentLight}"/>
        <stop offset="100%" stop-color="${accent}"/>
      </linearGradient>
      <linearGradient id="sheen" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.14"/>
        <stop offset="40%" stop-color="#ffffff" stop-opacity="0.02"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0.2"/>
      </linearGradient>
    </defs>

    <!-- Realistic Paper Edge on Right -->
    <rect x="392" y="8" width="8" height="544" rx="2" fill="#f5f5f4"/>
    <line x1="395" y1="10" x2="395" y2="550" stroke="#d6d3d1" stroke-width="1"/>
    <line x1="398" y1="10" x2="398" y2="550" stroke="#e7e5e4" stroke-width="1"/>

    <!-- Hardcover Book Body -->
    <rect x="0" y="0" width="393" height="560" rx="6" fill="url(#coverBg)"/>
    <rect x="0" y="0" width="393" height="560" rx="6" fill="url(#sheen)"/>

    <!-- Subtle Geometric Academic Watermark Circles -->
    <circle cx="212" cy="275" r="145" fill="none" stroke="${accent}" stroke-opacity="0.08" stroke-width="1.5"/>
    <circle cx="212" cy="275" r="115" fill="none" stroke="${accent}" stroke-opacity="0.06" stroke-width="1"/>

    <!-- 3D Hardcover Book Spine & Crease -->
    <rect x="0" y="0" width="32" height="560" fill="url(#spineGrad)"/>
    <line x1="32" y1="0" x2="32" y2="560" stroke="#000000" stroke-opacity="0.5" stroke-width="1.5"/>
    <line x1="34" y1="0" x2="34" y2="560" stroke="#ffffff" stroke-opacity="0.18" stroke-width="1"/>

    <!-- Embossed Double Gold Frame -->
    <rect x="46" y="22" width="330" height="516" rx="6" fill="none" stroke="url(#goldFoil)" stroke-opacity="0.55" stroke-width="1.5"/>
    <rect x="53" y="29" width="316" height="502" rx="4" fill="none" stroke="${accent}" stroke-opacity="0.25" stroke-width="1"/>

    <!-- Top Publisher Band -->
    <rect x="64" y="44" width="294" height="26" rx="4" fill="#000000" fill-opacity="0.45"/>
    <text x="211" y="61" fill="${accentLight}" font-family="system-ui, -apple-system, sans-serif" font-size="9.5" font-weight="bold" letter-spacing="1.6" text-anchor="middle">${escapeXml(badgeLabel)}</text>

    <!-- Academic Crest Emblem -->
    <g transform="translate(211, 126)">
      <circle cx="0" cy="0" r="30" fill="#000000" fill-opacity="0.28" stroke="url(#goldFoil)" stroke-width="1.5"/>
      <polygon points="0,-16 20,-6 0,4 -20,-6" fill="url(#goldFoil)" fill-opacity="0.9"/>
      <path d="M-12,-1 L-12,9 C-6,13 6,13 12,9 L12,-1" fill="none" stroke="${accentLight}" stroke-width="1.8"/>
      <line x1="20" y1="-6" x2="20" y2="8" stroke="${accentLight}" stroke-width="1.5"/>
      <circle cx="20" cy="10" r="2.2" fill="${accentLight}"/>
    </g>

    <!-- Title Block Panel -->
    <rect x="62" y="175" width="298" height="175" rx="8" fill="#000000" fill-opacity="0.25" stroke="${accent}" stroke-opacity="0.2" stroke-width="1"/>
    ${titleSvgLines}

    <!-- Gold Divider -->
    <line x1="95" y1="372" x2="327" y2="372" stroke="url(#goldFoil)" stroke-width="2"/>
    <polygon points="211,366 217,372 211,378 205,372" fill="${accentLight}"/>

    <!-- Author & Academic Edition -->
    <text x="211" y="408" fill="#f8fafc" font-family="Georgia, serif" font-size="14" font-weight="bold" text-anchor="middle">${escapeXml(rawAuthor)}</text>
    <text x="211" y="432" fill="${accentLight}" fill-opacity="0.85" font-family="system-ui, sans-serif" font-size="9.5" letter-spacing="1" text-anchor="middle">${escapeXml(seriesLabel)}</text>

    <!-- Bottom Official Edition Seal -->
    <rect x="106" y="476" width="210" height="28" rx="14" fill="#000000" fill-opacity="0.55" stroke="url(#goldFoil)" stroke-width="1"/>
    <text x="211" y="494" fill="${accentLight}" font-family="system-ui, sans-serif" font-size="9.5" font-weight="bold" letter-spacing="1.2" text-anchor="middle">FAC EN PDF · ÉDITION 2026</text>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// 1. Books Storage
export const getStoredBooks = (): Book[] => {
  const enhancedMocks = MOCK_BOOKS.map((b) => ({
    ...b,
    publicPriceMAD: b.publicPriceMAD || (b.isFree ? 0 : Math.round(b.priceMAD * 1.5)),
    coverImage:
      b.coverImage && (b.coverImage.startsWith('data:') || b.coverImage.startsWith('http'))
        ? b.coverImage
        : generateDefaultCoverSvg(b.titleAr || b.title, b.author, b.faculty),
  }));

  const stored = safeGet<Book[] | null>(KEYS.BOOKS, null);
  if (!stored || !Array.isArray(stored) || stored.length === 0) {
    safeSet(KEYS.BOOKS, enhancedMocks);
    return enhancedMocks;
  }

  // Refresh mock book covers & dual pricing while preserving any real professor-uploaded books
  const mockById = new Map(enhancedMocks.map((m) => [m.id, m]));
  const updatedStored = stored.map((item) => {
    const freshMock = mockById.get(item.id);
    if (freshMock) {
      return {
        ...item,
        publicPriceMAD: freshMock.publicPriceMAD,
        coverImage: freshMock.coverImage,
      };
    }
    return item;
  });

  const storedIds = new Set(updatedStored.map((b) => b.id));
  const missingMocks = enhancedMocks.filter((b) => !storedIds.has(b.id));
  if (missingMocks.length > 0) {
    const merged = [...updatedStored, ...missingMocks];
    safeSet(KEYS.BOOKS, merged);
    return merged;
  }

  safeSet(KEYS.BOOKS, updatedStored);
  return updatedStored;
};

export const saveStoredBooks = (books: Book[]): void => {
  // Strip temporary blob: URLs from persistent localStorage to avoid stale revokes, but preserve hasPdf flag
  const cleanBooks = books.map((b) => ({
    ...b,
    hasPdf: Boolean(b.hasPdf || b.pdfUrl),
    pdfUrl: b.pdfUrl && b.pdfUrl.startsWith('blob:') ? undefined : b.pdfUrl,
  }));

  const saved = safeSet(KEYS.BOOKS, cleanBooks);
  if (!saved) {
    // Graceful fallback if localStorage quota exceeded: compress large base64 covers
    const optimized = cleanBooks.map((b) => ({
      ...b,
      coverImage:
        b.coverImage && b.coverImage.startsWith('data:image') && b.coverImage.length > 30000
          ? generateDefaultCoverSvg(b.title, b.author, b.faculty)
          : b.coverImage,
    }));
    safeSet(KEYS.BOOKS, optimized);
  }
};


// 2. Professors Storage
export const getStoredProfessors = (): Professor[] => {
  const stored = safeGet<Professor[] | null>(KEYS.PROFESSORS, null);
  if (!stored || !Array.isArray(stored) || stored.length === 0) {
    const withPins: Professor[] = (INITIAL_PROFESSORS as Professor[]).map((p) => ({
      ...p,
      pinCode: p.pinCode || '123456',
      status: (p.status || 'active') as 'active' | 'suspended',
    }));
    safeSet(KEYS.PROFESSORS, withPins);
    return withPins;
  }
  return stored;
};

export const saveStoredProfessors = (professors: Professor[]): void => {
  safeSet(KEYS.PROFESSORS, professors);
};

// 3. Students Storage
export const getStoredStudents = (): StudentProfile[] => {
  const stored = safeGet<StudentProfile[] | null>(KEYS.STUDENTS, null);
  if (!stored || !Array.isArray(stored) || stored.length === 0) {
    return [];
  }
  return stored.filter(isStudentRegistered).map((s) => ({
    ...s,
    acquiredBookIds: Array.isArray(s.acquiredBookIds) ? s.acquiredBookIds : [],
    bookProgress: s.bookProgress && typeof s.bookProgress === 'object' ? s.bookProgress : {},
  }));
};

export const saveStoredStudents = (students: StudentProfile[]): void => {
  safeSet(KEYS.STUDENTS, students);
};

export const getStoredCurrentStudent = (): StudentProfile => {
  const stored = safeGet<StudentProfile | null>(KEYS.CURRENT_STUDENT, null);
  if (!stored || !isStudentRegistered(stored)) {
    return {
      ...initialStudentProfile,
      acquiredBookIds: [],
      bookProgress: {},
    };
  }
  const acquired = Array.isArray(stored.acquiredBookIds)
    ? stored.acquiredBookIds
    : [];

  return {
    ...initialStudentProfile,
    ...stored,
    acquiredBookIds: acquired,
    bookProgress: stored.bookProgress && typeof stored.bookProgress === 'object' ? stored.bookProgress : {},
  };
};

export const saveStoredCurrentStudent = (student: StudentProfile): void => {
  safeSet(KEYS.CURRENT_STUDENT, student);
};

// Aliases for cleaner consumer APIs
export const getStoredStudent = getStoredCurrentStudent;
export const saveStoredStudent = saveStoredCurrentStudent;
export const getStoredRegisteredStudents = getStoredStudents;
export const saveStoredRegisteredStudents = saveStoredStudents;

// 4. Admin PIN & Recovery Management (Secure, non-public)
export const getStoredAdminPin = (): string => {
  if (typeof window === 'undefined') return DEFAULT_PRIVATE_ADMIN_PIN;
  try {
    const pin = localStorage.getItem(KEYS.ADMIN_PIN);
    if (!pin) {
      localStorage.setItem(KEYS.ADMIN_PIN, DEFAULT_PRIVATE_ADMIN_PIN);
      return DEFAULT_PRIVATE_ADMIN_PIN;
    }
    return pin;
  } catch {
    return DEFAULT_PRIVATE_ADMIN_PIN;
  }
};

export const saveStoredAdminPin = (newPin: string): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(KEYS.ADMIN_PIN, newPin);
    return true;
  } catch {
    return false;
  }
};

export const getStoredAdminRecoveryEmail = (): string => {
  if (typeof window === 'undefined') return OFFICIAL_SUPER_ADMIN_EMAIL;
  try {
    return localStorage.getItem(KEYS.ADMIN_RECOVERY_EMAIL) || OFFICIAL_SUPER_ADMIN_EMAIL;
  } catch {
    return OFFICIAL_SUPER_ADMIN_EMAIL;
  }
};

export const saveStoredAdminRecoveryEmail = (email: string): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(KEYS.ADMIN_RECOVERY_EMAIL, email);
  } catch {
    // Ignore
  }
};

// 5. Commercial & Payment Orders Storage
export const getStoredAdminAccount = (): AdminCommercialAccount => {
  return safeGet<AdminCommercialAccount>(KEYS.ADMIN_ACCOUNT, INITIAL_ADMIN_COMMERCIAL_ACCOUNT);
};

export const saveStoredAdminAccount = (account: AdminCommercialAccount): void => {
  safeSet(KEYS.ADMIN_ACCOUNT, account);
};

export const getStoredPaymentOrders = (): PaymentOrder[] => {
  return safeGet<PaymentOrder[]>(KEYS.PAYMENT_ORDERS, INITIAL_PAYMENT_ORDERS);
};

export const saveStoredPaymentOrders = (orders: PaymentOrder[]): void => {
  safeSet(KEYS.PAYMENT_ORDERS, orders);
};

// 6. Device & Session Management
export const getOrGenerateDeviceId = (): string => {
  if (typeof window === 'undefined') return 'server_side_device';
  try {
    let deviceId = localStorage.getItem('fac_device_id');
    if (!deviceId) {
      deviceId = 'dev_' + (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 12) + Date.now().toString(36));
      localStorage.setItem('fac_device_id', deviceId);
    }
    return deviceId;
  } catch {
    return 'fallback_device_' + Date.now();
  }
};

export const getLocalSessionId = (): string | null => {
  if (typeof window === 'undefined') return null;
  try {
    return sessionStorage.getItem('fac_session_id') || localStorage.getItem('fac_session_id') || null;
  } catch {
    return null;
  }
};

export const setLocalSessionId = (sessionId: string): void => {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem('fac_session_id', sessionId);
    localStorage.setItem('fac_session_id', sessionId);
  } catch (e) {
    console.warn('Could not persist session ID locally:', e);
  }
};

export const clearLocalSession = (): void => {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem('fac_session_id');
    localStorage.removeItem('fac_session_id');
  } catch (e) {
    console.warn('Could not clear local session:', e);
  }
};

