import { 
  collection, 
  doc, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  onSnapshot, 
  query, 
  orderBy,
  getDoc,
  getDocs,
  where
} from 'firebase/firestore';
import { db, storage } from '../firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

// ==========================================
// 1. خدمات الكتب (Books Service)
// ==========================================
export const subscribeToBooks = (callback: (books: any[]) => void) => {
  const q = query(collection(db, 'books'));
  return onSnapshot(q, (snapshot) => {
    const books = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    callback(books);
  }, (err) => {
    console.error("Error subscribing to books:", err);
    callback([]);
  });
};

export const saveBookToFirestore = async (bookData: any) => {
  const bookId = bookData.id || `book_${Date.now()}`;
  const bookRef = doc(db, 'books', bookId);
  const cleanData = { ...bookData };
  delete cleanData.pdfUrl; // Strict Security: Never expose raw PDF download URLs in public catalog
  cleanData.hasPdf = Boolean(bookData.hasPdf || bookData.pdfUrl || bookData.pdfFileName);
  const payload = JSON.parse(JSON.stringify({
    ...cleanData,
    id: bookId,
    updatedAt: new Date().toISOString()
  }));
  await setDoc(bookRef, payload, { merge: true });
};

export const saveBookFileRecord = async (
  bookId: string,
  storagePath: string,
  originalFileName: string,
  downloadUrl?: string
) => {
  // 1. Always persist storagePath on the `books/{bookId}` doc so /api/get-book-access can always resolve it
  try {
    await setDoc(
      doc(db, 'books', bookId),
      {
        storagePath,
        pdfFileName: originalFileName,
        hasPdf: true,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (bookErr) {
    console.warn('Notice saving storagePath to books doc:', bookErr);
  }

  // 2. Best-effort write to `book_files/{bookId}` (ignored if blocked by strict firestore.rules)
  try {
    const fileDocRef = doc(db, 'book_files', bookId);
    await setDoc(
      fileDocRef,
      {
        bookId,
        storagePath,
        originalFileName,
        ...(downloadUrl ? { downloadUrl } : {}),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (bfErr) {
    console.warn('book_files write skipped (protected by firestore.rules), using books.storagePath:', bfErr);
  }
};

export const deleteBookFromFirestore = async (bookId: string) => {
  await deleteDoc(doc(db, 'books', bookId));
};

// ==========================================
// 2. خدمات الأساتذة (Professors Service)
// ==========================================
export const subscribeToProfessors = (callback: (profs: any[]) => void) => {
  const q = query(collection(db, 'professors'));
  return onSnapshot(q, (snapshot) => {
    const profs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    callback(profs);
  }, (err) => {
    console.error("Error subscribing to professors:", err);
    callback([]);
  });
};

export const saveProfessorToFirestore = async (profData: any) => {
  const profId = profData.id || `prof_${Date.now()}`;
  const profRef = doc(db, 'professors', profId);
  const payload = JSON.parse(JSON.stringify({
    ...profData,
    id: profId,
    createdAt: profData.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }));
  await setDoc(profRef, payload, { merge: true });
};

export const deleteProfessorFromFirestore = async (profId: string) => {
  await deleteDoc(doc(db, 'professors', profId));
};

// ==========================================
// 3. خدمات الطلاب (Students Service)
// ==========================================
export const subscribeToStudents = (callback: (students: any[]) => void) => {
  const q = query(collection(db, 'students'), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snapshot) => {
    const students = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    callback(students);
  }, (err) => console.error("Error subscribing to students:", err));
};

export const subscribeToStudentProfile = (studentId: string, callback: (student: any) => void) => {
  const studentRef = doc(db, 'students', studentId);
  return onSnapshot(studentRef, (snapshot) => {
    if (snapshot.exists()) {
      callback({ id: snapshot.id, ...snapshot.data() });
    } else {
      callback(null);
    }
  }, (err) => console.error("Error subscribing to student profile:", err));
};

export const findStudentInFirestore = async (ident: string): Promise<any | null> => {
  const clean = ident.trim().toLowerCase();
  if (!clean) return null;
  try {
    // 1. Try direct lookup by sanitized email doc id
    const docId = clean.replace(/[^a-z0-9]/g, '_');
    const docRef = doc(db, 'students', docId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return { id: snap.id, ...snap.data() };
    }

    // 2. Query by email
    const qEmail = query(collection(db, 'students'), where('email', '==', clean));
    const snapEmail = await getDocs(qEmail);
    if (!snapEmail.empty) {
      const docFound = snapEmail.docs[0];
      return { id: docFound.id, ...docFound.data() };
    }

    // 3. Query by studentId / CNE
    const qSid = query(collection(db, 'students'), where('studentId', '==', ident.trim()));
    const snapSid = await getDocs(qSid);
    if (!snapSid.empty) {
      const docFound = snapSid.docs[0];
      return { id: docFound.id, ...docFound.data() };
    }

    return null;
  } catch (err) {
    console.warn('Notice finding student in Firestore:', err);
    return null;
  }
};

export const saveStudentToFirestore = async (studentData: any) => {
  const studentId = studentData.id || `std_${Date.now()}`;
  const studentRef = doc(db, 'students', studentId);
  const cleanData = { ...studentData };
  // Strict Security: Strip protected server-only session/device fields before client write
  delete cleanData.activeSessionId;
  delete cleanData.registeredDeviceId;
  delete cleanData.deviceSwitchCount;
  delete cleanData.lastSwitchReset;
  delete cleanData._srvSecret;
  const payload = JSON.parse(JSON.stringify({
    ...cleanData,
    id: studentId,
    createdAt: studentData.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }));
  await setDoc(studentRef, payload, { merge: true });
};

// ==========================================
// 3.1. خدمات الجلسات والأجهزة (Session & Device APIs)
// ==========================================
export const registerStudentSessionApi = async (studentEmail: string, studentId: string, deviceId: string) => {
  const res = await fetch('/api/register-session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ studentEmail, studentId, deviceId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: any = new Error(data.messageAr || data.message || 'Erreur d\'enregistrement de la session');
    err.status = res.status;
    err.code = data.error;
    throw err;
  }
  return data;
};

export const resetStudentDeviceApi = async (studentDocId: string, studentEmail: string, adminPin: string) => {
  const res = await fetch('/api/admin-reset-device', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-pin': adminPin,
    },
    body: JSON.stringify({ studentDocId, studentEmail, adminPin }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: any = new Error(data.messageAr || data.message || 'Erreur lors de la réinitialisation');
    err.status = res.status;
    err.code = data.error;
    throw err;
  }
  return data;
};

export const deleteStudentFromFirestore = async (studentId: string) => {
  await deleteDoc(doc(db, 'students', studentId));
};

// ==========================================
// 4. خدمات المعاملات المالية (Transactions Service)
// ==========================================
export const subscribeToTransactions = (callback: (txs: any[]) => void) => {
  const q = query(collection(db, 'transactions'), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snapshot) => {
    const txs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    callback(txs);
  }, (err) => console.error("Error subscribing to transactions:", err));
};

export const recordTransactionInFirestore = async (txData: any) => {
  const txId = txData.id || `tx_${Date.now()}`;
  const txRef = doc(db, 'transactions', txId);
  const payload = JSON.parse(JSON.stringify({
    ...txData,
    id: txId,
    createdAt: new Date().toISOString()
  }));
  await setDoc(txRef, payload, { merge: true });
};

// ==========================================
// 5. رفع الملفات إلى Firebase Storage
// ==========================================
export const uploadFileToStorage = async (file: File, folderPath: string): Promise<{ downloadUrl: string; storagePath: string }> => {
  const storagePath = `${folderPath}/${Date.now()}_${file.name}`;
  const storageRef = ref(storage, storagePath);
  const snapshot = await uploadBytes(storageRef, file);
  let downloadUrl = '';
  try {
    downloadUrl = await getDownloadURL(snapshot.ref);
  } catch {}
  return { downloadUrl, storagePath };
};
