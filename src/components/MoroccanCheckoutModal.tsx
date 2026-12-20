import emailjs from '@emailjs/browser';
import React, { useState } from 'react';
import { db, storage } from '../firebase';
import { collection, addDoc, serverTimestamp, doc, setDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import {
  X,
  Upload,
  CheckCircle2,
  Loader2,
  CreditCard,
  Phone,
  Key,
  ShieldCheck,
  User,
  Mail,
  Award,
  KeyRound,
  Eye,
  EyeOff,
  FileText,
  ArrowLeft,
  ArrowRight,
  Copy,
  Check,
  AlertCircle,
  BookOpen,
  LogIn,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import { Book, StudentProfile, Professor } from '../types';
import { UNIVERSITIES_DATABASE } from '../data/mockBooks';
import {
  getStoredStudents,
  saveStoredStudents,
  saveStoredCurrentStudent,
  isStudentRegistered,
  PLATFORM_GMAIL,
  getOrGenerateDeviceId,
  setLocalSessionId,
  generateDefaultCoverSvg,
} from '../utils/storage';
import {
  saveStudentToFirestore,
  registerStudentSessionApi,
  findStudentInFirestore,
} from '../services/firestoreService';

interface MoroccanCheckoutModalProps {
  book: Book | {
    id: string;
    title: string;
    titleAr?: string;
    author?: string;
    coverImage?: string;
    faculty?: any;
    facultyLabel?: string;
    isFree?: boolean;
    price?: number;
    priceMAD?: number;
  };
  student?: StudentProfile | null;
  professors?: Professor[];
  adminRib?: string;
  onClose: () => void;
  onSuccess?: (method: any, details: any, drmCode?: string) => void;
  onSaveStudentProfile?: (updated: StudentProfile) => void;
  onGoToLibrary?: () => void;
  lang?: 'fr' | 'ar' | string;
}

const CASH_PLUS_ACCOUNT = '835780030017922633209157';

export const MoroccanCheckoutModal: React.FC<MoroccanCheckoutModalProps> = ({
  book,
  student,
  professors = [],
  onClose,
  onSuccess,
  onSaveStudentProfile,
  onGoToLibrary,
  lang = 'ar',
}) => {
  const isFr = lang === 'fr';
  const alreadyRegistered = isStudentRegistered(student);

  // 3-Step Wizard State: 1 = مطبوع الاشتراك | 2 = شروط وعقد الشراء | 3 = لوحة الاقتناء
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [authMode, setAuthMode] = useState<'subscribe' | 'login'>('subscribe');
  const [stepError, setStepError] = useState<string | null>(null);
  const [processingStep1, setProcessingStep1] = useState(false);

  // Step 1: Subscription Form State
  const initialCleanName = alreadyRegistered ? (student?.fullName || '') : '';
  const initialCleanId = alreadyRegistered ? (student?.studentId || '') : '';
  const initialCleanEmail =
    alreadyRegistered && student?.email && student.email !== 'etudiant@univ.ac.ma'
      ? student.email
      : '';
  const initialCleanPhone =
    student?.phone && student.phone !== '06 61 23 45 67' ? student.phone : '';

  const [activeProfile, setActiveProfile] = useState<StudentProfile | null>(
    alreadyRegistered && student ? student : null
  );
  const [fullName, setFullName] = useState(initialCleanName);
  const [studentId, setStudentId] = useState(initialCleanId);
  const [email, setEmail] = useState(initialCleanEmail);
  const [phone, setPhone] = useState(initialCleanPhone);
  const [pinCode, setPinCode] = useState(student?.pinCode || '');
  const [showPin, setShowPin] = useState(false);

  // University & Faculty selection (defaults to UAE / FSJES Tétouan when available)
  const defaultUniv =
    UNIVERSITIES_DATABASE.find((u) =>
      student?.university ? student.university.includes(u.code) : u.code === 'UAE'
    ) || UNIVERSITIES_DATABASE[0];
  const [selectedUnivCode, setSelectedUnivCode] = useState<string>(defaultUniv.code);
  const currentUniv =
    UNIVERSITIES_DATABASE.find((u) => u.code === selectedUnivCode) || UNIVERSITIES_DATABASE[0];
  const defaultFac =
    (alreadyRegistered && student?.faculty) ||
    currentUniv.faculties.find((f) => f.toLowerCase().includes('tétouan') || f.toLowerCase().includes('tetouan')) ||
    currentUniv.faculties[0] ||
    'FSJES Tétouan';
  const [selectedFaculty, setSelectedFaculty] = useState<string>(defaultFac);

  // Quick Login mode inside Step 1 (for returning students who already created a profile)
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [showLoginPin, setShowLoginPin] = useState(false);

  // Step 2: Purchase Contract Approval State
  const [contractAccepted, setContractAccepted] = useState(false);

  // Step 3: Checkout & Receipt Upload State
  const [paymentChannel, setPaymentChannel] = useState<'bank_mobile' | 'cash_plus'>('bank_mobile');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [issuedDrmKey, setIssuedDrmKey] = useState<string>('');
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [whatsAppUrl, setWhatsAppUrl] = useState<string>('');

  const actualPrice = Number((book as any)?.priceMAD ?? (book as any)?.price ?? 0);
  const isActuallyFree = Boolean((book as any)?.isFree && actualPrice === 0);
  const displayBookTitle = !isFr && (book as any)?.titleAr ? (book as any).titleAr : book.title;

  // Dynamic Payment Recipient Resolution: Professor Direct 100% vs Platform Account
  const normalizeAuthor = (s: string) =>
    (s || '').toLowerCase().replace(/^pr\.?\s*/i, '').replace(/أ\.|ذ\.|د\./g, '').trim();
  const bookAuthorNorm = normalizeAuthor((book as any)?.author || '');
  const matchedProfessor =
    professors.find((p) => {
      const pNorm = normalizeAuthor(p.fullName);
      return pNorm && bookAuthorNorm && (pNorm === bookAuthorNorm || bookAuthorNorm.includes(pNorm) || pNorm.includes(bookAuthorNorm));
    }) || null;

  const profDirectRib = (matchedProfessor?.directCollectionAccount || matchedProfessor?.bankRib || '').trim();
  const isDirectProfessorPayment =
    matchedProfessor?.collectionMode === 'professor_direct' && profDirectRib.length >= 6;
  const activePaymentAccount = isDirectProfessorPayment ? profDirectRib : CASH_PLUS_ACCOUNT;
  const activePaymentBank = isDirectProfessorPayment
    ? matchedProfessor?.bankName || 'Banque / Cash Plus'
    : 'Cash Plus / RIB Officiel FAC en PDF';
  const activePaymentHolder = isDirectProfessorPayment
    ? matchedProfessor?.fullName || (book as any)?.author || 'Professeur'
    : 'FAC en PDF (حساب المنصة الرسمي)';

  const handleUniversityChange = (code: string) => {
    setSelectedUnivCode(code);
    const univ = UNIVERSITIES_DATABASE.find((u) => u.code === code);
    if (univ && univ.faculties.length > 0) {
      setSelectedFaculty(univ.faculties[0]);
    }
  };

  const handleCopyCashPlus = async () => {
    try {
      await navigator.clipboard.writeText(activePaymentAccount);
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  // STEP 1A: Confirm or Create Subscription Form -> Advance to Step 2
  const handleStep1SubscribeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStepError(null);

    const cleanName = fullName.trim();
    const cleanCne = studentId.trim();
    const cleanMail = email.trim().toLowerCase();
    const cleanTel = phone.trim();
    const cleanPin = pinCode.trim();

    if (!cleanName || !cleanCne || !cleanMail || !cleanTel) {
      setStepError(
        isFr
          ? 'Veuillez remplir votre nom complet, CNE/Massar, e-mail et numéro WhatsApp.'
          : 'يرجى تعبئة الاسم الكامل، رقم مسار/الطالب، البريد الإلكتروني، ورقم الهاتف (واتساب).'
      );
      return;
    }

    if (!alreadyRegistered && cleanPin.length < 4) {
      setStepError(
        isFr
          ? 'Veuillez choisir un code secret (PIN) d\'au moins 4 caractères pour accéder à votre profil.'
          : 'يرجى اختيار قن سري (PIN) من 4 أرقام أو حروف على الأقل للولوج لاحقاً إلى بروفايل الطالب.'
      );
      return;
    }

    setProcessingStep1(true);
    try {
      const storedList = getStoredStudents();
      let existing = storedList.find(
        (s) =>
          (s.studentId && s.studentId.toLowerCase() === cleanCne.toLowerCase()) ||
          (s.email && s.email.toLowerCase() === cleanMail)
      );

      // Check Firestore if not in local storage (protects existing registered students)
      if (!existing && !alreadyRegistered) {
        try {
          const remoteDoc = await findStudentInFirestore(cleanMail);
          const remoteByCne = !remoteDoc ? await findStudentInFirestore(cleanCne.toLowerCase()) : null;
          const foundRemote = remoteDoc || remoteByCne;
          if (foundRemote) {
            existing = {
              id: foundRemote.id,
              fullName: foundRemote.fullName || foundRemote.name || cleanName,
              studentId: foundRemote.studentId || cleanCne,
              email: foundRemote.email || cleanMail,
              phone: foundRemote.phone || cleanTel,
              university: foundRemote.university || `${currentUniv.nameFr} (${currentUniv.code})`,
              faculty: foundRemote.faculty || selectedFaculty,
              drmLicenseKey: foundRemote.drmLicenseKey || '',
              pinCode: foundRemote.pinCode || '',
              status: foundRemote.status || 'active',
              acquiredBookIds: Array.isArray(foundRemote.acquiredBookIds) ? foundRemote.acquiredBookIds : [],
              bookProgress: foundRemote.bookProgress || {},
            };
          }
        } catch (err) {
          console.warn('Firestore lookup notice:', err);
        }
      }

      if (existing && existing.status === 'suspended') {
        setStepError(
          isFr
            ? `Ce compte étudiant est suspendu par l'administration (${PLATFORM_GMAIL}).`
            : `تم تجميد هذا الحساب من طرف الإدارة. يرجى التواصل مع (${PLATFORM_GMAIL}).`
        );
        setProcessingStep1(false);
        return;
      }

      // If an account with a PIN already exists and the student isn't logged in, verify PIN matches so accounts can't be overwritten
      if (!alreadyRegistered && existing && existing.pinCode && existing.pinCode !== cleanPin) {
        setStepError(
          isFr
            ? 'Cet e-mail ou CNE possède déjà un compte avec un autre code PIN. Saisissez votre code PIN habituel ou cliquez sur "J\'ai déjà un compte".'
            : 'هذا البريد أو رقم مسار مسجل مسبقاً بقن سري مختلف. أدخل قنك السري المسجل أو اختر "لدي حساب مسجل سابقاً" أعلاه.'
        );
        setProcessingStep1(false);
        return;
      }

      const deviceId = getOrGenerateDeviceId();
      const updatedProfile: StudentProfile = {
        id: (alreadyRegistered && student?.id) || existing?.id || `usr_student_${Date.now()}`,
        studentId: cleanCne,
        fullName: cleanName,
        email: cleanMail,
        phone: cleanTel,
        faculty: selectedFaculty,
        university: `${currentUniv.nameFr} (${currentUniv.code})`,
        registeredDevice: 'Navigateur Web Authentifié',
        registeredDeviceId: deviceId,
        drmLicenseKey:
          student?.drmLicenseKey ||
          existing?.drmLicenseKey ||
          `DRM-FAC-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
        acquiredBookIds: Array.from(
          new Set([
            ...(Array.isArray(student?.acquiredBookIds) ? student!.acquiredBookIds : []),
            ...(Array.isArray(existing?.acquiredBookIds) ? existing!.acquiredBookIds : []),
          ])
        ),
        bookProgress: existing?.bookProgress || student?.bookProgress || {},
        pinCode: cleanPin || student?.pinCode || existing?.pinCode || '1234',
        status: 'active',
      };

      await saveStudentToFirestore(updatedProfile);

      if (!alreadyRegistered) {
        try {
          const sessRes = await registerStudentSessionApi(cleanMail, cleanCne, deviceId);
          if (sessRes?.sessionId) {
            setLocalSessionId(sessRes.sessionId);
            updatedProfile.activeSessionId = sessRes.sessionId;
          }
        } catch (sessErr: any) {
          if (sessErr?.code === 'DEVICE_LIMIT_EXCEEDED' || sessErr?.status === 403) {
            setStepError(
              isFr
                ? 'Limite de changement d\'appareil atteinte (2 max par mois). Contactez l\'administration.'
                : (sessErr.message || 'تم تجاوز الحد الأقصى لتغيير الأجهزة (مرتان شهرياً). يرجى التواصل مع الإدارة لتصفير الجهاز.')
            );
            setProcessingStep1(false);
            return;
          }
        }
      }

      const nextList = existing
        ? storedList.map((s) => (s.id === existing!.id ? updatedProfile : s))
        : [updatedProfile, ...storedList];
      saveStoredStudents(nextList);
      saveStoredCurrentStudent(updatedProfile);
      setActiveProfile(updatedProfile);
      onSaveStudentProfile?.(updatedProfile);

      setStep(2);
    } finally {
      setProcessingStep1(false);
    }
  };

  // STEP 1B: Quick Login for Returning Students -> Advance to Step 2
  const handleStep1QuickLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setStepError(null);

    const cleanIdent = loginIdentifier.trim().toLowerCase();
    const cleanPin = loginPin.trim();
    if (!cleanIdent || !cleanPin) {
      setStepError(
        isFr
          ? 'Veuillez saisir votre CNE/E-mail et votre code secret (PIN).'
          : 'يرجى إدخال رقم مسار أو البريد الإلكتروني والقن السري.'
      );
      return;
    }

    setProcessingStep1(true);
    try {
      const students = getStoredStudents();
      let foundStudent = students.find(
        (s) =>
          (s.studentId && s.studentId.toLowerCase() === cleanIdent) ||
          (s.email && s.email.toLowerCase() === cleanIdent)
      );

      if (!foundStudent) {
        const remoteDoc = await findStudentInFirestore(cleanIdent);
        if (remoteDoc) {
          foundStudent = {
            id: remoteDoc.id,
            fullName: remoteDoc.fullName || remoteDoc.name || '',
            studentId: remoteDoc.studentId || '',
            email: remoteDoc.email || '',
            phone: remoteDoc.phone || '',
            university: remoteDoc.university || 'Université Abdelmalek Essaâdi (UAE)',
            faculty: remoteDoc.faculty || 'FSJES Tétouan',
            drmLicenseKey: remoteDoc.drmLicenseKey || '',
            pinCode: remoteDoc.pinCode || '',
            status: remoteDoc.status || 'active',
            acquiredBookIds: Array.isArray(remoteDoc.acquiredBookIds) ? remoteDoc.acquiredBookIds : [],
            bookProgress: remoteDoc.bookProgress || {},
          };
        }
      }

      if (!foundStudent) {
        setStepError(
          isFr
            ? 'Aucun compte trouvé. Remplissez le formulaire d\'abonnement pour continuer.'
            : 'لم يتم العثور على حساب مسجل بهذه المعطيات. يرجى اختيار "مطبوع اشتراك طالب" لتعبئة بياناتك.'
        );
        setProcessingStep1(false);
        return;
      }

      if (foundStudent.status === 'suspended') {
        setStepError(
          isFr
            ? `Ce compte est suspendu par l'administration (${PLATFORM_GMAIL}).`
            : `تم تجميد هذا الحساب من طرف الإدارة (${PLATFORM_GMAIL}).`
        );
        setProcessingStep1(false);
        return;
      }

      const expectedPin = foundStudent.pinCode || '123456';
      if (cleanPin !== expectedPin) {
        setStepError(
          isFr
            ? 'Code secret (PIN) incorrect.'
            : 'القن السري غير صحيح. تأكد من القن أو تواصل مع الإدارة.'
        );
        setProcessingStep1(false);
        return;
      }

      try {
        const deviceId = getOrGenerateDeviceId();
        const sessionRes = await registerStudentSessionApi(
          foundStudent.email,
          foundStudent.studentId,
          deviceId
        );
        if (sessionRes?.sessionId) {
          setLocalSessionId(sessionRes.sessionId);
          foundStudent = {
            ...foundStudent,
            activeSessionId: sessionRes.sessionId,
            registeredDeviceId: deviceId,
          };
        }
      } catch (sessErr: any) {
        if (sessErr?.code === 'DEVICE_LIMIT_EXCEEDED' || sessErr?.status === 403) {
          setStepError(
            isFr
              ? 'Limite de changement d\'appareil atteinte (2 max par mois).'
              : (sessErr.message || 'تم تجاوز الحد الأقصى لتغيير الأجهزة (مرتان شهرياً). يرجى التواصل مع الإدارة لتصفير الجهاز.')
          );
          setProcessingStep1(false);
          return;
        }
      }

      saveStoredCurrentStudent(foundStudent);
      setActiveProfile(foundStudent);
      setFullName(foundStudent.fullName);
      setStudentId(foundStudent.studentId);
      setEmail(foundStudent.email);
      if (foundStudent.phone && foundStudent.phone !== '06 61 23 45 67') {
        setPhone(foundStudent.phone);
      }
      onSaveStudentProfile?.(foundStudent);
      setStep(2);
    } finally {
      setProcessingStep1(false);
    }
  };

  // STEP 2: Validate Contract Approval -> Advance to Step 3
  const handleStep2Continue = () => {
    setStepError(null);
    if (!contractAccepted) {
      setStepError(
        isFr
          ? 'Veuillez cocher la case d\'acceptation du contrat d\'achat pour continuer.'
          : 'يرجى التأشير بالموافقة على شروط وعقد الشراء للمتابعة إلى لوحة الاقتناء.'
      );
      return;
    }
    setStep(3);
  };

  // STEP 3A: Free Book Direct Activation
  const handleActivateFreeBook = () => {
    const freeKey = `FAC-FREE-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    onSuccess?.('Gratuit', {}, freeKey);
  };

  // STEP 3B: Paid Book Order & Receipt Submission
  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setStepError(null);

    const finalName = (activeProfile?.fullName || fullName).trim();
    const finalEmail = (activeProfile?.email || email).trim().toLowerCase();
    const finalPhone = (phone || activeProfile?.phone || '').trim();
    const finalCne = (activeProfile?.studentId || studentId).trim();

    if (!receiptFile || !finalName || !finalEmail || !finalPhone) {
      setStepError(
        isFr
          ? 'Veuillez vérifier votre numéro de téléphone et joindre la photo du reçu Cash Plus.'
          : 'يرجى التأكد من رقم الهاتف وإرفاق صورة واضحة لوصل الأداء (Cash Plus).'
      );
      return;
    }

    setUploading(true);
    try {
      // 1. Upload receipt image/PDF to Firebase Storage
      const storageRef = ref(storage, `receipts/${Date.now()}_${receiptFile.name}`);
      const uploadResult = await uploadBytes(storageRef, receiptFile);
      const receiptUrl = await getDownloadURL(uploadResult.ref);

      // 2. Optional EmailJS notification
      try {
        const emailjsServiceId =
          (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_EMAILJS_SERVICE_ID) ||
          (import.meta as any)?.env?.VITE_EMAILJS_SERVICE_ID ||
          '';
        const emailjsTemplateId =
          (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID) ||
          (import.meta as any)?.env?.VITE_EMAILJS_TEMPLATE_ID ||
          '';
        const emailjsPublicKey =
          (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY) ||
          (import.meta as any)?.env?.VITE_EMAILJS_PUBLIC_KEY ||
          '';

        if (emailjsServiceId && emailjsTemplateId && emailjsPublicKey) {
          await emailjs.send(
            emailjsServiceId,
            emailjsTemplateId,
            {
              student_name: finalName,
              student_email: finalEmail,
              student_phone: finalPhone,
              book_title: book?.title || 'Livre universitaire',
              receipt_url: receiptUrl,
            },
            emailjsPublicKey
          );
        }
      } catch (emailErr) {
        console.warn('EmailJS notice:', emailErr);
      }

      // 3. Generate DRM key (pending admin validation)
      const generatedDrmKey = `FAC-2026-${Math.random()
        .toString(36)
        .substring(2, 7)
        .toUpperCase()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
      setIssuedDrmKey(generatedDrmKey);

      // 4. Create drm_keys record in Firestore
      await addDoc(collection(db, 'drm_keys'), {
        key: generatedDrmKey,
        bookId: book?.id || '',
        bookTitle: book?.title || '',
        bookAuthor: (book as any)?.author || '',
        bookPrice: actualPrice,
        studentEmail: finalEmail,
        studentName: finalName,
        studentPhone: finalPhone,
        studentId: finalCne,
        collectionMode: isDirectProfessorPayment ? 'professor_direct' : 'platform',
        recipientAccount: activePaymentAccount,
        recipientLabel: activePaymentHolder,
        contractAccepted: true,
        contractAcceptedAt: new Date().toISOString(),
        deviceId: null,
        status: 'pending',
        createdAt: serverTimestamp(),
      });

      const paymentMethodLabel =
        paymentChannel === 'bank_mobile'
          ? 'التحويل البنكي عبر تطبيق الهاتف (Virement Bancaire Mobile)'
          : 'Cash Plus (وكالة أو تطبيق الهاتف)';

      // 5. Create paymentOrders record in Firestore (80% professor / 20% platform)
      const authorCut = Math.round(actualPrice * 0.8 * 100) / 100;
      const platformCut = Math.round(actualPrice * 0.2 * 100) / 100;

      await addDoc(collection(db, 'paymentOrders'), {
        bookId: book?.id || '',
        bookTitle: book?.title || '',
        bookAuthor: (book as any)?.author || '',
        bookPrice: actualPrice,
        authorPart: authorCut,
        platformPart: platformCut,
        studentName: finalName,
        studentEmail: finalEmail,
        studentPhone: finalPhone,
        studentId: finalCne,
        paymentMethod: paymentMethodLabel,
        collectionMode: isDirectProfessorPayment ? 'professor_direct' : 'platform',
        recipientAdminRib: activePaymentAccount,
        recipientLabel: activePaymentHolder,
        professorName: matchedProfessor?.fullName || (book as any)?.author || '',
        receiptUrl,
        drmKey: generatedDrmKey,
        contractAccepted: true,
        status: 'en_attente',
        createdAt: serverTimestamp(),
      });

      // 6. Sync student profile document cleanly without touching protected session fields
      try {
        const studentDocId = finalEmail.replace(/[^a-z0-9]/g, '_');
        await setDoc(
          doc(db, 'students', studentDocId),
          {
            id: studentDocId,
            fullName: finalName,
            name: finalName,
            studentId: finalCne,
            email: finalEmail,
            phone: finalPhone,
            university: activeProfile?.university || `${currentUniv.nameFr} (${currentUniv.code})`,
            faculty: activeProfile?.faculty || selectedFaculty,
            pinCode: activeProfile?.pinCode || pinCode.trim() || '1234',
            status: 'active',
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (stdErr) {
        console.warn('Error syncing student doc:', stdErr);
      }

      // 7. Build WhatsApp confirmation URL for Admin Phone (إرسال الطلب للهاتف كما كان سابقاً)
      const adminWhatsApp =
        (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_WHATSAPP_NUMBER) ||
        (import.meta as any)?.env?.VITE_WHATSAPP_NUMBER ||
        '212645987915';
      const cleanAdminPhone = adminWhatsApp.replace(/[^0-9]/g, '');

      const textMessage = encodeURIComponent(
        `مرحباً إدارة FAC en PDF 🎓\n` +
          `أود تأكيد طلبي لاقتناء المطبوع الجامعي:\n` +
          `📘 الكتاب: ${book?.title}\n` +
          `👤 الاسم الكامل: ${finalName}\n` +
          `🆔 رقم الطالب (CNE): ${finalCne}\n` +
          `📱 هاتف الطالب: ${finalPhone}\n` +
          `📧 البريد الإلكتروني: ${finalEmail}\n` +
          `💰 المبلغ المؤدى: ${actualPrice} درهم\n` +
          `💳 طريقة الدفع: ${paymentMethodLabel}\n` +
          `🏦 الحساب المستفيد: ${isDirectProfessorPayment ? `حساب الأستاذ المباشر (${activePaymentHolder})` : 'حساب المنصة الرسمي'}\n` +
          `🧾 رابط صورة الوصل:\n${receiptUrl}`
      );
      const waLink = `https://api.whatsapp.com/send?phone=${cleanAdminPhone}&text=${textMessage}`;
      setWhatsAppUrl(waLink);

      // 8. Send Email Notification to Admin & Student (/api/send-email)
      try {
        await fetch('/api/send-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentName: finalName,
            studentEmail: finalEmail,
            studentPhone: finalPhone,
            studentId: finalCne,
            bookTitle: book?.title,
            bookPrice: actualPrice,
            paymentMethod: paymentMethodLabel,
            receiptUrl,
          }),
        });
      } catch (emailApiErr) {
        console.warn('Email API notice:', emailApiErr);
      }

      // 9. Trigger WhatsApp dispatch to Admin phone automatically
      try {
        const popup = window.open(waLink, '_blank');
        if (!popup) {
          // Fallback link click for stricter mobile browsers
          const a = document.createElement('a');
          a.href = waLink;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        }
      } catch (waErr) {
        console.warn('WhatsApp popup notice:', waErr);
      }

      setSubmitted(true);
    } catch (error) {
      console.error('Error submitting order:', error);
      setStepError(
        isFr
          ? 'Une erreur est survenue lors de l\'envoi du reçu. Veuillez réessayer.'
          : 'حدث خطأ أثناء رفع الوصل، يرجى التأكد من اتصالك بالإنترنت والمحاولة مرة أخرى.'
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-950/85 backdrop-blur-md overflow-y-auto"
      dir={isFr ? 'ltr' : 'rtl'}
    >
      <div className="bg-white border border-stone-200 w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden my-4 max-h-[94vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* Top Header + Book Summary */}
        <div className="bg-stone-950 text-white px-5 py-4 border-b border-stone-800 shrink-0">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-black text-white">
                  {isFr ? 'Acquisition Simplifiée du Cours' : 'مسار اقتناء الكتاب الجامعي'}
                </h3>
                <p className="text-[11px] text-stone-400">
                  {isFr
                    ? '3 étapes simples : Abonnement → Contrat → Paiement'
                    : '3 خطوات سهلة ومباشرة: مطبوع الاشتراك ← عقد الشراء ← لوحة الاقتناء'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-stone-400 hover:text-white hover:bg-stone-800 rounded-xl transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Selected Book Mini Card */}
          <div className="p-2.5 rounded-2xl bg-stone-900/90 border border-stone-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={
                  (book as any)?.coverImage ||
                  generateDefaultCoverSvg(book.title, (book as any)?.author || '', (book as any)?.faculty || 'droit')
                }
                alt={book.title}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = generateDefaultCoverSvg(
                    book.title,
                    (book as any)?.author || '',
                    (book as any)?.faculty || 'droit'
                  );
                }}
                className="w-10 h-13 object-cover rounded-lg border border-stone-700 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-white truncate">{displayBookTitle}</div>
                {(book as any)?.author && (
                  <div className="text-[11px] text-stone-400 truncate">{(book as any).author}</div>
                )}
              </div>
            </div>

            <div className="shrink-0 text-center px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40">
              {isActuallyFree ? (
                <span className="text-xs font-black text-emerald-400">
                  {isFr ? 'Gratuit' : 'مجاني'}
                </span>
              ) : (
                <div className="text-sm font-black text-amber-400 tabular-nums whitespace-nowrap">
                  {actualPrice} <span className="text-[11px] font-bold">{isFr ? 'DH' : 'درهم'}</span>
                </div>
              )}
            </div>
          </div>

          {/* 3-Step Visual Progress Bar */}
          {!submitted && (
            <div className="grid grid-cols-3 gap-2 mt-3.5 pt-3 border-t border-stone-800/90 text-[11px] font-bold">
              <div
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border transition-all ${
                  step === 1
                    ? 'bg-amber-500 text-stone-950 border-amber-400 shadow-sm'
                    : 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-stone-950/20 flex items-center justify-center text-[10px] font-black shrink-0">
                  {step > 1 ? '✓' : '1'}
                </span>
                <span className="truncate">{isFr ? 'Abonnement' : 'مطبوع الاشتراك'}</span>
              </div>

              <div
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border transition-all ${
                  step === 2
                    ? 'bg-amber-500 text-stone-950 border-amber-400 shadow-sm'
                    : step > 2
                    ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                    : 'bg-stone-900 text-stone-500 border-stone-800'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-stone-950/20 flex items-center justify-center text-[10px] font-black shrink-0">
                  {step > 2 ? '✓' : '2'}
                </span>
                <span className="truncate">{isFr ? 'Contrat d\'achat' : 'عقد الشراء'}</span>
              </div>

              <div
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border transition-all ${
                  step === 3
                    ? 'bg-amber-500 text-stone-950 border-amber-400 shadow-sm'
                    : 'bg-stone-900 text-stone-500 border-stone-800'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-stone-950/20 flex items-center justify-center text-[10px] font-black shrink-0">
                  3
                </span>
                <span className="truncate">{isFr ? 'Acquisition' : 'لوحة الاقتناء'}</span>
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Step Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 text-stone-900">
          {stepError && (
            <div className="mb-4 p-3.5 bg-rose-50 border border-rose-300 rounded-2xl flex items-start gap-2.5 text-rose-900 text-xs font-bold">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{stepError}</span>
            </div>
          )}

          {/* =========================================================
              STEP 1: مطبوع الاشتراك (STUDENT SUBSCRIPTION FORM)
             ========================================================= */}
          {!submitted && step === 1 && (
            <div className="space-y-4">
              {alreadyRegistered ? (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-2.5 text-xs text-emerald-900 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {isFr
                      ? 'Vos informations étudiantes sont pré-remplies. Vérifiez votre numéro WhatsApp puis continuez vers le contrat.'
                      : 'معطياتك مسجلة مسبقاً — يرجى التأكد من رقم الهاتف (واتساب) ثم الضغط على المتابعة إلى شروط وعقد الشراء.'}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 p-1 bg-stone-100 rounded-2xl text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('subscribe');
                      setStepError(null);
                    }}
                    className={`flex-1 py-2.5 px-3 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      authMode === 'subscribe'
                        ? 'bg-white text-stone-950 shadow-xs'
                        : 'text-stone-500 hover:text-stone-900'
                    }`}
                  >
                    <User className="w-3.5 h-3.5 text-amber-600" />
                    <span>{isFr ? 'Formulaire d\'abonnement' : 'تعبئة مطبوع الاشتراك'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setStepError(null);
                    }}
                    className={`flex-1 py-2.5 px-3 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      authMode === 'login'
                        ? 'bg-white text-stone-950 shadow-xs'
                        : 'text-stone-500 hover:text-stone-900'
                    }`}
                  >
                    <LogIn className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{isFr ? 'J\'ai déjà un compte' : 'لدي حساب مسجل سابقاً'}</span>
                  </button>
                </div>
              )}

              {!alreadyRegistered && authMode === 'login' ? (
                <form onSubmit={handleStep1QuickLogin} className="space-y-4 pt-1">
                  <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-2xl text-xs text-stone-600">
                    {isFr
                      ? 'Connectez-vous avec votre CNE/Massar ou e-mail et votre code secret (PIN) pour passer directement au contrat d\'achat.'
                      : 'أدخل رقم مسار (أو البريد الإلكتروني) والقن السري المسجل سابقاً للمرور مباشرة إلى عقد الشراء.'}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {isFr ? 'CNE / Massar ou E-mail *' : 'رقم مسار (CNE) أو البريد الإلكتروني *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder="Ex: P134567890 أو student@gmail.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {isFr ? 'Code Secret (PIN) *' : 'القن السري (PIN) *'}
                    </label>
                    <div className="relative">
                      <input
                        type={showLoginPin ? 'text' : 'password'}
                        required
                        value={loginPin}
                        onChange={(e) => setLoginPin(e.target.value)}
                        placeholder="••••"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-xs font-mono tracking-widest focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPin(!showLoginPin)}
                        className="absolute left-3 rtl:left-3 rtl:right-auto right-3 top-2.5 text-stone-400 hover:text-stone-700"
                      >
                        {showLoginPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={processingStep1}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:bg-stone-300 text-white font-black text-xs sm:text-sm rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
                  >
                    {processingStep1 ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>
                          {isFr
                            ? 'Continuer vers les conditions & contrat d\'achat'
                            : 'متابعة إلى شروط وعقد الشراء'}
                        </span>
                        {isFr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleStep1SubscribeSubmit} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        {isFr ? 'Nom et Prénom de l\'Étudiant *' : 'الاسم الكامل للطالب *'}
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-stone-400 absolute right-3 rtl:right-3 ltr:left-3 ltr:right-auto top-2.5 pointer-events-none" />
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder={isFr ? 'Ex: Mohamed El Amrani' : 'مثال: محمد العمراني'}
                          className="w-full pr-9 pl-3 ltr:pl-9 ltr:pr-3 py-2.5 rounded-xl border border-stone-300 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        {isFr ? 'Code Massar / CNE *' : 'رقم مسار أو رقم بطاقة الطالب (CNE) *'}
                      </label>
                      <div className="relative">
                        <Award className="w-4 h-4 text-stone-400 absolute right-3 rtl:right-3 ltr:left-3 ltr:right-auto top-2.5 pointer-events-none" />
                        <input
                          type="text"
                          required
                          value={studentId}
                          onChange={(e) => setStudentId(e.target.value)}
                          placeholder="Ex: P134567890"
                          className="w-full pr-9 pl-3 ltr:pl-9 ltr:pr-3 py-2.5 rounded-xl border border-stone-300 text-xs uppercase font-mono focus:ring-2 focus:ring-amber-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        {isFr ? 'Adresse E-mail *' : 'البريد الإلكتروني *'}
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-stone-400 absolute right-3 rtl:right-3 ltr:left-3 ltr:right-auto top-2.5 pointer-events-none" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="student@gmail.com"
                          dir="ltr"
                          className="w-full pr-9 pl-3 ltr:pl-9 ltr:pr-3 py-2.5 rounded-xl border border-stone-300 text-xs text-left focus:ring-2 focus:ring-amber-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        {isFr ? 'Téléphone (WhatsApp) *' : 'رقم الهاتف (واتساب للتفعيل) *'}
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-stone-400 absolute right-3 rtl:right-3 ltr:left-3 ltr:right-auto top-2.5 pointer-events-none" />
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="06XXXXXXXX"
                          dir="ltr"
                          className="w-full pr-9 pl-3 ltr:pl-9 ltr:pr-3 py-2.5 rounded-xl border border-stone-300 text-xs font-mono text-left focus:ring-2 focus:ring-amber-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        {isFr ? 'Université' : 'الجامعة'}
                      </label>
                      <select
                        value={selectedUnivCode}
                        onChange={(e) => handleUniversityChange(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      >
                        {UNIVERSITIES_DATABASE.map((u) => (
                          <option key={u.code} value={u.code}>
                            {isFr ? `${u.nameFr} (${u.code})` : `${u.nameAr || u.nameFr} (${u.code})`}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        {isFr ? 'Faculté / Établissement' : 'الكلية / المؤسسة'}
                      </label>
                      <select
                        value={selectedFaculty}
                        onChange={(e) => setSelectedFaculty(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      >
                        {currentUniv.faculties.map((f, idx) => (
                          <option key={idx} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* PIN creation for accessing Student Profile later (shown only if not already logged in) */}
                  {!alreadyRegistered && (
                    <div className="p-3.5 bg-amber-50/80 border border-amber-200 rounded-2xl space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                          <KeyRound className="w-4 h-4 text-amber-600" />
                          <span>
                            {isFr
                              ? 'Choisissez un Code Secret (PIN) pour votre Profil Étudiant *'
                              : 'اختر قناً سرياً (PIN) للدخول لاحقاً إلى بروفايل الطالب *'}
                          </span>
                        </label>
                      </div>
                      <div className="relative">
                        <input
                          type={showPin ? 'text' : 'password'}
                          required
                          value={pinCode}
                          onChange={(e) => setPinCode(e.target.value)}
                          placeholder={isFr ? 'Au moins 4 chiffres ou lettres (ex: 1234)' : '4 أرقام أو حروف على الأقل (مثال: 2026)'}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-amber-300 bg-white text-xs font-mono tracking-widest focus:ring-2 focus:ring-amber-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPin(!showPin)}
                          className="absolute left-3 rtl:left-3 rtl:right-auto ltr:right-3 ltr:left-auto top-2.5 text-stone-500 hover:text-stone-800 cursor-pointer"
                        >
                          {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <p className="text-[11px] text-amber-900/80">
                        {isFr
                          ? 'Retenez ce code : il vous permettra d\'ouvrir votre Profil Étudiant et de lire votre livre dès son activation.'
                          : 'احتفظ بهذا القن السري؛ فبه ستدخل إلى "بروفايل الطالب" لمطالعة الكتاب فور تفعيله.'}
                      </p>
                    </div>
                  )}

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={processingStep1}
                      className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 disabled:opacity-60 text-stone-950 font-black text-xs sm:text-sm rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
                    >
                      {processingStep1 ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>{isFr ? 'Enregistrement...' : 'جاري حفظ مطبوع الاشتراك...'}</span>
                        </>
                      ) : (
                        <>
                          <span>
                            {isFr
                              ? 'Valider et passer au contrat d\'achat'
                              : 'تأكيد مطبوع الاشتراك والانتقال إلى شروط وعقد الشراء'}
                          </span>
                          {isFr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* =========================================================
              STEP 2: الموافقة على شروط وعقد الشراء (PURCHASE CONTRACT)
             ========================================================= */}
          {!submitted && step === 2 && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3">
                <FileText className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <h4 className="font-black text-stone-900 text-sm">
                    {isFr
                      ? 'Contrat & Conditions d\'Acquisition de Licence Numérique'
                      : 'عقد وشروط اقتناء المطبوع الجامعي الرقمي'}
                  </h4>
                  <p className="text-stone-600 mt-0.5">
                    {isFr
                      ? `Souscripteur : ${activeProfile?.fullName || fullName} (${activeProfile?.studentId || studentId})`
                      : `الطالب المشترك: ${activeProfile?.fullName || fullName} — رقم الطالب: ${activeProfile?.studentId || studentId}`}
                  </p>
                </div>
              </div>

              {/* Scrollable Contract Clauses */}
              <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl max-h-64 overflow-y-auto space-y-3 text-xs text-stone-700 leading-relaxed">
                <div className="p-3 bg-white rounded-xl border border-stone-200/80">
                  <div className="font-bold text-stone-900 mb-1">
                    {isFr
                      ? 'Article 1 — Acquisition Volontaire & Objectif Académique'
                      : 'البند 1 — حرية الاقتناء والغاية المعرفية'}
                  </div>
                  <p>
                    {isFr
                      ? 'L\'étudiant déclare et reconnaît acquérir cet ouvrage de son plein gré afin d\'enrichir ses connaissances académiques et scientifiques.'
                      : 'يقرّ الطالب بأنه يشتري الكتاب بمحض إرادته الحرة لإغناء معارفه العلمية والأكاديمية.'}
                  </p>
                </div>

                <div className="p-3 bg-white rounded-xl border border-stone-200/80">
                  <div className="font-bold text-stone-900 mb-1">
                    {isFr
                      ? 'Article 2 — Protection des Droits d\'Auteur & Interdiction de Reproduction (DRM)'
                      : 'البند 2 — حماية حقوق المؤلف وتجريم استنساخ الكتب (DRM)'}
                  </div>
                  <p>
                    {isFr
                      ? 'L\'achat confère une licence nominative personnelle de lecture in-app (session unique). Toute reproduction, copie, capture d\'écran ou diffusion des ouvrages constitue une violation grave des droits d\'auteur punie par la loi et entraîne la suspension immédiate du compte.'
                      : 'يمنح اقتناء الكتاب ترخيصاً فردياً للمطالعة الآمنة داخل التطبيق حصراً (جلسة نشطة واحدة). ويُعدّ استنساخ الكتب أو تصويرها أو إعادة نشرها مخالفة جسيمة لحقوق المؤلف يُعاقب عليها القانون، وتؤدي فوراً إلى تعليق الحساب.'}
                  </p>
                </div>

                <div className="p-3 bg-white rounded-xl border border-stone-200/80">
                  <div className="font-bold text-stone-900 mb-1">
                    {isFr
                      ? 'Article 3 — Limitation de Responsabilité Technique'
                      : 'البند 3 — حدود المسؤولية التقنية عن الأجهزة والشبكة'}
                  </div>
                  <p>
                    {isFr
                      ? 'La plateforme FAC en PDF n\'est pas responsable des pannes ou dysfonctionnements affectant les appareils électroniques de l\'utilisateur, ni de la mauvaise couverture réseau ou de l\'épuisement du forfait/solde internet.'
                      : 'المنصة غير مسؤولة عن الأعطاب التي تطال الأجهزة الإلكترونية الخاصة بالطالب، أو سوء تغطية الشبكة، أو نفاذ الرصيد (الإنترنت).'}
                  </p>
                </div>

                <div className="p-3 bg-white rounded-xl border border-stone-200/80">
                  <div className="font-bold text-stone-900 mb-1">
                    {isFr
                      ? 'Article 4 — Responsabilité Exclusive de l\'Auteur sur le Contenu'
                      : 'البند 4 — مسؤولية المؤلف المباشرة عن محتوى الكتاب'}
                  </div>
                  <p>
                    {isFr
                      ? 'Le contenu scientifique, juridique et pédagogique des ouvrages relève de la responsabilité directe et exclusive de son auteur ; la plateforme FAC en PDF décline toute responsabilité quant au contenu des ouvrages publiés.'
                      : 'محتوى الكتب والمطبوعات مسؤولية مباشرة لصاحبه (الأستاذ المؤلف)، والمنصة غير مسؤولة عن محتواها العلمي أو الفكري.'}
                  </p>
                </div>

                <div className="p-3 bg-white rounded-xl border border-stone-200/80">
                  <div className="font-bold text-stone-900 mb-1">
                    {isFr
                      ? 'Article 5 — Modalités de Règlement & Protection des Données (CNDP 09-08)'
                      : 'البند 5 — مسطرة الأداء وحماية المعطيات الشخصية (القانون 09-08 CNDP)'}
                  </div>
                  <p>
                    {isFr
                      ? `Le règlement (${isActuallyFree ? '0 DH' : `${actualPrice} DH`}) s'effectue par virement bancaire mobile ou Cash Plus vers le compte officiel avec dépôt du reçu à l'étape suivante. Vos données sont protégées conformément à la loi 09-08 et réservées exclusivement à la gestion de votre licence.`
                      : `يُؤدّى واجب الاقتناء (${isActuallyFree ? 'مجاني' : `${actualPrice} درهم`}) عبر التحويل البنكي من تطبيقات الهاتف أو Cash Plus إلى الحساب المعتمد مع إرفاق الوصل في اللوحة الموالية، وتُحفظ بيانات الطالب بسرية تامة وفق القانون 09-08 حصراً لتوثيق رخصته في بروفايل الطالب.`}
                  </p>
                </div>
              </div>

              {/* Explicit Approval Checkbox */}
              <label
                className={`flex items-start gap-3 p-4 rounded-2xl border-2 transition-all cursor-pointer select-none ${
                  contractAccepted
                    ? 'bg-emerald-50/90 border-emerald-500'
                    : 'bg-white border-stone-300 hover:border-amber-400'
                }`}
              >
                <input
                  type="checkbox"
                  checked={contractAccepted}
                  onChange={(e) => {
                    setContractAccepted(e.target.checked);
                    if (e.target.checked) setStepError(null);
                  }}
                  className="mt-0.5 w-5 h-5 rounded text-emerald-600 focus:ring-emerald-500 border-stone-300 cursor-pointer"
                />
                <div className="text-xs leading-relaxed">
                  <span className="font-black text-stone-900 block">
                    {isFr
                      ? 'J\'ai lu et j\'accepte les conditions générales et le contrat d\'achat de l\'ouvrage.'
                      : 'أقرّ بأنني قرأت شروط وعقد شراء الكتاب وأوافق عليها بالكامل.'}
                  </span>
                  <span className="text-[11px] text-stone-500">
                    {isFr
                      ? 'Cochez cette case pour accéder immédiatement au tableau d\'acquisition.'
                      : 'قم بالتأشير على هذه الخانة للانتقال مباشرة إلى لوحة الاقتناء.'}
                  </span>
                </div>
              </label>

              {/* Step 2 Navigation Buttons */}
              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setStepError(null);
                    setStep(1);
                  }}
                  className="px-4 py-3 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  {isFr ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                  <span>{isFr ? 'Retour' : 'رجوع للمطبوع'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleStep2Continue}
                  className={`flex-1 py-3.5 px-5 font-black text-xs sm:text-sm rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 ${
                    contractAccepted
                      ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white'
                      : 'bg-stone-200 text-stone-500'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {isFr
                      ? 'J\'accepte · Accéder au Tableau d\'Acquisition'
                      : 'أوافق وأنتقل إلى لوحة الاقتناء'}
                  </span>
                  {isFr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {/* =========================================================
              STEP 3: لوحة الاقتناء (ACQUISITION & PAYMENT BOARD)
             ========================================================= */}
          {!submitted && step === 3 && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {isActuallyFree ? (
                <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-4">
                  <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-700 flex items-center justify-center mx-auto">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <h4 className="text-base font-black text-stone-900">
                    {isFr ? 'Polycopié Gratuit Prêt à l\'Activation' : 'هذا المطبوع مجاني وجاهز للتفعيل الفوري'}
                  </h4>
                  <p className="text-xs text-stone-600 max-w-md mx-auto">
                    {isFr
                      ? 'Votre abonnement et votre contrat ont été validés. Cliquez ci-dessous pour ouvrir immédiatement le cours.'
                      : 'تم تسجيل اشتراكك وموافقتك على العقد بنجاح. اضغط أدناه لفتح الكتاب فوراً داخل القارئ الآمن.'}
                  </p>
                  <button
                    type="button"
                    onClick={handleActivateFreeBook}
                    className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm rounded-xl shadow-md transition-colors cursor-pointer"
                  >
                    {isFr ? 'Activer et Lire Maintenant' : 'تفعيل الكتاب المجاني وبدء القراءة'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmitOrder} className="space-y-4">
                  {/* Payment Channel Selector: Mobile Bank Transfer (RIB) OR Cash Plus */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPaymentChannel('bank_mobile')}
                      className={`p-3 rounded-2xl border-2 text-xs font-black transition-all cursor-pointer flex flex-col items-center justify-center gap-1 text-center ${
                        paymentChannel === 'bank_mobile'
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-sm'
                          : 'bg-white border-stone-200 text-stone-600 hover:border-stone-300'
                      }`}
                    >
                      <span className="text-base">📱🏦</span>
                      <span>
                        {isFr ? 'Virement Bancaire Mobile' : 'التحويل البنكي عبر تطبيقات الهاتف'}
                      </span>
                      <span className="text-[10px] font-semibold text-stone-500">
                        CIH · Attijari · Chaabi · BMCE · Barid
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentChannel('cash_plus')}
                      className={`p-3 rounded-2xl border-2 text-xs font-black transition-all cursor-pointer flex flex-col items-center justify-center gap-1 text-center ${
                        paymentChannel === 'cash_plus'
                          ? 'bg-amber-50 border-amber-500 text-amber-950 shadow-sm'
                          : 'bg-white border-stone-200 text-stone-600 hover:border-stone-300'
                      }`}
                    >
                      <span className="text-base">💳🏪</span>
                      <span>{isFr ? 'Agence / App Cash Plus' : 'وكالة أو تطبيق Cash Plus'}</span>
                      <span className="text-[10px] font-semibold text-stone-500">
                        {isFr ? 'Sans carte bancaire' : 'متاح نقداً بدون بطاقة بنكية'}
                      </span>
                    </button>
                  </div>

                  {/* Dynamic Certified RIB / Cash Plus Account Box (Adapts to Professor Direct vs Platform) */}
                  <div className={`p-4 text-white rounded-2xl border shadow-md space-y-3 ${
                    isDirectProfessorPayment
                      ? 'bg-indigo-950 border-indigo-400/50'
                      : 'bg-stone-950 border-amber-500/40'
                  }`}>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        isDirectProfessorPayment
                          ? 'bg-indigo-500/30 text-indigo-200 border border-indigo-400/40'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}>
                        <CreditCard className="w-3.5 h-3.5" />
                        {isDirectProfessorPayment
                          ? (isFr ? `Compte Direct de l'Auteur (${activePaymentHolder})` : `حساب الأستاذ المؤلف المعتمد (${activePaymentHolder})`)
                          : (paymentChannel === 'bank_mobile'
                            ? (isFr ? 'Virement Mobile vers RIB Plateforme (24 chiffres)' : 'التحويل البنكي إلى حساب المنصة المعتمد (RIB)')
                            : (isFr ? 'Paiement Officiel Cash Plus Plateforme' : 'الأداء المعتمد عبر Cash Plus للمنصة'))}
                      </span>
                      <span className="text-xs font-black text-emerald-400">
                        {isFr ? `Montant : ${actualPrice} DH` : `المبلغ المطلوب: ${actualPrice} درهم`}
                      </span>
                    </div>

                    <div className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      isDirectProfessorPayment
                        ? 'bg-indigo-900/70 border-indigo-400/30'
                        : 'bg-stone-900 border-amber-500/30'
                    }`}>
                      <div>
                        <div className="text-[11px] text-stone-300 mb-0.5">
                          {isDirectProfessorPayment
                            ? (isFr
                              ? `RIB / Compte de ${activePaymentHolder} (${activePaymentBank}) :`
                              : `رقم حساب الأستاذ ${activePaymentHolder} (${activePaymentBank}):`)
                            : (paymentChannel === 'bank_mobile'
                              ? (isFr
                                ? 'RIB Officiel de la Plateforme (24 chiffres — Toutes banques marocaines) :'
                                : 'رقم الحساب المعتمد RIB للمنصة (24 رقماً — جميع الأبناك المغربية):')
                              : (isFr
                                ? 'N° de Compte Cash Plus Officiel :'
                                : 'رقم حساب Cash Plus الرسمي للمنصة:'))}
                        </div>
                        <div
                          dir="ltr"
                          className="font-mono font-black text-amber-400 text-sm sm:text-base tracking-wider select-all"
                        >
                          {activePaymentAccount}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleCopyCashPlus}
                        className="px-3 py-2 bg-amber-500 hover:bg-amber-400 text-stone-950 font-black text-xs rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                      >
                        {copiedAccount ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>{isFr ? 'Copié !' : 'تم النسخ!'}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>{isFr ? 'Copier le RIB' : 'نسخ الرقم'}</span>
                          </>
                        )}
                      </button>
                    </div>

                    <p className="text-[11px] text-stone-300 leading-relaxed">
                      {isDirectProfessorPayment
                        ? (isFr
                          ? `Effectuez le transfert de ${actualPrice} DH vers le compte de l'enseignant ci-dessus, puis joignez la photo du reçu ci-dessous. L'administration validera et activera votre accès immédiatement.`
                          : `قم بتحويل مبلغ ${actualPrice} درهم إلى حساب الأستاذ المؤلف أعلاه، ثم أرفق صورة الوصل أدناه ليتم تفعيل الكتاب من طرف الإدارة في بروفايلك فوراً.`)
                        : (paymentChannel === 'bank_mobile'
                          ? (isFr
                            ? `Ouvrez votre application bancaire (CIH Mobile, Attijari Mobile, Pocket Bank, BMCE Direct, Barid Bank...), effectuez un virement de ${actualPrice} DH vers ce RIB (24 chiffres), puis joignez la capture d'écran du virement ci-dessous.`
                            : `افتح تطبيق بنكك على الهاتف (CIH Mobile، التجاري، البنك الشعبي، BMCE، البريد بنك...)، قم بتحويل مبلغ ${actualPrice} درهم إلى رقم الحساب المعتمد RIB أعلاه، ثم أرفق لقطة شاشة (Capture) لوصل التحويل أدناه.`)
                          : (isFr
                            ? `Réglez ${actualPrice} DH dans n'importe quelle agence Cash Plus ou via l'application mobile Cash Plus, puis joignez la photo claire du reçu ci-dessous.`
                            : `قم بأداء مبلغ ${actualPrice} درهم في أي وكالة Cash Plus أو عبر تطبيق Cash Plus على الهاتف، ثم أرفق صورة الوصل أدناه ليتم تفعيل الكتاب في بروفايلك.`))}
                    </p>
                  </div>

                  {/* Customer Service & Orientation Support Strip */}
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-emerald-950 font-bold">
                      <Phone className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        {isFr
                          ? 'Service Client & Orientation (Aide au paiement) :'
                          : 'مصلحة الزبناء للإرشاد والتوجيه:'}
                      </span>
                    </div>
                    <a
                      href="https://wa.me/212645987915"
                      target="_blank"
                      rel="noopener noreferrer"
                      dir="ltr"
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-mono font-black rounded-lg text-xs transition-colors shrink-0"
                    >
                      06 45 98 79 15
                    </a>
                  </div>

                  {/* Pre-filled Subscriber Summary Badge (Zero duplicate typing!) */}
                  <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-2xl flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-bold text-stone-900 truncate">
                        {activeProfile?.fullName || fullName} ({activeProfile?.studentId || studentId})
                      </div>
                      <div className="text-[11px] text-stone-500 truncate" dir="ltr">
                        {activeProfile?.email || email} {phone ? `· ${phone}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="text-[11px] font-bold text-amber-700 hover:text-amber-900 underline shrink-0 cursor-pointer"
                    >
                      {isFr ? 'Modifier' : 'تعديل'}
                    </button>
                  </div>

                  {/* If returning logged-in student had no phone stored yet, ask ONLY for phone */}
                  {!phone.trim() && (
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        {isFr ? 'Numéro WhatsApp pour confirmation *' : 'رقم الهاتف (واتساب لإشعارك بالتفعيل) *'}
                      </label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="06XXXXXXXX"
                        dir="ltr"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-xs font-mono text-left focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Receipt Image Upload Box */}
                  <div className="p-4 bg-emerald-50/50 border-2 border-dashed border-emerald-400/70 rounded-2xl space-y-2">
                    <label className="block text-xs font-black text-stone-900">
                      {isFr
                        ? 'Joindre la photo du reçu de paiement (Cash Plus) *'
                        : 'إرفاق صورة وصل الأداء (Cash Plus) *'}
                    </label>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      required
                      onChange={(e) => {
                        setReceiptFile(e.target.files?.[0] || null);
                        setStepError(null);
                      }}
                      className="w-full text-xs text-stone-600 file:mr-3 file:ml-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-black file:bg-emerald-600 file:text-white hover:file:bg-emerald-500 cursor-pointer"
                    />
                    {receiptFile ? (
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 pt-1">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span className="truncate">{receiptFile.name}</span>
                      </div>
                    ) : (
                      <p className="text-[11px] text-stone-500">
                        {isFr
                          ? 'Photo nette du reçu papier ou capture d\'écran du transfert Cash Plus.'
                          : 'التقط صورة واضحة لوصل الوكالة الورقي أو لقطة شاشة لتحويل تطبيق Cash Plus.'}
                      </p>
                    )}
                  </div>

                  {/* Step 3 Action Buttons */}
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setStepError(null);
                        setStep(2);
                      }}
                      className="px-4 py-3 bg-stone-900 hover:bg-stone-800 text-amber-400 border-2 border-amber-500/50 font-black text-xs rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
                    >
                      {isFr ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                      <span>{isFr ? 'Retour' : 'رجوع للخلف'}</span>
                    </button>

                    <button
                      type="submit"
                      disabled={uploading}
                      className="flex-1 py-3.5 px-5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-stone-400 text-white rounded-xl text-xs sm:text-sm font-black transition-colors flex justify-center items-center gap-2 cursor-pointer shadow-lg"
                    >
                      {uploading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>{isFr ? 'Envoi du reçu en cours...' : 'جاري رفع الوصل وتسجيل الاقتناء...'}</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4" />
                          <span>
                            {isFr
                              ? 'Confirmer l\'Acquisition & Envoyer le Reçu'
                              : 'تأكيد الاقتناء وإرسال الوصل للإدارة'}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* =========================================================
              SUCCESS SCREEN AFTER RECEIPT SUBMISSION
             ========================================================= */}
          {submitted && (
            <div className="py-4 text-center space-y-4 animate-in fade-in">
              <div className="w-16 h-16 bg-emerald-500/15 text-emerald-600 rounded-full flex items-center justify-center mx-auto border border-emerald-500/30">
                <CheckCircle2 className="w-9 h-9" />
              </div>

              <h3 className="text-lg sm:text-xl font-black text-stone-900">
                {isFr
                  ? 'Demande d\'acquisition enregistrée avec succès !'
                  : 'تم استلام طلب الاقتناء وإرسال الوصل للإدارة بنجاح!'}
              </h3>

              <p className="text-xs text-stone-600 leading-relaxed max-w-md mx-auto">
                {isFr
                  ? 'Votre reçu est en cours de vérification par l\'administration. Dès validation, votre livre sera automatiquement débloqué dans votre "Profil Étudiant".'
                  : 'تقوم الإدارة بمطابقة الوصل وتفعيل الكتاب مباشرة في حسابك. فور التفعيل ستجد الكتاب مفتوحاً وجاهزاً للقراءة داخل "بروفايل الطالب".'}
              </p>

              <div className="p-4 bg-stone-50 border border-amber-300 rounded-2xl space-y-2 text-right">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-stone-600 font-bold flex items-center gap-1">
                    <Key className="w-3.5 h-3.5 text-amber-600" />
                    {isFr ? 'Référence de votre licence :' : 'مرجع طلب الترخيص:'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold border border-amber-300">
                    {isFr ? 'En cours de validation' : 'قيد التفعيل من الإدارة'}
                  </span>
                </div>
                <div
                  dir="ltr"
                  className="p-2.5 bg-white rounded-xl text-center font-mono font-black text-stone-900 text-sm tracking-widest select-all border border-stone-200"
                >
                  {issuedDrmKey}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                {whatsAppUrl && (
                  <a
                    href={whatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>
                      {isFr ? 'Confirmer sur WhatsApp' : 'إرسال تأكيد الوصل عبر واتساب'}
                    </span>
                  </a>
                )}

                {onGoToLibrary && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToLibrary();
                    }}
                    className="flex-1 py-3 px-4 bg-stone-950 hover:bg-stone-800 text-white text-xs font-black rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2"
                  >
                    <User className="w-4 h-4 text-amber-400" />
                    <span>{isFr ? 'Aller à mon Profil Étudiant' : 'الذهاب إلى بروفايل الطالب'}</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="text-xs font-bold text-stone-500 hover:text-stone-800 underline cursor-pointer pt-1"
              >
                {isFr ? 'Fermer cette fenêtre' : 'إغلاق والعودة للمعرض'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
