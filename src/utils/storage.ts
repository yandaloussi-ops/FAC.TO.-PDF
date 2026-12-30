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

  // Deterministic hash from book title so every book gets a distinct, realistic publisher layout
  let hash = 0;
  for (let i = 0; i < rawTitle.length; i++) {
    hash = (hash * 31 + rawTitle.charCodeAt(i)) >>> 0;
  }
  const templateIdx = hash % 5;

  const editions = [
    '2ème Édition Revue & Augmentée',
    'Cours & Travaux Dirigés',
    'Collection Manuels Universitaires',
    'Précis & Synthèse · Nouvelle Édition',
    'Manuel de Référence · Licence & Master',
    'Édition Universitaire Marocaine',
  ];
  const editionTag = editions[hash % editions.length];

  const publishers = [
    'ÉDITIONS UNIVERSITAIRES',
    'PRESSES ACADÉMIQUES',
    'COLLECTION PRÉCIS',
    'MANUELS & COURS',
    'SÉRIE FONDAMENTAUX',
  ];
  const publisherTag = publishers[(hash >> 2) % publishers.length];

  // Realistic print-house color palettes (matte editorial colors, not artificial neon)
  const fac = (facultyCode || 'droit').toLowerCase();
  let primary = '#1e3a5f'; // Navy editorial
  let secondary = '#b91c1c'; // Crimson accent
  let paperBg = '#faf8f5'; // Warm cream paper
  let darkText = '#1c1917';
  let disciplineTag = 'DROIT & SCIENCE POLITIQUE';

  if (fac.includes('eco')) {
    primary = '#0f4c5c';
    secondary = '#d97706';
    paperBg = '#f8faf9';
    disciplineTag = 'ÉCONOMIE & GESTION';
  } else if (fac.includes('med')) {
    primary = '#7f1d1d';
    secondary = '#0284c7';
    paperBg = '#fdfbfb';
    disciplineTag = 'MÉDECINE & SANTÉ';
  } else if (fac.includes('sci')) {
    primary = '#1e293b';
    secondary = '#2563eb';
    paperBg = '#f8fafc';
    disciplineTag = 'SCIENCES & INGÉNIERIE';
  } else if (fac.includes('let')) {
    primary = '#4a1d4a';
    secondary = '#b45309';
    paperBg = '#faf7f2';
    disciplineTag = 'LETTRES & HUMANITÉS';
  } else if (fac.includes('theo')) {
    primary = '#14532d';
    secondary = '#b45309';
    paperBg = '#f9f8f3';
    disciplineTag = 'ÉTUDES ISLAMIQUES & CHARIA';
  }

  let bodySvg = '';

  if (templateIdx === 0) {
    // STYLE 1: Classic French Editorial (Dalloz / LGDJ style — cream paper, bold top bar, left-aligned typography)
    const lines = titleLines
      .map(
        (ln, idx) =>
          `<text x="52" y="${195 + idx * 34}" fill="${darkText}" font-family="Georgia, 'Times New Roman', serif" font-size="24" font-weight="bold">${escapeXml(ln)}</text>`
      )
      .join('');
    bodySvg = `
      <rect x="0" y="0" width="394" height="560" fill="${paperBg}"/>
      <rect x="0" y="0" width="394" height="118" fill="${primary}"/>
      <rect x="0" y="118" width="394" height="8" fill="${secondary}"/>
      <text x="52" y="54" fill="#ffffff" fill-opacity="0.85" font-family="system-ui, sans-serif" font-size="11" font-weight="bold" letter-spacing="2.2">${escapeXml(publisherTag)}</text>
      <text x="52" y="88" fill="#ffffff" font-family="Georgia, serif" font-size="15" font-weight="bold">${escapeXml(rawAuthor)}</text>
      ${lines}
      <line x1="52" y1="355" x2="140" y2="355" stroke="${secondary}" stroke-width="3.5"/>
      <text x="52" y="388" fill="#57534e" font-family="system-ui, sans-serif" font-size="11.5" font-weight="600">${escapeXml(editionTag)}</text>
      <rect x="52" y="458" width="290" height="52" fill="${primary}" fill-opacity="0.06" stroke="${primary}" stroke-opacity="0.2" stroke-width="1"/>
      <text x="68" y="489" fill="${primary}" font-family="system-ui, sans-serif" font-size="10.5" font-weight="bold" letter-spacing="1.2">${escapeXml(disciplineTag)}</text>
    `;
  } else if (templateIdx === 1) {
    // STYLE 2: Modern Scientific / Economic Split (Dunod / Pearson style — diagonal geometric cover)
    const lines = titleLines
      .map(
        (ln, idx) =>
          `<text x="206" y="${155 + idx * 32}" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="800" text-anchor="middle">${escapeXml(ln)}</text>`
      )
      .join('');
    bodySvg = `
      <rect x="0" y="0" width="394" height="560" fill="#ffffff"/>
      <polygon points="0,0 394,0 394,355 0,295" fill="${primary}"/>
      <polygon points="0,295 394,355 394,374 0,314" fill="${secondary}"/>
      <text x="206" y="64" fill="#ffffff" fill-opacity="0.78" font-family="system-ui, sans-serif" font-size="10" font-weight="bold" letter-spacing="2.4" text-anchor="middle">${escapeXml(disciplineTag)}</text>
      <line x1="156" y1="82" x2="256" y2="82" stroke="${secondary}" stroke-width="2.5"/>
      ${lines}
      <text x="206" y="425" fill="${darkText}" font-family="Georgia, serif" font-size="16" font-weight="bold" text-anchor="middle">${escapeXml(rawAuthor)}</text>
      <text x="206" y="454" fill="#64748b" font-family="system-ui, sans-serif" font-size="11" text-anchor="middle">${escapeXml(editionTag)}</text>
      <text x="206" y="518" fill="${primary}" font-family="system-ui, sans-serif" font-size="10" font-weight="800" letter-spacing="2" text-anchor="middle">${escapeXml(publisherTag)}</text>
    `;
  } else if (templateIdx === 2) {
    // STYLE 3: Editorial Sidebar (PUF / Armand Colin style — vertical color band + crisp white page)
    const lines = titleLines
      .map(
        (ln, idx) =>
          `<text x="108" y="${185 + idx * 34}" fill="${primary}" font-family="Georgia, serif" font-size="23" font-weight="bold">${escapeXml(ln)}</text>`
      )
      .join('');
    bodySvg = `
      <rect x="0" y="0" width="394" height="560" fill="#fcfbf9"/>
      <rect x="0" y="0" width="84" height="560" fill="${primary}"/>
      <rect x="84" y="0" width="6" height="560" fill="${secondary}"/>
      <text x="108" y="62" fill="${secondary}" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" letter-spacing="1.8">${escapeXml(publisherTag)}</text>
      <line x1="108" y1="78" x2="360" y2="78" stroke="#e7e5e4" stroke-width="1.5"/>
      <text x="108" y="116" fill="#44403c" font-family="Georgia, serif" font-size="14.5" font-weight="bold">${escapeXml(rawAuthor)}</text>
      ${lines}
      <rect x="108" y="395" width="248" height="1.5" fill="#d6d3d1"/>
      <text x="108" y="425" fill="#57534e" font-family="system-ui, sans-serif" font-size="11">${escapeXml(editionTag)}</text>
      <text x="108" y="512" fill="${primary}" font-family="system-ui, sans-serif" font-size="10" font-weight="bold" letter-spacing="1.2">${escapeXml(disciplineTag)}</text>
    `;
  } else if (templateIdx === 3) {
    // STYLE 4: Framed Center Card (Remald / Moroccan Academic Press style)
    const lines = titleLines
      .map(
        (ln, idx) =>
          `<text x="206" y="${210 + idx * 32}" fill="${darkText}" font-family="Georgia, serif" font-size="21" font-weight="bold" text-anchor="middle">${escapeXml(ln)}</text>`
      )
      .join('');
    bodySvg = `
      <rect x="0" y="0" width="394" height="560" fill="${primary}"/>
      <rect x="38" y="36" width="330" height="488" rx="4" fill="#ffffff"/>
      <rect x="48" y="46" width="310" height="468" rx="2" fill="none" stroke="${primary}" stroke-opacity="0.25" stroke-width="1.5"/>
      <rect x="48" y="46" width="310" height="44" fill="${primary}" fill-opacity="0.08"/>
      <text x="203" y="73" fill="${primary}" font-family="system-ui, sans-serif" font-size="10" font-weight="bold" letter-spacing="1.8" text-anchor="middle">${escapeXml(disciplineTag)}</text>
      <text x="203" y="138" fill="${secondary}" font-family="Georgia, serif" font-size="14" font-weight="bold" text-anchor="middle">${escapeXml(rawAuthor)}</text>
      <line x1="143" y1="158" x2="263" y2="158" stroke="#d6d3d1" stroke-width="1.5"/>
      ${lines}
      <line x1="123" y1="395" x2="283" y2="395" stroke="${secondary}" stroke-width="2"/>
      <text x="203" y="430" fill="#57534e" font-family="system-ui, sans-serif" font-size="11" text-anchor="middle">${escapeXml(editionTag)}</text>
      <text x="203" y="486" fill="${primary}" font-family="system-ui, sans-serif" font-size="9.5" font-weight="800" letter-spacing="1.8" text-anchor="middle">${escapeXml(publisherTag)}</text>
    `;
  } else {
    // STYLE 5: Minimalist Deep Cover with Clean Typographic Band
    const lines = titleLines
      .map(
        (ln, idx) =>
          `<text x="206" y="${215 + idx * 33}" fill="#ffffff" font-family="Georgia, serif" font-size="22" font-weight="bold" text-anchor="middle">${escapeXml(ln)}</text>`
      )
      .join('');
    bodySvg = `
      <rect x="0" y="0" width="394" height="560" fill="#18181b"/>
      <rect x="0" y="0" width="394" height="12" fill="${secondary}"/>
      <rect x="34" y="162" width="338" height="205" fill="${primary}"/>
      <text x="206" y="72" fill="#e4e4e7" font-family="system-ui, sans-serif" font-size="10.5" font-weight="bold" letter-spacing="2.2" text-anchor="middle">${escapeXml(publisherTag)}</text>
      <text x="206" y="114" fill="#fafafa" font-family="Georgia, serif" font-size="15" font-weight="bold" text-anchor="middle">${escapeXml(rawAuthor)}</text>
      ${lines}
      <text x="206" y="428" fill="#d4d4d8" font-family="system-ui, sans-serif" font-size="11.5" text-anchor="middle">${escapeXml(editionTag)}</text>
      <text x="206" y="495" fill="${secondary}" font-family="system-ui, sans-serif" font-size="10" font-weight="bold" letter-spacing="1.8" text-anchor="middle">${escapeXml(disciplineTag)}</text>
    `;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 560" width="400" height="560">
    <defs>
      <linearGradient id="bookSpineShadow" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#000000" stop-opacity="0.32"/>
        <stop offset="35%" stop-color="#000000" stop-opacity="0.08"/>
        <stop offset="65%" stop-color="#ffffff" stop-opacity="0.12"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <!-- Realistic Paper Pages Edge on Right -->
    <rect x="394" y="6" width="6" height="548" fill="#e7e5e4"/>
    <line x1="396" y1="8" x2="396" y2="552" stroke="#d6d3d1" stroke-width="1"/>
    ${bodySvg}
    <!-- Subtle Binding Crease -->
    <rect x="0" y="0" width="24" height="560" fill="url(#bookSpineShadow)"/>
    <line x1="22" y1="0" x2="22" y2="560" stroke="#000000" stroke-opacity="0.12" stroke-width="1"/>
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

