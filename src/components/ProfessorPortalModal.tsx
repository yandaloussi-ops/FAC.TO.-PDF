import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Professor, ProfessorNotice, Book, FacultyType, SemesterType } from '../types';
import { UNIVERSITIES_DATABASE } from '../data/mockBooks';
import {
  X,
  Award,
  CreditCard,
  DollarSign,
  BookOpen,
  Send,
  CheckCircle2,
  Bell,
  Sparkles,
  LogOut,
  Landmark,
  ShieldCheck,
  Edit2,
  Save,
  Upload,
  FileText,
  Layers,
  Building2,
  PlusCircle,
  Eye,
  Image as ImageIcon,
  KeyRound,
  AlertCircle,
  Share2,
  QrCode,
  Loader2,
  Users,
  Search,
  Copy,
  Check,
  ArrowLeft,
  ArrowRight,
  Calculator,
  Phone,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { generateDefaultCoverSvg } from '../utils/storage';
import { saveBookPdf, compressCoverImage, getPdfPageCount } from '../utils/pdfStorage';
import { useAcademicStructure, registerDynamicAcademicUnit } from '../utils/academicStructureStorage';
import { BookShareModal } from './BookShareModal';
import { saveBookToFirestore, saveBookFileRecord, saveProfessorToFirestore, uploadFileToStorage } from '../services/firestoreService';
if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.4.299/build/pdf.worker.min.mjs';
}

interface ProfessorPortalModalProps {
  professor: Professor;
  books: Book[];
  onAddNotice: (notice: ProfessorNotice) => void;
  onUpdateBankRib?: (profId: string, newRib: string, bankName: string) => void;
  onRequestPayout?: (profId: string, amount: number) => void;
  onUploadBook?: (newBook: Book) => void;
  onUpdateBookPdf?: (bookId: string, pdfUrl: string, totalPages?: number, fileName?: string) => void;
  onOpenReader?: (book: Book) => void;
  onUpdatePin?: (profId: string, newPin: string) => void;
  onLogout: () => void;
  onClose: () => void;
  lang: 'fr' | 'ar';
}

const PRESET_COVERS = [
  { id: 'c1', label: 'Droit & Jurisprudence', url: '/src/assets/images/droit_jurisprudence_cover_1791375901253.jpg' },
  { id: 'c2', label: 'Économie & Finance', url: '/src/assets/images/economie_gestion_cover_1791375916053.jpg' },
  { id: 'c3', label: 'Sciences & Informatique', url: '/src/assets/images/sciences_technologies_cover_1791375928812.jpg' },
  { id: 'c4', label: 'Médecine & Santé', url: '/src/assets/images/medecine_sante_cover_1791375945398.jpg' },
];

export const ProfessorPortalModal: React.FC<ProfessorPortalModalProps> = ({
  professor,
  books,
  onAddNotice,
  onUpdateBankRib,
  onRequestPayout,
  onUploadBook,
  onUpdateBookPdf,
  onOpenReader,
  onUpdatePin,
  onLogout,
  onClose,
  lang,
}) => {
  const { specialties, modules } = useAcademicStructure();

  const [activeTab, setActiveTab] = useState<'overview' | 'upload_book' | 'notice'>('overview');
const [profPdfToast, setProfPdfToast] = useState<string | null>(null);
  // Notice state
  const [noticeMessageFr, setNoticeMessageFr] = useState('');
  const [noticeMessageAr, setNoticeMessageAr] = useState('');
  const [noticeModuleName, setNoticeModuleName] = useState('');
  const [publishedToast, setPublishedToast] = useState(false);
  const [payoutRequestedToast, setPayoutRequestedToast] = useState(false);

  // RIB & Collection Mode Editing State
  const [isEditingRib, setIsEditingRib] = useState(false);
  const [editedRib, setEditedRib] = useState(professor.bankRib);
  const [editedBankName, setEditedBankName] = useState(professor.bankName);
  const [editedCollectionMode, setEditedCollectionMode] = useState<'platform' | 'professor_direct'>(
    professor.collectionMode || 'platform'
  );
  const [ribSavedToast, setRibSavedToast] = useState(false);

  // PIN Changing State (Requirement 10)
  const [isChangingPin, setIsChangingPin] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmNewPinInput, setConfirmNewPinInput] = useState('');
  const [pinChangeError, setPinChangeError] = useState<string | null>(null);
  const [pinChangeSuccessToast, setPinChangeSuccessToast] = useState(false);

  // Book Upload Form State
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedFileSize, setUploadedFileSize] = useState<string>('12.4 Mo');
  const [uploadPageCount, setUploadPageCount] = useState<number>(140);
  const [newBookTitleFr, setNewBookTitleFr] = useState('');
  const [newBookTitleAr, setNewBookTitleAr] = useState('');
  const [newBookCategory, setNewBookCategory] = useState<'university' | 'private'>('university');
  const [newBookModule, setNewBookModule] = useState('');
  
  // Dynamic Specialty for the book
  const [selectedBookSpecialty, setSelectedBookSpecialty] = useState<string>(
    professor.specialty || specialties[0]?.nameFr || 'Droit Privé en Français'
  );
  const [isCustomBookSpecialty, setIsCustomBookSpecialty] = useState(false);
  const [customBookSpecialtyFr, setCustomBookSpecialtyFr] = useState('');
  const [customBookSpecialtyAr, setCustomBookSpecialtyAr] = useState('');
  const [customBookSpecialtyCycle, setCustomBookSpecialtyCycle] = useState<'Licence' | 'Master' | 'Doctorat' | 'Ingénieur' | 'Médecine'>('Licence');

  // Dynamic Module for the book
  const [selectedBookModule, setSelectedBookModule] = useState<string>(
    professor.module || modules[0]?.nameFr || ''
  );
  const [isCustomBookModule, setIsCustomBookModule] = useState(false);
  const [customBookModuleFr, setCustomBookModuleFr] = useState('');
  const [customBookModuleAr, setCustomBookModuleAr] = useState('');

  const [structureToast, setStructureToast] = useState<string | null>(null);

  const [newBookSemester, setNewBookSemester] = useState<SemesterType>('S3');
  const [newBookFaculty, setNewBookFaculty] = useState<FacultyType>('droit');
  const [newBookFacultyLabel, setNewBookFacultyLabel] = useState(professor.faculty);
  const [newBookPriceMAD, setNewBookPriceMAD] = useState('45');
  const [newBookPublicPriceMAD, setNewBookPublicPriceMAD] = useState('70');
  const [customCoverImage, setCustomCoverImage] = useState<string | null>(null);
  const [newBookCover, setNewBookCover] = useState<string>(
    generateDefaultCoverSvg('Cours Universitaire', professor.fullName, 'droit')
  );
  const [newBookDesc, setNewBookDesc] = useState('');
  const [bookUploadedToast, setBookUploadedToast] = useState(false);
  const [sharingModalBook, setSharingModalBook] = useState<Book | null>(null);
  const [recentlyUploadedBook, setRecentlyUploadedBook] = useState<Book | null>(null);

  const [uploadedPdfFile, setUploadedPdfFile] = useState<File | null>(null);
  const [isProcessingPdf, setIsProcessingPdf] = useState(false);

  // Dedicated Student Buyers View State (Cleanly toggleable & filterable per book)
  const [isStudentListOpen, setIsStudentListOpen] = useState<boolean>(false);
  const [selectedBookFilter, setSelectedBookFilter] = useState<string>('ALL');
  const [studentSearchQuery, setStudentSearchQuery] = useState<string>('');
  const [copiedPlatformAccount, setCopiedPlatformAccount] = useState<boolean>(false);

  // Real-time Firestore collections for 100% synchronous reflection of any Admin edits
  const [rawDrmKeys, setRawDrmKeys] = useState<any[]>([]);
  const [rawOrders, setRawOrders] = useState<any[]>([]);
  const [rawStudents, setRawStudents] = useState<any[]>([]);
  const [cloudBooks, setCloudBooks] = useState<Book[]>([]);
  const [livePayouts, setLivePayouts] = useState<any[]>([]);

  useEffect(() => {
    const unsubDrm = onSnapshot(
      collection(db, 'drm_keys'),
      (snap) => setRawDrmKeys(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error('Error subscribing to drm_keys:', err)
    );
    const unsubOrders = onSnapshot(
      collection(db, 'paymentOrders'),
      (snap) => setRawOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error('Error subscribing to paymentOrders:', err)
    );
    const unsubStudents = onSnapshot(
      collection(db, 'students'),
      (snap) => setRawStudents(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error('Error subscribing to students:', err)
    );
    const unsubBooks = onSnapshot(
      collection(db, 'books'),
      (snap) => setCloudBooks(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Book))),
      (err) => console.error('Error subscribing to books:', err)
    );
    const unsubPayouts = onSnapshot(
      collection(db, 'payouts'),
      (snap) => setLivePayouts(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error('Error subscribing to payouts:', err)
    );

    return () => {
      unsubDrm();
      unsubOrders();
      unsubStudents();
      unsubBooks();
      unsubPayouts();
    };
  }, []);

  const mergedCatalogBooks = React.useMemo(() => {
    const map = new Map<string, Book>();
    (books || []).forEach((b) => map.set(b.id, b));
    (cloudBooks || []).forEach((b) => map.set(b.id, b));
    return Array.from(map.values());
  }, [books, cloudBooks]);

  const profNameClean = (professor?.fullName || '').replace(/^pr\.?\s*/i, '').trim().toLowerCase();

  const profBooks = React.useMemo(() => {
    return mergedCatalogBooks.filter((b) => {
      const bAuth = (b.author || '').replace(/^pr\.?\s*/i, '').trim().toLowerCase();
      return Boolean(
        profNameClean &&
          bAuth &&
          (bAuth.includes(profNameClean) || profNameClean.includes(bAuth))
      );
    });
  }, [mergedCatalogBooks, profNameClean]);

  // Helper: Format Firestore Timestamp or ISO date cleanly
  const formatAcquisitionDate = (val: any) => {
    if (!val) return '-';
    if (val?.toDate) return val.toDate().toLocaleDateString('fr-FR');
    if (val?.seconds) return new Date(val.seconds * 1000).toLocaleDateString('fr-FR');
    const d = new Date(val);
    return isNaN(d.getTime()) ? '-' : d.toLocaleDateString('fr-FR');
  };

  // Synchronous derivation of this professor's sales & pending orders (reflects Admin edits, freezes, revocations & deletions live)
  const { liveAcquisitions, pendingAcquisitionsCount, perBookAccounting } = React.useMemo(() => {
    const doesKeyBelongToProf = (k: any, resolvedAuthor: string) => {
      const authClean = (resolvedAuthor || '').replace(/^pr\.?\s*/i, '').trim().toLowerCase();
      if (profNameClean && authClean && (authClean.includes(profNameClean) || profNameClean.includes(authClean))) {
        return true;
      }
      return profBooks.some(
        (b) =>
          (b.id && k.bookId && b.id === k.bookId) ||
          (b.title && k.bookTitle && b.title.trim().toLowerCase() === k.bookTitle.trim().toLowerCase())
      );
    };

    const activeRecords: any[] = [];
    let pendingTotal = 0;
    const pendingByBookKey = new Map<string, number>();

    for (const k of rawDrmKeys) {
      const rawName = (k.studentName || '').trim();
      const rawEmail = (k.studentEmail || '').trim().toLowerCase();
      if (rawName.includes('فلان الفلاني') || rawEmail === 'etudiant@univ.ac.ma') continue;
      if (k.status === 'revoked') continue;

      const keyCode = k.key || k.code || '';
      const matchedOrder =
        rawOrders.find((o) => keyCode && o.drmKey && o.drmKey === keyCode) ||
        rawOrders.find((o) => k.bookId && o.bookId === k.bookId && o.bookPrice);
      const matchedBook =
        profBooks.find(
          (b) =>
            (b.id && k.bookId && b.id === k.bookId) ||
            (b.title && k.bookTitle && b.title.trim().toLowerCase() === k.bookTitle.trim().toLowerCase())
        ) ||
        mergedCatalogBooks.find((b) => b.id === k.bookId || b.title === k.bookTitle);

      const resolvedAuthor = k.bookAuthor || matchedBook?.author || matchedOrder?.bookAuthor || '';
      if (!doesKeyBelongToProf(k, resolvedAuthor)) continue;

      const bookGroupKey =
        matchedBook?.id || k.bookId || (k.bookTitle || 'ouvrage').trim().toUpperCase();

      if (k.status === 'pending' || k.status === 'en_attente') {
        pendingTotal += 1;
        pendingByBookKey.set(bookGroupKey, (pendingByBookKey.get(bookGroupKey) || 0) + 1);
        continue;
      }

      if (k.status !== 'active') continue;
      if (k.studentSuspended === true) continue;

      // Cross-reference live students collection so Admin edits/suspensions sync immediately
      const rawPhone = (k.studentPhone || '').replace(/\D/g, '');
      const matchedStudents = rawStudents.filter((s) => {
        const sEmail = (s.email || '').trim().toLowerCase();
        const sPhone = (s.phone || '').replace(/\D/g, '');
        if (rawEmail && sEmail && rawEmail === sEmail) return true;
        if (rawPhone && rawPhone.length >= 8 && sPhone && (rawPhone === sPhone || rawPhone.endsWith(sPhone.slice(-8)))) return true;
        if (k.studentId && (s.id === k.studentId || s.studentId === k.studentId)) return true;
        return false;
      });

      if (matchedStudents.some((s) => s.status === 'suspended')) continue;
      const liveStudent = matchedStudents[0];

      const unitPrice = Number(
        k.price ??
          k.bookPrice ??
          matchedBook?.priceMAD ??
          (matchedBook as any)?.price ??
          matchedOrder?.bookPrice ??
          23
      );
      const authorPart = Math.round(unitPrice * 0.8 * 100) / 100;
      const platformPart = Math.round((unitPrice - authorPart) * 100) / 100;

      activeRecords.push({
        id: k.id,
        drmKey: keyCode || k.id,
        bookKey: bookGroupKey,
        bookId: matchedBook?.id || k.bookId || bookGroupKey,
        bookTitle:
          (lang === 'ar' && matchedBook?.titleAr ? matchedBook.titleAr : matchedBook?.title) ||
          k.bookTitle ||
          matchedOrder?.bookTitle ||
          'Ouvrage',
        rawBookTitle: k.bookTitle || matchedBook?.title || 'Ouvrage',
        studentName: liveStudent?.fullName || liveStudent?.name || k.studentName || 'Étudiant',
        studentId: liveStudent?.studentId || k.studentId || '',
        studentEmail: liveStudent?.email || k.studentEmail || '-',
        studentPhone: liveStudent?.phone || k.studentPhone || '',
        bookPrice: unitPrice,
        authorPart,
        platformPart,
        status: 'active',
        createdAt: k.createdAt || matchedOrder?.createdAt || k.date,
        timestampMs:
          k.createdAt?.seconds
            ? k.createdAt.seconds * 1000
            : matchedOrder?.createdAt?.seconds
            ? matchedOrder.createdAt.seconds * 1000
            : 0,
      });
    }

    // Sort newest acquisitions first
    activeRecords.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));

    // Build Per-Book Detailed Accounting Map (includes published books + sold historical books)
    const bookMap = new Map<
      string,
      {
        bookKey: string;
        bookObj: Book | null;
        title: string;
        unitPrice: number;
        salesCount: number;
        pendingCount: number;
        grossMAD: number;
        authorPartMAD: number;
        platformPartMAD: number;
        isPublishedInCatalog: boolean;
      }
    >();

    for (const b of profBooks) {
      const price = Number(b.priceMAD ?? (b as any).price ?? 0);
      bookMap.set(b.id, {
        bookKey: b.id,
        bookObj: b,
        title: lang === 'ar' && b.titleAr ? b.titleAr : b.title,
        unitPrice: price,
        salesCount: 0,
        pendingCount: pendingByBookKey.get(b.id) || 0,
        grossMAD: 0,
        authorPartMAD: 0,
        platformPartMAD: 0,
        isPublishedInCatalog: true,
      });
    }

    for (const rec of activeRecords) {
      if (!bookMap.has(rec.bookKey)) {
        bookMap.set(rec.bookKey, {
          bookKey: rec.bookKey,
          bookObj: null,
          title: rec.bookTitle,
          unitPrice: rec.bookPrice,
          salesCount: 0,
          pendingCount: pendingByBookKey.get(rec.bookKey) || 0,
          grossMAD: 0,
          authorPartMAD: 0,
          platformPartMAD: 0,
          isPublishedInCatalog: false,
        });
      }
      const entry = bookMap.get(rec.bookKey)!;
      entry.salesCount += 1;
      entry.grossMAD = Math.round((entry.grossMAD + rec.bookPrice) * 100) / 100;
      entry.authorPartMAD = Math.round((entry.authorPartMAD + rec.authorPart) * 100) / 100;
      entry.platformPartMAD = Math.round((entry.platformPartMAD + rec.platformPart) * 100) / 100;
    }

    return {
      liveAcquisitions: activeRecords,
      pendingAcquisitionsCount: pendingTotal,
      perBookAccounting: Array.from(bookMap.values()),
    };
  }, [rawDrmKeys, rawOrders, rawStudents, profBooks, mergedCatalogBooks, profNameClean, lang]);

  const myFilteredPayouts = React.useMemo(() => {
    return livePayouts.filter(
      (pay) =>
        (pay.professorId && professor?.id && pay.professorId === professor.id) ||
        (pay.professorName && profNameClean && pay.professorName.toLowerCase().includes(profNameClean))
    );
  }, [livePayouts, professor?.id, profNameClean]);

  // Global Financial Situation (100% Gross = 80% Author Net + 20% Platform Transfer Share)
  const effectiveSalesCount = liveAcquisitions.length;
  const effectiveGrossMAD = Math.round(
    liveAcquisitions.reduce((sum, item) => sum + (Number(item.bookPrice) || 0), 0) * 100
  ) / 100;
  const effectiveRoyaltiesMAD = Math.round(effectiveGrossMAD * 0.8 * 100) / 100;
  const effectivePlatformShareMAD = Math.round((effectiveGrossMAD - effectiveRoyaltiesMAD) * 100) / 100;
  const effectivePaidMAD = myFilteredPayouts.reduce(
    (sum, pay) => sum + (Number(pay.amountMAD) || 0),
    Number(professor.paidAmountMAD) || 0
  );
  const effectivePendingPayoutMAD = Math.max(
    0,
    Math.round((effectiveRoyaltiesMAD - effectivePaidMAD) * 100) / 100
  );

  // Filtered Student Buyers List for Dedicated View
  const filteredStudentBuyers = React.useMemo(() => {
    const q = studentSearchQuery.trim().toLowerCase();
    return liveAcquisitions.filter((item) => {
      if (selectedBookFilter !== 'ALL' && item.bookKey !== selectedBookFilter) return false;
      if (!q) return true;
      return (
        (item.studentName || '').toLowerCase().includes(q) ||
        (item.studentEmail || '').toLowerCase().includes(q) ||
        (item.studentPhone || '').toLowerCase().includes(q) ||
        (item.studentId || '').toLowerCase().includes(q) ||
        (item.bookTitle || '').toLowerCase().includes(q)
      );
    });
  }, [liveAcquisitions, selectedBookFilter, studentSearchQuery]);

  const filteredListTotals = React.useMemo(() => {
    const gross = Math.round(
      filteredStudentBuyers.reduce((s, r) => s + (Number(r.bookPrice) || 0), 0) * 100
    ) / 100;
    const author = Math.round(gross * 0.8 * 100) / 100;
    const platform = Math.round((gross - author) * 100) / 100;
    return { count: filteredStudentBuyers.length, gross, author, platform };
  }, [filteredStudentBuyers]);

  const PLATFORM_CASH_PLUS_ACCOUNT = '835780030017922633209157';
  const handleCopyPlatformAccount = async () => {
    try {
      await navigator.clipboard.writeText(PLATFORM_CASH_PLUS_ACCOUNT);
      setCopiedPlatformAccount(true);
      setTimeout(() => setCopiedPlatformAccount(false), 2500);
    } catch {}
  };

  const handleSimulatedFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setUploadedPdfFile(file);
      setUploadedFileName(file.name);
      setUploadedFileSize(`${(file.size / (1024 * 1024)).toFixed(1)} Mo`);

      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        setIsProcessingPdf(true);
        try {
          const arrayBuffer = await file.arrayBuffer();
          const doc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
          setUploadPageCount(doc.numPages);
        } catch {
          const estimatedPages = Math.max(20, Math.floor(file.size / (1024 * 50)));
          setUploadPageCount(estimatedPages);
        } finally {
          setIsProcessingPdf(false);
        }
      } else {
        const estimatedPages = Math.max(20, Math.floor(file.size / (1024 * 50)));
        setUploadPageCount(estimatedPages);
      }

      if (!newBookTitleFr) {
        setNewBookTitleFr(file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '));
      }
    }
  };

  // Custom Book Cover File Upload (compressed to prevent localStorage overflow)
  const handleCoverFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const compressed = await compressCoverImage(file);
      if (compressed) {
        setCustomCoverImage(compressed);
        setNewBookCover(compressed);
      }
    }
  };

  // Real PDF Upload handler for existing professor books
  
  const handleUploadPdfForProfBook = async (bookId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
        alert(lang === 'fr' ? 'Veuillez sélectionner un fichier PDF valide (.pdf)' : 'يرجى اختيار ملف بصيغة PDF (.pdf)');
        return;
      }
      try {
        setProfPdfToast(
          lang === 'fr' 
            ? `Téléversement du fichier PDF "${file.name}" vers le Cloud en cours...` 
            : `جاري رفع وتخزين ملف "${file.name}" سحابياً على السيرفر...`
        );

        // 1. حساب عدد الصفحات الفعلي للملف
        const pageCount = await getPdfPageCount(file);

        // 2. الرفع السحابي الفعلي إلى Firebase Storage وحفظ المسار في مجموعة خاصة
        const { cloudPdfUrl, storagePath } = await uploadFileToStorage(file, 'books/pdfs');
        await saveBookFileRecord(bookId, storagePath, file.name);

        // 3. التحديث الفوري لوثيقة الكتاب في Firestore دون كشف الرابط المباشر
        try {
          const bookRef = doc(db, 'books', bookId);
          await updateDoc(bookRef, {
            totalPages: pageCount || 100,
            hasPdf: true,
            pdfFileName: file.name,
            updatedAt: new Date().toISOString(),
          });
        } catch (fsErr) {
          console.warn('Notice updating book in Firestore:', fsErr);
        }

        // 4. حفظ محلي سريع في IndexedDB
        await saveBookPdf(bookId, file);

        if (onUpdateBookPdf) {
          onUpdateBookPdf(bookId, '', pageCount || undefined, file.name);
        }

        setProfPdfToast(
          lang === 'fr'
            ? `Fichier PDF "${file.name}" (${pageCount ? `${pageCount} pages, ` : ''}${(file.size / (1024 * 1024)).toFixed(1)} Mo) téléversé sur le Cloud et accessible à tous les étudiants !`
            : `تم رفع ملف "${file.name}" (${pageCount ? `${pageCount} صفحة، ` : ''}${(file.size / (1024 * 1024)).toFixed(1)} ميغابايت) سحابياً وأصبح متاحاً بالكامل لجميع الطلبة المشتركين!`
        );
        setTimeout(() => setProfPdfToast(null), 6000);
      } catch (err) {
        console.error('Failed to attach PDF for professor book:', err);
        alert(lang === 'fr' ? 'Erreur lors du téléversement du PDF.' : 'حدث خطأ أثناء رفع ملف الـ PDF إلى السحابة.');
        setProfPdfToast(null);
      }
    }
  };

  // Submit Professor PIN change
  const handleChangePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPinChangeError(null);
    const expectedCurrent = professor.pinCode || '123456';
    if (currentPinInput.trim() !== expectedCurrent) {
      setPinChangeError(lang === 'fr' ? 'Ancien code secret (PIN) incorrect.' : 'القن السري الحالي غير صحيح.');
      return;
    }
    if (!newPinInput.trim() || newPinInput.trim().length < 4) {
      setPinChangeError(lang === 'fr' ? 'Le nouveau code secret doit comporter au moins 4 caractères.' : 'يجب أن يتكون القن السري من 4 خانات على الأقل.');
      return;
    }
    if (newPinInput.trim() !== confirmNewPinInput.trim()) {
      setPinChangeError(lang === 'fr' ? 'Les deux codes ne correspondent pas.' : 'القن السري وتأكيده غير متطابقين.');
      return;
    }
    if (onUpdatePin) {
      onUpdatePin(professor.id, newPinInput.trim());
    }
    setPinChangeSuccessToast(true);
    setTimeout(() => {
      setPinChangeSuccessToast(false);
      setIsChangingPin(false);
      setCurrentPinInput('');
      setNewPinInput('');
      setConfirmNewPinInput('');
    }, 2000);
  };

  const handlePublishNotice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeMessageFr.trim() && !noticeMessageAr.trim()) return;

    const newNotice: ProfessorNotice = {
      id: `not-${Date.now()}`,
      professorId: professor.id,
      professorName: professor.fullName,
      professorTitle: professor.title,
      faculty: professor.faculty,
      moduleName: noticeModuleName.trim() || 'Module Universitaire',
      messageFr: noticeMessageFr.trim() || noticeMessageAr.trim(),
      messageAr: noticeMessageAr.trim() || noticeMessageFr.trim(),
      date: 'À l\'instant',
      pinned: true,
    };

    onAddNotice(newNotice);
    setPublishedToast(true);
    setTimeout(() => setPublishedToast(false), 3500);
    setNoticeMessageFr('');
    setNoticeMessageAr('');
    setNoticeModuleName('');
  };

  const handleSaveRib = async () => {
    if (editedRib.trim()) {
      if (onUpdateBankRib) {
        onUpdateBankRib(professor.id, editedRib.trim(), editedBankName);
      }
      try {
        await updateDoc(doc(db, 'professors', professor.id), {
          bankRib: editedRib.trim(),
          bankName: editedBankName,
          collectionMode: editedCollectionMode,
          directCollectionAccount: editedCollectionMode === 'professor_direct' ? editedRib.trim() : '',
        });
      } catch (err) {
        console.warn('Sync professor collectionMode notice:', err);
      }
      setIsEditingRib(false);
      setRibSavedToast(true);
      setTimeout(() => setRibSavedToast(false), 3000);
    }
  };

  const handleRequestPayoutClick = () => {
    if (onRequestPayout && professor.pendingPayoutMAD > 0) {
      onRequestPayout(professor.id, professor.pendingPayoutMAD);
      setPayoutRequestedToast(true);
      setTimeout(() => setPayoutRequestedToast(false), 4000);
    }
  };

  const handleUploadBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveTitleFr = newBookTitleFr.trim() || newBookTitleAr.trim();
    const effectiveTitleAr = newBookTitleAr.trim() || newBookTitleFr.trim();
    if (!effectiveTitleFr && !effectiveTitleAr) return;

    setIsProcessingPdf(true);
    try {
      const bookId = `book-prof-${Date.now()}`;
      let storedPdfUrl: string | undefined = undefined;
      let detectedPages: number | null = null;

      let storedStoragePath = '';
      if (uploadedPdfFile) {
        try {
          detectedPages = await getPdfPageCount(uploadedPdfFile);
          const uploadRes = await uploadFileToStorage(uploadedPdfFile, 'books/pdfs');
          storedPdfUrl = uploadRes.downloadUrl;
          storedStoragePath = uploadRes.storagePath;
        } catch (pdfErr: any) {
          console.error('PDF upload failed:', pdfErr);
          alert(
            lang === 'fr'
              ? `Erreur lors de l'envoi du fichier PDF vers le serveur (${pdfErr?.code || pdfErr?.message || 'Permission refusée'}). Vérifiez les règles Firebase Storage (books/pdfs -> allow write: if true).`
              : `تعذر رفع ملف PDF إلى الخادم السحابي (${pdfErr?.code || pdfErr?.message || 'صلاحية الرفع مغلقة'}). يرجى التحقق من قواعد Firebase Storage ثم إعادة المحاولة.`
          );
          setIsProcessingPdf(false);
          return;
        }
      }

      const price = parseFloat(newBookPriceMAD) || 0;
      const parsedPages = detectedPages || uploadPageCount || 15;

      const finalSpecialty = isCustomBookSpecialty && customBookSpecialtyFr.trim()
        ? customBookSpecialtyFr.trim()
        : selectedBookSpecialty;

      const finalSpecialtyAr = isCustomBookSpecialty && customBookSpecialtyAr.trim()
        ? customBookSpecialtyAr.trim()
        : finalSpecialty;

      const finalModule = isCustomBookModule && customBookModuleFr.trim()
        ? customBookModuleFr.trim()
        : (selectedBookModule.trim() || newBookModule.trim() || effectiveTitleFr);

      const finalModuleAr = isCustomBookModule && customBookModuleAr.trim()
        ? customBookModuleAr.trim()
        : (effectiveTitleAr || finalModule);

      // Register dynamically into the application structure if custom or present
      if (isCustomBookSpecialty || isCustomBookModule || finalModule) {
        registerDynamicAcademicUnit({
          specialtyName: finalSpecialty,
          specialtyNameAr: finalSpecialtyAr,
          moduleName: finalModule,
          moduleNameAr: finalModuleAr,
          facultyCode: newBookFaculty,
          semester: newBookSemester,
          cycle: customBookSpecialtyCycle,
          createdBy: professor.fullName,
        });

        setStructureToast(
          lang === 'fr'
            ? `La filière "${finalSpecialty}" et le module "${finalModule}" ont été intégrés à la structure permanente de l'application !`
            : `تم دمج تخصص "${finalSpecialty}" ووحدة "${finalModule}" في بنية التطبيق وقاعدة البيانات بنجاح!`
        );
        setTimeout(() => setStructureToast(null), 6000);
      }

      const isArabicBook = Boolean(newBookTitleAr.trim() || /[\u0600-\u06FF]/.test(effectiveTitleFr));

      const newBook: Book = {
        id: bookId,
        title: effectiveTitleFr,
        titleAr: effectiveTitleAr !== effectiveTitleFr ? effectiveTitleAr : (newBookTitleAr.trim() || undefined),
        author: professor.fullName,
        authorTitle: professor.title,
        university: professor.university || 'Université Abdelmalek Essaâdi (UAE)',
        faculty: newBookFaculty,
        facultyLabel: newBookFacultyLabel || professor.faculty,
        specialty: finalSpecialty,
        specialtyAr: finalSpecialtyAr,
        module: finalModule,
        moduleAr: finalModuleAr,
        semester: newBookSemester,
        year: '2026',
        edition: isArabicBook ? 'طبعة أكاديمية معتمدة ومحمية رقمياً' : 'Édition Académique Validée & In-App',
        totalPages: parsedPages,
        priceMAD: price,
        publicPriceMAD: parseFloat(newBookPublicPriceMAD) || Math.round(price * 1.5),
        bookCategory: newBookCategory,
        isFree: price <= 0,
        hasPdf: Boolean(uploadedPdfFile || storedPdfUrl),
        pdfUrl: storedPdfUrl,
        pdfFileName: uploadedFileName || undefined,
        coverImage:
          customCoverImage ||
          newBookCover ||
          generateDefaultCoverSvg(effectiveTitleFr, professor.fullName, newBookFaculty),
        isbn: `978-9954-${Math.floor(10 + Math.random() * 89)}-${Math.floor(100 + Math.random() * 899)}-1`,
        description:
          newBookDesc.trim() ||
          (isArabicBook
            ? `مقرر ومطبوع جامعي رسمي معتمد من طرف ${professor.fullName}. محمي ضد أي تصوير أو استخراج خارجي بموجب ترخيص رقمي فردي.`
            : `Support de cours officiel déposé par ${professor.fullName}. Protégé contre tout téléchargement ou extraction.`),
        rating: 5.0,
        reviewsCount: 1,
        sampleMaxPage: 2,
        tags: [finalModule, finalSpecialty, newBookSemester, isArabicBook ? 'مطبوع معتمد' : 'Polycopié Certifié'].filter(Boolean) as string[],
        chapters: isArabicBook
          ? [
              {
                id: 'c1',
                title: 'الفصل 1 : المفاهيم التأسيسية والإطار النظري',
                startPage: 1,
                pageCount: Math.max(1, Math.floor(parsedPages / 3)),
              },
              {
                id: 'c2',
                title: 'الفصل 2 : القواعد المنهجية والتطبيقات المعمقة',
                startPage: Math.max(2, Math.floor(parsedPages / 3) + 1),
                pageCount: Math.max(1, Math.floor(parsedPages / 3)),
              },
              {
                id: 'c3',
                title: 'الفصل 3 : التطبيقات العملية ونماذج الامتحانات',
                startPage: Math.max(3, Math.floor((parsedPages * 2) / 3) + 1),
                pageCount: Math.max(1, parsedPages - Math.floor((parsedPages * 2) / 3)),
              },
            ]
          : [
              {
                id: 'c1',
                title: 'Chapitre 1 : Introduction & Fondements',
                startPage: 1,
                pageCount: Math.max(1, Math.floor(parsedPages / 3)),
              },
              {
                id: 'c2',
                title: 'Chapitre 2 : Développements & Applications Pratiques',
                startPage: Math.max(2, Math.floor(parsedPages / 3) + 1),
                pageCount: Math.max(1, Math.floor(parsedPages / 3)),
              },
              {
                id: 'c3',
                title: 'Chapitre 3 : Travaux Pratiques & Cas d\'Étude',
                startPage: Math.max(3, Math.floor((parsedPages * 2) / 3) + 1),
                pageCount: Math.max(1, parsedPages - Math.floor((parsedPages * 2) / 3)),
              },
            ],
        pages: isArabicBook
          ? [
              {
                pageNumber: 1,
                chapterTitle: 'الفصل 1 : المفاهيم التأسيسية والإطار النظري',
                header: `FAC en PDF · ${effectiveTitleAr} · مقرر جامعي معتمد`,
                content: [
                  'المبحث الأول — أهداف المقرر والمحاور الكبرى للدراسة',
                  `يشكل هذا المطبوع المرجع البيداغوجي المعتمد والموجه للطلبة بإشراف ${professor.fullName}.`,
                  'جميع حقوق التأليف والنشر محفوظة وفق التشريعات والقوانين الجاري بها العمل. يمنع منعا كليا تصوير أو نسخ أو تداول هذا المصنف خارج المنصة الرقمية.',
                  'الطالب الحاصل على ترخيص القراءة الفردي هو الوحيد المخول له مطالعة هذا المقرر داخل القارئ المشفر FAC en PDF.',
                ],
                keyPoints: ['مطبوع رسمي معتمد من أستاذ المادة.', 'ترخيص رقمي محمي مخصص للقراءة داخل المنصة.'],
              },
              {
                pageNumber: 2,
                chapterTitle: 'الفصل 1 : المفاهيم التأسيسية والإطار النظري',
                header: `FAC en PDF · ${effectiveTitleAr} · مقرر جامعي معتمد`,
                content: [
                  'المبحث الثاني — الإطار المنهجي والمصطلحات التأسيسية للمادة',
                  'يتطلب استيعاب المفاهيم الجوهرية لهذه المادة الأكاديمية التدرج والربط التحليلي بين القواعد النظرية والتطبيقات العملية والتمارين البيداغوجية الملحقة بآخر كل محور.',
                ],
              },
            ]
          : [
              {
                pageNumber: 1,
                chapterTitle: 'Chapitre 1 : Introduction & Fondements',
                header: `FAC en PDF · ${effectiveTitleFr} · Support Certifié`,
                content: [
                  'Section 1.1 — Objectifs et présentation générale du cours',
                  `Ce document constitue le support de cours officiel pour le module dispensé par ${professor.fullName}.`,
                  'Toute reproduction, diffusion ou capture d\'écran de ce document est formellement prohibée conformément à la législation sur les droits d\'auteur.',
                  'L\'étudiant détenteur de la licence est seul autorisé à consulter ce polycopié au sein du lecteur sécurisé FAC en PDF.',
                ],
                keyPoints: ['Manuel officiel vérifié par le professeur.', 'Licence DRM in-app incessible.'],
              },
              {
                pageNumber: 2,
                chapterTitle: 'Chapitre 1 : Introduction & Fondements',
                header: `FAC en PDF · ${effectiveTitleFr} · Support Certifié`,
                content: [
                  'Section 1.2 — Cadre méthodologique et terminologie',
                  'La maîtrise des concepts fondamentaux de cette discipline requiert un travail d\'assimilation rigoureux. Des études de cas et exercices pratiques sont intégrés pour consolider les acquis.',
                ],
              },
            ],
      };
      if (storedStoragePath) {
        await saveBookFileRecord(bookId, storedStoragePath, uploadedFileName || 'course.pdf');
      }
      // 1. حفظ بيانات الكتاب سحابياً في Firestore
      await saveBookToFirestore(newBook);

      if (onUploadBook) {
        onUploadBook(newBook);
      }

      setRecentlyUploadedBook(newBook);
      setBookUploadedToast(true);
      // Automatically open share modal so the professor gets the direct link and QR code instantly
      setSharingModalBook(newBook);
      setActiveTab('overview');

      // Reset fields
      setNewBookTitleFr('');
      setNewBookTitleAr('');
      setNewBookModule('');
      setCustomBookSpecialtyFr('');
      setCustomBookSpecialtyAr('');
      setIsCustomBookSpecialty(false);
      setCustomBookModuleFr('');
      setCustomBookModuleAr('');
      setIsCustomBookModule(false);
      setUploadedPdfFile(null);
      setUploadedFileName(null);
      setCustomCoverImage(null);
    } catch (err) {
      console.error('Error during book submission:', err);
    } finally {
      setIsProcessingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-4xl w-full p-6 sm:p-8 shadow-2xl border border-stone-200 animate-in fade-in zoom-in-95 my-8">
        {/* Header with Verified Professor Badge & Logout */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-stone-200 mb-6 gap-3">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-emerald-50 text-emerald-800 rounded-2xl border border-emerald-200 shadow-xs">
              <Award className="w-6 h-6 text-emerald-600" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black text-stone-900">
                  {professor.fullName}
                </h2>
                <span className="text-[10px] font-extrabold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                  <span>{lang === 'fr' ? 'Compte Enseignant Certifié' : 'حساب أستاذ معتمد ومحمي'}</span>
                </span>
              </div>
              <p className="text-xs text-stone-500 font-mono mt-0.5">
                📧 {professor.email} · {professor.faculty}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            {/* Logout Button */}
            <button
              onClick={onLogout}
              className="px-3 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
              title="Fermer la session et se déconnecter / تسجيل الخروج"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Déconnexion' : 'تسجيل الخروج'}</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 text-stone-400 hover:text-stone-900 rounded-xl hover:bg-stone-100 cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Success Toasts */}
        {ribSavedToast && (
          <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{lang === 'fr' ? 'Coordonnées bancaires (RIB) mises à jour avec succès.' : 'تم تحيين الحساب البنكي (RIB) بنجاح.'}</span>
          </div>
        )}

        {payoutRequestedToast && (
          <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{lang === 'fr' ? 'Demande de virement envoyée à l\'administration avec succès.' : 'تم إرسال طلب صرف المستحقات لإدارة المنصة بنجاح.'}</span>
          </div>
        )}

        {bookUploadedToast && (
          <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{lang === 'fr' ? 'Polycopié déposé et publié avec succès dans la bibliothèque publique !' : 'تم رفع وتأكيد نشر المقرر بنجاح في المعرض العام للمكتبة!'}</span>
          </div>
        )}

        {structureToast && (
          <div className="mb-4 p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs font-semibold text-amber-900 flex items-center gap-2 shadow-xs animate-in fade-in">
            <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{structureToast}</span>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="flex gap-2 p-1.5 bg-stone-100 rounded-2xl mb-6 text-xs font-bold">
          <button
            onClick={() => setActiveTab('overview')}
            className={`flex-1 py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-500 hover:text-stone-900'
            }`}
          >
            <BookOpen className="w-4 h-4 text-amber-600" />
            <span>{lang === 'fr' ? 'Tableau de Bord & Ouvrages' : 'لوحة القيادة ومقرراتي'}</span>
          </button>

          <button
            onClick={() => setActiveTab('upload_book')}
            className={`flex-1 py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'upload_book'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>{lang === 'fr' ? '📤 Déposer / Télécharger un Livre' : '📤 رفع وإيداع مقرر جديد'}</span>
          </button>

          <button
            onClick={() => setActiveTab('notice')}
            className={`flex-1 py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'notice'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-500 hover:text-stone-900'
            }`}
          >
            <Bell className="w-4 h-4 text-sky-600" />
            <span>{lang === 'fr' ? 'Diffuser un Avis aux Étudiants' : 'نشر إشعار للطلبة'}</span>
          </button>
        </div>

        {/* TAB 1: OVERVIEW, ACCOUNTING (GLOBAL + PER BOOK) & TOGGLEABLE STUDENT BUYERS LIST */}
        {activeTab === 'overview' && (
          <div className="space-y-6" dir={lang === 'fr' ? 'ltr' : 'rtl'}>
            {/* Top Bar: Session Status + Dedicated Button to Open/Return or Close Student Buyers List */}
            <div className="p-3.5 bg-stone-950 text-white border border-stone-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 flex items-center justify-center font-bold shrink-0">
                  <Calculator className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-black text-white flex flex-wrap items-center gap-2">
                    <span>
                      {lang === 'fr'
                        ? 'Situation Comptable & Suivi des Acquisitions'
                        : 'الوضعية المحاسباتية ومتابعة المقتنيات'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      {lang === 'fr' ? 'Synchronisé avec l\'Admin' : 'متزامن لحظياً مع الإدارة'}
                    </span>
                  </div>
                  <div className="text-[11px] text-stone-400 mt-0.5">
                    {lang === 'fr'
                      ? 'Comptabilité globale et par livre · Toute modification de l\'administration est répercutée en direct.'
                      : 'تفصيل محاسباتي عام ولكل كتاب على حدة · أي تعديل تجريه الإدارة على لوائح الطلبة ينعكس هنا فوراً.'}
                  </div>
                </div>
              </div>

              {/* Dedicated Toggle Button for Student Buyers List */}
              <div className="flex items-center gap-2 shrink-0">
                {isStudentListOpen ? (
                  <button
                    type="button"
                    onClick={() => setIsStudentListOpen(false)}
                    className="w-full sm:w-auto px-4 py-2.5 text-xs font-black text-stone-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                  >
                    {lang === 'fr' ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                    <span>
                      {lang === 'fr'
                        ? 'Fermer la liste & Revenir au Profil'
                        : 'إغلاق اللائحة والعودة لبروفايل الأستاذ'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBookFilter('ALL');
                      setIsStudentListOpen(true);
                    }}
                    className="w-full sm:w-auto px-4 py-2.5 text-xs font-black text-stone-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                  >
                    <Users className="w-4 h-4 text-stone-950" />
                    <span>
                      {lang === 'fr'
                        ? `Liste des Étudiants Acquéreurs (${effectiveSalesCount})`
                        : `لائحة الطلبة المقتنين (${effectiveSalesCount})`}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* =====================================================================
                DEDICATED VIEW: CLEAN, FILTERABLE STUDENT BUYERS LIST (WITH CLOSE BTN)
               ===================================================================== */}
            {isStudentListOpen ? (
              <div className="bg-white border-2 border-stone-200 rounded-3xl overflow-hidden shadow-lg animate-in fade-in duration-150">
                {/* List Header & Book Filter Pills */}
                <div className="p-4 sm:p-5 bg-stone-50 border-b border-stone-200 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm sm:text-base font-black text-stone-900 flex items-center gap-2">
                        <Users className="w-5 h-5 text-emerald-600" />
                        <span>
                          {lang === 'fr'
                            ? 'Liste Officielle des Étudiants Ayant Acquis vos Ouvrages'
                            : 'لائحة الطلبة الذين اقتنوا المطبوعات (تراخيص مفعّلة)'}
                        </span>
                      </h4>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {lang === 'fr'
                          ? 'Synchronisation directe avec les validations, modifications et suppressions de l\'administration.'
                          : 'مرتبطة ومحدثة آلياً مع كافة عمليات التفعيل أو التعديل أو الحذف التي تجريها الإدارة.'}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsStudentListOpen(false)}
                      className="px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                    >
                      <X className="w-4 h-4 text-amber-400" />
                      <span>{lang === 'fr' ? 'Fermer la liste' : 'إغلاق اللائحة'}</span>
                    </button>
                  </div>

                  {/* Filter by Book Pills + Search Input */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedBookFilter('ALL')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                          selectedBookFilter === 'ALL'
                            ? 'bg-stone-900 text-white border-stone-900 shadow-xs'
                            : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-100'
                        }`}
                      >
                        {lang === 'fr'
                          ? `Tous les livres (${effectiveSalesCount})`
                          : `جميع الكتب (${effectiveSalesCount})`}
                      </button>

                      {perBookAccounting.map((bk) => (
                        <button
                          key={bk.bookKey}
                          type="button"
                          onClick={() => setSelectedBookFilter(bk.bookKey)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                            selectedBookFilter === bk.bookKey
                              ? 'bg-amber-500 text-stone-950 border-amber-400 shadow-xs'
                              : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-100'
                          }`}
                        >
                          {bk.title} ({bk.salesCount})
                        </button>
                      ))}
                    </div>

                    <div className="relative w-full md:w-64 shrink-0">
                      <Search className="w-4 h-4 text-stone-400 absolute right-3 rtl:right-3 ltr:left-3 ltr:right-auto top-2.5 pointer-events-none" />
                      <input
                        type="text"
                        value={studentSearchQuery}
                        onChange={(e) => setStudentSearchQuery(e.target.value)}
                        placeholder={
                          lang === 'fr'
                            ? 'Rechercher nom, e-mail, tél...'
                            : 'بحث بالاسم، البريد أو الهاتف...'
                        }
                        className="w-full pr-9 pl-3 ltr:pl-9 ltr:pr-3 py-2 bg-white border border-stone-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Totals Strip for Currently Viewed List */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    <div className="p-2.5 bg-white border border-stone-200 rounded-xl">
                      <div className="text-[11px] text-stone-500">
                        {lang === 'fr' ? 'Étudiants affichés' : 'عدد الطلبة باللائحة'}
                      </div>
                      <div className="text-sm font-black text-stone-900 font-mono">
                        {filteredListTotals.count}
                      </div>
                    </div>
                    <div className="p-2.5 bg-white border border-stone-200 rounded-xl">
                      <div className="text-[11px] text-stone-500">
                        {lang === 'fr' ? 'Total Brut (100%)' : 'المجموع الخام (100%)'}
                      </div>
                      <div className="text-sm font-black text-stone-900 font-mono">
                        {filteredListTotals.gross.toFixed(2)} {lang === 'fr' ? 'DH' : 'درهم'}
                      </div>
                    </div>
                    <div className="p-2.5 bg-emerald-50/80 border border-emerald-200 rounded-xl">
                      <div className="text-[11px] text-emerald-800 font-semibold">
                        {lang === 'fr' ? 'Part Enseignant (80%)' : 'صافي نصيب الأستاذ (80%)'}
                      </div>
                      <div className="text-sm font-black text-emerald-700 font-mono">
                        {filteredListTotals.author.toFixed(2)} {lang === 'fr' ? 'DH' : 'درهم'}
                      </div>
                    </div>
                    <div className="p-2.5 bg-amber-50/90 border border-amber-300 rounded-xl">
                      <div className="text-[11px] text-amber-900 font-semibold">
                        {lang === 'fr' ? 'À verser Plateforme (20%)' : 'مبلغ التحويل للمنصة (20%)'}
                      </div>
                      <div className="text-sm font-black text-amber-800 font-mono">
                        {filteredListTotals.platform.toFixed(2)} {lang === 'fr' ? 'DH' : 'درهم'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Clean, Organized Student Table */}
                <div className="overflow-x-auto max-h-[52vh] overflow-y-auto">
                  <table
                    className={`w-full text-xs border-collapse ${
                      lang === 'fr' ? 'text-left' : 'text-right'
                    }`}
                  >
                    <thead className="sticky top-0 z-10 bg-stone-900 text-stone-200">
                      <tr>
                        <th className="py-3 px-3 font-bold w-10">#</th>
                        <th className="py-3 px-3 font-bold">
                          {lang === 'fr' ? 'Étudiant Acquéreur' : 'الطالب المقتني'}
                        </th>
                        <th className="py-3 px-3 font-bold">
                          {lang === 'fr' ? 'Contact' : 'البريد والهاتف'}
                        </th>
                        <th className="py-3 px-3 font-bold">
                          {lang === 'fr' ? 'Ouvrage' : 'الكتاب'}
                        </th>
                        <th className="py-3 px-3 font-bold">
                          {lang === 'fr' ? 'Date' : 'التاريخ'}
                        </th>
                        <th className="py-3 px-3 font-bold">
                          {lang === 'fr' ? 'Prix (100%)' : 'المبلغ (100%)'}
                        </th>
                        <th className="py-3 px-3 font-bold">
                          {lang === 'fr' ? 'Auteur (80%)' : 'نصيب الأستاذ (80%)'}
                        </th>
                        <th className="py-3 px-3 font-bold">
                          {lang === 'fr' ? 'Plateforme (20%)' : 'نصيب المنصة (20%)'}
                        </th>
                        <th className="py-3 px-3 font-bold">
                          {lang === 'fr' ? 'Statut' : 'الحالة'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200/80">
                      {filteredStudentBuyers.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-10 text-center text-stone-400 font-semibold">
                            {lang === 'fr'
                              ? 'Aucun étudiant ne correspond à ce filtre.'
                              : 'لا يوجد طلبة مطابقون لهذا الاختيار حالياً.'}
                          </td>
                        </tr>
                      ) : (
                        filteredStudentBuyers.map((ord, index) => (
                          <tr
                            key={ord.id}
                            className="odd:bg-white even:bg-stone-50/70 hover:bg-amber-50/40 transition-colors"
                          >
                            <td className="py-2.5 px-3 font-mono font-bold text-stone-400">
                              {index + 1}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-stone-900">{ord.studentName}</div>
                              {ord.studentId && (
                                <div className="text-[10px] font-mono text-stone-500">
                                  CNE: {ord.studentId}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="text-[11px] font-mono text-stone-700" dir="ltr">
                                {ord.studentEmail}
                              </div>
                              {ord.studentPhone && (
                                <div className="flex items-center gap-1.5 text-[11px] font-mono text-emerald-700 mt-0.5" dir="ltr">
                                  <span>{ord.studentPhone}</span>
                                  <a
                                    href={`https://wa.me/${ord.studentPhone.replace(/[^0-9]/g, '')}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-emerald-600 hover:text-emerald-800"
                                    title="WhatsApp"
                                  >
                                    <Phone className="w-3 h-3" />
                                  </a>
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="inline-block px-2 py-0.5 rounded-lg bg-stone-100 border border-stone-200 font-bold text-stone-800 text-[11px]">
                                {ord.bookTitle}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-stone-600">
                              {formatAcquisitionDate(ord.createdAt)}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-stone-900 whitespace-nowrap">
                              {ord.bookPrice.toFixed(2)} {lang === 'fr' ? 'DH' : 'د.م'}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-700 whitespace-nowrap">
                              {ord.authorPart.toFixed(2)} {lang === 'fr' ? 'DH' : 'د.م'}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-amber-800 whitespace-nowrap">
                              {ord.platformPart.toFixed(2)} {lang === 'fr' ? 'DH' : 'د.م'}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-bold border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" />
                                {lang === 'fr' ? 'Actif' : 'مفعّل'}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Bottom Close & Return Bar */}
                <div className="p-3.5 bg-stone-50 border-t border-stone-200 flex items-center justify-between">
                  <span className="text-[11px] text-stone-500">
                    {lang === 'fr'
                      ? `Total affiché : ${filteredListTotals.count} étudiant(s)`
                      : `إجمالي المعروضين في هذه اللائحة: ${filteredListTotals.count} طالب(ة)`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsStudentListOpen(false)}
                    className="px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    {lang === 'fr' ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                    <span>
                      {lang === 'fr'
                        ? 'Fermer la liste & Revenir à la Comptabilité'
                        : 'إغلاق اللائحة والعودة للوضعية المحاسباتية'}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* =====================================================================
                    1. الوضعية المحاسباتية العامة (GLOBAL FINANCIAL SITUATION)
                   ===================================================================== */}
                <div className="p-4 sm:p-5 bg-stone-50 border border-stone-200 rounded-3xl space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-stone-200">
                    <div>
                      <h3 className="text-sm font-black text-stone-900 flex items-center gap-2">
                        <Landmark className="w-4 h-4 text-emerald-700" />
                        <span>
                          {lang === 'fr'
                            ? '1. Situation Comptable Générale (Tous vos Ouvrages)'
                            : '1. الوضعية المحاسباتية العامة (مجموع مؤلفاتك)'}
                        </span>
                      </h3>
                    </div>
                    {pendingAcquisitionsCount > 0 && (
                      <span className="text-[11px] bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 rounded-full font-bold">
                        {lang === 'fr'
                          ? `${pendingAcquisitionsCount} commande(s) en cours de validation`
                          : `${pendingAcquisitionsCount} طلب(ات) قيد مراجعة الوصل بالإدارة`}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {/* Card 1: Total Active Copies */}
                    <div className="p-4 bg-white border border-stone-200 rounded-2xl shadow-2xs">
                      <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
                        <span>{lang === 'fr' ? 'Exemplaires Validés' : 'إجمالي النسخ المقتناة'}</span>
                        <BookOpen className="w-4 h-4 text-stone-600" />
                      </div>
                      <div className="text-2xl font-black text-stone-900 font-mono tabular-nums">
                        {effectiveSalesCount}
                      </div>
                      <div className="text-[11px] text-stone-500 mt-1">
                        {perBookAccounting.length}{' '}
                        {lang === 'fr' ? 'ouvrage(s) comptabilisé(s)' : 'كتب في السجل المحاسباتي'}
                      </div>
                    </div>

                    {/* Card 2: Total Gross Revenue (100%) */}
                    <div className="p-4 bg-white border border-stone-200 rounded-2xl shadow-2xs">
                      <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
                        <span>{lang === 'fr' ? 'Recettes Brutes (100%)' : 'المداخيل الإجمالية الخام (100%)'}</span>
                        <DollarSign className="w-4 h-4 text-stone-700" />
                      </div>
                      <div className="text-2xl font-black text-stone-900 font-mono tabular-nums">
                        {effectiveGrossMAD.toFixed(2)}{' '}
                        <span className="text-xs font-bold text-stone-500">
                          {lang === 'fr' ? 'DH' : 'درهم'}
                        </span>
                      </div>
                      <div className="text-[11px] text-stone-500 mt-1">
                        {lang === 'fr' ? 'Montant total payé par les étudiants' : 'مجموع مبالغ البيع الكاملة'}
                      </div>
                    </div>

                    {/* Card 3: Professor Net Share (80%) */}
                    <div className="p-4 bg-emerald-50/90 border border-emerald-200 rounded-2xl shadow-2xs">
                      <div className="flex items-center justify-between text-xs text-emerald-900 font-semibold mb-1">
                        <span>{lang === 'fr' ? 'Part Nette Enseignant (80%)' : 'صافي نصيب الأستاذ (80%)'}</span>
                        <Award className="w-4 h-4 text-emerald-700" />
                      </div>
                      <div className="text-2xl font-black text-emerald-700 font-mono tabular-nums">
                        {effectiveRoyaltiesMAD.toFixed(2)}{' '}
                        <span className="text-xs font-bold">{lang === 'fr' ? 'DH' : 'درهم'}</span>
                      </div>
                      <div className="text-[11px] text-emerald-800 mt-1 font-medium">
                        {lang === 'fr' ? 'Vos droits d\'auteur nets' : 'حقوق التأليف الصافية للأستاذ'}
                      </div>
                    </div>

                    {/* Card 4: Amount to Transfer to Platform (20%) */}
                    <div className="p-4 bg-amber-50 border-2 border-amber-300 rounded-2xl shadow-2xs">
                      <div className="flex items-center justify-between text-xs text-amber-950 font-bold mb-1">
                        <span>
                          {lang === 'fr'
                            ? 'Montant à Verser Plateforme (20%)'
                            : 'مبلغ التحويل إلى المنصة (20%)'}
                        </span>
                        <Landmark className="w-4 h-4 text-amber-700" />
                      </div>
                      <div className="text-2xl font-black text-amber-900 font-mono tabular-nums">
                        {effectivePlatformShareMAD.toFixed(2)}{' '}
                        <span className="text-xs font-bold">{lang === 'fr' ? 'DH' : 'درهم'}</span>
                      </div>
                      <div className="text-[11px] text-amber-900/90 mt-1 font-semibold">
                        {lang === 'fr'
                          ? 'Part plateforme si encaissement direct par l\'auteur'
                          : 'نصيب المنصة عند استلام الأستاذ لكافة الأموال'}
                      </div>
                    </div>
                  </div>

                  {/* Platform Transfer Settlement Helper Box */}
                  <div className="p-3.5 bg-white border border-amber-300/80 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="font-black text-stone-900 flex items-center gap-1.5">
                        <CreditCard className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>
                          {lang === 'fr'
                            ? 'Modalité d\'encaissement direct & transfert de la part plateforme (20%) :'
                            : 'مرونة التحصيل المباشر وتحويل نصيب المنصة (20%):'}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-600 leading-relaxed">
                        {lang === 'fr'
                          ? `Tout enseignant peut percevoir directement la totalité des paiements (${effectiveGrossMAD.toFixed(2)} DH) et reverser uniquement la commission plateforme de 20% (${effectivePlatformShareMAD.toFixed(2)} DH) sur le compte Cash Plus officiel ci-contre.`
                          : `يمكن للأستاذ استقبال كافة أموال المبيعات مباشرة (${effectiveGrossMAD.toFixed(2)} درهم) وتحويل نصيب المنصة فقط المحدد في 20% (${effectivePlatformShareMAD.toFixed(2)} درهم) إلى حساب المنصة المعتمد:`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 bg-stone-950 text-white px-3 py-2 rounded-xl border border-stone-800 shrink-0 self-start md:self-center">
                      <span dir="ltr" className="font-mono font-bold text-amber-400 text-xs select-all">
                        {PLATFORM_CASH_PLUS_ACCOUNT}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyPlatformAccount}
                        className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-stone-950 font-black text-[11px] rounded-lg cursor-pointer flex items-center gap-1"
                      >
                        {copiedPlatformAccount ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>{lang === 'fr' ? 'Copié' : 'تم النسخ'}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>{lang === 'fr' ? 'Copier' : 'نسخ'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* =====================================================================
                    2. تفصيل الوضعية المحاسباتية لكل كتاب على حدة (PER-BOOK ACCOUNTING)
                   ===================================================================== */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-stone-900 flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-amber-600" />
                      <span>
                        {lang === 'fr'
                          ? '2. Situation Comptable Détaillée par Ouvrage'
                          : '2. تفصيل الوضعية المحاسباتية لكل كتاب على حدة'}
                      </span>
                    </h3>

                    <button
                      onClick={() => setActiveTab('upload_book')}
                      className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>{lang === 'fr' ? 'Ajouter un nouveau livre' : 'إضافة كتاب جديد'}</span>
                    </button>
                  </div>

                  {/* Professor PDF Upload Toast Banner */}
                  {profPdfToast && (
                    <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-2xl text-emerald-900 text-xs font-semibold flex items-center justify-between shadow-xs animate-in fade-in">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{profPdfToast}</span>
                      </div>
                      <button
                        onClick={() => setProfPdfToast(null)}
                        className="text-stone-400 hover:text-stone-700 text-xs p-1 cursor-pointer font-bold"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  {recentlyUploadedBook && (
                    <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs animate-in fade-in">
                      <div className="flex items-center gap-3">
                        <img
                          src={recentlyUploadedBook.coverImage}
                          alt={recentlyUploadedBook.title}
                          className="w-12 h-16 object-cover rounded-lg shadow-sm border border-emerald-200 shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        <div>
                          <div className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>
                              {lang === 'fr'
                                ? 'Polycopié publié avec succès dans la bibliothèque !'
                                : 'تم إيداع ونشر المرجع بنجاح في المكتبة!'}
                            </span>
                          </div>
                          <p className="text-[11px] text-emerald-800 mt-0.5">
                            {lang === 'fr'
                              ? 'Diffusez le lien officiel à vos étudiants pour leur permettre d\'acquérir le livre.'
                              : 'شارك الرابط الرسمي مع طلبتك لتمكينهم من اقتناء الكتاب مباشرة.'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {onOpenReader && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenReader(recentlyUploadedBook);
                            }}
                            className="px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
                          >
                            <BookOpen className="w-4 h-4 text-amber-400" />
                            <span>{lang === 'fr' ? 'Lire maintenant' : 'مطالعة المقرر الآن'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSharingModalBook(recentlyUploadedBook)}
                          className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
                        >
                          <Share2 className="w-4 h-4 text-stone-950" />
                          <span>{lang === 'fr' ? 'Partager le Cours' : 'تقاسم الرابط'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {perBookAccounting.length === 0 ? (
                    <div className="p-8 text-center bg-stone-50 border border-stone-200 rounded-2xl">
                      <BookOpen className="w-8 h-8 text-stone-300 mx-auto mb-2" />
                      <p className="text-xs text-stone-500">
                        {lang === 'fr'
                          ? 'Aucun livre enregistré pour le moment. Cliquez sur "Déposer un Livre" pour commencer.'
                          : 'لا توجد مقررات مسجلة حالياً. اضغط على "رفع وإيداع مقرر جديد" للبدء.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      {perBookAccounting.map((item) => (
                        <div
                          key={item.bookKey}
                          className="p-4 bg-white border border-stone-200 hover:border-amber-300 rounded-2xl shadow-2xs transition-all space-y-3.5"
                        >
                          {/* Book Header & Action Controls */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-100">
                            <div className="flex items-center gap-3 min-w-0">
                              {item.bookObj?.coverImage ? (
                                <img
                                  src={item.bookObj.coverImage}
                                  alt={item.title}
                                  className="w-11 h-15 object-cover rounded-lg border border-stone-200 shrink-0"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <div className="w-11 h-15 rounded-lg bg-stone-900 text-amber-400 flex items-center justify-center shrink-0 border border-stone-700">
                                  <BookOpen className="w-5 h-5" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="text-sm font-black text-stone-900 truncate">
                                    {item.title}
                                  </h4>
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200">
                                    {lang === 'fr'
                                      ? `Prix unitaire : ${item.unitPrice} DH`
                                      : `سعر النسخة: ${item.unitPrice} درهم`}
                                  </span>
                                  {item.pendingCount > 0 && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                                      +{item.pendingCount} {lang === 'fr' ? 'en attente' : 'قيد المراجعة'}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-stone-500 mt-0.5">
                                  {item.bookObj
                                    ? `${item.bookObj.facultyLabel} · ${item.bookObj.semester}`
                                    : lang === 'fr'
                                    ? 'Registre des ventes certifiées DRM'
                                    : 'سجل المبيعات والتراخيص المعتمدة'}
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {/* Dedicated Button to View Buyers of THIS Specific Book */}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedBookFilter(item.bookKey);
                                  setIsStudentListOpen(true);
                                }}
                                className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 font-black text-[11px] rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                              >
                                <Users className="w-3.5 h-3.5 text-amber-800" />
                                <span>
                                  {lang === 'fr'
                                    ? `Étudiants (${item.salesCount})`
                                    : `لائحة الطلبة (${item.salesCount})`}
                                </span>
                              </button>

                              {item.bookObj && onOpenReader && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenReader(item.bookObj!);
                                  }}
                                  className="px-2.5 py-1.5 bg-stone-900 hover:bg-stone-800 text-white font-bold text-[11px] rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                                >
                                  <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                                  <span>{lang === 'fr' ? 'Lire' : 'قراءة'}</span>
                                </button>
                              )}

                              {item.bookObj && (
                                <>
                                  <label
                                    className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 font-bold text-[11px] rounded-xl transition-all flex items-center gap-1 cursor-pointer border border-emerald-300"
                                    title={lang === 'fr' ? 'Mettre à jour le PDF' : 'رفع أو تحديث ملف PDF'}
                                  >
                                    <Upload className="w-3.5 h-3.5 text-emerald-700" />
                                    <span>PDF</span>
                                    <input
                                      type="file"
                                      accept=".pdf"
                                      className="hidden"
                                      onChange={(e) => handleUploadPdfForProfBook(item.bookObj!.id, e)}
                                    />
                                  </label>

                                  <button
                                    type="button"
                                    onClick={() => setSharingModalBook(item.bookObj!)}
                                    className="px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-300 font-bold text-[11px] rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                                  >
                                    <Share2 className="w-3.5 h-3.5" />
                                    <span>{lang === 'fr' ? 'Partager' : 'تقاسم'}</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          {/* 4 Per-Book Financial Accounting Metrics */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                            <div className="p-2.5 bg-stone-50 border border-stone-200/80 rounded-xl">
                              <div className="text-[11px] text-stone-500">
                                {lang === 'fr' ? 'Copies Vendues' : 'عدد النسخ المقتناة'}
                              </div>
                              <div className="text-sm font-black text-stone-900 font-mono mt-0.5">
                                {item.salesCount}{' '}
                                <span className="text-[10px] font-semibold text-stone-500">
                                  {lang === 'fr' ? 'étudiant(s)' : 'طالب'}
                                </span>
                              </div>
                            </div>

                            <div className="p-2.5 bg-stone-50 border border-stone-200/80 rounded-xl">
                              <div className="text-[11px] text-stone-500">
                                {lang === 'fr' ? 'Total Brut (100%)' : 'مداخيل الكتاب (100%)'}
                              </div>
                              <div className="text-sm font-black text-stone-900 font-mono mt-0.5">
                                {item.grossMAD.toFixed(2)} {lang === 'fr' ? 'DH' : 'درهم'}
                              </div>
                            </div>

                            <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                              <div className="text-[11px] text-emerald-800 font-semibold">
                                {lang === 'fr' ? 'Part Auteur (80%)' : 'صافي الأستاذ (80%)'}
                              </div>
                              <div className="text-sm font-black text-emerald-700 font-mono mt-0.5">
                                {item.authorPartMAD.toFixed(2)} {lang === 'fr' ? 'DH' : 'درهم'}
                              </div>
                            </div>

                            <div className="p-2.5 bg-amber-50/80 border border-amber-300 rounded-xl">
                              <div className="text-[11px] text-amber-950 font-semibold">
                                {lang === 'fr' ? 'À verser Plateforme (20%)' : 'تحويل للمنصة (20%)'}
                              </div>
                              <div className="text-sm font-black text-amber-900 font-mono mt-0.5">
                                {item.platformPartMAD.toFixed(2)} {lang === 'fr' ? 'DH' : 'درهم'}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* =====================================================================
                    3. إعدادات الحساب البنكي (RIB) والقن السري (PIN)
                   ===================================================================== */}
                <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-stone-200/80 text-stone-700 rounded-xl">
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-stone-900 flex items-center gap-2">
                        <span>
                          {lang === 'fr'
                            ? 'Compte Bancaire de Réception (RIB)'
                            : 'الحساب البنكي الخاص بالأستاذ (RIB)'}
                        </span>
                        <span className="text-[10px] text-stone-500 font-mono">({editedBankName})</span>
                      </div>
                      {isEditingRib ? (
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <input
                            type="text"
                            value={editedRib}
                            onChange={(e) => setEditedRib(e.target.value)}
                            placeholder="24 chiffres RIB"
                            className="p-1.5 px-2.5 text-xs font-mono border border-stone-300 rounded-lg w-60 bg-white"
                          />
                          <input
                            type="text"
                            value={editedBankName}
                            onChange={(e) => setEditedBankName(e.target.value)}
                            placeholder="Nom de Banque"
                            className="p-1.5 px-2.5 text-xs border border-stone-300 rounded-lg w-36 bg-white"
                          />
                          <button
                            onClick={handleSaveRib}
                            className="p-1.5 px-3 bg-emerald-600 text-white text-xs font-bold rounded-lg hover:bg-emerald-700 flex items-center gap-1 cursor-pointer"
                          >
                            <Save className="w-3 h-3" />
                            <span>{lang === 'fr' ? 'Enregistrer' : 'حفظ'}</span>
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-1 mt-0.5">
                          <div className="text-xs font-mono text-stone-600 tracking-wider" dir="ltr">
                            {professor.bankRib}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              editedCollectionMode === 'professor_direct'
                                ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                                : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            }`}>
                              {editedCollectionMode === 'professor_direct'
                                ? (lang === 'fr' ? 'Encaissement direct 100% (Vous transférez 20%)' : 'تحصيل مباشر 100% إلى حسابك (تحوّل 20% للمنصة)')
                                : (lang === 'fr' ? 'Encaissement via Plateforme (Vous recevez 80%)' : 'تحصيل عبر حساب المنصة (تستلم 80% صافية)')}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                const nextMode = editedCollectionMode === 'professor_direct' ? 'platform' : 'professor_direct';
                                setEditedCollectionMode(nextMode);
                                try {
                                  await updateDoc(doc(db, 'professors', professor.id), {
                                    collectionMode: nextMode,
                                    directCollectionAccount: nextMode === 'professor_direct' ? (editedRib || professor.bankRib) : '',
                                  });
                                  setRibSavedToast(true);
                                  setTimeout(() => setRibSavedToast(false), 2500);
                                } catch (err) {
                                  console.warn('Toggle collectionMode error:', err);
                                }
                              }}
                              className="text-[10px] font-bold text-amber-700 hover:text-amber-900 underline cursor-pointer"
                            >
                              {lang === 'fr' ? 'Changer de mode' : 'تغيير طريقة التحصيل'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {effectivePendingPayoutMAD > 0 && (
                      <button
                        onClick={handleRequestPayoutClick}
                        className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl transition-all cursor-pointer"
                      >
                        {lang === 'fr' ? 'Demander Virement' : 'طلب تحويل المستحقات'}
                      </button>
                    )}
                    {!isEditingRib && (
                      <button
                        onClick={() => setIsEditingRib(true)}
                        className="px-3 py-1.5 text-xs font-semibold text-stone-700 hover:text-stone-900 bg-white border border-stone-300 rounded-xl hover:bg-stone-100 flex items-center gap-1 cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>{lang === 'fr' ? 'Modifier RIB' : 'تعديل الحساب'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Security PIN Settings for Professor */}
                <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-sky-100 text-sky-800 rounded-xl">
                      <KeyRound className="w-5 h-5 text-sky-700" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-stone-900 flex items-center gap-2">
                        <span>
                          {lang === 'fr'
                            ? 'Sécurité du Compte · Code Secret (PIN)'
                            : 'أمان الحساب · القن السري للأستاذ'}
                        </span>
                        <span className="text-[10px] bg-stone-200 text-stone-700 font-mono px-2 py-0.5 rounded">
                          ••••••
                        </span>
                      </div>
                      <div className="text-[11px] text-stone-500">
                        {lang === 'fr'
                          ? 'Modifiez votre code d\'accès secret utilisé lors de la connexion.'
                          : 'تغيير القن السري الخاص بحساب الأستاذ والمستخدم للدخول وحماية المستحقات.'}
                      </div>
                    </div>
                  </div>

                  {!isChangingPin ? (
                    <button
                      type="button"
                      onClick={() => setIsChangingPin(true)}
                      className="px-3 py-1.5 text-xs font-semibold text-sky-800 hover:text-sky-950 bg-sky-50 border border-sky-300 rounded-xl hover:bg-sky-100 flex items-center gap-1 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{lang === 'fr' ? 'Changer mon PIN' : 'تغيير القن السري'}</span>
                    </button>
                  ) : (
                    <form onSubmit={handleChangePinSubmit} className="flex flex-wrap items-center gap-2">
                      <input
                        type="password"
                        required
                        value={currentPinInput}
                        onChange={(e) => setCurrentPinInput(e.target.value)}
                        placeholder={lang === 'fr' ? 'Ancien PIN' : 'القن القديم'}
                        className="px-2.5 py-1.5 text-xs font-mono border border-stone-300 rounded-lg w-24 bg-white"
                      />
                      <input
                        type="password"
                        required
                        value={newPinInput}
                        onChange={(e) => setNewPinInput(e.target.value)}
                        placeholder={lang === 'fr' ? 'Nouveau PIN' : 'القن الجديد'}
                        className="px-2.5 py-1.5 text-xs font-mono border border-stone-300 rounded-lg w-24 bg-white"
                      />
                      <input
                        type="password"
                        required
                        value={confirmNewPinInput}
                        onChange={(e) => setConfirmNewPinInput(e.target.value)}
                        placeholder={lang === 'fr' ? 'Confirmer' : 'تأكيد'}
                        className="px-2.5 py-1.5 text-xs font-mono border border-stone-300 rounded-lg w-24 bg-white"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center gap-1"
                      >
                        <Save className="w-3 h-3" />
                        <span>{lang === 'fr' ? 'Valider' : 'حفظ'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsChangingPin(false);
                          setPinChangeError(null);
                        }}
                        className="px-2.5 py-1.5 text-xs text-stone-500 hover:bg-stone-200 rounded-lg"
                      >
                        {lang === 'fr' ? 'Annuler' : 'إلغاء'}
                      </button>
                    </form>
                  )}
                </div>

                {pinChangeError && (
                  <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{pinChangeError}</span>
                  </div>
                )}

                {pinChangeSuccessToast && (
                  <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {lang === 'fr'
                        ? 'Code secret (PIN) mis à jour avec succès !'
                        : 'تم تحديث القن السري للأستاذ بنجاح!'}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 2: UPLOAD & DEPOSIT NEW BOOK */}
        {activeTab === 'upload_book' && (
          <form onSubmit={handleUploadBookSubmit} className="space-y-4 text-xs">
            {/* File Dropzone */}
            <div className="p-6 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 text-center relative hover:bg-emerald-50 transition-colors">
              <input
                type="file"
                accept=".pdf,.epub,.docx"
                onChange={handleSimulatedFileUpload}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
              <div className="w-12 h-12 mx-auto mb-2 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <Upload className="w-6 h-6" />
              </div>
              <div className="text-xs font-bold text-stone-900 mb-1">
                {uploadedFileName ? (
                  <span className="text-emerald-800 font-mono">
                    ✓ {uploadedFileName} ({uploadedFileSize} · ~{uploadPageCount} pages)
                  </span>
                ) : (
                  <span>
                    {lang === 'fr'
                      ? 'Glissez-déposez le fichier du cours (PDF, EPUB) ou cliquez ici'
                      : 'اسحب وأفلت ملف المطبوع الجامعي (PDF, EPUB) أو انقر هنا للاختيار'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-stone-500">
                {lang === 'fr'
                  ? 'Le fichier sera converti en flux in-app sécurisé. Aucun lien brut de téléchargement ne sera exposé.'
                  : 'تتم معالجة الملف آلياً للقراءة التفاعلية المشفرة مع منع التحميل الخارجي التام.'}
              </p>
            </div>

            {/* Book Category Selector: مؤلف جامعي vs مؤلف خاص */}
            <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-2xl space-y-2">
              <label className="block text-xs font-black text-stone-800">
                {lang === 'fr' ? 'Nature de l\'ouvrage *' : 'نوع المؤلَّف *'}
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setNewBookCategory('university')}
                  className={`p-3 rounded-xl border-2 text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-2 ${
                    newBookCategory === 'university'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950 shadow-xs'
                      : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300'
                  }`}
                >
                  <span>🎓</span>
                  <span>{lang === 'fr' ? 'Ouvrage Universitaire' : 'مؤلف جامعي'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewBookCategory('private')}
                  className={`p-3 rounded-xl border-2 text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-2 ${
                    newBookCategory === 'private'
                      ? 'border-amber-600 bg-amber-50 text-amber-950 shadow-xs'
                      : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300'
                  }`}
                >
                  <span>📖</span>
                  <span>{lang === 'fr' ? 'Ouvrage Privé' : 'مؤلف خاص'}</span>
                </button>
              </div>
            </div>

            {/* Book Titles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  {lang === 'fr' ? 'Titre du polycopié (Français) *' : 'عنوان المطبوع (بالفرنسية) *'}
                </label>
                <input
                  type="text"
                  required
                  value={newBookTitleFr}
                  onChange={(e) => setNewBookTitleFr(e.target.value)}
                  placeholder="Ex: Précis de Droit Civil : Les Obligations"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-stone-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  {lang === 'fr' ? 'Titre du polycopié (Arabe)' : 'عنوان المطبوع (بالعربية)'}
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={newBookTitleAr}
                  onChange={(e) => setNewBookTitleAr(e.target.value)}
                  placeholder="مثال: الوجيز في القانون المدني: النظرية العامة للالتزامات"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-stone-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none text-right"
                />
              </div>
            </div>

            {/* Dynamic Specialty & Module Selection (Auto-adds to app structure) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-stone-50 border border-stone-200 rounded-2xl">
              {/* Specialty */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-stone-900 flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5 text-amber-600" />
                    <span>{lang === 'fr' ? 'Filière / Spécialité *' : 'الشعبة والتخصص *'}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsCustomBookSpecialty(!isCustomBookSpecialty)}
                    className="text-[10px] font-bold text-amber-800 hover:text-amber-950 bg-amber-100 hover:bg-amber-200 px-2 py-0.5 rounded-md transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <PlusCircle className="w-3 h-3" />
                    <span>{isCustomBookSpecialty ? (lang === 'fr' ? 'Liste' : 'القائمة') : (lang === 'fr' ? '+ Nouvelle filière' : '+ تخصص جديد')}</span>
                  </button>
                </div>

                {!isCustomBookSpecialty ? (
                  <select
                    value={selectedBookSpecialty}
                    onChange={(e) => setSelectedBookSpecialty(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-stone-900 font-medium text-xs focus:ring-2 focus:ring-emerald-500"
                  >
                    {specialties.map((sp) => (
                      <option key={sp.id} value={sp.nameFr}>
                        {sp.facultyCode} · {sp.nameFr} ({sp.cycle}){sp.isCustom ? ' ★ [مخصص]' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-xl space-y-1.5 animate-in fade-in">
                    <input
                      type="text"
                      required={isCustomBookSpecialty}
                      value={customBookSpecialtyFr}
                      onChange={(e) => setCustomBookSpecialtyFr(e.target.value)}
                      placeholder={lang === 'fr' ? 'Nom de la filière (Français) *' : 'اسم الشعبة/التخصص (بالفرنسية) *'}
                      className="w-full p-1.5 bg-white border border-amber-300 rounded-lg text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <input
                      type="text"
                      dir="rtl"
                      value={customBookSpecialtyAr}
                      onChange={(e) => setCustomBookSpecialtyAr(e.target.value)}
                      placeholder={lang === 'fr' ? 'Nom de la filière (Arabe)' : 'اسم الشعبة/التخصص (بالعربية)'}
                      className="w-full p-1.5 bg-white border border-amber-300 rounded-lg text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500 text-right"
                    />
                    <p className="text-[10px] text-amber-800">
                      {lang === 'fr' ? '⚡ Sera intégrée directement à la structure permanente de l\'application.' : '⚡ ستضاف هذه الشعبة تلقائياً لقاعدة بيانات التطبيق وتصبح متاحة للجميع.'}
                    </p>
                  </div>
                )}
              </div>

              {/* Module */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-stone-900 flex items-center gap-1">
                    <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{lang === 'fr' ? 'Module / Unité du Cours *' : 'الوحدة أو المادة الأكاديمية *'}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsCustomBookModule(!isCustomBookModule)}
                    className="text-[10px] font-bold text-emerald-800 hover:text-emerald-950 bg-emerald-100 hover:bg-emerald-200 px-2 py-0.5 rounded-md transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <PlusCircle className="w-3 h-3" />
                    <span>{isCustomBookModule ? (lang === 'fr' ? 'Liste' : 'القائمة') : (lang === 'fr' ? '+ Nouveau module' : '+ وحدة جديدة')}</span>
                  </button>
                </div>

                {!isCustomBookModule ? (
                  <select
                    value={selectedBookModule}
                    onChange={(e) => setSelectedBookModule(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-stone-900 font-medium text-xs focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">{lang === 'fr' ? '-- Choisir le module du cours --' : '-- اختر الوحدة الدراسية --'}</option>
                    {modules.map((m) => (
                      <option key={m.id} value={m.nameFr}>
                        {m.nameFr} ({m.semester || 'Tous'}){m.isCustom ? ' ★ [مخصص]' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-xl space-y-1.5 animate-in fade-in">
                    <input
                      type="text"
                      required={isCustomBookModule}
                      value={customBookModuleFr}
                      onChange={(e) => setCustomBookModuleFr(e.target.value)}
                      placeholder={lang === 'fr' ? 'Nom du module (Français) *' : 'اسم المادة أو الوحدة (بالفرنسية) *'}
                      className="w-full p-1.5 bg-white border border-emerald-300 rounded-lg text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <input
                      type="text"
                      dir="rtl"
                      value={customBookModuleAr}
                      onChange={(e) => setCustomBookModuleAr(e.target.value)}
                      placeholder={lang === 'fr' ? 'Nom du module (Arabe)' : 'اسم المادة أو الوحدة (بالعربية)'}
                      className="w-full p-1.5 bg-white border border-emerald-300 rounded-lg text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-right"
                    />
                    <p className="text-[10px] text-emerald-800">
                      {lang === 'fr' ? '⚡ Module enregistré et intégré au catalogue général.' : '⚡ تسجل هذه المادة فوراً في بنية المقررات للمنصة.'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Academic Classification */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  {lang === 'fr' ? 'Discipline / Domaine' : 'المجال الأكاديمي'}
                </label>
                <select
                  value={newBookFaculty}
                  onChange={(e) => setNewBookFaculty(e.target.value as FacultyType)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-stone-900"
                >
                  <option value="droit">Droit & Sciences Juridiques</option>
                  <option value="economie">Économie & Gestion (SEG)</option>
                  <option value="sciences">Sciences & Technologies</option>
                  <option value="medecine">Médecine & Pharmacie</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  {lang === 'fr' ? 'Semestre / Niveau' : 'السداسي / المستوى'}
                </label>
                <select
                  value={newBookSemester}
                  onChange={(e) => setNewBookSemester(e.target.value as SemesterType)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-stone-900"
                >
                  <option value="S1">Semestre 1 (S1)</option>
                  <option value="S2">Semestre 2 (S2)</option>
                  <option value="S3">Semestre 3 (S3)</option>
                  <option value="S4">Semestre 4 (S4)</option>
                  <option value="S5">Semestre 5 (S5)</option>
                  <option value="S6">Semestre 6 (S6)</option>
                  <option value="Master">Master & Doctorat</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    {lang === 'fr' ? 'Prix Étudiant Subventionné (DH) *' : 'الثمن المدعم للطلبة (درهم) *'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newBookPriceMAD}
                    onChange={(e) => setNewBookPriceMAD(e.target.value)}
                    placeholder="0 pour gratuit, ou 45 DH"
                    className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50/40 text-stone-900 font-bold focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    {lang === 'fr' ? 'Prix de Vente Public (DH) *' : 'ثمن البيع للعموم (درهم) *'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newBookPublicPriceMAD}
                    onChange={(e) => setNewBookPublicPriceMAD(e.target.value)}
                    placeholder="Ex: 70 DH"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-stone-900 font-bold focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>
            </div>

            {/* Book Cover Upload Section (Requirement 6) */}
            <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-stone-900 flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-emerald-600" />
                  <span>{lang === 'fr' ? 'Image de Couverture du Livre *' : 'تحميل صورة غلاف الكتاب للمكتبة *'}</span>
                </label>
                <span className="text-[10px] text-stone-500 font-semibold">
                  {lang === 'fr' ? 'Sera affichée dans la bibliothèque et sert de lien pour acquisition au tarif préférentiel' : 'تظهر في المكتبة كرابط أنيق للتسجيل والاقتناء بالتعريفة التفضيلية'}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-4">
                {/* Live Preview */}
                <div className="w-24 aspect-[3/4] bg-stone-200 rounded-xl overflow-hidden border border-stone-300 shadow-sm flex items-center justify-center shrink-0">
                  <img
                    src={customCoverImage || newBookCover}
                    alt="Aperçu Couverture"
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 space-y-2">
                  <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-sm transition-colors">
                    <Upload className="w-4 h-4" />
                    <span>{lang === 'fr' ? 'Télécharger une image de couverture (JPG/PNG)' : 'تحميل صورة غلاف من جهازك (JPG/PNG)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleCoverFileUpload}
                    />
                  </label>

                  {customCoverImage && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomCoverImage(null);
                        setNewBookCover(generateDefaultCoverSvg(newBookTitleFr, professor.fullName, newBookFaculty));
                      }}
                      className="block text-[11px] text-rose-600 hover:underline cursor-pointer"
                    >
                      {lang === 'fr' ? 'Supprimer l\'image personnalisée' : 'إزالة الصورة المخصصة والعودة للتصميم التلقائي'}
                    </button>
                  )}

                  <p className="text-[11px] text-stone-500 leading-relaxed">
                    {lang === 'fr'
                      ? 'Téléversez la maquette de couverture de votre polycopié. Elle s\'affiche aux étudiants dans la bibliothèque et les liens partagés pour accéder à l\'inscription et au tarif préférentiel.'
                      : 'اختر صورة غلاف واضحة لمقررك. ستظهر هذه الصورة للطلبة في المكتبة وعند تقاسم الرابط، وتوجه الطالب مباشرة لمطبوع التسجيل للاستفادة من الأثمنة التفضيلية ثم تفعيل المقرر.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Syllabus Description */}
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                {lang === 'fr' ? 'Description & Programme du Cours' : 'وصف المحتوى ومحاور المادة'}
              </label>
              <textarea
                rows={2}
                value={newBookDesc}
                onChange={(e) => setNewBookDesc(e.target.value)}
                placeholder={lang === 'fr' ? 'Objectifs pédagogiques, plan du cours et références...' : 'أهداف المقرر ومحاور الدروس...'}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-stone-900 focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {/* DRM Protection Checklist */}
            <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 text-[11px] text-stone-600 space-y-1">
              <div className="font-bold text-stone-800 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>{lang === 'fr' ? 'Bouclier de Protection Actif par Défaut :' : 'حزمة الحماية النشطة تلقائياً:'}</span>
              </div>
              <p>✓ {lang === 'fr' ? 'Interdiction absolue d\'impression et de téléchargement' : 'حظر تام للتحميل والطباعة'}</p>
              <p>✓ {lang === 'fr' ? 'Filigrane dynamique avec nom et CNE de l\'étudiant' : 'علامة مائية متحركة بهوية الطالب'}</p>
              <p>✓ {lang === 'fr' ? 'Droits d\'auteur de 80% reversés directement sur votre compte bancaire' : 'صرف 80% من مستحقات حقوق التأليف لحسابك البنكي'}</p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className="px-4 py-2 rounded-xl text-stone-600 hover:bg-stone-100 font-bold"
              >
                {lang === 'fr' ? 'Annuler' : 'إلغاء'}
              </button>

              <button
                type="submit"
                disabled={isProcessingPdf}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer"
              >
                {isProcessingPdf ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>{lang === 'fr' ? 'Chiffrement DRM & Sauvegarde en cours...' : 'جاري تشفير وحفظ المقرر بأمان...'}</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>{lang === 'fr' ? 'Publier le Polycopié sur la Plateforme' : 'تأكيد رفع ونشر المقرر'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: PUBLISH NOTICE */}
        {activeTab === 'notice' && (
          <div className="p-5 bg-gradient-to-br from-amber-50 to-orange-50/40 border border-amber-200 rounded-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-600" />
                <h3 className="text-xs font-bold text-stone-900">
                  {lang === 'fr' ? 'Diffuser une Consigne ou un Avis à Vos Étudiants' : 'نشر توجيه أو إشعار لطلبتك في الصفحة الرئيسية'}
                </h3>
              </div>
              {publishedToast && (
                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{lang === 'fr' ? 'Avis publié !' : 'تم النشر!'}</span>
                </span>
              )}
            </div>

            <form onSubmit={handlePublishNotice} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                  {lang === 'fr' ? 'Intitulé du Module / Matière' : 'المادة أو المقرر المعني'}
                </label>
                <input
                  type="text"
                  required
                  value={noticeModuleName}
                  onChange={(e) => setNoticeModuleName(e.target.value)}
                  placeholder="Ex: Droit Civil S3 - Obligations & Contrats"
                  className="w-full p-2 bg-white border border-stone-300 rounded-lg text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    {lang === 'fr' ? 'Message (Français)' : 'نص الإشعار (بالفرنسية)'}
                  </label>
                  <textarea
                    rows={2}
                    value={noticeMessageFr}
                    onChange={(e) => setNoticeMessageFr(e.target.value)}
                    placeholder="Consignes de préparation, révision ou examens..."
                    className="w-full p-2 bg-white border border-stone-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    {lang === 'fr' ? 'Message (Arabe)' : 'نص الإشعار (بالعربية)'}
                  </label>
                  <textarea
                    rows={2}
                    dir="rtl"
                    value={noticeMessageAr}
                    onChange={(e) => setNoticeMessageAr(e.target.value)}
                    placeholder="توجيهات الاختبارات أو المذاكرة..."
                    className="w-full p-2 bg-white border border-stone-300 rounded-lg text-xs text-right"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{lang === 'fr' ? 'Diffuser l\'Avis aux Étudiants' : 'نشر الإشعار رسمياً'}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* Book Share & Publish Modal (QR & Link) */}
      <BookShareModal
        book={sharingModalBook}
        isOpen={!!sharingModalBook}
        onClose={() => setSharingModalBook(null)}
        lang={lang}
        sharedBy="professor"
      />
    </div>
  );
};
