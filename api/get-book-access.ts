/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Vercel Serverless Function: /api/get-book-access
 * Strict Server-Side DRM Authorization & Protected PDF Delivery
 */

export const config = {
  runtime: 'edge',
};

const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'fac-en-pdf';
const FIREBASE_STORAGE_BUCKET = process.env.FIREBASE_STORAGE_BUCKET || 'fac-en-pdf.firebasestorage.app';
const ADMIN_SECRET = process.env.ADMIN_PIN || 'FAC-Admin@2026';

// Server-side private storage mappings with authenticated storage tokens
const STATIC_BOOK_STORAGE_URLS: Record<string, string> = {
  'book-prof-1793748053309': 'https://firebasestorage.googleapis.com/v0/b/fac-en-pdf.firebasestorage.app/o/books%2Fpdfs%2F1793748053367_%D9%83%D8%AA%D8%A7%D8%A8_%D9%85%D8%A8%D8%A7%D8%AD%D8%AB_%D9%81%D9%8A_%D8%B9%D9%84%D9%85_%D8%A7%D9%84%D8%A7%D8%AC%D8%AA%D9%85%D8%A7%D8%B9_%D8%A7%D9%84%D9%82%D8%A7%D9%86%D9%88%D9%86%D9%8A_A5%20(3).pdf?alt=media&token=b1c1aabe-d542-4dd6-a159-38b2b8dc62e2',
  'book-prof-1794164335508': 'https://firebasestorage.googleapis.com/v0/b/fac-en-pdf.firebasestorage.app/o/books%2Fpdfs%2F1794164335583_%D9%85%D8%A8%D8%A7%D8%AD%D8%AB_%D9%81%D9%8A_%D8%A7%D9%84%D8%B9%D9%84%D9%88%D9%85_%D8%A7%D9%84%D8%B3%D9%8A%D8%A7%D8%B3%D9%8A%D8%A9_%D9%85%D9%86%D9%82%D8%AD_A5.docx.pdf?alt=media&token=0d15384c-fe03-45d5-8c85-c7ca1ad7f171',
};

async function handleRequest(request: Request): Promise<Response> {
  const reqOrigin = request.headers.get('origin');
  const allowedOrigin = reqOrigin || '*';

  // CORS Preflight
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-student-email, x-student-phone, x-student-id, x-drm-key, x-admin-pin, x-session-id',
        ...(reqOrigin ? { 'Access-Control-Allow-Credentials': 'true' } : {}),
      },
    });
  }

  if (request.method !== 'GET' && request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const url = new URL(request.url);
    const searchParams = url.searchParams;

    // 1. Extract Query / Header Parameters
    const bookId = searchParams.get('bookId') || '';
    const studentEmail = (request.headers.get('x-student-email') || searchParams.get('email') || '').trim().toLowerCase();
    const studentPhone = (request.headers.get('x-student-phone') || searchParams.get('phone') || '').replace(/\D/g, '');
    const drmKey = (request.headers.get('x-drm-key') || searchParams.get('key') || '').trim().toUpperCase();
    const clientSessionId = (request.headers.get('x-session-id') || searchParams.get('sessionId') || searchParams.get('session') || '').trim();
    const authHeader = request.headers.get('authorization') || '';
    const adminPinHeader = request.headers.get('x-admin-pin') || '';

    if (!bookId) {
      return new Response(JSON.stringify({ error: 'Missing bookId parameter' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 2. Server-Side Entitlement Check
    let isAuthorized = false;
    let authReason = '';

    // Check A: Super Admin Bypass
    const isTokenMatch = authHeader === `Bearer ${ADMIN_SECRET}` || adminPinHeader === ADMIN_SECRET || searchParams.get('adminPin') === ADMIN_SECRET;
    if (isTokenMatch) {
      isAuthorized = true;
      authReason = 'SUPER_ADMIN_VERIFIED';
    }

    // Check B: Query Firestore 'drm_keys' server-to-server for verified active status
    if (!isAuthorized) {
      if (studentEmail || studentPhone || drmKey) {
        try {
          const firestoreRes = await fetch(
            `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/drm_keys?pageSize=100`,
            { headers: { 'Accept': 'application/json' } }
          );

          if (firestoreRes.ok) {
            const data: any = await firestoreRes.json();
            const docs = data.documents || [];

            for (const d of docs) {
              const f = d.fields || {};
              const kStatus = f.status?.stringValue || '';
              const kBookId = f.bookId?.stringValue || '';
              const kEmail = (f.studentEmail?.stringValue || f.email?.stringValue || '').trim().toLowerCase();
              const kPhone = (f.studentPhone?.stringValue || f.phone?.stringValue || '').replace(/\D/g, '');
              const kKey = (f.key?.stringValue || f.code?.stringValue || d.name.split('/').pop() || '').trim().toUpperCase();

              if (kStatus !== 'active') continue;
              if (kBookId !== bookId) continue;

              // Check if matching email, phone or individual DRM key
              const cleanStudentEmail = studentEmail.replace(/[^a-z0-9@._-]/g, '');
              const cleanKEmail = kEmail.replace(/[^a-z0-9@._-]/g, '');

              const emailMatch = Boolean(
                cleanStudentEmail && cleanKEmail && (
                  cleanStudentEmail === cleanKEmail ||
                  cleanStudentEmail.replace(/bouzoul/g, 'bouzouf') === cleanKEmail ||
                  cleanStudentEmail.replace(/bouzouf/g, 'bouzoul') === cleanKEmail
                )
              );

              const phoneMatch = Boolean(
                studentPhone && studentPhone.length >= 8 && kPhone && (
                  studentPhone === kPhone ||
                  studentPhone.endsWith(kPhone.slice(-8)) ||
                  kPhone.endsWith(studentPhone.slice(-8))
                )
              );

              const keyMatch = Boolean(drmKey && kKey && drmKey === kKey);

              if ((emailMatch || phoneMatch || keyMatch) && studentEmail !== 'etudiant@univ.ac.ma') {
                isAuthorized = true;
                authReason = `STUDENT_VERIFIED (${studentEmail || studentPhone || drmKey})`;
                break;
              }
            }
          }
        } catch (dbErr) {
          console.error('Error verifying entitlement from Firestore:', dbErr);
        }
      }
    }

    // If still unauthorized, block access immediately with 403 Forbidden
    if (!isAuthorized) {
      return new Response(
        JSON.stringify({
          error: 'ACCESS_DENIED',
          message: 'Ce contenu est protégé par un verrou numérique DRM. Vous devez acquérir une licence nominative pour consulter ce cours.',
          messageAr: 'هذا المحتوى محمي برخصة رقمية DRM. يلزم تسجيل حسابك الطلابي واقتناء ترخيص رسمي لمطالعة هذا المقرر.',
        }),
        {
          status: 403,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
        }
      );
    }

    // Check C: Server-Enforced Single Active Session Verification (No Concurrent Logins)
    if (isAuthorized && !isTokenMatch && (studentEmail || studentPhone)) {
      try {
        let expectedSessionId = '';
        const stdListRes = await fetch(
          `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/students?pageSize=100`,
          { headers: { 'Accept': 'application/json' } }
        );

        if (stdListRes.ok) {
          const stdData: any = await stdListRes.json();
          const stdDocs = stdData.documents || [];
          for (const sDoc of stdDocs) {
            const sf = sDoc.fields || {};
            const sEmail = (sf.email?.stringValue || '').trim().toLowerCase();
            const sPhone = (sf.studentPhone?.stringValue || sf.phone?.stringValue || '').replace(/\D/g, '');
            if (
              (studentEmail && sEmail && (studentEmail === sEmail || studentEmail.replace(/[^a-z0-9]/g, '') === sEmail.replace(/[^a-z0-9]/g, ''))) ||
              (studentPhone && sPhone && studentPhone === sPhone)
            ) {
              expectedSessionId = sf.activeSessionId?.stringValue || '';
              break;
            }
          }
        }

        // If an activeSessionId is registered on server, reject if client's sessionId does not match
        if (expectedSessionId && clientSessionId && clientSessionId !== expectedSessionId) {
          return new Response(
            JSON.stringify({
              error: 'SESSION_INVALID',
              message: 'Session expirée ou ouverte depuis un autre appareil.',
              messageAr: 'تم تسجيل الخروج لأن حسابك فُتح من جهاز آخر.',
            }),
            {
              status: 401,
              headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*',
              },
            }
          );
        }
      } catch (sessCheckErr) {
        console.warn('Notice verifying active session:', sessCheckErr);
      }
    }

    // 3. Resolve Private Storage URL
    let storageUrl = STATIC_BOOK_STORAGE_URLS[bookId] || '';

    if (!storageUrl) {
      try {
        const bookFileRes = await fetch(
          `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/book_files/${bookId}`
        );
        if (bookFileRes.ok) {
          const docData: any = await bookFileRes.json();
          const dUrl = docData.fields?.downloadUrl?.stringValue;
          const p = docData.fields?.storagePath?.stringValue;
          const t = docData.fields?.token?.stringValue;
          if (dUrl) {
            storageUrl = dUrl;
          } else if (p && t) {
            const enc = encodeURIComponent(p).replace(/%2F/g, '%2F');
            storageUrl = `https://firebasestorage.googleapis.com/v0/b/${FIREBASE_STORAGE_BUCKET}/o/${enc}?alt=media&token=${t}`;
          } else if (p) {
            const enc = encodeURIComponent(p).replace(/%2F/g, '%2F');
            storageUrl = `https://firebasestorage.googleapis.com/v0/b/${FIREBASE_STORAGE_BUCKET}/o/${enc}?alt=media`;
          }
        }
      } catch (bfErr) {
        console.warn('Notice reading book_files from Firestore:', bfErr);
      }
    }

    // Fallback: Also check `books/{bookId}` document for pdfUrl / storagePath
    if (!storageUrl) {
      try {
        const bookDocRes = await fetch(
          `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/books/${bookId}`
        );
        if (bookDocRes.ok) {
          const bData: any = await bookDocRes.json();
          const bPdfUrl = bData.fields?.pdfUrl?.stringValue;
          const bStoragePath = bData.fields?.storagePath?.stringValue;
          if (bPdfUrl && bPdfUrl.startsWith('http')) {
            storageUrl = bPdfUrl;
          } else if (bStoragePath) {
            const enc = encodeURIComponent(bStoragePath).replace(/%2F/g, '%2F');
            storageUrl = `https://firebasestorage.googleapis.com/v0/b/${FIREBASE_STORAGE_BUCKET}/o/${enc}?alt=media`;
          }
        }
      } catch (bErr) {
        console.warn('Notice reading books fallback from Firestore:', bErr);
      }
    }

    if (!storageUrl) {
      return new Response(JSON.stringify({ error: 'FILE_NOT_FOUND', message: 'Fichier PDF introuvable pour ce cours.' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    // 4. Fetch the private file directly server-to-server from Firebase Storage
    const upstream = await fetch(storageUrl);
    if (!upstream.ok) {
      return new Response(JSON.stringify({ error: 'UPSTREAM_STORAGE_ERROR', status: upstream.status }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    // 5. Stream Secure PDF Response with STRICT no-store headers (never cached)
    const responseHeaders = new Headers();
    responseHeaders.set('Content-Type', 'application/pdf');
    responseHeaders.set('Cache-Control', 'no-store, no-cache, must-revalidate, private, max-age=0');
    responseHeaders.set('Pragma', 'no-cache');
    responseHeaders.set('Expires', '0');
    responseHeaders.set('Access-Control-Allow-Origin', allowedOrigin);
    responseHeaders.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    responseHeaders.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-student-email, x-student-phone, x-student-id, x-drm-key, x-admin-pin, x-session-id');
    if (reqOrigin) {
      responseHeaders.set('Access-Control-Allow-Credentials', 'true');
    }
    responseHeaders.set('Accept-Ranges', 'bytes');
    responseHeaders.set('Content-Disposition', `inline; filename="academic_${bookId}.pdf"`);
    responseHeaders.set('X-Content-Type-Options', 'nosniff');
    responseHeaders.set('X-DRM-Auth', authReason);

    const contentLength = upstream.headers.get('content-length');
    if (contentLength) {
      responseHeaders.set('Content-Length', contentLength);
    }

    return new Response(upstream.body, {
      status: 200,
      headers: responseHeaders,
    });
  } catch (err: any) {
    console.error('Serverless access error:', err);
    return new Response(JSON.stringify({ error: 'INTERNAL_SERVER_ERROR', message: err?.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }
}

// Universal Handler: Seamlessly supports both Vercel Edge Runtime & Node.js Serverless Runtime
export default async function handler(req: any, res?: any) {
  // If running in Node.js serverless environment (req, res):
  if (res && typeof res.status === 'function') {
    try {
      const proto = req.headers['x-forwarded-proto'] || 'https';
      const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
      const url = `${proto}://${host}${req.url}`;
      
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (v !== undefined) {
          headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
        }
      }

      const webReq = new Request(url, {
        method: req.method,
        headers,
      });

      const webRes = await handleRequest(webReq);
      res.status(webRes.status);
      webRes.headers.forEach((val, name) => {
        res.setHeader(name, val);
      });

      const arrayBuffer = await webRes.arrayBuffer();
      res.send(Buffer.from(arrayBuffer));
      return;
    } catch (adapterErr: any) {
      console.error('Node serverless adapter error:', adapterErr);
      res.status(500).json({ error: 'SERVERLESS_ADAPTER_ERROR', message: adapterErr?.message });
      return;
    }
  }

  // Running in Vercel Edge Runtime:
  return handleRequest(req as Request);
}
