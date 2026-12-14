/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Vercel Serverless Function: /api/admin-reset-device
 * Allows Platform Administrator to manually reset a student's bound device & switch counter
 */

export const config = {
  runtime: 'edge',
};

const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'fac-en-pdf';
const ADMIN_SECRET = process.env.ADMIN_PIN || 'FAC-Admin@2026';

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
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-admin-pin',
        ...(reqOrigin ? { 'Access-Control-Allow-Credentials': 'true' } : {}),
      },
    });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }

  try {
    const adminPinHeader = request.headers.get('x-admin-pin') || '';
    const body = await request.json().catch(() => ({}));
    const adminPin = (body.adminPin || adminPinHeader || '').trim();

    // 1. Verify Admin Authentication
    if (adminPin !== ADMIN_SECRET) {
      return new Response(
        JSON.stringify({
          error: 'UNAUTHORIZED',
          message: 'Code PIN administrateur invalide.',
          messageAr: 'القن السري للمشرف غير صحيح.',
        }),
        {
          status: 403,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        }
      );
    }

    const cleanEmail = (body.studentEmail || body.email || '').trim().toLowerCase();
    const cleanStudentId = (body.studentId || '').trim();
    const studentDocIdParam = (body.studentDocId || '').trim();

    if (!cleanEmail && !cleanStudentId && !studentDocIdParam) {
      return new Response(
        JSON.stringify({
          error: 'BAD_REQUEST',
          message: 'Identifiant ou email de l\'étudiant obligatoire.',
          messageAr: 'يرجى تحديد حساب الطالب المراد تصفير جهازه.',
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        }
      );
    }

    // 2. Locate Student Document in Firestore
    let studentDocName = '';
    let studentFields: any = null;

    if (studentDocIdParam) {
      studentDocName = `projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/students/${studentDocIdParam}`;
    } else {
      try {
        const listRes = await fetch(
          `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/students?pageSize=100`,
          { headers: { 'Accept': 'application/json' } }
        );

        if (listRes.ok) {
          const listData: any = await listRes.json();
          const docs = listData.documents || [];

          for (const doc of docs) {
            const f = doc.fields || {};
            const dEmail = (f.email?.stringValue || '').trim().toLowerCase();
            const dStdId = (f.studentId?.stringValue || '').trim();

            if (
              (cleanEmail && dEmail && cleanEmail === dEmail) ||
              (cleanStudentId && dStdId && cleanStudentId === dStdId)
            ) {
              studentDocName = doc.name;
              studentFields = f;
              break;
            }
          }
        }
      } catch (qErr) {
        console.warn('Notice locating student in reset:', qErr);
      }
    }

    if (!studentDocName) {
      const fallbackId = cleanEmail.replace(/[^a-z0-9]/g, '_');
      studentDocName = `projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/students/${fallbackId}`;
    }

    // 3. Reset Device & Session Fields
    const now = new Date();
    const resetPayload = {
      fields: {
        ...(studentFields || {}),
        registeredDeviceId: { stringValue: '' },
        deviceSwitchCount: { integerValue: '0' },
        activeSessionId: { stringValue: '' },
        lastSwitchReset: { stringValue: now.toISOString() },
        _srvSecret: { stringValue: ADMIN_SECRET },
        updatedAt: { stringValue: now.toISOString() },
      },
    };

    const updateUrl = `https://firestore.googleapis.com/v1/${studentDocName}?updateMask.fieldPaths=registeredDeviceId&updateMask.fieldPaths=deviceSwitchCount&updateMask.fieldPaths=activeSessionId&updateMask.fieldPaths=lastSwitchReset&updateMask.fieldPaths=_srvSecret&updateMask.fieldPaths=updatedAt`;

    const patchRes = await fetch(updateUrl, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(resetPayload),
    });

    if (!patchRes.ok) {
      const errText = await patchRes.text();
      console.error('Error resetting student device in Firestore:', patchRes.status, errText);
      return new Response(
        JSON.stringify({
          error: 'DATABASE_ERROR',
          message: 'Échec de la réinitialisation dans la base de données.',
          messageAr: 'تعذر تصفير جهاز الطالب في قاعدة البيانات.',
        }),
        {
          status: 500,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: 'L\'appareil de l\'étudiant a été réinitialisé avec succès. Il peut maintenant se connecter depuis un nouvel appareil.',
        messageAr: 'تم تصفير جهاز الطالب بنجاح! يمكنه الآن تسجيل الدخول من جهاز جديد دون أي مانع.',
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      }
    );
  } catch (err: any) {
    console.error('admin-reset-device error:', err);
    return new Response(
      JSON.stringify({ error: 'INTERNAL_SERVER_ERROR', message: err?.message }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      }
    );
  }
}

// Universal Handler: Seamlessly supports both Vercel Edge Runtime & Node.js Serverless Runtime
export default async function handler(req: any, res?: any) {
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
        body: req.method !== 'GET' && req.method !== 'HEAD' ? JSON.stringify(req.body) : undefined,
      });

      const webRes = await handleRequest(webReq);
      res.status(webRes.status);
      webRes.headers.forEach((val, name) => {
        res.setHeader(name, val);
      });

      const data = await webRes.text();
      res.send(data);
      return;
    } catch (adapterErr: any) {
      console.error('Node serverless adapter error in admin-reset-device:', adapterErr);
      res.status(500).json({ error: 'SERVERLESS_ADAPTER_ERROR', message: adapterErr?.message });
      return;
    }
  }

  return handleRequest(req as Request);
}
