/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Vercel Serverless Function: /api/register-session
 * Enforces Single Active Session & Monthly Device Switch Limits
 */

export const config = {
  runtime: 'edge',
};

const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'fac-en-pdf';
const ADMIN_SECRET = process.env.ADMIN_PIN || 'FAC-Admin@2026';
const MAX_DEVICE_SWITCHES = 2;
const SWITCH_WINDOW_DAYS = 30;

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
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-student-email, x-device-id',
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
    const body = await request.json().catch(() => ({}));
    const cleanEmail = (body.studentEmail || body.email || '').trim().toLowerCase();
    const cleanStudentId = (body.studentId || '').trim();
    const rawDeviceId = (body.deviceId || '').trim();

    if ((!cleanEmail && !cleanStudentId) || !rawDeviceId) {
      return new Response(
        JSON.stringify({
          error: 'BAD_REQUEST',
          message: 'L\'identifiant étudiant et l\'identifiant de l\'appareil sont obligatoires.',
          messageAr: 'يرجى تقديم بيانات الطالب وهوية الجهاز لتسجيل الجلسة.',
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        }
      );
    }

    // 1. Query Firestore for the student's document
    let studentDocName = '';
    let studentFields: any = null;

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
            (cleanEmail && dEmail && (cleanEmail === dEmail || cleanEmail.replace(/[^a-z0-9]/g, '') === dEmail.replace(/[^a-z0-9]/g, ''))) ||
            (cleanStudentId && dStdId && cleanStudentId === dStdId)
          ) {
            studentDocName = doc.name;
            studentFields = f;
            break;
          }
        }
      }
    } catch (queryErr) {
      console.warn('Notice querying student document:', queryErr);
    }

    // If student document was not found by list, try direct sanitized email path
    if (!studentDocName && cleanEmail) {
      const directId = cleanEmail.replace(/[^a-z0-9]/g, '_');
      try {
        const directRes = await fetch(
          `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/students/${directId}`,
          { headers: { 'Accept': 'application/json' } }
        );
        if (directRes.ok) {
          const directData: any = await directRes.json();
          studentDocName = directData.name;
          studentFields = directData.fields;
        }
      } catch {}
    }

    // Fallback if still not found
    if (!studentDocName) {
      const fallbackId = cleanEmail.replace(/[^a-z0-9]/g, '_') || `std_${Date.now()}`;
      studentDocName = `projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/students/${fallbackId}`;
    }

    // 2. Device switch limit check
    const existingDeviceId = studentFields?.registeredDeviceId?.stringValue || '';
    let switchCount = parseInt(
      studentFields?.deviceSwitchCount?.integerValue || studentFields?.deviceSwitchCount?.stringValue || '0',
      10
    ) || 0;
    let lastResetStr = studentFields?.lastSwitchReset?.stringValue || '';
    const now = new Date();

    // Check if 30 days have elapsed since last reset
    if (lastResetStr) {
      const lastResetDate = new Date(lastResetStr);
      const daysDiff = (now.getTime() - lastResetDate.getTime()) / (1000 * 60 * 60 * 24);
      if (daysDiff >= SWITCH_WINDOW_DAYS) {
        switchCount = 0;
        lastResetStr = now.toISOString();
      }
    } else {
      lastResetStr = now.toISOString();
    }

    let targetDeviceId = existingDeviceId;

    if (!existingDeviceId) {
      // First device ever: bind to this device
      targetDeviceId = rawDeviceId;
      switchCount = 0;
      lastResetStr = now.toISOString();
    } else if (existingDeviceId === rawDeviceId) {
      // Same device: authorized without incrementing switch count
      targetDeviceId = existingDeviceId;
    } else {
      // Device is DIFFERENT: student is attempting to switch device
      if (switchCount < MAX_DEVICE_SWITCHES) {
        switchCount += 1;
        targetDeviceId = rawDeviceId;
      } else {
        // Exceeded device switch limit: reject with 403 Forbidden
        return new Response(
          JSON.stringify({
            error: 'DEVICE_LIMIT_EXCEEDED',
            message: `Vous avez atteint la limite maximale de ${MAX_DEVICE_SWITCHES} changements d'appareils autorisés par mois. Veuillez contacter l'administration pour débloquer votre compte.`,
            messageAr: `لقد تجاوزت الحد الأقصى لتغيير الأجهزة المسموح به (${MAX_DEVICE_SWITCHES} أجهزة كل 30 يوماً). يرجى التواصل مع إدارة المنصة لتصفير جهازك.`,
            deviceSwitchCount: switchCount,
            maxSwitches: MAX_DEVICE_SWITCHES,
          }),
          {
            status: 403,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
          }
        );
      }
    }

    // 3. Generate Cryptographically Secure Session ID (Single Active Session)
    const newSessionId = crypto.randomUUID();

    // 4. Update student document in Firestore with server secret
    const updatePayload = {
      fields: {
        ...(studentFields || {}),
        activeSessionId: { stringValue: newSessionId },
        registeredDeviceId: { stringValue: targetDeviceId },
        deviceSwitchCount: { integerValue: String(switchCount) },
        lastSwitchReset: { stringValue: lastResetStr },
        _srvSecret: { stringValue: ADMIN_SECRET },
        updatedAt: { stringValue: now.toISOString() },
      },
    };

    const updateUrl = `https://firestore.googleapis.com/v1/${studentDocName}?updateMask.fieldPaths=activeSessionId&updateMask.fieldPaths=registeredDeviceId&updateMask.fieldPaths=deviceSwitchCount&updateMask.fieldPaths=lastSwitchReset&updateMask.fieldPaths=_srvSecret&updateMask.fieldPaths=updatedAt`;

    const patchRes = await fetch(updateUrl, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(updatePayload),
    });

    if (!patchRes.ok) {
      const errText = await patchRes.text();
      console.error('Error writing session to Firestore:', patchRes.status, errText);
      return new Response(
        JSON.stringify({
          error: 'STORAGE_UPDATE_FAILED',
          message: 'Impossible de synchroniser la session sécurisée.',
          messageAr: 'تعذر حفظ الجلسة الآمنة، يرجى المحاولة مرة أخرى.',
        }),
        {
          status: 500,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        }
      );
    }

    // 5. Successful session registration
    return new Response(
      JSON.stringify({
        success: true,
        sessionId: newSessionId,
        registeredDeviceId: targetDeviceId,
        deviceSwitchCount: switchCount,
        maxSwitches: MAX_DEVICE_SWITCHES,
        message: 'Session sécurisée active.',
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      }
    );
  } catch (err: any) {
    console.error('register-session error:', err);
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
      console.error('Node serverless adapter error in register-session:', adapterErr);
      res.status(500).json({ error: 'SERVERLESS_ADAPTER_ERROR', message: adapterErr?.message });
      return;
    }
  }

  return handleRequest(req as Request);
}
