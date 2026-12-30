import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Book as BookIcon,
  Key,
  Users,
  GraduationCap,
  Building2,
  ArrowLeftRight,
  Plus,
  Trash2,
  Ban,
  CheckCircle,
  Upload,
  Phone,
  ExternalLink,
  CreditCard,
  CheckCircle2,
  X,
  DollarSign,
  RotateCcw,
  Edit2,
  ChevronDown,
  ChevronUp,
  Search,
  Calendar,
  Copy,
  Check,
  Filter,
  ArrowUpDown,
  BookOpen,
  UserPlus,
  KeyRound,
  Landmark,
  Layers,
} from 'lucide-react';
import {
  subscribeToBooks,
  subscribeToProfessors,
  subscribeToStudents,
  subscribeToTransactions,
  saveBookToFirestore,
  saveBookFileRecord,
  saveProfessorToFirestore,
  uploadFileToStorage,
  resetStudentDeviceApi,
} from '../services/firestoreService';
import { getStoredAdminPin, generateDefaultCoverSvg } from '../utils/storage';
import { getPdfPageCount, compressCoverImage } from '../utils/pdfStorage';
import { UNIVERSITIES_DATABASE } from '../data/mockBooks';
import {
  doc,
  updateDoc,
  setDoc,
  deleteDoc,
  collection,
  onSnapshot,
  addDoc,
  serverTimestamp,
  arrayUnion,
} from 'firebase/firestore';
import { db } from '../firebase';

export const AdminDashboard: React.FC<{
  books?: any[];
  professors?: any[];
  lang?: string;
  onToggleLang?: () => void;
}> = ({ books = [], professors = [], lang = 'fr' }) => {
  const isAr = lang === 'ar';
  const [activeTab, setActiveTab] = useState<
    'accounting' | 'unified_ops' | 'livres' | 'students' | 'virements' | 'faculties'
  >('accounting');

  // Data States
  const [internalBooks, setInternalBooks] = useState<any[]>(books);
  const [internalProfessors, setInternalProfessors] = useState<any[]>(professors);
  const [students, setStudents] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [paymentOrders, setPaymentOrders] = useState<any[]>([]);
  const [drmCodes, setDrmCodes] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);

  // Hierarchical Accounting Expand States (Professor -> Books -> Students)
  const [expandedProfIds, setExpandedProfIds] = useState<Record<string, boolean>>({});
  const [expandedBookKeys, setExpandedBookKeys] = useState<Record<string, boolean>>({});

  // Unified Operations (Merged DRM + Commercial) Multi-Column Filters
  const [filterDateFrom, setFilterDateFrom] = useState<string>('');
  const [filterDateTo, setFilterDateTo] = useState<string>('');
  const [filterStudent, setFilterStudent] = useState<string>('');
  const [filterBook, setFilterBook] = useState<string>('ALL');
  const [filterProf, setFilterProf] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterKeyOrType, setFilterKeyOrType] = useState<string>('');
  const [filterReceiptType, setFilterReceiptType] = useState<'ALL' | 'with_receipt' | 'single_use'>('ALL');
  const [sortDateDesc, setSortDateDesc] = useState<boolean>(true);

  // Modals State
  const [payoutModalProf, setPayoutModalProf] = useState<any | null>(null);
  const [payoutAmount, setPayoutAmount] = useState<number>(0);
  const [payoutRef, setPayoutRef] = useState<string>('');
  const [isSubmittingPayout, setIsSubmittingPayout] = useState(false);

  // Edit Student Modal State
  const [editingStudent, setEditingStudent] = useState<any | null>(null);
  const [editStudentName, setEditStudentName] = useState<string>('');
  const [editStudentEmail, setEditStudentEmail] = useState<string>('');
  const [editStudentPhone, setEditStudentPhone] = useState<string>('');
  const [isSavingStudentEdit, setIsSavingStudentEdit] = useState(false);

  // 1. Add Professor Modal State
  const [isAddProfOpen, setIsAddProfOpen] = useState(false);
  const [newProfName, setNewProfName] = useState('');
  const [newProfTitle, setNewProfTitle] = useState("Professeur de l'Enseignement Supérieur (PES)");
  const [newProfEmail, setNewProfEmail] = useState('');
  const [newProfUniv, setNewProfUniv] = useState('Université Abdelmalek Essaâdi (UAE)');
  const [newProfFaculty, setNewProfFaculty] = useState('FSJES Tétouan');
  const [newProfModule, setNewProfModule] = useState('');
  const [newProfRib, setNewProfRib] = useState('');
  const [newProfBank, setNewProfBank] = useState('Attijariwafa Bank');
  const [newProfPin, setNewProfPin] = useState('123456');
  const [isSavingNewProf, setIsSavingNewProf] = useState(false);

  // 2. Add Book Modal State
  const [isAddBookOpen, setIsAddBookOpen] = useState(false);
  const [newBookTitle, setNewBookTitle] = useState('');
  const [newBookTitleAr, setNewBookTitleAr] = useState('');
  const [newBookAuthor, setNewBookAuthor] = useState('');
  const [newBookFaculty, setNewBookFaculty] = useState<'droit' | 'economie' | 'sciences' | 'medecine' | 'lettres' | 'theologie'>('droit');
  const [newBookFacultyLabel, setNewBookFacultyLabel] = useState('FSJES Tétouan');
  const [newBookSemester, setNewBookSemester] = useState('S1');
  const [newBookPrice, setNewBookPrice] = useState('30');
  const [newBookPublicPrice, setNewBookPublicPrice] = useState('50');
  const [newBookDesc, setNewBookDesc] = useState('');
  const [newBookPdfFile, setNewBookPdfFile] = useState<File | null>(null);
  const [newBookCoverData, setNewBookCoverData] = useState<string | null>(null);
  const [isSavingNewBook, setIsSavingNewBook] = useState(false);

  // 3. Generate Single-Use Single-Device Unlock Code Modal State
  const [isGenerateCodeOpen, setIsGenerateCodeOpen] = useState(false);
  const [genCodeBookKey, setGenCodeBookKey] = useState<string>('');
  const [genCodeStudentName, setGenCodeStudentName] = useState<string>('');
  const [genCodeNote, setGenCodeNote] = useState<string>('');
  const [isGeneratingCode, setIsGeneratingCode] = useState(false);
  const [generatedOneTimeCode, setGeneratedOneTimeCode] = useState<{
    code: string;
    bookTitle: string;
  } | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  useEffect(() => {
    if (books && books.length > 0) setInternalBooks(books);
  }, [books]);

  useEffect(() => {
    if (professors && professors.length > 0) setInternalProfessors(professors);
  }, [professors]);

  // Real-time synchronization with Firestore
  useEffect(() => {
    const unsubBooks = subscribeToBooks((data) => {
      if (data && data.length > 0) setInternalBooks(data);
    });
    const unsubProfessors = subscribeToProfessors((data) => {
      if (data && data.length > 0) setInternalProfessors(data);
    });
    const unsubStudents = subscribeToStudents((data) => setStudents(data || []));
    const unsubTx = subscribeToTransactions((data) => setTransactions(data || []));
    const unsubOrders = onSnapshot(
      collection(db, 'paymentOrders'),
      (snap) => setPaymentOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error('Error fetching paymentOrders:', err)
    );
    const unsubDrm = onSnapshot(
      collection(db, 'drm_keys'),
      (snap) => setDrmCodes(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error('Error fetching drm_keys:', err)
    );
    const unsubPayouts = onSnapshot(
      collection(db, 'payouts'),
      (snap) => setPayouts(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error('Error fetching payouts:', err)
    );

    return () => {
      unsubBooks();
      unsubProfessors();
      unsubStudents();
      unsubTx();
      unsubOrders();
      unsubDrm();
      unsubPayouts();
    };
  }, []);

  const displayBooks = internalBooks.length > 0 ? internalBooks : books;
  const displayProfessors = internalProfessors.length > 0 ? internalProfessors : professors;

  // Date Helpers
  const toTimestampMs = (val: any): number => {
    if (!val) return 0;
    if (val?.toDate) return val.toDate().getTime();
    if (val?.seconds) return val.seconds * 1000;
    const d = new Date(val);
    return isNaN(d.getTime()) ? 0 : d.getTime();
  };

  const formatDate = (val: any): string => {
    const ms = toTimestampMs(val);
    if (!ms) return '-';
    return new Date(ms).toLocaleDateString('fr-FR');
  };

  const toIsoDateString = (val: any): string => {
    const ms = toTimestampMs(val);
    if (!ms) return '';
    const d = new Date(ms);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  // Helper: Resolve exact book price & author from drm_key + books + paymentOrders
  const resolveKeyPriceAndAuthor = useCallback(
    (c: any) => {
      const keyCode = c.key || c.code || '';
      const matchedOrder = paymentOrders.find(
        (o) =>
          (keyCode && o.drmKey && o.drmKey === keyCode) ||
          (c.bookId && o.bookId === c.bookId && o.bookPrice)
      );
      const matchedBook = displayBooks.find(
        (b) =>
          (c.bookId && b.id === c.bookId) ||
          (c.bookTitle && b.title && b.title.trim().toLowerCase() === c.bookTitle.trim().toLowerCase())
      );
      const price = Number(
        c.price ??
          c.bookPrice ??
          matchedBook?.priceMAD ??
          matchedBook?.price ??
          matchedOrder?.bookPrice ??
          23
      );
      const author = c.bookAuthor || matchedBook?.author || matchedOrder?.bookAuthor || '';
      return { price, author, matchedBook, matchedOrder };
    },
    [paymentOrders, displayBooks]
  );

  // All known books (Catalog + Historical Books from Orders/DRM so Admin can generate codes & view accounting for all of them)
  const allKnownBooks = useMemo(() => {
    const map = new Map<string, { id: string; title: string; author: string; priceMAD: number; inCatalog: boolean; bookObj?: any }>();
    displayBooks.forEach((b) => {
      map.set(b.id, {
        id: b.id,
        title: b.title || b.titleAr || b.id,
        author: b.author || '',
        priceMAD: Number(b.priceMAD ?? b.price ?? 0),
        inCatalog: true,
        bookObj: b,
      });
    });
    paymentOrders.forEach((o) => {
      const id = o.bookId || (o.bookTitle || '').trim();
      if (id && !map.has(id)) {
        map.set(id, {
          id,
          title: o.bookTitle || id,
          author: o.bookAuthor || '',
          priceMAD: Number(o.bookPrice ?? 23),
          inCatalog: false,
        });
      }
    });
    drmCodes.forEach((c) => {
      const id = c.bookId || (c.bookTitle || '').trim();
      if (id && !map.has(id)) {
        const { price, author } = resolveKeyPriceAndAuthor(c);
        map.set(id, {
          id,
          title: c.bookTitle || id,
          author,
          priceMAD: price,
          inCatalog: false,
        });
      }
    });
    return Array.from(map.values());
  }, [displayBooks, paymentOrders, drmCodes, resolveKeyPriceAndAuthor]);

  // 1. Active DRM Licenses (Strict source of financial truth: status === 'active' and not suspended)
  const activeDrmCodes = useMemo(() => {
    return drmCodes.filter((c) => {
      if (c.status !== 'active') return false;
      if (c.studentName?.includes('فلان الفلاني') || c.studentEmail === 'etudiant@univ.ac.ma') return false;
      if (c.studentSuspended === true) return false;
      const rawEmail = (c.studentEmail || '').trim().toLowerCase();
      if (rawEmail) {
        const st = students.find((s) => (s.email || '').trim().toLowerCase() === rawEmail);
        if (st && st.status === 'suspended') return false;
      }
      return true;
    });
  }, [drmCodes, students]);

  // 2. Global Platform Financial Totals (الوضعية العامة لمجمل معاملات المنصة)
  const totalGross = useMemo(() => {
    return (
      Math.round(
        activeDrmCodes.reduce((sum, c) => sum + resolveKeyPriceAndAuthor(c).price, 0) * 100
      ) / 100
    );
  }, [activeDrmCodes, resolveKeyPriceAndAuthor]);
  const authorsPart = Math.round(totalGross * 0.8 * 100) / 100;
  const platformPart = Math.round((totalGross - authorsPart) * 100) / 100;
  const totalPaidToProfessors = payouts.reduce((sum, p) => sum + (Number(p.amountMAD) || 0), 0);
  const totalPendingPayouts = Math.max(0, Math.round((authorsPart - totalPaidToProfessors) * 100) / 100);

  // 3. Hierarchical Accounting Tree: Professor -> Books -> Purchasing Students
  const professorAccountingTree = useMemo(() => {
    // Include all registered professors + any author found in sales who isn't in displayProfessors
    const profList: any[] = [...displayProfessors];
    const seenCleanNames = new Set(
      profList.map((p) => (p.fullName || '').replace(/^pr\.?\s*/i, '').trim().toLowerCase())
    );

    activeDrmCodes.forEach((c) => {
      const { author } = resolveKeyPriceAndAuthor(c);
      const clean = (author || '').replace(/^pr\.?\s*/i, '').trim().toLowerCase();
      if (clean && !seenCleanNames.has(clean)) {
        seenCleanNames.add(clean);
        profList.push({
          id: `auto_prof_${clean.replace(/[^a-z0-9]/g, '_')}`,
          fullName: author,
          email: '-',
          faculty: '-',
          bankRib: '',
          status: 'active',
          isAutoDerived: true,
        });
      }
    });

    return profList.map((p) => {
      const profNameClean = (p.fullName || '').replace(/^pr\.?\s*/i, '').trim().toLowerCase();

      // Books owned by this professor (published in catalog)
      const ownedBooks = displayBooks.filter((b) => {
        const bAuth = (b.author || '').replace(/^pr\.?\s*/i, '').trim().toLowerCase();
        return Boolean(
          (profNameClean && bAuth && (bAuth.includes(profNameClean) || profNameClean.includes(bAuth))) ||
            (b.professorId && b.professorId === p.id)
        );
      });

      // Active keys belonging to this professor
      const profActiveKeys = activeDrmCodes.filter((c) => {
        const { author } = resolveKeyPriceAndAuthor(c);
        const authorClean = (author || '').replace(/^pr\.?\s*/i, '').trim().toLowerCase();
        if (profNameClean && authorClean && (authorClean.includes(profNameClean) || profNameClean.includes(authorClean))) {
          return true;
        }
        return ownedBooks.some(
          (b) =>
            (b.id && c.bookId && b.id === c.bookId) ||
            (b.title && c.bookTitle && b.title.trim().toLowerCase() === c.bookTitle.trim().toLowerCase())
        );
      });

      // Group into per-book branches
      const bookMap = new Map<
        string,
        {
          bookKey: string;
          bookId: string;
          title: string;
          unitPrice: number;
          inCatalog: boolean;
          salesCount: number;
          grossMAD: number;
          authorPartMAD: number;
          platformPartMAD: number;
          buyers: any[];
        }
      >();

      ownedBooks.forEach((b) => {
        bookMap.set(b.id, {
          bookKey: `${p.id}__${b.id}`,
          bookId: b.id,
          title: b.title || b.titleAr || b.id,
          unitPrice: Number(b.priceMAD ?? b.price ?? 0),
          inCatalog: true,
          salesCount: 0,
          grossMAD: 0,
          authorPartMAD: 0,
          platformPartMAD: 0,
          buyers: [],
        });
      });

      profActiveKeys.forEach((c) => {
        const { price, matchedBook, matchedOrder } = resolveKeyPriceAndAuthor(c);
        const bId = matchedBook?.id || c.bookId || (c.bookTitle || 'ouvrage').trim();
        const bTitle = matchedBook?.title || c.bookTitle || matchedOrder?.bookTitle || 'Ouvrage';

        if (!bookMap.has(bId)) {
          bookMap.set(bId, {
            bookKey: `${p.id}__${bId}`,
            bookId: bId,
            title: bTitle,
            unitPrice: price,
            inCatalog: Boolean(matchedBook),
            salesCount: 0,
            grossMAD: 0,
            authorPartMAD: 0,
            platformPartMAD: 0,
            buyers: [],
          });
        }

        const entry = bookMap.get(bId)!;
        const aPart = Math.round(price * 0.8 * 100) / 100;
        const pPart = Math.round((price - aPart) * 100) / 100;

        // Cross-reference live student profile
        const rawEmail = (c.studentEmail || '').trim().toLowerCase();
        const liveStudent = students.find(
          (s) => rawEmail && (s.email || '').trim().toLowerCase() === rawEmail
        );

        entry.salesCount += 1;
        entry.grossMAD = Math.round((entry.grossMAD + price) * 100) / 100;
        entry.authorPartMAD = Math.round((entry.authorPartMAD + aPart) * 100) / 100;
        entry.platformPartMAD = Math.round((entry.platformPartMAD + pPart) * 100) / 100;
        entry.buyers.push({
          drmDocId: c.id,
          drmKey: c.key || c.code || c.id,
          singleUse: Boolean(c.singleUse),
          studentDocId: liveStudent?.id || (rawEmail ? rawEmail.replace(/[^a-z0-9]/g, '_') : c.id),
          studentName: liveStudent?.fullName || liveStudent?.name || c.studentName || 'Étudiant',
          studentEmail: liveStudent?.email || c.studentEmail || '-',
          studentPhone: liveStudent?.phone || c.studentPhone || '',
          price,
          authorPart: aPart,
          platformPart: pPart,
          date: c.createdAt || matchedOrder?.createdAt || c.date,
          timestampMs: toTimestampMs(c.createdAt || matchedOrder?.createdAt || c.date),
          receiptUrl: matchedOrder?.receiptUrl || '',
        });
      });

      const booksBreakdown = Array.from(bookMap.values()).map((bk) => ({
        ...bk,
        buyers: bk.buyers.sort((a, b) => b.timestampMs - a.timestampMs),
      }));

      const salesCount = booksBreakdown.reduce((s, b) => s + b.salesCount, 0);
      const grossMAD = Math.round(booksBreakdown.reduce((s, b) => s + b.grossMAD, 0) * 100) / 100;
      const royaltiesMAD = Math.round(grossMAD * 0.8 * 100) / 100;
      const platformShareMAD = Math.round((grossMAD - royaltiesMAD) * 100) / 100;
      const profPayouts = payouts.filter(
        (pay) =>
          (pay.professorId && pay.professorId === p.id) ||
          (pay.professorName && profNameClean && pay.professorName.toLowerCase().includes(profNameClean))
      );
      const paidMAD = profPayouts.reduce(
        (sum, pay) => sum + (Number(pay.amountMAD) || 0),
        Number(p.paidAmountMAD) || 0
      );
      const pendingMAD = Math.max(0, Math.round((royaltiesMAD - paidMAD) * 100) / 100);

      return {
        professor: p,
        booksCount: booksBreakdown.length,
        salesCount,
        grossMAD,
        royaltiesMAD,
        platformShareMAD,
        paidMAD,
        pendingMAD,
        booksBreakdown,
      };
    });
  }, [displayProfessors, displayBooks, activeDrmCodes, students, payouts, resolveKeyPriceAndAuthor]);

  // 4. Unified Merged Table Rows (Licences DRM + Compte Commercial & Encaissement in ONE tab)
  const unifiedOperations = useMemo(() => {
    const matchedOrderIds = new Set<string>();
    const rows: any[] = [];

    drmCodes.forEach((c) => {
      const keyCode = c.key || c.code || '';
      const matchedOrder = paymentOrders.find((o) => keyCode && o.drmKey && o.drmKey === keyCode);
      if (matchedOrder) matchedOrderIds.add(matchedOrder.id);

      const { price, author, matchedBook } = resolveKeyPriceAndAuthor(c);
      const aPart = Math.round(price * 0.8 * 100) / 100;
      const pPart = Math.round((price - aPart) * 100) / 100;
      const dateVal = c.createdAt || matchedOrder?.createdAt || c.date;
      const statusNorm =
        c.status === 'revoked'
          ? 'revoked'
          : c.status === 'unused_code'
          ? 'unused_code'
          : c.status === 'pending' || c.status === 'en_attente'
          ? 'pending'
          : 'active';

      rows.push({
        rowId: `drm_${c.id}`,
        drmDocId: c.id,
        orderDocId: matchedOrder?.id || null,
        drmKey: keyCode || c.id,
        singleUse: Boolean(c.singleUse),
        isRedeemed: Boolean(c.isRedeemed),
        bookId: c.bookId || matchedBook?.id || '',
        bookTitle: c.bookTitle || matchedBook?.title || matchedOrder?.bookTitle || '-',
        bookAuthor: author || '-',
        studentName: c.studentName || matchedOrder?.studentName || (statusNorm === 'unused_code' ? 'قن مفتوح (بانتظار التفعيل)' : 'Étudiant'),
        studentEmail: c.studentEmail || matchedOrder?.studentEmail || '-',
        studentPhone: c.studentPhone || matchedOrder?.studentPhone || '',
        price,
        authorPart: aPart,
        platformPart: pPart,
        receiptUrl: matchedOrder?.receiptUrl || '',
        status: statusNorm,
        dateVal,
        isoDate: toIsoDateString(dateVal),
        timestampMs: toTimestampMs(dateVal),
      });
    });

    // Include any paymentOrders that don't have a matching drm_keys doc
    paymentOrders.forEach((ord) => {
      if (matchedOrderIds.has(ord.id)) return;
      const price = Number(ord.bookPrice ?? 23);
      const aPart = Math.round(price * 0.8 * 100) / 100;
      const pPart = Math.round((price - aPart) * 100) / 100;
      const dateVal = ord.createdAt || ord.date;
      rows.push({
        rowId: `ord_${ord.id}`,
        drmDocId: null,
        orderDocId: ord.id,
        drmKey: ord.drmKey || ord.id.slice(0, 10),
        singleUse: false,
        isRedeemed: false,
        bookId: ord.bookId || '',
        bookTitle: ord.bookTitle || '-',
        bookAuthor: ord.bookAuthor || '-',
        studentName: ord.studentName || 'Étudiant',
        studentEmail: ord.studentEmail || '-',
        studentPhone: ord.studentPhone || '',
        price,
        authorPart: aPart,
        platformPart: pPart,
        receiptUrl: ord.receiptUrl || '',
        status: ord.status === 'valide' || ord.status === 'active' ? 'active' : 'pending',
        dateVal,
        isoDate: toIsoDateString(dateVal),
        timestampMs: toTimestampMs(dateVal),
      });
    });

    return rows;
  }, [drmCodes, paymentOrders, resolveKeyPriceAndAuthor]);

  // Distinct dropdown options for Unified Operations Filters
  const unifiedBookOptions = useMemo(() => {
    return Array.from(new Set(unifiedOperations.map((r) => r.bookTitle).filter((v) => v && v !== '-'))).sort();
  }, [unifiedOperations]);

  const unifiedProfOptions = useMemo(() => {
    return Array.from(new Set(unifiedOperations.map((r) => r.bookAuthor).filter((v) => v && v !== '-'))).sort();
  }, [unifiedOperations]);

  // Filtered Unified Operations (Multi-Column + Date Range)
  const filteredUnifiedOps = useMemo(() => {
    const qStudent = filterStudent.trim().toLowerCase();
    const qKey = filterKeyOrType.trim().toLowerCase();

    const filtered = unifiedOperations.filter((r) => {
      if (filterDateFrom && (!r.isoDate || r.isoDate < filterDateFrom)) return false;
      if (filterDateTo && (!r.isoDate || r.isoDate > filterDateTo)) return false;
      if (filterBook !== 'ALL' && r.bookTitle !== filterBook) return false;
      if (filterProf !== 'ALL' && r.bookAuthor !== filterProf) return false;
      if (filterStatus !== 'ALL' && r.status !== filterStatus) return false;
      if (filterReceiptType === 'with_receipt' && !r.receiptUrl) return false;
      if (filterReceiptType === 'single_use' && !r.singleUse) return false;

      if (qStudent) {
        const hit =
          (r.studentName || '').toLowerCase().includes(qStudent) ||
          (r.studentEmail || '').toLowerCase().includes(qStudent) ||
          (r.studentPhone || '').toLowerCase().includes(qStudent);
        if (!hit) return false;
      }

      if (qKey) {
        const hitKey =
          (r.drmKey || '').toLowerCase().includes(qKey) ||
          (r.bookTitle || '').toLowerCase().includes(qKey);
        if (!hitKey) return false;
      }

      return true;
    });

    return filtered.sort((a, b) =>
      sortDateDesc ? b.timestampMs - a.timestampMs : a.timestampMs - b.timestampMs
    );
  }, [
    unifiedOperations,
    filterDateFrom,
    filterDateTo,
    filterBook,
    filterProf,
    filterStatus,
    filterReceiptType,
    filterStudent,
    filterKeyOrType,
    sortDateDesc,
  ]);

  const filteredOpsTotals = useMemo(() => {
    const activeOnly = filteredUnifiedOps.filter((r) => r.status === 'active');
    const gross = Math.round(activeOnly.reduce((s, r) => s + (Number(r.price) || 0), 0) * 100) / 100;
    const author = Math.round(gross * 0.8 * 100) / 100;
    const platform = Math.round((gross - author) * 100) / 100;
    return { totalRows: filteredUnifiedOps.length, activeCount: activeOnly.length, gross, author, platform };
  }, [filteredUnifiedOps]);

  const applyQuickDatePreset = (preset: 'all' | 'today' | '7d' | 'month') => {
    const now = new Date();
    const toStr = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (preset === 'all') {
      setFilterDateFrom('');
      setFilterDateTo('');
    } else if (preset === 'today') {
      const t = toStr(now);
      setFilterDateFrom(t);
      setFilterDateTo(t);
    } else if (preset === '7d') {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      setFilterDateFrom(toStr(start));
      setFilterDateTo(toStr(now));
    } else if (preset === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      setFilterDateFrom(toStr(start));
      setFilterDateTo(toStr(now));
    }
  };

  // Active Students List (For Tab: Comptes des Étudiants)
  const activeStudentsWithKeys = useMemo(() => {
    const studentMap = new Map<string, any>();
    const manageKeys = drmCodes.filter(
      (c) =>
        c.status === 'active' &&
        !c.studentName?.includes('فلان الفلاني') &&
        c.studentEmail !== 'etudiant@univ.ac.ma'
    );

    manageKeys.forEach((c) => {
      const rawEmail = (c.studentEmail || '').trim().toLowerCase();
      const rawPhone = (c.studentPhone || '').replace(/\D/g, '');
      const studentIdentifier = rawEmail || (rawPhone ? `phone_${rawPhone}` : `id_${c.studentId || c.id}`);

      const matchedProfiles = students.filter((s) => {
        const sEmail = (s.email || '').trim().toLowerCase();
        const sPhone = (s.phone || '').replace(/\D/g, '');
        if (rawEmail && sEmail && rawEmail === sEmail) return true;
        if (rawPhone && sPhone && (rawPhone === sPhone || rawPhone.endsWith(sPhone.slice(-8)))) return true;
        if (c.studentId && (s.id === c.studentId || s.studentId === c.studentId)) return true;
        return false;
      });
      const matchedProfile = matchedProfiles[0];
      const isSusp = matchedProfiles.some((p) => p.status === 'suspended') || c.studentSuspended === true;

      if (!studentMap.has(studentIdentifier)) {
        studentMap.set(studentIdentifier, {
          id: matchedProfile?.id || (rawEmail ? rawEmail.replace(/[^a-z0-9]/g, '_') : c.studentId || c.id),
          docId: matchedProfile?.id || (rawEmail ? rawEmail.replace(/[^a-z0-9]/g, '_') : null),
          allDocIds: matchedProfiles.map((p) => p.id),
          fullName: matchedProfile?.fullName || matchedProfile?.name || c.studentName || 'Étudiant',
          name: matchedProfile?.name || matchedProfile?.fullName || c.studentName || 'Étudiant',
          email: matchedProfile?.email || c.studentEmail || '-',
          phone: matchedProfile?.phone || c.studentPhone || '',
          status: isSusp ? 'suspended' : matchedProfile?.status || 'active',
          keys: [c],
          acquiredBookTitles: [c.bookTitle || 'Livre'],
        });
      } else {
        const existing = studentMap.get(studentIdentifier);
        existing.keys.push(c);
        if (c.bookTitle && !existing.acquiredBookTitles.includes(c.bookTitle)) {
          existing.acquiredBookTitles.push(c.bookTitle);
        }
      }
    });

    return Array.from(studentMap.values());
  }, [drmCodes, students]);

  // =========================================================================
  // ADMIN ACTION HANDLERS (ADD PROF, ADD BOOK, GENERATE CODE, EDIT, DELETE)
  // =========================================================================
  const handleAddProfessorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfName.trim() || !newProfEmail.trim()) return;
    setIsSavingNewProf(true);
    try {
      const profId = `prof-${Date.now()}`;
      await saveProfessorToFirestore({
        id: profId,
        fullName: newProfName.trim(),
        title: newProfTitle.trim() || "Professeur de l'Enseignement Supérieur",
        email: newProfEmail.trim().toLowerCase(),
        university: newProfUniv.trim() || 'Université Abdelmalek Essaâdi (UAE)',
        faculty: newProfFaculty.trim() || 'FSJES Tétouan',
        module: newProfModule.trim(),
        bankRib: newProfRib.trim(),
        bankName: newProfBank.trim(),
        royaltyPercentage: 80,
        totalSalesCount: 0,
        totalEarningsMAD: 0,
        paidAmountMAD: 0,
        pendingPayoutMAD: 0,
        pinCode: newProfPin.trim() || '123456',
        status: 'active',
      });
      setIsAddProfOpen(false);
      setNewProfName('');
      setNewProfEmail('');
      setNewProfModule('');
      setNewProfRib('');
      alert(isAr ? 'تمت إضافة الأستاذ بنجاح في قاعدة البيانات.' : 'Enseignant ajouté avec succès.');
    } catch (err) {
      console.error('Error adding professor:', err);
      alert('Erreur lors de la création du compte enseignant.');
    } finally {
      setIsSavingNewProf(false);
    }
  };

  const handleAddBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBookTitle.trim() || !newBookAuthor.trim()) return;
    setIsSavingNewBook(true);
    try {
      const bookId = `book-prof-${Date.now()}`;
      let totalPages = 100;
      let hasPdf = false;
      let pdfFileName: string | undefined = undefined;

      let pdfUrl: string | undefined = undefined;
      let pdfStoragePath: string | undefined = undefined;

      if (newBookPdfFile) {
        try {
          const count = await getPdfPageCount(newBookPdfFile);
          if (count && count > 0) totalPages = count;
        } catch (pgErr) {
          console.warn('Could not detect PDF page count, using default 100:', pgErr);
        }
        const uploadRes = await uploadFileToStorage(newBookPdfFile, 'books/pdfs');
        pdfUrl = uploadRes.downloadUrl;
        pdfStoragePath = uploadRes.storagePath;
        hasPdf = true;
        pdfFileName = newBookPdfFile.name;
      }

      // Safely handle large cover images so Firestore 1 MiB document limit is never exceeded
      let safeCoverImage =
        newBookCoverData ||
        generateDefaultCoverSvg(newBookTitle.trim(), newBookAuthor.trim(), newBookFaculty);
      if (safeCoverImage && safeCoverImage.startsWith('data:image') && safeCoverImage.length > 600_000) {
        try {
          const blob = await (await fetch(safeCoverImage)).blob();
          const coverFile = new File([blob], `cover_${bookId}.jpg`, { type: blob.type || 'image/jpeg' });
          const coverUpload = await uploadFileToStorage(coverFile, 'books/covers');
          safeCoverImage = coverUpload.downloadUrl;
        } catch (covErr) {
          console.warn('Cover upload fallback:', covErr);
          safeCoverImage = generateDefaultCoverSvg(newBookTitle.trim(), newBookAuthor.trim(), newBookFaculty);
        }
      }

      const price = Number(newBookPrice) || 0;
      await saveBookToFirestore({
        id: bookId,
        title: newBookTitle.trim(),
        titleAr: newBookTitleAr.trim() || undefined,
        author: newBookAuthor.trim(),
        authorTitle: 'Enseignant-Chercheur',
        university: 'Université Abdelmalek Essaâdi (UAE)',
        faculty: newBookFaculty,
        facultyLabel: newBookFacultyLabel.trim() || 'FSJES Tétouan',
        semester: newBookSemester,
        year: '2026',
        edition: 'Édition Académique Certifiée',
        totalPages,
        priceMAD: price,
        publicPriceMAD: Number(newBookPublicPrice) || Math.round(price * 1.5),
        isFree: price <= 0,
        hasPdf,
        pdfUrl,
        storagePath: pdfStoragePath,
        pdfFileName,
        coverImage: safeCoverImage,
        isbn: `978-9954-${Math.floor(10 + Math.random() * 89)}-${Math.floor(100 + Math.random() * 899)}-1`,
        description:
          newBookDesc.trim() || `Support de cours universitaire officiel de ${newBookAuthor.trim()}.`,
        rating: 5.0,
        reviewsCount: 1,
        sampleMaxPage: 2,
        tags: [newBookSemester, newBookFacultyLabel].filter(Boolean),
        chapters: [{ id: 'c1', title: 'Chapitre 1 : Introduction', startPage: 1, pageCount: totalPages }],
        pages: [],
      });

      if (pdfStoragePath && pdfFileName) {
        await saveBookFileRecord(bookId, pdfStoragePath, pdfFileName, pdfUrl);
      }

      setIsAddBookOpen(false);
      setNewBookTitle('');
      setNewBookTitleAr('');
      setNewBookDesc('');
      setNewBookPdfFile(null);
      setNewBookCoverData(null);
      alert(isAr ? 'تمت إضافة الكتاب وحفظه في المعرض بنجاح.' : 'Livre ajouté avec succès au catalogue.');
    } catch (err: any) {
      console.error('Error adding book:', err);
      alert(
        isAr
          ? `خطأ أثناء إضافة الكتاب: ${err?.message || err?.code || 'يرجى إعادة المحاولة'}`
          : `Erreur lors de l'ajout du livre : ${err?.message || err?.code || 'Veuillez réessayer'}`
      );
    } finally {
      setIsSavingNewBook(false);
    }
  };

  const handleGenerateOneTimeCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = allKnownBooks.find((b) => b.id === genCodeBookKey) || allKnownBooks[0];
    if (!chosen) {
      alert(isAr ? 'يرجى اختيار كتاب أولاً.' : 'Veuillez sélectionner un livre.');
      return;
    }

    setIsGeneratingCode(true);
    try {
      const partA = Math.random().toString(36).substring(2, 6).toUpperCase();
      const partB = Math.random().toString(36).substring(2, 6).toUpperCase();
      const code = `FAC-ONE-${partA}-${partB}`;

      await addDoc(collection(db, 'drm_keys'), {
        key: code,
        bookId: chosen.id,
        bookTitle: chosen.title,
        bookAuthor: chosen.author,
        bookPrice: chosen.priceMAD,
        studentName: genCodeStudentName.trim(),
        studentEmail: '',
        studentPhone: '',
        adminNote: genCodeNote.trim(),
        singleUse: true,
        isRedeemed: false,
        redeemedDeviceId: null,
        deviceId: null,
        status: 'unused_code',
        createdAt: serverTimestamp(),
      });

      setGeneratedOneTimeCode({ code, bookTitle: chosen.title });
      setGenCodeStudentName('');
      setGenCodeNote('');
    } catch (err) {
      console.error('Error generating one-time code:', err);
      alert('Erreur lors de la génération du code.');
    } finally {
      setIsGeneratingCode(false);
    }
  };

  const handleCopyCode = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCodeId(text);
      setTimeout(() => setCopiedCodeId(null), 2500);
    } catch {}
  };

  const handleToggleUserStatus = async (
    collectionName: 'students' | 'professors',
    userId: string,
    currentStatus: string,
    studentObj?: any
  ) => {
    try {
      const newStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
      await setDoc(
        doc(db, collectionName, userId),
        { status: newStatus, updatedAt: new Date().toISOString() },
        { merge: true }
      );

      if (collectionName === 'students' && studentObj) {
        const docIds = Array.from(new Set([...(studentObj.allDocIds || []), studentObj.docId, userId])).filter(Boolean);
        for (const dId of docIds) {
          try {
            await setDoc(doc(db, 'students', dId), { status: newStatus, updatedAt: new Date().toISOString() }, { merge: true });
          } catch {}
        }
        if (Array.isArray(studentObj.keys)) {
          for (const k of studentObj.keys) {
            try {
              await updateDoc(doc(db, 'drm_keys', k.id), {
                studentSuspended: newStatus === 'suspended',
                updatedAt: new Date().toISOString(),
              });
            } catch {}
          }
        }
      }
    } catch (err) {
      console.error('Error toggling status:', err);
      alert('Erreur lors de la mise à jour du statut.');
    }
  };

  const handleSaveStudentEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    setIsSavingStudentEdit(true);
    try {
      const cleanName = editStudentName.trim();
      const cleanEmail = editStudentEmail.trim().toLowerCase();
      const cleanPhone = editStudentPhone.trim();

      const targetDocIds = Array.from(
        new Set([
          ...(editingStudent.allDocIds || []),
          editingStudent.docId,
          cleanEmail ? cleanEmail.replace(/[^a-z0-9]/g, '_') : null,
        ])
      ).filter(Boolean) as string[];

      for (const dId of targetDocIds) {
        await setDoc(
          doc(db, 'students', dId),
          {
            fullName: cleanName,
            name: cleanName,
            email: cleanEmail,
            phone: cleanPhone,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      }

      if (Array.isArray(editingStudent.keys)) {
        for (const k of editingStudent.keys) {
          await updateDoc(doc(db, 'drm_keys', k.id), {
            studentName: cleanName,
            studentEmail: cleanEmail,
            studentPhone: cleanPhone,
            updatedAt: new Date().toISOString(),
          });
        }
      }

      setEditingStudent(null);
    } catch (err) {
      console.error('Error updating student info:', err);
      alert('Erreur lors de la mise à jour.');
    } finally {
      setIsSavingStudentEdit(false);
    }
  };

  const handleToggleDrmStatus = async (drmDocId: string, currentStatus: string) => {
    try {
      const isPending = currentStatus === 'pending' || currentStatus === 'en_attente';
      const isRevoked = currentStatus === 'revoked';
      const newStatus = isRevoked || isPending ? 'active' : 'revoked';
      await updateDoc(doc(db, 'drm_keys', drmDocId), {
        status: newStatus,
        updatedAt: new Date().toISOString(),
      });

      if (newStatus === 'active') {
        const drmDoc = drmCodes.find((d) => d.id === drmDocId);
        if (drmDoc && drmDoc.bookId && drmDoc.studentEmail) {
          const studentDocId = drmDoc.studentEmail.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
          try {
            await setDoc(
              doc(db, 'students', studentDocId),
              {
                acquiredBookIds: arrayUnion(drmDoc.bookId),
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          } catch {}
        }
      }
    } catch (err) {
      console.error('Error toggling DRM status:', err);
      alert('Erreur lors de la mise à jour de la licence DRM.');
    }
  };

  const handleResetStudentDevice = async (studentDocId: string, email: string, studentName: string) => {
    if (
      !window.confirm(
        isAr
          ? `تصفير الجهاز المرتبط بالطالب (${studentName || email})؟\nسيتمكن الطالب من تسجيل الدخول من جهاز جديد.`
          : `Réinitialiser l'appareil associé pour ${studentName || email} ?`
      )
    )
      return;

    try {
      const pin = getStoredAdminPin() || 'FAC-Admin@2026';
      await resetStudentDeviceApi(studentDocId, email, pin);
      alert(isAr ? 'تم تصفير جهاز الطالب بنجاح.' : 'Appareil réinitialisé avec succès.');
    } catch (err: any) {
      alert(err.message || 'Erreur lors de la réinitialisation.');
    }
  };

  const handleDeleteItem = async (
    type: 'student' | 'prof' | 'book' | 'drm' | 'order' | 'unified',
    id: string,
    extraOrderId?: string | null
  ) => {
    if (
      !window.confirm(
        isAr
          ? 'هل أنت متأكد من الحذف النهائي لهذا العنصر؟ لا يمكن التراجع عن هذا الإجراء.'
          : 'Êtes-vous sûr de vouloir supprimer définitivement cet élément ?'
      )
    )
      return;

    try {
      if (type === 'student') {
        const studentObj = activeStudentsWithKeys.find(
          (s) => s.id === id || s.docId === id || (Array.isArray(s.allDocIds) && s.allDocIds.includes(id))
        );
        const docIds = Array.from(new Set([id, studentObj?.docId, ...(studentObj?.allDocIds || [])])).filter(
          Boolean
        ) as string[];
        for (const dId of docIds) {
          try {
            await deleteDoc(doc(db, 'students', dId));
          } catch {}
        }
        if (studentObj?.keys) {
          for (const k of studentObj.keys) {
            try {
              await deleteDoc(doc(db, 'drm_keys', k.id));
            } catch {}
          }
        }
      }
      if (type === 'prof') await deleteDoc(doc(db, 'professors', id));
      if (type === 'book') await deleteDoc(doc(db, 'books', id));
      if (type === 'drm') await deleteDoc(doc(db, 'drm_keys', id));
      if (type === 'order') await deleteDoc(doc(db, 'paymentOrders', id));
      if (type === 'unified') {
        if (id) {
          try {
            await deleteDoc(doc(db, 'drm_keys', id));
          } catch {}
        }
        if (extraOrderId) {
          try {
            await deleteDoc(doc(db, 'paymentOrders', extraOrderId));
          } catch {}
        }
      }
    } catch (err) {
      console.error('Error deleting item:', err);
      alert('Erreur lors de la suppression.');
    }
  };

  const handleConfirmPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutModalProf || payoutAmount <= 0 || !payoutRef.trim()) return;
    setIsSubmittingPayout(true);
    try {
      await addDoc(collection(db, 'payouts'), {
        professorId: payoutModalProf.id,
        professorName: payoutModalProf.fullName,
        amountMAD: Number(payoutAmount),
        bankRib: payoutModalProf.bankRib || '',
        bankName: payoutModalProf.bankName || '',
        reference: payoutRef.trim(),
        date: new Date().toISOString(),
        status: 'completed',
        createdAt: serverTimestamp(),
      });
      setPayoutModalProf(null);
      setPayoutAmount(0);
      setPayoutRef('');
    } catch (err) {
      alert('Erreur lors de l\'enregistrement du virement.');
    } finally {
      setIsSubmittingPayout(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-100 p-4 sm:p-6 text-stone-800 font-sans" dir={isAr ? 'rtl' : 'ltr'}>
      {/* =====================================================================
          TOP HEADER: GLOBAL PLATFORM ACCOUNTING + QUICK ADMIN ACTION BUTTONS
         ===================================================================== */}
      <div className="mb-6 bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-stone-200 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-stone-900">
                {isAr ? 'لوحة تحكم الإدارة والوضعية المحاسباتية' : 'Tableau de Bord Administration & Comptabilité'}
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-300 rounded-full text-[11px] font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                {isAr ? 'مزامنة لحظية Firestore' : 'Sync Firestore Active'}
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-1">
              {isAr
                ? 'الوضعية العامة لمعاملات المنصة، التفصيل المحاسباتي حسب الأستاذ والكتب والطلبة، وتدبير التراخيص والتحصيل.'
                : 'Situation globale de la plateforme, comptabilité hiérarchique (Professeur → Livres → Étudiants), licences & encaissements.'}
            </p>
          </div>

          {/* 3 DEDICATED ADMIN ACTION BUTTONS (Requirement 1) */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsAddProfOpen(true)}
              className="px-3.5 py-2.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
            >
              <UserPlus size={15} className="text-amber-400" />
              <span>{isAr ? '+ إضافة أستاذ' : '+ Ajouter un Enseignant'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!newBookAuthor && displayProfessors.length > 0) {
                  setNewBookAuthor(displayProfessors[0].fullName);
                }
                setIsAddBookOpen(true);
              }}
              className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
            >
              <Plus size={15} />
              <span>{isAr ? '+ إضافة كتاب' : '+ Ajouter un Livre'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setGeneratedOneTimeCode(null);
                if (!genCodeBookKey && allKnownBooks.length > 0) {
                  setGenCodeBookKey(allKnownBooks[0].id);
                }
                setIsGenerateCodeOpen(true);
              }}
              className="px-3.5 py-2.5 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-stone-950 text-xs font-black rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-sm border border-amber-300"
            >
              <KeyRound size={15} />
              <span>
                {isAr
                  ? '+ خلق قن فتح كتاب (جهاز واحد · استعمال واحد)'
                  : '+ Créer Code Unique (1 Appareil · 1 Usage)'}
              </span>
            </button>
          </div>
        </div>

        {/* GLOBAL PLATFORM FINANCIAL SUMMARY (الوضعية العامة لمجمل معاملات المنصة) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl">
            <span className="text-xs text-stone-500 font-bold">
              {isAr ? 'إجمالي معاملات المنصة الخام (100%)' : 'Total Brut Plateforme (100%)'}
            </span>
            <p className="text-2xl font-black text-stone-900 font-mono mt-1">
              {totalGross.toFixed(2)} <span className="text-xs font-bold text-stone-500">DH</span>
            </p>
            <span className="text-[11px] text-stone-500">
              {activeDrmCodes.length} {isAr ? 'عملية اقتناء مفعّلة' : 'ventes actives validées'}
            </span>
          </div>

          <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl">
            <span className="text-xs text-blue-800 font-bold">
              {isAr ? 'إجمالي مستحقات الأساتذة (80%)' : 'Total Droits Auteurs (80%)'}
            </span>
            <p className="text-2xl font-black text-blue-800 font-mono mt-1">
              {authorsPart.toFixed(2)} <span className="text-xs font-bold">DH</span>
            </p>
            <span className="text-[11px] text-blue-700">
              {isAr
                ? `المحوّل: ${totalPaidToProfessors.toFixed(2)} DH · المتبقي: ${totalPendingPayouts.toFixed(2)} DH`
                : `Viré: ${totalPaidToProfessors.toFixed(2)} DH · Reste: ${totalPendingPayouts.toFixed(2)} DH`}
            </span>
          </div>

          <div className="p-4 bg-amber-50/90 border-2 border-amber-300 rounded-xl">
            <span className="text-xs text-amber-950 font-bold">
              {isAr ? 'صافي نصيب المنصة (20%)' : 'Part Nette Plateforme (20%)'}
            </span>
            <p className="text-2xl font-black text-amber-900 font-mono mt-1">
              {platformPart.toFixed(2)} <span className="text-xs font-bold">DH</span>
            </p>
            <span className="text-[11px] text-amber-800 font-semibold">
              {isAr ? 'العمولة الإجمالية الصافية للمنصة' : 'Commission totale de la plateforme'}
            </span>
          </div>

          <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl">
            <span className="text-xs text-emerald-900 font-bold">
              {isAr ? 'الأساتذة / الكتب / الطلبة النشطون' : 'Enseignants / Livres / Étudiants'}
            </span>
            <p className="text-2xl font-black text-emerald-900 font-mono mt-1">
              {professorAccountingTree.length} / {allKnownBooks.length} / {activeStudentsWithKeys.length}
            </p>
            <span className="text-[11px] text-emerald-800">
              {drmCodes.filter((c) => c.status === 'pending' || c.status === 'en_attente').length}{' '}
              {isAr ? 'طلبات قيد المراجعة' : 'commandes en attente'}
            </span>
          </div>
        </div>
      </div>

      {/* =====================================================================
          PENDING ACTIVATION ALERT BANNER (Shows Professor + Book needing activation)
         ===================================================================== */}
      {(() => {
        const pendingOps = unifiedOperations.filter(
          (op: any) => op.status === 'pending' || op.status === 'en_attente'
        );
        if (pendingOps.length === 0) return null;
        return (
          <div className="mb-5 p-4 bg-gradient-to-r from-rose-50 via-amber-50 to-amber-50 border-2 border-rose-300 rounded-2xl shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2.5">
              <div className="flex items-center gap-2.5">
                <span className="w-3 h-3 rounded-full bg-rose-600 animate-ping shrink-0" />
                <h3 className="text-sm font-black text-rose-950">
                  {isAr
                    ? `🔔 تنبيه تفعيل عاجل: يوجد ${pendingOps.length} طلب(ات) بانتظار تفعيل الكتاب`
                    : `🔔 Alerte Activation : ${pendingOps.length} commande(s) en attente d'activation`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('unified_ops');
                  setFilterStatus('pending');
                }}
                className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-black rounded-xl shadow-xs cursor-pointer transition-colors shrink-0"
              >
                {isAr ? 'فتح طلبات التفعيل المعلقة ←' : 'Voir les activations en attente →'}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {pendingOps.slice(0, 8).map((op: any) => {
                const isDirect = op.collectionMode === 'professor_direct';
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => {
                      setActiveTab('unified_ops');
                      setOpStatusFilter('pending');
                    }}
                    className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-2 cursor-pointer transition-all hover:shadow-xs ${
                      isDirect
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-950'
                        : 'bg-white border-amber-300 text-stone-900'
                    }`}
                  >
                    <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                      isDirect ? 'bg-indigo-600 text-white' : 'bg-emerald-600 text-white'
                    }`}>
                      {isDirect ? (isAr ? 'حساب الأستاذ' : 'Compte Prof') : (isAr ? 'حساب المنصة' : 'Plateforme')}
                    </span>
                    <span className="truncate max-w-[220px]">
                      📘 {op.bookTitle || 'Livre'} — 👨‍🏫 {op.bookAuthor || op.professorName || 'الأستاذ'}
                    </span>
                    <span className="text-stone-500">({op.studentName || op.studentEmail})</span>
                  </button>
                );
              })}
              {pendingOps.length > 8 && (
                <span className="text-[11px] font-bold text-rose-700 self-center">
                  +{pendingOps.length - 8} {isAr ? 'أخرى...' : 'autres...'}
                </span>
              )}
            </div>
          </div>
        );
      })()}

      {/* =====================================================================
          NAVIGATION TABS (MERGED DRM + COMMERCIAL INTO ONE SINGLE TAB!)
         ===================================================================== */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-2 border-b border-stone-300">
        {[
          {
            id: 'accounting' as const,
            label: isAr
              ? 'الوضعية المحاسباتية والأساتذة (أستاذ ← كتب ← طلبة)'
              : 'Comptabilité & Enseignants (Prof → Livres → Étudiants)',
            count: professorAccountingTree.length,
            icon: Landmark,
          },
          {
            id: 'unified_ops' as const,
            label: isAr
              ? 'التراخيص والتحصيل المالي (فلترة متعددة)'
              : 'Licences DRM & Encaissements (Unifié)',
            count: unifiedOperations.length,
            icon: Key,
          },
          {
            id: 'livres' as const,
            label: isAr ? 'الكتب والمطبوعات' : 'Livres & Polycopiés',
            count: displayBooks.length,
            icon: BookIcon,
          },
          {
            id: 'students' as const,
            label: isAr ? 'حسابات الطلبة النشطين' : 'Comptes des Étudiants',
            count: activeStudentsWithKeys.length,
            icon: GraduationCap,
          },
          {
            id: 'virements' as const,
            label: isAr ? 'سجل التحويلات البنكية' : 'Relevé des Virements',
            count: payouts.length,
            icon: ArrowLeftRight,
          },
          {
            id: 'faculties' as const,
            label: isAr ? 'الكليات والجامعات' : 'Facultés',
            count: UNIVERSITIES_DATABASE.length,
            icon: Building2,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? 'bg-amber-400 text-stone-950 shadow-sm ring-1 ring-amber-500'
                  : 'bg-white text-stone-600 hover:bg-stone-50 border border-stone-200'
              }`}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                  isActive ? 'bg-stone-900 text-white' : 'bg-stone-200 text-stone-700'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* MAIN CONTENT CARD */}
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-5 sm:p-6">
        {/* ===================================================================
            TAB 1: HIERARCHICAL ACCOUNTING (PROFESSOR -> BOOKS -> STUDENTS)
           =================================================================== */}
        {activeTab === 'accounting' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-200">
              <div>
                <h2 className="text-lg font-black text-stone-900 flex items-center gap-2">
                  <Layers className="w-5 h-5 text-amber-600" />
                  <span>
                    {isAr
                      ? 'الوضعية المحاسباتية الهرمية: الأستاذ ← الكتب ← الطلبة المقتنون'
                      : 'Comptabilité Hiérarchique : Enseignant → Livres → Étudiants Acquéreurs'}
                  </span>
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  {isAr
                    ? 'اضغط على أي أستاذ لعرض كتبه المفصلة، ثم اضغط على أي كتاب لفتح لائحة طلبته المقتنين.'
                    : 'Cliquez sur un enseignant pour détailler ses livres, puis cliquez sur un livre pour ouvrir ses étudiants acquéreurs.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddProfOpen(true)}
                className="px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl cursor-pointer flex items-center gap-1.5 self-start sm:self-center"
              >
                <UserPlus size={14} className="text-amber-400" />
                <span>{isAr ? '+ إضافة أستاذ جديد' : '+ Ajouter un Enseignant'}</span>
              </button>
            </div>

            {/* Color Legend: Professor Direct 100% vs Platform Account */}
            <div className="flex flex-wrap items-center gap-3 p-3 bg-stone-50 border border-stone-200 rounded-xl text-xs">
              <span className="font-black text-stone-700">
                {isAr ? 'دليل الألوان (نمط التحصيل):' : 'Légende des modes d\'encaissement :'}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-900 border border-indigo-300 font-bold">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" />
                {isAr ? 'بنفسجي: تحصيل مباشر لحساب الأستاذ (100%) — مدين للمنصة بـ 20%' : 'Violet : Compte Direct Prof (100%) — Doit 20% à la Plateforme'}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                {isAr ? 'أخضر: تحصيل عبر حساب المنصة — المنصة تحوّل له 80%' : 'Vert : Compte Plateforme — Plateforme vire 80% au Prof'}
              </span>
            </div>

            {professorAccountingTree.length === 0 ? (
              <div className="py-12 text-center text-stone-400 text-xs">
                {isAr ? 'لا يوجد أساتذة مسجلون حالياً.' : 'Aucun enseignant enregistré.'}
              </div>
            ) : (
              <div className="space-y-4">
                {professorAccountingTree.map((node) => {
                  const p = node.professor;
                  const isProfExpanded = Boolean(expandedProfIds[p.id]);
                  const isSuspended = p.status === 'suspended';
                  const isDirectMode = p.collectionMode === 'professor_direct';

                  return (
                    <div
                      key={p.id}
                      className={`rounded-2xl border-2 transition-all overflow-hidden ${
                        isDirectMode
                          ? isProfExpanded
                            ? 'border-indigo-500 shadow-md bg-white'
                            : 'border-indigo-300 hover:border-indigo-400 bg-indigo-50/30'
                          : isProfExpanded
                            ? 'border-emerald-500 shadow-md bg-white'
                            : 'border-emerald-200 hover:border-emerald-400 bg-emerald-50/20'
                      }`}
                    >
                      {/* LEVEL 1: PROFESSOR SUMMARY ROW */}
                      <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="flex items-start gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedProfIds((prev) => ({ ...prev, [p.id]: !prev[p.id] }))
                            }
                            className={`mt-0.5 p-2 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                              isProfExpanded
                                ? 'bg-amber-400 text-stone-950 border-amber-500'
                                : 'bg-white text-stone-700 border-stone-300 hover:bg-amber-50'
                            }`}
                            title={isAr ? 'عرض/إخفاء تفصيل الكتب' : 'Afficher/Masquer les livres'}
                          >
                            {isProfExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                          </button>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm sm:text-base font-black text-stone-900">
                                {p.fullName}
                              </h3>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                                  isDirectMode
                                    ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                                    : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                }`}
                              >
                                {isDirectMode
                                  ? isAr
                                    ? '🟣 حساب الأستاذ المباشر (100% ← 20% للمنصة)'
                                    : '🟣 Compte Direct Prof (100% → 20% Plateforme)'
                                  : isAr
                                  ? '🟢 حساب المنصة (80% للأستاذ)'
                                  : '🟢 Compte Plateforme (80% Prof)'}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  isSuspended
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-stone-100 text-stone-700'
                                }`}
                              >
                                {isSuspended ? (isAr ? 'مجمّد' : 'Suspendu') : isAr ? 'نشط' : 'Actif'}
                              </span>
                            </div>
                            <div className="text-[11px] text-stone-500 mt-0.5">
                              {p.email} · {p.faculty || '-'}
                              {p.bankRib ? ` · RIB: ${p.bankRib}` : ''}
                            </div>
                          </div>
                        </div>

                        {/* Professor Global Accounting Numbers */}
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                          <div className="px-3 py-2 bg-white rounded-xl border border-stone-200">
                            <div className="text-[10px] text-stone-500">
                              {isAr ? 'الكتب / المبيعات' : 'Livres / Ventes'}
                            </div>
                            <div className="font-mono font-black text-stone-900">
                              {node.booksCount} / {node.salesCount}
                            </div>
                          </div>
                          <div className="px-3 py-2 bg-white rounded-xl border border-stone-200">
                            <div className="text-[10px] text-stone-500">{isAr ? 'الخام (100%)' : 'Brut (100%)'}</div>
                            <div className="font-mono font-black text-stone-900">
                              {node.grossMAD.toFixed(2)} DH
                            </div>
                          </div>
                          <div className="px-3 py-2 bg-blue-50/70 rounded-xl border border-blue-200">
                            <div className="text-[10px] text-blue-800 font-bold">
                              {isAr ? 'نصيب الأستاذ (80%)' : 'Auteur (80%)'}
                            </div>
                            <div className="font-mono font-black text-blue-800">
                              {node.royaltiesMAD.toFixed(2)} DH
                            </div>
                          </div>
                          <div className="px-3 py-2 bg-amber-50 rounded-xl border border-amber-300">
                            <div className="text-[10px] text-amber-900 font-bold">
                              {isAr ? 'نصيب المنصة (20%)' : 'Plateforme (20%)'}
                            </div>
                            <div className="font-mono font-black text-amber-900">
                              {node.platformShareMAD.toFixed(2)} DH
                            </div>
                          </div>
                          <div className={`px-3 py-2 rounded-xl border ${
                            isDirectMode
                              ? 'bg-indigo-50/80 border-indigo-300'
                              : 'bg-emerald-50/70 border-emerald-200'
                          }`}>
                            <div className={`text-[10px] font-bold ${isDirectMode ? 'text-indigo-900' : 'text-emerald-800'}`}>
                              {isDirectMode
                                ? (isAr ? 'مستحق للمنصة (20%)' : 'Dû à la Plateforme (20%)')
                                : (isAr ? 'المتبقي للصرف للأستاذ' : 'Reste à Virer')}
                            </div>
                            <div className={`font-mono font-black ${isDirectMode ? 'text-indigo-900' : 'text-emerald-800'}`}>
                              {(isDirectMode ? node.platformShareMAD : node.pendingMAD).toFixed(2)} DH
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Professor Controls Bar */}
                      <div className="px-4 py-2.5 bg-stone-50 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedProfIds((prev) => ({ ...prev, [p.id]: !prev[p.id] }))
                          }
                          className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 font-black rounded-lg cursor-pointer flex items-center gap-1.5"
                        >
                          <BookOpen size={13} />
                          <span>
                            {isProfExpanded
                              ? isAr
                                ? `إخفاء تفصيل الكتب (${node.booksCount})`
                                : `Masquer les livres (${node.booksCount})`
                              : isAr
                              ? `فتح تفصيل الكتب (${node.booksCount})`
                              : `Détail par livres (${node.booksCount})`}
                          </span>
                        </button>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPayoutModalProf(p);
                              setPayoutAmount(Math.round(isDirectMode ? node.platformShareMAD : node.pendingMAD));
                            }}
                            className={`px-2.5 py-1.5 border rounded-lg font-bold flex items-center gap-1 cursor-pointer ${
                              isDirectMode
                                ? 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-700'
                                : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200'
                            }`}
                          >
                            <DollarSign size={12} />
                            <span>
                              {isDirectMode
                                ? (isAr ? 'تسجيل استلام 20% من الأستاذ' : 'Encaisser 20% du Prof')
                                : (isAr ? 'تسجيل تحويل للأستاذ' : 'Virer')}
                            </span>
                          </button>

                          {!p.isAutoDerived && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleUserStatus('professors', p.id, p.status || 'active')}
                                className={`px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 cursor-pointer ${
                                  isSuspended
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300'
                                }`}
                              >
                                {isSuspended ? <CheckCircle size={12} /> : <Ban size={12} />}
                                <span>{isSuspended ? (isAr ? 'تنشيط' : 'Activer') : isAr ? 'تجميد' : 'Geler'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDeleteItem('prof', p.id)}
                                className="px-2.5 py-1.5 text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                                title={isAr ? 'حذف الأستاذ نهائياً' : 'Supprimer cet enseignant'}
                              >
                                <Trash2 size={13} />
                                <span>{isAr ? 'حذف أستاذ' : 'Supprimer'}</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* LEVEL 2: PROFESSOR'S BOOKS BREAKDOWN */}
                      {isProfExpanded && (
                        <div className="p-4 bg-white border-t border-amber-200 space-y-3">
                          {node.booksBreakdown.length === 0 ? (
                            <div className="p-4 text-center text-xs text-stone-400 bg-stone-50 rounded-xl">
                              {isAr ? 'لا توجد كتب مسجلة لهذا الأستاذ بعد.' : 'Aucun livre enregistré pour cet enseignant.'}
                            </div>
                          ) : (
                            node.booksBreakdown.map((bk) => {
                              const isBookExpanded = Boolean(expandedBookKeys[bk.bookKey]);
                              return (
                                <div
                                  key={bk.bookKey}
                                  className="rounded-xl border border-stone-200 bg-stone-50/60 overflow-hidden"
                                >
                                  <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedBookKeys((prev) => ({
                                            ...prev,
                                            [bk.bookKey]: !prev[bk.bookKey],
                                          }))
                                        }
                                        className={`p-1.5 rounded-lg border cursor-pointer shrink-0 ${
                                          isBookExpanded
                                            ? 'bg-emerald-600 text-white border-emerald-600'
                                            : 'bg-white text-stone-700 border-stone-300'
                                        }`}
                                      >
                                        {isBookExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                      </button>
                                      <div className="min-w-0">
                                        <div className="font-black text-stone-900 text-xs sm:text-sm truncate">
                                          📘 {bk.title}
                                        </div>
                                        <div className="text-[11px] text-stone-500">
                                          {isAr ? `سعر النسخة: ${bk.unitPrice} درهم` : `Prix unitaire : ${bk.unitPrice} DH`} ·{' '}
                                          {bk.inCatalog
                                            ? isAr
                                              ? 'منشور بالمعرض'
                                              : 'Publié'
                                            : isAr
                                            ? 'سجل مبيعات'
                                            : 'Historique ventes'}
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                      <span className="px-2.5 py-1 bg-white border border-stone-200 rounded-lg font-mono font-bold text-stone-800">
                                        {bk.salesCount} {isAr ? 'مقتنٍ' : 'ventes'}
                                      </span>
                                      <span className="px-2.5 py-1 bg-white border border-stone-200 rounded-lg font-mono font-bold text-stone-900">
                                        100%: {bk.grossMAD.toFixed(2)} DH
                                      </span>
                                      <span className="px-2.5 py-1 bg-blue-50 border border-blue-200 rounded-lg font-mono font-bold text-blue-800">
                                        80%: {bk.authorPartMAD.toFixed(2)} DH
                                      </span>
                                      <span className="px-2.5 py-1 bg-amber-50 border border-amber-300 rounded-lg font-mono font-bold text-amber-900">
                                        20%: {bk.platformPartMAD.toFixed(2)} DH
                                      </span>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedBookKeys((prev) => ({
                                            ...prev,
                                            [bk.bookKey]: !prev[bk.bookKey],
                                          }))
                                        }
                                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1"
                                      >
                                        <GraduationCap size={13} />
                                        <span>
                                          {isBookExpanded
                                            ? isAr
                                              ? 'إغلاق الطلبة'
                                              : 'Fermer étudiants'
                                            : isAr
                                            ? `الطلبة المقتنون (${bk.salesCount})`
                                            : `Étudiants (${bk.salesCount})`}
                                        </span>
                                      </button>
                                    </div>
                                  </div>

                                  {/* LEVEL 3: BOOK'S PURCHASING STUDENTS TABLE */}
                                  {isBookExpanded && (
                                    <div className="border-t border-stone-200 bg-white overflow-x-auto">
                                      <table
                                        className={`w-full text-xs border-collapse ${
                                          isAr ? 'text-right' : 'text-left'
                                        }`}
                                      >
                                        <thead>
                                          <tr className="bg-stone-100 text-stone-600 border-b border-stone-200">
                                            <th className="p-2.5 w-8">#</th>
                                            <th className="p-2.5">{isAr ? 'الطالب المقتني' : 'Étudiant'}</th>
                                            <th className="p-2.5">{isAr ? 'البريد والهاتف' : 'Contact'}</th>
                                            <th className="p-2.5">{isAr ? 'تاريخ الاقتناء' : 'Date'}</th>
                                            <th className="p-2.5">{isAr ? 'المبلغ (100%)' : 'Montant'}</th>
                                            <th className="p-2.5">{isAr ? 'الأستاذ (80%)' : 'Auteur (80%)'}</th>
                                            <th className="p-2.5">{isAr ? 'المنصة (20%)' : 'Plateforme (20%)'}</th>
                                            <th className="p-2.5">{isAr ? 'تحكم سريع' : 'Actions'}</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-stone-100">
                                          {bk.buyers.length === 0 ? (
                                            <tr>
                                              <td colSpan={8} className="p-4 text-center text-stone-400">
                                                {isAr ? 'لا يوجد طلبة مقتنون لهذا الكتاب بعد.' : 'Aucun étudiant acquéreur.'}
                                              </td>
                                            </tr>
                                          ) : (
                                            bk.buyers.map((buyer, idx) => (
                                              <tr key={buyer.drmDocId} className="hover:bg-amber-50/40">
                                                <td className="p-2.5 font-mono text-stone-400">{idx + 1}</td>
                                                <td className="p-2.5 font-bold text-stone-900">
                                                  {buyer.studentName}
                                                  {buyer.singleUse && (
                                                    <span className="mx-1.5 px-1.5 py-0.5 text-[9px] rounded bg-amber-100 text-amber-900 border border-amber-300">
                                                      {isAr ? 'قن فردي' : 'Code unique'}
                                                    </span>
                                                  )}
                                                </td>
                                                <td className="p-2.5">
                                                  <div className="font-mono text-[11px] text-stone-700" dir="ltr">
                                                    {buyer.studentEmail}
                                                  </div>
                                                  {buyer.studentPhone && (
                                                    <div className="font-mono text-[10px] text-emerald-700" dir="ltr">
                                                      {buyer.studentPhone}
                                                    </div>
                                                  )}
                                                </td>
                                                <td className="p-2.5 font-mono text-[11px] text-stone-600">
                                                  {formatDate(buyer.date)}
                                                </td>
                                                <td className="p-2.5 font-mono font-bold text-stone-900">
                                                  {buyer.price.toFixed(2)} DH
                                                </td>
                                                <td className="p-2.5 font-mono font-bold text-blue-700">
                                                  {buyer.authorPart.toFixed(2)} DH
                                                </td>
                                                <td className="p-2.5 font-mono font-bold text-amber-800">
                                                  {buyer.platformPart.toFixed(2)} DH
                                                </td>
                                                <td className="p-2.5">
                                                  <div className="flex items-center gap-1">
                                                    {buyer.receiptUrl && (
                                                      <a
                                                        href={buyer.receiptUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded text-[10px] font-bold"
                                                      >
                                                        🧾
                                                      </a>
                                                    )}
                                                    <button
                                                      type="button"
                                                      onClick={() => handleToggleDrmStatus(buyer.drmDocId, 'active')}
                                                      className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-[10px] font-bold cursor-pointer"
                                                      title={isAr ? 'إلغاء الرخصة (ينعكس فوراً عند الأستاذ)' : 'Révoquer'}
                                                    >
                                                      {isAr ? 'إلغاء' : 'Révoquer'}
                                                    </button>
                                                    <button
                                                      type="button"
                                                      onClick={() => handleDeleteItem('drm', buyer.drmDocId)}
                                                      className="p-1 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded cursor-pointer"
                                                      title={isAr ? 'حذف نهائي' : 'Supprimer'}
                                                    >
                                                      <Trash2 size={12} />
                                                    </button>
                                                  </div>
                                                </td>
                                              </tr>
                                            ))
                                          )}
                                        </tbody>
                                      </table>
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ===================================================================
            TAB 2: UNIFIED MERGED TAB (LICENCES DRM + COMPTE COMMERCIAL)
            WITH MULTI-COLUMN FILTERS & ACQUISITION DATE FILTERING
           =================================================================== */}
        {activeTab === 'unified_ops' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-stone-900">
                  {isAr
                    ? 'التراخيص والتحصيل المالي الموحّد (Licences DRM & Encaissements)'
                    : 'Gestion Unifiée : Licences DRM & Encaissements Commerciaux'}
                </h2>
                <p className="text-xs text-stone-500">
                  {isAr
                    ? 'جدول موحد يجمع المفاتيح والوصولات مع فلترة متعددة لكل عمود وحسب تاريخ الاقتناء.'
                    : 'Vue unifiée regroupant clés DRM, reçus de paiement, validation rapide et filtres multi-colonnes par date.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFilterDateFrom('');
                  setFilterDateTo('');
                  setFilterStudent('');
                  setFilterBook('ALL');
                  setFilterProf('ALL');
                  setFilterStatus('ALL');
                  setFilterKeyOrType('');
                  setFilterReceiptType('ALL');
                }}
                className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-xl cursor-pointer self-start sm:self-center"
              >
                {isAr ? 'إعادة ضبط الفلاتر' : 'Réinitialiser les filtres'}
              </button>
            </div>

            {/* MULTI-COLUMN FILTER PANEL (Date Range + Presets + Every Column) */}
            <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl space-y-3 text-xs">
              {/* Row 1: Acquisition Date Range + Quick Presets */}
              <div className="flex flex-wrap items-center gap-2.5 pb-3 border-b border-stone-200">
                <div className="flex items-center gap-1.5 font-bold text-stone-800">
                  <Calendar size={14} className="text-amber-600" />
                  <span>{isAr ? 'تاريخ الاقتناء:' : 'Date d\'acquisition :'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-stone-500">{isAr ? 'من' : 'Du'}</span>
                  <input
                    type="date"
                    value={filterDateFrom}
                    onChange={(e) => setFilterDateFrom(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg text-xs font-mono"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-stone-500">{isAr ? 'إلى' : 'Au'}</span>
                  <input
                    type="date"
                    value={filterDateTo}
                    onChange={(e) => setFilterDateTo(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg text-xs font-mono"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {[
                    { id: 'all' as const, label: isAr ? 'كل التواريخ' : 'Tout' },
                    { id: 'today' as const, label: isAr ? 'اليوم' : "Aujourd'hui" },
                    { id: '7d' as const, label: isAr ? 'آخر 7 أيام' : '7 jours' },
                    { id: 'month' as const, label: isAr ? 'هذا الشهر' : 'Ce mois' },
                  ].map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => applyQuickDatePreset(pr.id)}
                      className="px-2.5 py-1 bg-white hover:bg-amber-50 border border-stone-300 rounded-lg text-[11px] font-bold text-stone-700 cursor-pointer"
                    >
                      {pr.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setSortDateDesc((prev) => !prev)}
                  className="px-2.5 py-1.5 bg-stone-900 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <ArrowUpDown size={12} />
                  <span>
                    {sortDateDesc
                      ? isAr
                        ? 'الأحدث أولاً'
                        : 'Plus récents'
                      : isAr
                      ? 'الأقدم أولاً'
                      : 'Plus anciens'}
                  </span>
                </button>
              </div>

              {/* Row 2: Column-by-Column Multi Filters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                <div className="relative">
                  <Search size={13} className="text-stone-400 absolute right-2.5 rtl:right-2.5 ltr:left-2.5 ltr:right-auto top-2.5" />
                  <input
                    type="text"
                    value={filterStudent}
                    onChange={(e) => setFilterStudent(e.target.value)}
                    placeholder={isAr ? 'فلترة الطالب (الاسم/البريد/الهاتف)' : 'Filtrer étudiant...'}
                    className="w-full pr-8 pl-2.5 ltr:pl-8 ltr:pr-2.5 py-2 bg-white border border-stone-300 rounded-xl text-xs"
                  />
                </div>

                <select
                  value={filterBook}
                  onChange={(e) => setFilterBook(e.target.value)}
                  className="px-2.5 py-2 bg-white border border-stone-300 rounded-xl text-xs font-semibold"
                >
                  <option value="ALL">{isAr ? 'كل الكتب' : 'Tous les livres'}</option>
                  {unifiedBookOptions.map((title) => (
                    <option key={title} value={title}>
                      {title}
                    </option>
                  ))}
                </select>

                <select
                  value={filterProf}
                  onChange={(e) => setFilterProf(e.target.value)}
                  className="px-2.5 py-2 bg-white border border-stone-300 rounded-xl text-xs font-semibold"
                >
                  <option value="ALL">{isAr ? 'كل الأساتذة' : 'Tous les enseignants'}</option>
                  {unifiedProfOptions.map((prof) => (
                    <option key={prof} value={prof}>
                      {prof}
                    </option>
                  ))}
                </select>

                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="px-2.5 py-2 bg-white border border-stone-300 rounded-xl text-xs font-semibold"
                >
                  <option value="ALL">{isAr ? 'كل الحالات' : 'Tous les statuts'}</option>
                  <option value="active">{isAr ? 'نشط (Actif)' : 'Actif'}</option>
                  <option value="pending">{isAr ? 'قيد المراجعة (En attente)' : 'En attente'}</option>
                  <option value="unused_code">{isAr ? 'قن فردي جاهز (غير مستعمل)' : 'Code unique prêt'}</option>
                  <option value="revoked">{isAr ? 'ملغى (Révoqué)' : 'Révoqué'}</option>
                </select>

                <select
                  value={filterReceiptType}
                  onChange={(e) => setFilterReceiptType(e.target.value as any)}
                  className="px-2.5 py-2 bg-white border border-stone-300 rounded-xl text-xs font-semibold"
                >
                  <option value="ALL">{isAr ? 'الكل (وصل + قن فردي)' : 'Tous types'}</option>
                  <option value="with_receipt">{isAr ? 'بوصل أداء Cash Plus' : 'Avec reçu Cash Plus'}</option>
                  <option value="single_use">{isAr ? 'قن فردي (استعمال واحد)' : 'Codes usage unique'}</option>
                </select>

                <input
                  type="text"
                  value={filterKeyOrType}
                  onChange={(e) => setFilterKeyOrType(e.target.value)}
                  placeholder={isAr ? 'بحث بكود الترخيص...' : 'Filtrer clé DRM...'}
                  className="px-2.5 py-2 bg-white border border-stone-300 rounded-xl text-xs font-mono"
                />
              </div>

              {/* Filtered Totals Strip */}
              <div className="pt-2 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 text-stone-600 font-semibold">
                  <Filter size={13} className="text-amber-600" />
                  <span>
                    {isAr
                      ? `النتائج المطابقة: ${filteredOpsTotals.totalRows} سجل (${filteredOpsTotals.activeCount} مفعّل)`
                      : `Résultats filtrés : ${filteredOpsTotals.totalRows} ligne(s) (${filteredOpsTotals.activeCount} actives)`}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 font-mono font-bold">
                  <span className="text-stone-900">100%: {filteredOpsTotals.gross.toFixed(2)} DH</span>
                  <span className="text-blue-700">80%: {filteredOpsTotals.author.toFixed(2)} DH</span>
                  <span className="text-amber-800">20%: {filteredOpsTotals.platform.toFixed(2)} DH</span>
                </div>
              </div>
            </div>

            {/* Unified Table */}
            <div className="overflow-x-auto">
              <table className={`w-full text-xs border-collapse ${isAr ? 'text-right' : 'text-left'}`}>
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-900 text-stone-200">
                    <th className="p-3">{isAr ? 'تاريخ الاقتناء' : 'DATE'}</th>
                    <th className="p-3">{isAr ? 'الطالب' : 'ÉTUDIANT'}</th>
                    <th className="p-3">{isAr ? 'الكتاب والأستاذ' : 'LIVRE & AUTEUR'}</th>
                    <th className="p-3">{isAr ? 'المبلغ (100% / 80% / 20%)' : 'MONTANT & PARTAGE'}</th>
                    <th className="p-3">{isAr ? 'كود DRM' : 'CLÉ DRM'}</th>
                    <th className="p-3">{isAr ? 'الوصل' : 'REÇU'}</th>
                    <th className="p-3">{isAr ? 'الحالة' : 'ÉTAT'}</th>
                    <th className="p-3">{isAr ? 'الإجراءات' : 'ACTIONS'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredUnifiedOps.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-stone-400">
                        {isAr ? 'لا توجد عمليات مطابقة لمعايير الفلترة.' : 'Aucune opération trouvée pour ces filtres.'}
                      </td>
                    </tr>
                  ) : (
                    filteredUnifiedOps.map((r) => {
                      const isRevoked = r.status === 'revoked';
                      const isPending = r.status === 'pending';
                      const isUnused = r.status === 'unused_code';

                      return (
                        <tr
                          key={r.rowId}
                          className={`hover:bg-stone-50 ${
                            isRevoked ? 'bg-rose-50/40' : isPending ? 'bg-amber-50/30' : ''
                          }`}
                        >
                          <td className="p-3 font-mono text-stone-600 whitespace-nowrap">
                            {formatDate(r.dateVal)}
                          </td>
                          <td className="p-3">
                            <div className="font-bold text-stone-900">{r.studentName}</div>
                            <div className="text-[11px] text-stone-500 font-mono" dir="ltr">
                              {r.studentEmail}
                            </div>
                            {r.studentPhone && (
                              <div className="text-[10px] text-emerald-700 font-mono" dir="ltr">
                                {r.studentPhone}
                              </div>
                            )}
                          </td>
                          <td className="p-3">
                            <div className="font-bold text-stone-900">{r.bookTitle}</div>
                            <div className="text-[11px] text-stone-500">{r.bookAuthor}</div>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <div className="font-mono font-black text-stone-900">{r.price} DH</div>
                            <div className="text-[10px] font-mono">
                              <span className="text-blue-700 font-bold">80%: {r.authorPart.toFixed(1)}</span> ·{' '}
                              <span className="text-amber-800 font-bold">20%: {r.platformPart.toFixed(1)}</span>
                            </div>
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-1">
                              <span className="font-mono text-amber-800 font-bold select-all text-[11px]">
                                {r.drmKey}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyCode(r.drmKey)}
                                className="p-1 text-stone-400 hover:text-stone-900 cursor-pointer"
                                title="Copier"
                              >
                                {copiedCodeId === r.drmKey ? (
                                  <Check size={12} className="text-emerald-600" />
                                ) : (
                                  <Copy size={12} />
                                )}
                              </button>
                            </div>
                            {r.singleUse && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9px] font-bold border border-amber-300">
                                {isAr ? 'جهاز واحد · استعمال واحد' : '1 Appareil · 1 Usage'}
                              </span>
                            )}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            {r.receiptUrl ? (
                              <a
                                href={r.receiptUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-[11px] font-bold"
                              >
                                <ExternalLink size={11} />
                                <span>{isAr ? 'الوصل 🧾' : 'Reçu 🧾'}</span>
                              </a>
                            ) : (
                              <span className="text-stone-400 text-[11px]">-</span>
                            )}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                isRevoked
                                  ? 'bg-rose-100 text-rose-800'
                                  : isPending
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                  : isUnused
                                  ? 'bg-sky-100 text-sky-900 border border-sky-300'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {isRevoked
                                ? isAr
                                  ? 'ملغى'
                                  : 'Révoqué'
                                : isPending
                                ? isAr
                                  ? 'قيد المراجعة'
                                  : 'En attente'
                                : isUnused
                                ? isAr
                                  ? 'قن جاهز'
                                  : 'Code prêt'
                                : isAr
                                ? 'نشط ✓'
                                : 'Actif ✓'}
                            </span>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <div className="flex items-center gap-1">
                              {r.drmDocId && !isUnused && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleDrmStatus(r.drmDocId, r.status)}
                                  className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                                    isPending
                                      ? 'bg-amber-500 hover:bg-amber-400 text-stone-950 font-black'
                                      : isRevoked
                                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                      : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                                  }`}
                                >
                                  {isPending ? (
                                    <>
                                      <CheckCircle size={12} />
                                      <span>{isAr ? 'تفعيل' : 'Valider'}</span>
                                    </>
                                  ) : isRevoked ? (
                                    <>
                                      <CheckCircle size={12} />
                                      <span>{isAr ? 'إعادة تفعيل' : 'Réactiver'}</span>
                                    </>
                                  ) : (
                                    <>
                                      <Ban size={12} />
                                      <span>{isAr ? 'إلغاء' : 'Révoquer'}</span>
                                    </>
                                  )}
                                </button>
                              )}

                              {r.studentPhone && (
                                <a
                                  href={`https://wa.me/${r.studentPhone.replace(/[^0-9]/g, '')}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="p-1.5 text-emerald-600 hover:bg-emerald-50 border border-emerald-200 rounded-lg"
                                  title="WhatsApp"
                                >
                                  <Phone size={13} />
                                </a>
                              )}

                              <button
                                type="button"
                                onClick={() => handleDeleteItem('unified', r.drmDocId || '', r.orderDocId)}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer"
                                title={isAr ? 'حذف نهائي' : 'Supprimer définitivement'}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================================================================
            TAB 3: LIVRES & POLYCOPIÉS (WITH ADD BOOK + DELETE BOOK)
           =================================================================== */}
        {activeTab === 'livres' && (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold">
                  {isAr ? 'إدارة الكتب والمطبوعات المنشورة' : 'Inventaire des Polycopiés et Manuels'}
                </h2>
                <p className="text-xs text-stone-500">
                  {isAr ? 'إضافة كتب جديدة أو حذف الكتب من المعرض العام.' : 'Ajoutez ou supprimez les ouvrages du catalogue.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!newBookAuthor && displayProfessors.length > 0) {
                    setNewBookAuthor(displayProfessors[0].fullName);
                  }
                  setIsAddBookOpen(true);
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl cursor-pointer flex items-center gap-1.5 self-start sm:self-center"
              >
                <Plus size={15} />
                <span>{isAr ? '+ إضافة كتاب جديد' : '+ Ajouter un Livre'}</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className={`w-full text-xs border-collapse ${isAr ? 'text-right' : 'text-left'}`}>
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                    <th className="p-3">{isAr ? 'عنوان الكتاب' : 'TITRE'}</th>
                    <th className="p-3">{isAr ? 'الكلية / السداسي' : 'FACULTÉ / SEMESTRE'}</th>
                    <th className="p-3">{isAr ? 'الأستاذ المؤلف' : 'ENSEIGNANT'}</th>
                    <th className="p-3">{isAr ? 'السعر' : 'PRIX'}</th>
                    <th className="p-3">{isAr ? 'إجراء' : 'ACTIONS'}</th>
                  </tr>
                </thead>
                <tbody>
                  {displayBooks.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-stone-400">
                        {isAr ? 'لا توجد كتب منشورة حالياً' : 'Aucun livre enregistré'}
                      </td>
                    </tr>
                  ) : (
                    displayBooks.map((b) => (
                      <tr key={b.id} className="border-b border-stone-100 hover:bg-stone-50">
                        <td className="p-3 font-bold text-stone-900">{b.title}</td>
                        <td className="p-3">
                          {b.facultyLabel || b.faculty || '-'} · {b.semester || 'S1'}
                        </td>
                        <td className="p-3">{b.author || '-'}</td>
                        <td className="p-3 font-mono font-bold text-emerald-700">
                          {b.priceMAD ?? b.price ?? 0} DH
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => handleDeleteItem('book', b.id)}
                            className="px-2.5 py-1.5 text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 size={13} />
                            <span>{isAr ? 'حذف كتاب' : 'Supprimer'}</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================================================================
            TAB 4: COMPTES DES ÉTUDIANTS (SYNCED LIVE WITH PROFESSOR PORTAL)
           =================================================================== */}
        {activeTab === 'students' && (
          <div>
            <div className="mb-4">
              <h2 className="text-lg font-bold">
                {isAr ? 'حسابات الطلبة النشطين (مرتبطة لحظياً ببروفايل الأستاذ)' : 'Comptes des Étudiants Actifs'}
              </h2>
              <p className="text-xs text-stone-500">
                {isAr
                  ? 'أي تعديل أو تجميد أو حذف لطالب هنا ينعكس تلقائياً في لائحة الطلبة والمحاسبة لدى الأستاذ.'
                  : 'Toute modification, suspension ou suppression est immédiatement synchronisée avec le profil enseignant.'}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className={`w-full text-xs border-collapse ${isAr ? 'text-right' : 'text-left'}`}>
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                    <th className="p-3">{isAr ? 'الطالب' : 'ÉTUDIANT'}</th>
                    <th className="p-3">{isAr ? 'البريد الإلكتروني' : 'EMAIL'}</th>
                    <th className="p-3">{isAr ? 'الهاتف / واتساب' : 'TÉLÉPHONE'}</th>
                    <th className="p-3">{isAr ? 'الكتب المفعّلة' : 'LIVRES ACTIFS'}</th>
                    <th className="p-3">{isAr ? 'الحالة' : 'STATUT'}</th>
                    <th className="p-3">{isAr ? 'التحكم' : 'ACTIONS'}</th>
                  </tr>
                </thead>
                <tbody>
                  {activeStudentsWithKeys.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-stone-400">
                        {isAr ? 'لا يوجد طلبة نشطون حالياً' : 'Aucun étudiant actif'}
                      </td>
                    </tr>
                  ) : (
                    activeStudentsWithKeys.map((s) => {
                      const isSuspended = s.status === 'suspended';
                      return (
                        <tr
                          key={s.id}
                          className={`border-b border-stone-100 hover:bg-stone-50 ${
                            isSuspended ? 'bg-amber-50/40' : ''
                          }`}
                        >
                          <td className="p-3 font-bold text-stone-900">{s.fullName || s.name || 'Étudiant'}</td>
                          <td className="p-3 font-mono text-stone-700" dir="ltr">
                            {s.email || '-'}
                          </td>
                          <td className="p-3 font-mono text-emerald-700" dir="ltr">
                            {s.phone || '-'}
                          </td>
                          <td className="p-3">
                            <span className="inline-flex items-center gap-1 font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                              {s.keys?.length || 1} {isAr ? 'رخصة' : 'licence(s)'}
                            </span>
                            {s.acquiredBookTitles?.length > 0 && (
                              <div className="text-[11px] text-stone-600 mt-1 max-w-xs truncate">
                                📘 {s.acquiredBookTitles.join(', ')}
                              </div>
                            )}
                          </td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                isSuspended ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {isSuspended ? (isAr ? 'مجمّد' : 'Suspendu') : isAr ? 'نشط' : 'Actif'}
                            </span>
                          </td>
                          <td className="p-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                onClick={() => {
                                  setEditingStudent(s);
                                  setEditStudentName(s.fullName || s.name || '');
                                  setEditStudentEmail(s.email && s.email !== '-' ? s.email : '');
                                  setEditStudentPhone(s.phone || '');
                                }}
                                className="px-2 py-1 bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-300 rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Edit2 size={12} />
                                <span>{isAr ? 'تعديل' : 'Modifier'}</span>
                              </button>

                              <button
                                onClick={() =>
                                  handleToggleUserStatus('students', s.docId || s.id, s.status || 'active', s)
                                }
                                className={`px-2 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer ${
                                  isSuspended
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300'
                                }`}
                              >
                                {isSuspended ? <CheckCircle size={12} /> : <Ban size={12} />}
                                <span>{isSuspended ? (isAr ? 'تنشيط' : 'Activer') : isAr ? 'تجميد' : 'Geler'}</span>
                              </button>

                              <button
                                onClick={() =>
                                  handleResetStudentDevice(s.docId || s.id, s.email, s.fullName || s.name)
                                }
                                className="px-2 py-1 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-300 rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw size={12} />
                                <span>{isAr ? 'تصفير الجهاز' : 'Reset'}</span>
                              </button>

                              <button
                                onClick={() => handleDeleteItem('student', s.docId || s.id)}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer"
                                title={isAr ? 'حذف نهائي' : 'Supprimer'}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================================================================
            TAB 5: RELEVÉ DES VIREMENTS
           =================================================================== */}
        {activeTab === 'virements' && (
          <div>
            <h2 className="text-lg font-bold mb-4">
              {isAr ? 'سجل التحويلات البنكية للأساتذة' : 'Relevé des Virements Bancaires aux Enseignants'}
            </h2>
            <div className="overflow-x-auto">
              <table className={`w-full text-xs border-collapse ${isAr ? 'text-right' : 'text-left'}`}>
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                    <th className="p-3">{isAr ? 'التاريخ' : 'DATE'}</th>
                    <th className="p-3">{isAr ? 'الأستاذ المستفيد' : 'ENSEIGNANT'}</th>
                    <th className="p-3">{isAr ? 'المبلغ المحوّل' : 'MONTANT'}</th>
                    <th className="p-3">{isAr ? 'المرجع البنكي' : 'RÉFÉRENCE'}</th>
                    <th className="p-3">RIB</th>
                  </tr>
                </thead>
                <tbody>
                  {payouts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-stone-400">
                        {isAr ? 'لا توجد تحويلات مسجلة بعد.' : 'Aucun virement enregistré.'}
                      </td>
                    </tr>
                  ) : (
                    payouts.map((pay) => (
                      <tr key={pay.id} className="border-b border-stone-100">
                        <td className="p-3 font-mono">{formatDate(pay.date || pay.createdAt)}</td>
                        <td className="p-3 font-bold">{pay.professorName}</td>
                        <td className="p-3 font-mono font-bold text-emerald-700">
                          +{Number(pay.amountMAD).toFixed(2)} DH
                        </td>
                        <td className="p-3 font-mono text-amber-800 font-bold">{pay.reference || '-'}</td>
                        <td className="p-3 font-mono text-stone-500">{pay.bankRib || '-'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================================================================
            TAB 6: FACULTIES
           =================================================================== */}
        {activeTab === 'faculties' && (
          <div>
            <h2 className="text-lg font-bold mb-2">
              {isAr ? 'الجامعات والكليات المغربية المعتمدة' : 'Universités & Facultés Partenaires'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
              {UNIVERSITIES_DATABASE.map((u) => (
                <div key={u.code} className="p-3.5 bg-stone-50 border border-stone-200 rounded-xl text-xs">
                  <div className="font-black text-stone-900">
                    {u.code} · {isAr ? u.nameAr || u.nameFr : u.nameFr}
                  </div>
                  <div className="text-[11px] text-stone-500 mt-1">
                    {u.faculties.length} {isAr ? 'كلية / مؤسسة' : 'établissements'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          MODAL 1: ADD PROFESSOR (+ إضافة أستاذ)
         ===================================================================== */}
      {isAddProfOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 border border-stone-200 my-6">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-stone-200">
              <div className="flex items-center gap-2 font-black text-stone-900">
                <UserPlus className="text-amber-600" size={20} />
                <h3>{isAr ? 'إضافة حساب أستاذ جديد' : 'Ajouter un Nouvel Enseignant'}</h3>
              </div>
              <button onClick={() => setIsAddProfOpen(false)} className="text-stone-400 hover:text-stone-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddProfessorSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">
                    {isAr ? 'الاسم الكامل للأستاذ *' : 'Nom Complet *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={newProfName}
                    onChange={(e) => setNewProfName(e.target.value)}
                    placeholder="Pr. Mohamed El ..."
                    className="w-full p-2.5 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">
                    {isAr ? 'البريد الإلكتروني *' : 'Adresse E-mail *'}
                  </label>
                  <input
                    type="email"
                    required
                    value={newProfEmail}
                    onChange={(e) => setNewProfEmail(e.target.value)}
                    placeholder="prof@uae.ac.ma"
                    dir="ltr"
                    className="w-full p-2.5 border border-stone-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">{isAr ? 'الكلية' : 'Faculté'}</label>
                  <input
                    type="text"
                    value={newProfFaculty}
                    onChange={(e) => setNewProfFaculty(e.target.value)}
                    className="w-full p-2.5 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">{isAr ? 'الوحدة / التخصص' : 'Module / Spécialité'}</label>
                  <input
                    type="text"
                    value={newProfModule}
                    onChange={(e) => setNewProfModule(e.target.value)}
                    className="w-full p-2.5 border border-stone-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">{isAr ? 'رقم الحساب البنكي (RIB)' : 'RIB Bancaire'}</label>
                  <input
                    type="text"
                    value={newProfRib}
                    onChange={(e) => setNewProfRib(e.target.value)}
                    dir="ltr"
                    className="w-full p-2.5 border border-stone-300 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">{isAr ? 'القن السري للدخول (PIN) *' : 'Code Secret (PIN) *'}</label>
                  <input
                    type="text"
                    required
                    value={newProfPin}
                    onChange={(e) => setNewProfPin(e.target.value)}
                    dir="ltr"
                    className="w-full p-2.5 border border-stone-300 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsAddProfOpen(false)}
                  className="flex-1 py-2.5 border border-stone-300 rounded-xl font-bold text-stone-700 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="submit"
                  disabled={isSavingNewProf}
                  className="flex-1 py-2.5 bg-stone-900 hover:bg-stone-800 text-white rounded-xl font-black cursor-pointer"
                >
                  {isSavingNewProf ? (isAr ? 'جاري الحفظ...' : 'Enregistrement...') : isAr ? 'حفظ وإضافة الأستاذ' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: ADD BOOK (+ إضافة كتاب)
         ===================================================================== */}
      {isAddBookOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 border border-stone-200 my-6">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-stone-200">
              <div className="flex items-center gap-2 font-black text-stone-900">
                <BookOpen className="text-emerald-600" size={20} />
                <h3>{isAr ? 'إضافة كتاب / مطبوع جديد للمنصة' : 'Ajouter un Nouveau Livre'}</h3>
              </div>
              <button onClick={() => setIsAddBookOpen(false)} className="text-stone-400 hover:text-stone-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddBookSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">{isAr ? 'عنوان الكتاب *' : 'Titre du Livre *'}</label>
                  <input
                    type="text"
                    required
                    value={newBookTitle}
                    onChange={(e) => setNewBookTitle(e.target.value)}
                    placeholder="Ex: Sociologie Juridique"
                    className="w-full p-2.5 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">{isAr ? 'العنوان بالعربية (اختياري)' : 'Titre en Arabe'}</label>
                  <input
                    type="text"
                    value={newBookTitleAr}
                    onChange={(e) => setNewBookTitleAr(e.target.value)}
                    className="w-full p-2.5 border border-stone-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">{isAr ? 'الأستاذ المؤلف *' : 'Enseignant Auteur *'}</label>
                  <input
                    type="text"
                    list="admin-profs-datalist"
                    required
                    value={newBookAuthor}
                    onChange={(e) => setNewBookAuthor(e.target.value)}
                    className="w-full p-2.5 border border-stone-300 rounded-xl"
                  />
                  <datalist id="admin-profs-datalist">
                    {displayProfessors.map((p) => (
                      <option key={p.id} value={p.fullName} />
                    ))}
                  </datalist>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-stone-700 mb-1">{isAr ? 'الثمن المدعم للطلبة (درهم) *' : 'Prix Étudiant (DH) *'}</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={newBookPrice}
                      onChange={(e) => setNewBookPrice(e.target.value)}
                      className="w-full p-2.5 border border-emerald-300 bg-emerald-50/40 rounded-xl font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 mb-1">{isAr ? 'ثمن البيع للعموم (درهم) *' : 'Prix Public (DH) *'}</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={newBookPublicPrice}
                      onChange={(e) => setNewBookPublicPrice(e.target.value)}
                      className="w-full p-2.5 border border-stone-300 rounded-xl font-mono font-bold"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">{isAr ? 'المجال' : 'Domaine'}</label>
                  <select
                    value={newBookFaculty}
                    onChange={(e) => setNewBookFaculty(e.target.value as any)}
                    className="w-full p-2.5 border border-stone-300 rounded-xl bg-white"
                  >
                    <option value="droit">Droit & Sciences Po</option>
                    <option value="economie">Économie & Gestion</option>
                    <option value="sciences">Sciences & Tech</option>
                    <option value="lettres">Lettres & Sciences Humaines</option>
                    <option value="medecine">Médecine & Pharmacie</option>
                    <option value="theologie">Oussoul Eddine</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">{isAr ? 'الكلية' : 'Faculté'}</label>
                  <input
                    type="text"
                    value={newBookFacultyLabel}
                    onChange={(e) => setNewBookFacultyLabel(e.target.value)}
                    className="w-full p-2.5 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">{isAr ? 'السداسي' : 'Semestre'}</label>
                  <select
                    value={newBookSemester}
                    onChange={(e) => setNewBookSemester(e.target.value)}
                    className="w-full p-2.5 border border-stone-300 rounded-xl bg-white"
                  >
                    {['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'Master'].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl">
                  <label className="block font-bold text-stone-700 mb-1">
                    {isAr ? 'ملف الكتاب (PDF محمي)' : 'Fichier PDF (Privé)'}
                  </label>
                  <input
                    type="file"
                    accept=".pdf"
                    onChange={(e) => setNewBookPdfFile(e.target.files?.[0] || null)}
                    className="w-full text-[11px]"
                  />
                </div>
                <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl">
                  <label className="block font-bold text-stone-700 mb-1">
                    {isAr ? 'صورة الغلاف (اختياري)' : 'Image de couverture'}
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const comp = await compressCoverImage(f);
                        if (comp) setNewBookCoverData(comp);
                      }
                    }}
                    className="w-full text-[11px]"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsAddBookOpen(false)}
                  className="flex-1 py-2.5 border border-stone-300 rounded-xl font-bold text-stone-700 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="submit"
                  disabled={isSavingNewBook}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Upload size={14} />
                  <span>{isSavingNewBook ? (isAr ? 'جاري الرفع والحفظ...' : 'Publication...') : isAr ? 'نشر الكتاب في المنصة' : 'Publier le Livre'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: GENERATE ONE-TIME SINGLE-DEVICE UNLOCK CODE (قن فتح كتاب)
         ===================================================================== */}
      {isGenerateCodeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border border-stone-200">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-stone-200">
              <div className="flex items-center gap-2 font-black text-stone-900">
                <KeyRound className="text-amber-600" size={20} />
                <h3>
                  {isAr
                    ? 'خلق قن فتح كتاب (جهاز واحد · استعمال واحد)'
                    : 'Créer un Code d\'Accès Unique (1 Appareil · 1 Usage)'}
                </h3>
              </div>
              <button onClick={() => setIsGenerateCodeOpen(false)} className="text-stone-400 hover:text-stone-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            {generatedOneTimeCode ? (
              <div className="space-y-4 text-center">
                <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                  <CheckCircle2 size={26} />
                </div>
                <div className="text-sm font-black text-stone-900">
                  {isAr ? 'تم توليد القن الفردي بنجاح!' : 'Code à usage unique généré !'}
                </div>
                <div className="text-xs text-stone-600">
                  {isAr ? 'الكتاب:' : 'Livre :'} <strong>{generatedOneTimeCode.bookTitle}</strong>
                </div>

                <div className="p-4 bg-stone-950 text-amber-400 rounded-2xl font-mono text-lg font-black tracking-widest select-all">
                  {generatedOneTimeCode.code}
                </div>

                <p className="text-[11px] text-stone-500 leading-relaxed">
                  {isAr
                    ? 'يُدخل الطالب هذا القن داخل "بروفايل الطالب" في خانة تفعيل الكود. يُقفل القن نهائياً على أول جهاز يستعمله ولا يمكن إعادة استعماله.'
                    : 'L\'étudiant saisit ce code dans son "Profil Étudiant". Il se verrouille définitivement sur le premier appareil et ne peut plus être réutilisé.'}
                </p>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyCode(generatedOneTimeCode.code)}
                    className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 text-stone-950 font-black text-xs rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    {copiedCodeId === generatedOneTimeCode.code ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedCodeId === generatedOneTimeCode.code ? (isAr ? 'تم النسخ!' : 'Copié !') : isAr ? 'نسخ القن' : 'Copier le Code'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGeneratedOneTimeCode(null)}
                    className="px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs rounded-xl cursor-pointer"
                  >
                    {isAr ? 'توليد قن آخر' : 'Autre code'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleGenerateOneTimeCodeSubmit} className="space-y-4 text-xs">
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-950 leading-relaxed">
                  {isAr
                    ? 'يسمح هذا القن بفتح الكتاب المختار لجهاز واحد فقط وللاستعمال مرة واحدة؛ وبمجرد تفعيله يصبح غير صالح لأي جهاز آخر.'
                    : 'Ce code débloque le livre sélectionné pour un seul appareil et une seule utilisation.'}
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">
                    {isAr ? 'اختر الكتاب المراد فتحه *' : 'Sélectionner le Livre *'}
                  </label>
                  <select
                    required
                    value={genCodeBookKey}
                    onChange={(e) => setGenCodeBookKey(e.target.value)}
                    className="w-full p-2.5 border border-stone-300 rounded-xl bg-white font-semibold"
                  >
                    {allKnownBooks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title} ({b.priceMAD} DH)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">
                    {isAr ? 'اسم الطالب المستفيد (اختياري)' : 'Nom du bénéficiaire (optionnel)'}
                  </label>
                  <input
                    type="text"
                    value={genCodeStudentName}
                    onChange={(e) => setGenCodeStudentName(e.target.value)}
                    placeholder={isAr ? 'يُملأ تلقائياً عند التفعيل إن تُرك فارغاً' : 'Optionnel'}
                    className="w-full p-2.5 border border-stone-300 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">
                    {isAr ? 'ملاحظة إدارية (اختياري)' : 'Note interne (optionnel)'}
                  </label>
                  <input
                    type="text"
                    value={genCodeNote}
                    onChange={(e) => setGenCodeNote(e.target.value)}
                    placeholder={isAr ? 'مثال: أداء مباشر عند الأستاذ' : 'Ex: Paiement direct'}
                    className="w-full p-2.5 border border-stone-300 rounded-xl"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsGenerateCodeOpen(false)}
                    className="flex-1 py-2.5 border border-stone-300 rounded-xl font-bold text-stone-700 cursor-pointer"
                  >
                    {isAr ? 'إلغاء' : 'Annuler'}
                  </button>
                  <button
                    type="submit"
                    disabled={isGeneratingCode}
                    className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 text-stone-950 rounded-xl font-black cursor-pointer"
                  >
                    {isGeneratingCode ? (isAr ? 'جاري التوليد...' : 'Génération...') : isAr ? 'توليد القن الفردي' : 'Générer le Code'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 4: PAYOUT MODAL
         ===================================================================== */}
      {payoutModalProf && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border border-stone-200">
            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center gap-2 font-bold text-stone-900">
                <CreditCard className="text-blue-600" size={20} />
                <h3>{isAr ? 'تسجيل تحويل بنكي للأستاذ' : 'Enregistrer un Virement Bancaire'}</h3>
              </div>
              <button onClick={() => setPayoutModalProf(null)} className="text-stone-400 hover:text-stone-600 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmPayout} className="space-y-4 text-xs">
              <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl font-bold text-stone-900">
                {payoutModalProf.fullName}
              </div>
              <div>
                <label className="block text-stone-600 font-bold mb-1">{isAr ? 'المبلغ (درهم)' : 'Montant (DH)'}</label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(Number(e.target.value))}
                  className="w-full p-2.5 border border-stone-300 rounded-xl font-mono font-bold text-emerald-700"
                />
              </div>
              <div>
                <label className="block text-stone-600 font-bold mb-1">{isAr ? 'مرجع التحويل البنكي' : 'Référence Bancaire'}</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: VIR-2026-98214"
                  value={payoutRef}
                  onChange={(e) => setPayoutRef(e.target.value)}
                  className="w-full p-2.5 border border-stone-300 rounded-xl font-mono"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPayoutModalProf(null)}
                  className="flex-1 py-2.5 border border-stone-300 rounded-xl font-bold cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPayout}
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold cursor-pointer"
                >
                  {isSubmittingPayout ? '...' : isAr ? 'تأكيد التحويل' : 'Valider'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 5: EDIT STUDENT MODAL (SYNCED LIVE WITH PROFESSOR PORTAL)
         ===================================================================== */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border border-stone-200">
            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center gap-2 font-bold text-stone-900">
                <Edit2 className="text-amber-600" size={18} />
                <h3>{isAr ? 'تعديل بيانات الطالب (متزامن مع الأستاذ)' : 'Modifier la Fiche Étudiant'}</h3>
              </div>
              <button onClick={() => setEditingStudent(null)} className="text-stone-400 hover:text-stone-600 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveStudentEdit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-stone-600 font-bold mb-1">{isAr ? 'الاسم الكامل' : 'Nom Complet'}</label>
                <input
                  type="text"
                  required
                  value={editStudentName}
                  onChange={(e) => setEditStudentName(e.target.value)}
                  className="w-full p-2.5 border border-stone-300 rounded-xl font-semibold"
                />
              </div>
              <div>
                <label className="block text-stone-600 font-bold mb-1">{isAr ? 'البريد الإلكتروني' : 'E-mail'}</label>
                <input
                  type="email"
                  required
                  value={editStudentEmail}
                  onChange={(e) => setEditStudentEmail(e.target.value)}
                  dir="ltr"
                  className="w-full p-2.5 border border-stone-300 rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="block text-stone-600 font-bold mb-1">{isAr ? 'الهاتف / واتساب' : 'Téléphone'}</label>
                <input
                  type="tel"
                  value={editStudentPhone}
                  onChange={(e) => setEditStudentPhone(e.target.value)}
                  dir="ltr"
                  className="w-full p-2.5 border border-stone-300 rounded-xl font-mono"
                />
              </div>

              {Array.isArray(editingStudent.keys) && editingStudent.keys.length > 0 && (
                <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl space-y-2">
                  <div className="font-bold text-stone-700">
                    {isAr ? `الكتب المرتبطة (${editingStudent.keys.length}):` : `Livres associés (${editingStudent.keys.length}) :`}
                  </div>
                  {editingStudent.keys.map((k: any) => (
                    <div key={k.id} className="flex items-center justify-between gap-2 bg-white p-2 rounded-lg border border-stone-200">
                      <span className="font-semibold text-stone-800 truncate">{k.bookTitle || k.bookId}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await handleToggleDrmStatus(k.id, k.status || 'active');
                          setEditingStudent(null);
                        }}
                        className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-[11px] font-bold cursor-pointer shrink-0"
                      >
                        {isAr ? 'سحب الكتاب' : 'Révoquer'}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="flex-1 py-2.5 border border-stone-300 rounded-xl font-bold cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="submit"
                  disabled={isSavingStudentEdit}
                  className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 text-stone-950 font-black rounded-xl cursor-pointer"
                >
                  {isSavingStudentEdit ? '...' : isAr ? 'حفظ ومزامنة' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
