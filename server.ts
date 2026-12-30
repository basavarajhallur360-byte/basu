import crypto from 'node:crypto';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  computeCrowdMetrics,
  computeScheduleStatus,
  hashPassword,
  haversineKm,
  maskGovtId,
  NON_BOOKABLE_SCHEDULE_STATUSES,
  verifyPassword,
} from './server/db.ts';
import {
  advanceMandiQueue,
  ensureQueuesAndSmsSeeded,
  getAdminAnalyticsSummary,
  listMandiQueues,
  listSmsLogs,
  logSmsDispatch,
  PaymentStatusType,
  QueueStatusType,
  updateApplicationPaymentStatus,
} from './server/advancedFeatures.ts';
import {
  fetchLiveGovtMarketRates,
  saveApplicationBookingLocation,
  saveCancellationReason,
  saveFarmerTaluka,
} from './server/marketApi.ts';
import {
  createInitializedDataStore,
  ScheduleJoinedRow,
} from './server/store.ts';

dotenv.config();

const VALID_APP_STATUSES = [
  'Application Submitted',
  'Under Verification',
  'Approved',
  'Scheduled',
  'Weighment Locked',
  'Quality Approved',
  'Payment Sanctioned',
  'Credited via DBT/UPI',
  'Rejected',
] as const;

const VALID_NOTIF_CATEGORIES = [
  'New Schedule',
  'Weather & Date Update',
  'Token Confirmation',
  'Centre Guidelines',
] as const;

const VALID_SCHEDULE_STATUSES = [
  'Scheduled',
  'Open',
  'Filling Fast',
  'Slots Full',
  'Delayed',
  'Completed',
  'Closed',
] as const;

interface LiveEventPayload {
  eventId: string;
  type:
    | 'connected'
    | 'schedule:updated'
    | 'centre:updated'
    | 'notification:created'
    | 'queue:updated'
    | 'payment:updated';
  action: string;
  scheduleId?: number;
  centreId?: number;
  summary: string;
  timestamp: string;
}

const sseClients = new Set<Response>();

function broadcastLiveEvent(
  event: Omit<LiveEventPayload, 'eventId' | 'timestamp'>
): void {
  const payload: LiveEventPayload = {
    eventId: `evt_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    ...event,
  };
  const chunk = `event: ${payload.type}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(chunk);
    } catch {
      sseClients.delete(client);
    }
  }
}

interface SessionPayload {
  sub: string;
  role: 'farmer' | 'admin';
  exp: number;
}

interface AuthenticatedRequest extends Request {
  auth?: SessionPayload;
}

let sessionSecret = '';

function signToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', sessionSecret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', sessionSecret)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function createSignedQrPayload(
  applicationId: string,
  tokenNumber: string,
  farmerCode: string,
  cropName: string,
  qty: number,
  date: string
): string {
  const core = `AGRI|${applicationId}|${tokenNumber}|${farmerCode}|${cropName}|${qty}|${date}`;
  const sig = crypto
    .createHmac('sha256', sessionSecret)
    .update(core)
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();
  return `${core}|${sig}`;
}

function verifySignedQrPayload(payload: string): {
  validSignature: boolean;
  applicationId?: string;
  tokenNumber?: string;
  farmerCode?: string;
  cropName?: string;
  qty?: string;
  date?: string;
} {
  const parts = payload.trim().split('|');
  if (parts.length !== 8 || parts[0] !== 'AGRI') {
    return { validSignature: false };
  }
  const [, applicationId, tokenNumber, farmerCode, cropName, qty, date, sig] =
    parts;
  const core = `AGRI|${applicationId}|${tokenNumber}|${farmerCode}|${cropName}|${qty}|${date}`;
  const expected = crypto
    .createHmac('sha256', sessionSecret)
    .update(core)
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();

  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  const validSignature = a.length === b.length && crypto.timingSafeEqual(a, b);
  return {
    validSignature,
    applicationId,
    tokenNumber,
    farmerCode,
    cropName,
    qty,
    date,
  };
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

function requireFarmerAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const rawToken = extractBearer(req);
  const payload = rawToken ? verifyToken(rawToken) : null;
  if (!payload || payload.role !== 'farmer') {
    res.status(401).json({ error: 'Farmer authentication required.' });
    return;
  }
  req.auth = payload;
  next();
}

function requireAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const rawToken = extractBearer(req);
  const payload = rawToken ? verifyToken(rawToken) : null;
  if (!payload || payload.role !== 'admin') {
    res.status(401).json({ error: 'Administrator authentication required.' });
    return;
  }
  req.auth = payload;
  next();
}

const STATE_CODES: Record<string, string> = {
  'Andhra Pradesh': 'AP',
  'Arunachal Pradesh': 'AR',
  Assam: 'AS',
  Bihar: 'BR',
  Chhattisgarh: 'CG',
  Goa: 'GA',
  Gujarat: 'GJ',
  Haryana: 'HR',
  'Himachal Pradesh': 'HP',
  Jharkhand: 'JH',
  Karnataka: 'KA',
  Kerala: 'KL',
  'Madhya Pradesh': 'MP',
  Maharashtra: 'MH',
  Manipur: 'MN',
  Meghalaya: 'ML',
  Mizoram: 'MZ',
  Nagaland: 'NL',
  Odisha: 'OD',
  Punjab: 'PB',
  Rajasthan: 'RJ',
  Sikkim: 'SK',
  'Tamil Nadu': 'TN',
  Telangana: 'TS',
  Tripura: 'TR',
  'Uttar Pradesh': 'UP',
  Uttarakhand: 'UK',
  'West Bengal': 'WB',
  'Andaman and Nicobar Islands': 'AN',
  Chandigarh: 'CH',
  'Dadra and Nagar Haveli and Daman and Diu': 'DN',
  Delhi: 'DL',
  'Jammu and Kashmir': 'JK',
  Ladakh: 'LA',
  Lakshadweep: 'LD',
  Puducherry: 'PY',
};

function enrichScheduleRow(
  row: ScheduleJoinedRow,
  allOpenRows: ScheduleJoinedRow[]
) {
  const crowd = computeCrowdMetrics(
    row.available_slots,
    row.total_slots,
    row.status
  );

  const alternates: {
    schedule_id: number;
    centre_name: string;
    centre_code: string;
    district: string;
    distance_km: number;
    available_slots: number;
    msp_rate: number;
  }[] = [];

  if (
    row.latitude !== null &&
    row.longitude !== null &&
    (NON_BOOKABLE_SCHEDULE_STATUSES.has(row.status) ||
      row.status === 'Filling Fast' ||
      row.available_slots <= 10)
  ) {
    for (const candidate of allOpenRows) {
      if (
        candidate.id === row.id ||
        candidate.centre_id === row.centre_id ||
        NON_BOOKABLE_SCHEDULE_STATUSES.has(candidate.status) ||
        candidate.available_slots <= 0 ||
        candidate.latitude === null ||
        candidate.longitude === null
      ) {
        continue;
      }
      const dist = haversineKm(
        row.latitude,
        row.longitude,
        candidate.latitude,
        candidate.longitude
      );
      if (dist <= 25) {
        alternates.push({
          schedule_id: candidate.id,
          centre_name: candidate.centre_name,
          centre_code: candidate.centre_code,
          district: candidate.district,
          distance_km: dist,
          available_slots: candidate.available_slots,
          msp_rate: candidate.msp_rate,
        });
      }
    }
    alternates.sort((a, b) => a.distance_km - b.distance_km);
  }

  return {
    ...row,
    weather_risk: row.weather_risk ?? 'Clear',
    rain_probability: row.rain_probability ?? 10,
    crowd_level: crowd.level,
    crowd_label: crowd.label,
    wait_minutes: crowd.waitMinutes,
    suggested_window: crowd.suggestedWindow,
    nearby_alternates: alternates.slice(0, 2),
  };
}

function asyncRoute(
  handler: (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => Promise<void>
) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    handler(req, res, next).catch((err) => {
      console.error('API route error:', err);
      if (!res.headersSent) {
        res.status(500).json({
          error: 'Service temporarily unavailable. Please try again.',
        });
      }
    });
  };
}

async function startServer() {
  const { store, supabaseConfigured, supabaseActive } =
    await createInitializedDataStore();

  ensureQueuesAndSmsSeeded();

  sessionSecret =
    process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
      ? process.env.SESSION_SECRET
      : await store.getOrCreateHmacSecret();

  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      database: store.backendMode,
      supabaseConfigured,
      supabaseActive,
    });
  });

  app.get(
    '/api/centres',
    asyncRoute(async (_req, res) => {
      const centres = await store.listCentres();
      res.json({ centres });
    })
  );

  // Real-time Server-Sent Events stream for live procurement schedule updates
  app.get('/api/events/schedules', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const connectedEvent: LiveEventPayload = {
      eventId: `conn_${Date.now()}`,
      type: 'connected',
      action: 'connected',
      summary: 'Connected to live procurement schedule feed.',
      timestamp: new Date().toISOString(),
    };
    res.write(
      `event: connected\ndata: ${JSON.stringify(connectedEvent)}\n\n`
    );

    sseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // Public: Filterable Schedules with Crowd Predictor & Nearby Alternate Mandis
  app.get(
    '/api/schedules',
    asyncRoute(async (req, res) => {
      const crop = typeof req.query.crop === 'string' ? req.query.crop.trim() : '';
      const district =
        typeof req.query.district === 'string' ? req.query.district.trim() : '';
      const village =
        typeof req.query.village === 'string' ? req.query.village.trim() : '';
      const statusFilter =
        typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const dateFilter =
        typeof req.query.date === 'string' ? req.query.date.trim() : '';
      const sourceFilter =
        typeof req.query.source === 'string' ? req.query.source.trim() : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

      const allRows = await store.listSchedules();
      const lowerQ = q.toLowerCase();
      const filtered = allRows.filter((row) => {
        if (crop && crop !== 'All' && row.crop_name !== crop) return false;
        if (district && district !== 'All' && row.district !== district)
          return false;
        if (village && village !== 'All' && row.village !== village) return false;
        if (statusFilter && statusFilter !== 'All' && row.status !== statusFilter)
          return false;
        if (
          dateFilter &&
          !(row.start_date <= dateFilter && row.last_date >= dateFilter)
        )
          return false;
        if (
          sourceFilter &&
          sourceFilter !== 'All' &&
          (row.data_source ?? 'demonstration') !== sourceFilter
        )
          return false;
        if (lowerQ) {
          const hay =
            `${row.crop_name} ${row.centre_name} ${row.district} ${row.village} ${row.state} ${row.centre_code}`.toLowerCase();
          if (!hay.includes(lowerQ)) return false;
        }
        return true;
      });

      const enriched = filtered.map((row) => enrichScheduleRow(row, allRows));
      res.json({ schedules: enriched, serverTime: new Date().toISOString() });
    })
  );

  // Public: Schedule Update Audit History
  app.get(
    '/api/schedules/history',
    asyncRoute(async (req, res) => {
      const scheduleIdRaw =
        typeof req.query.scheduleId === 'string'
          ? Number(req.query.scheduleId)
          : undefined;
      const limitRaw =
        typeof req.query.limit === 'string' ? Number(req.query.limit) : 40;
      const scheduleId =
        scheduleIdRaw && Number.isInteger(scheduleIdRaw)
          ? scheduleIdRaw
          : undefined;
      const history = await store.listScheduleHistory(scheduleId, limitRaw);
      res.json({ history, serverTime: new Date().toISOString() });
    })
  );

  // Public: Accredited WDRA Warehouses for e-NWR Storage
  app.get(
    '/api/warehouses',
    asyncRoute(async (_req, res) => {
      const warehouses = await store.listWarehouses();
      res.json({ warehouses });
    })
  );

  // Public: Live Procurement Analytics Summary
  app.get(
    '/api/analytics',
    asyncRoute(async (_req, res) => {
      const analytics = await store.getPublicAnalytics();
      res.json({ analytics });
    })
  );

  // Public: Live Weather Check for a Centre via Open-Meteo (with safe fallback)
  app.get(
    '/api/weather/check/:scheduleId',
    asyncRoute(async (req, res) => {
      const scheduleId = Number(req.params.scheduleId);
      if (!Number.isInteger(scheduleId)) {
        res.status(400).json({ error: 'Invalid schedule ID.' });
        return;
      }

      const row = await store.getScheduleForWeather(scheduleId);
      if (!row) {
        res.status(404).json({ error: 'Schedule not found.' });
        return;
      }

      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3500);
        const meteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
          row.latitude
        )}&longitude=${encodeURIComponent(
          row.longitude
        )}&daily=precipitation_probability_max,temperature_2m_max&forecast_days=3&timezone=Asia%2FKolkata`;
        const resp = await fetch(meteoUrl, { signal: controller.signal });
        clearTimeout(timeout);

        if (resp.ok) {
          const json = (await resp.json()) as {
            daily?: {
              time?: string[];
              precipitation_probability_max?: number[];
              temperature_2m_max?: number[];
            };
          };
          const probs = json.daily?.precipitation_probability_max ?? [];
          const temps = json.daily?.temperature_2m_max ?? [];
          const dates = json.daily?.time ?? [];
          const maxProb = probs[0] ?? row.rain_probability;
          const effectiveRisk =
            row.weather_risk === 'Rain Alert' || maxProb >= 60
              ? 'Rain Alert'
              : 'Clear';
          res.json({
            source: 'open-meteo',
            centreName: row.centre_name,
            weatherRisk: effectiveRisk,
            rainProbability: Math.max(maxProb, row.rain_probability),
            maxTempC: temps[0] ?? 24,
            forecast: dates.map((d, idx) => ({
              date: d,
              rainProb: probs[idx] ?? 10,
              tempC: temps[idx] ?? 24,
            })),
          });
          return;
        }
      } catch {
        // Graceful fallback to stored schedule forecast metadata
      }

      res.json({
        source: 'mandi-advisory',
        centreName: row.centre_name,
        weatherRisk: row.weather_risk ?? 'Clear',
        rainProbability: row.rain_probability ?? 10,
        maxTempC: 24,
        forecast: [],
      });
    })
  );

  // Public + Authenticated: Notifications
  app.get(
    '/api/notifications',
    asyncRoute(async (req, res) => {
      const rawToken = extractBearer(req);
      const payload = rawToken ? verifyToken(rawToken) : null;
      const category =
        typeof req.query.category === 'string' ? req.query.category.trim() : '';

      const notifications = await store.listNotifications({
        role: payload ? payload.role : 'public',
        farmerId: payload?.role === 'farmer' ? Number(payload.sub) : undefined,
        category,
      });

      res.json({ notifications });
    })
  );

  // Public: Application Status Tracker
  app.get(
    '/api/tracker',
    asyncRoute(async (req, res) => {
      const query =
        typeof req.query.query === 'string'
          ? req.query.query.trim().toUpperCase()
          : '';

      const rows = await store.searchTracker(query);
      const normalized = rows.map((r) => ({
        ...r,
        offline_qr_payload:
          r.offline_qr_payload ||
          createSignedQrPayload(
            String(r.application_id),
            String(r.token_number),
            String(r.farmer_code),
            String(r.crop_name),
            Number(r.quantity_quintals),
            String(r.allocated_date ?? r.preferred_date)
          ),
      }));

      res.json({ applications: normalized });
    })
  );

  // AI Photo-Based Grain Pre-Grading (Server-Side Gemini Vision)
  app.post('/api/grain-grade', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured in Settings > Secrets. Add your key to enable AI Photo-Based Grain Pre-Grading.',
      });
      return;
    }

    const { imageBase64, mimeType, cropName } = req.body ?? {};
    if (
      typeof imageBase64 !== 'string' ||
      !imageBase64.trim() ||
      typeof mimeType !== 'string' ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)
    ) {
      res.status(400).json({
        error: 'Please upload a valid JPEG, PNG, or WebP grain photograph.',
      });
      return;
    }
    if (imageBase64.length > 7_000_000) {
      res
        .status(400)
        .json({ error: 'Image is too large. Please upload a file under 5 MB.' });
      return;
    }

    const cropLabel =
      typeof cropName === 'string' && cropName.trim()
        ? cropName.trim()
        : 'Wheat / Grain';

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
            {
              text: `Inspect this agricultural grain sample photo for ${cropLabel}. Estimate broken/damaged grain percentage, discoloration percentage, and foreign matter percentage against Indian mandi Fair Average Quality (FAQ) procurement norms. Give concise actionable advice for the farmer before traveling to the mandi.`,
            },
          ],
        },
        config: {
          systemInstruction:
            'You are an agricultural mandi grain quality grader. Return calibrated visual estimates and practical pre-mandi preparation advice.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              brokenGrainPercent: {
                type: Type.NUMBER,
                description:
                  'Estimated percentage of broken or shriveled grains (0-100).',
              },
              discolorationPercent: {
                type: Type.NUMBER,
                description:
                  'Estimated percentage of discolored or spotted grains (0-100).',
              },
              foreignMatterPercent: {
                type: Type.NUMBER,
                description:
                  'Estimated percentage of chaff, dust, or foreign matter (0-100).',
              },
              meetsFaqNorms: {
                type: Type.BOOLEAN,
                description:
                  'True if the sample likely passes Fair Average Quality (FAQ) procurement norms.',
              },
              estimatedGrade: {
                type: Type.STRING,
                description:
                  'Short label like FAQ Grade A, FAQ Grade B, or Below FAQ — Cleaning Recommended.',
              },
              summary: {
                type: Type.STRING,
                description:
                  'Plain-language summary of visual grain quality (max 2 sentences).',
              },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  '2-3 practical steps (e.g., sieve dust, sun-dry for 4 hours).',
              },
            },
            required: [
              'brokenGrainPercent',
              'discolorationPercent',
              'foreignMatterPercent',
              'meetsFaqNorms',
              'estimatedGrade',
              'summary',
              'recommendations',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      res.json({ assessment: parsed });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Grain vision analysis failed.';
      res.status(502).json({
        error: `AI grain pre-grading could not complete: ${message}`,
      });
    }
  });

  // Auth: Farmer Registration
  app.post(
    '/api/farmers/register',
    asyncRoute(async (req, res) => {
      const {
        fullName,
        mobile,
        village,
        taluka,
        district,
        state,
        govtIdMasked,
        landAreaAcres,
        mainCrop,
        password,
      } = req.body ?? {};

      if (
        typeof fullName !== 'string' ||
        typeof mobile !== 'string' ||
        typeof village !== 'string' ||
        typeof district !== 'string' ||
        typeof state !== 'string' ||
        typeof mainCrop !== 'string' ||
        typeof password !== 'string'
      ) {
        res.status(400).json({ error: 'All required fields must be provided.' });
        return;
      }

      const cleanMobile = mobile.replace(/\D/g, '');
      if (cleanMobile.length !== 10) {
        res
          .status(400)
          .json({ error: 'Please enter a valid 10-digit mobile number.' });
        return;
      }
      if (!fullName.trim() || !village.trim() || !district.trim()) {
        res.status(400).json({
          error: 'Farmer name, village, and district cannot be empty.',
        });
        return;
      }
      const parsedArea = Number(landAreaAcres);
      if (!Number.isFinite(parsedArea) || parsedArea <= 0 || parsedArea > 5000) {
        res
          .status(400)
          .json({ error: 'Land area must be a positive number in acres.' });
        return;
      }
      if (password.length < 6) {
        res
          .status(400)
          .json({ error: 'Password must be at least 6 characters long.' });
        return;
      }

      const existing = await store.findFarmerByMobile(cleanMobile);
      if (existing) {
        res.status(409).json({
          error:
            'This mobile number is already registered. Please sign in or reset your password.',
        });
        return;
      }

      const stateCode = STATE_CODES[state] ?? 'IN';
      const suffix = String(Math.floor(1000 + Math.random() * 9000));
      const farmerCode = `FMR-${stateCode}-${suffix}`;
      const maskedId = maskGovtId(
        typeof govtIdMasked === 'string' ? govtIdMasked : null
      );
      const passwordHash = hashPassword(password);
      const nowIso = new Date().toISOString();

      const farmer = await store.createFarmer({
        farmerCode,
        fullName: fullName.trim(),
        mobile: cleanMobile,
        village: village.trim(),
        district: district.trim(),
        state: state.trim(),
        govtIdMasked: maskedId,
        landAreaAcres: parsedArea,
        mainCrop: mainCrop.trim(),
        passwordHash,
        createdAt: nowIso,
      });

      let savedTaluka: string | undefined;
      if (typeof taluka === 'string' && taluka.trim()) {
        try {
          saveFarmerTaluka(Number(farmer.id), taluka);
          savedTaluka = taluka.trim().slice(0, 80);
        } catch {
          // Non-blocking optional field
        }
      }

      const token = signToken({ sub: String(farmer.id), role: 'farmer' });
      res.status(201).json({
        token,
        farmer: savedTaluka ? { ...farmer, taluka: savedTaluka } : farmer,
      });
    })
  );

  // Auth: Farmer Login
  app.post(
    '/api/farmers/login',
    asyncRoute(async (req, res) => {
      const { mobile, password } = req.body ?? {};
      if (typeof mobile !== 'string' || typeof password !== 'string') {
        res.status(400).json({ error: 'Mobile number and password are required.' });
        return;
      }

      const cleanMobile = mobile.replace(/\D/g, '');
      const row = await store.findFarmerByMobile(cleanMobile);

      if (!row) {
        res.status(401).json({ error: 'Invalid mobile number or password.' });
        return;
      }
      if (row.password_hash === 'RESET_REQUIRED') {
        res.status(401).json({
          error:
            'Demo account password is not yet set. Click "Forgot Password" to set your password using your village and district.',
        });
        return;
      }
      if (!verifyPassword(password, row.password_hash)) {
        res.status(401).json({ error: 'Invalid mobile number or password.' });
        return;
      }

      const { password_hash: _ph, ...safeFarmer } = row;
      const token = signToken({ sub: String(row.id), role: 'farmer' });
      res.json({ token, farmer: safeFarmer });
    })
  );

  // Auth: Farmer Forgot Password Reset
  app.post(
    '/api/farmers/forgot-password',
    asyncRoute(async (req, res) => {
      const { mobile, village, district, newPassword } = req.body ?? {};
      if (
        typeof mobile !== 'string' ||
        typeof village !== 'string' ||
        typeof district !== 'string' ||
        typeof newPassword !== 'string'
      ) {
        res.status(400).json({ error: 'All verification fields are required.' });
        return;
      }
      if (newPassword.length < 6) {
        res
          .status(400)
          .json({ error: 'New password must be at least 6 characters long.' });
        return;
      }

      const cleanMobile = mobile.replace(/\D/g, '');
      const row = await store.findFarmerByMobile(cleanMobile);

      if (
        !row ||
        row.village.toLowerCase() !== village.trim().toLowerCase() ||
        row.district.toLowerCase() !== district.trim().toLowerCase()
      ) {
        res.status(400).json({
          error:
            'Verification failed. Mobile number, village, and district do not match our records.',
        });
        return;
      }

      const newHash = hashPassword(newPassword);
      await store.updateFarmerPassword(row.id, newHash);

      res.json({
        ok: true,
        message: 'Password updated successfully. You can now sign in.',
      });
    })
  );

  // Protected Farmer: Dashboard + Tractor-Pool Matches
  app.get(
    '/api/farmer/dashboard',
    requireFarmerAuth,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const farmerId = Number(req.auth?.sub);
      const data = await store.getFarmerDashboardData(farmerId);
      if (!data) {
        res.status(404).json({ error: 'Farmer account not found.' });
        return;
      }

      const enrichedApps = data.applications.map(
        (app): Record<string, unknown> => ({
          ...app,
          offline_qr_payload:
            app.offline_qr_payload ||
            createSignedQrPayload(
              String(app.application_id),
              String(app.token_number),
              data.farmer.farmer_code,
              String(app.crop_name),
              Number(app.quantity_quintals),
              String(app.allocated_date ?? app.preferred_date)
            ),
        })
      );

      res.json({
        farmer: data.farmer,
        applications: enrichedApps,
        tractorPoolMatches: data.tractorPoolMatches,
        warehouseBookings: data.warehouseBookings,
        notifications: data.notifications,
      });
    })
  );

  // Protected Farmer: Book Warehouse Slot & Generate Digital e-NWR Receipt
  app.post(
    '/api/warehouses/book',
    requireFarmerAuth,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const farmerId = Number(req.auth?.sub);
      const { warehouseId, cropName, quantityQuintals, durationMonths, depositDate } =
        req.body ?? {};
      const whId = Number(warehouseId);
      const qty = Number(quantityQuintals);
      const months = Number(durationMonths);

      if (
        !Number.isInteger(whId) ||
        typeof cropName !== 'string' ||
        !cropName.trim() ||
        !Number.isFinite(qty) ||
        qty <= 0 ||
        qty > 5000 ||
        !Number.isInteger(months) ||
        months < 1 ||
        months > 12 ||
        typeof depositDate !== 'string' ||
        !depositDate.trim()
      ) {
        res.status(400).json({
          error:
            'Valid warehouse, crop, quantity (quintals), duration (1-12 months), and deposit date are required.',
        });
        return;
      }

      const result = await store.bookWarehouseSlot({
        farmerId,
        warehouseId: whId,
        cropName: cropName.trim(),
        quantityQuintals: qty,
        durationMonths: months,
        depositDate: depositDate.trim(),
        signQr: createSignedQrPayload,
      });

      if (result.errorStatus) {
        res.status(result.errorStatus).json({ error: result.errorMessage });
        return;
      }

      res.status(201).json({ booking: result.booking });
    })
  );

  // Protected Farmer: Join Tractor-Pool Ride Share
  app.post(
    '/api/farmer/tractor-pool/join',
    requireFarmerAuth,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const farmerId = Number(req.auth?.sub);
      const { applicationId } = req.body ?? {};
      const result = await store.joinTractorPool(farmerId, String(applicationId));
      if (!result.ok) {
        res.status(404).json({ error: result.errorMessage });
        return;
      }
      res.json({ ok: true });
    })
  );

  // Protected Farmer: Weather-Triggered Priority Auto-Reschedule
  app.post(
    '/api/farmer/reschedule',
    requireFarmerAuth,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const farmerId = Number(req.auth?.sub);
      const { applicationId, newDate } = req.body ?? {};
      if (typeof newDate !== 'string' || !newDate.trim()) {
        res.status(400).json({ error: 'Please select a clear reschedule date.' });
        return;
      }

      const result = await store.rescheduleApplication(
        farmerId,
        String(applicationId),
        newDate.trim()
      );
      if (!result.ok) {
        res.status(404).json({ error: result.errorMessage });
        return;
      }

      res.json({ ok: true, allocatedDate: result.allocatedDate });
    })
  );

  // Protected Farmer: Toggle IVR / SMS / WhatsApp 2-Hour Alerts
  app.patch(
    '/api/farmer/applications/:appId/ivr',
    requireFarmerAuth,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const farmerId = Number(req.auth?.sub);
      const appId = String(req.params.appId);
      const enabled = Boolean(req.body?.enabled);
      const updated = await store.updateApplicationIvr(farmerId, appId, enabled);
      if (!updated) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }
      res.json({ ok: true, enabled });
    })
  );

  // Protected Farmer: Apply for Procurement & Mint Application ID + Signed Offline QR Token
  app.post(
    '/api/applications',
    requireFarmerAuth,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const farmerId = Number(req.auth?.sub);
      const {
        scheduleId,
        quantityQuintals,
        preferredDate,
        vehicleNumber,
        taluka,
        bookingLatitude,
        bookingLongitude,
        bookingLocationLabel,
      } = req.body ?? {};

      const qty = Number(quantityQuintals);
      if (!Number.isFinite(qty) || qty <= 0 || qty > 1000) {
        res
          .status(400)
          .json({ error: 'Quantity must be between 0.5 and 1000 quintals.' });
        return;
      }
      if (typeof preferredDate !== 'string' || !preferredDate.trim()) {
        res
          .status(400)
          .json({ error: 'Please select a preferred procurement date.' });
        return;
      }
      if (typeof vehicleNumber !== 'string' || !vehicleNumber.trim()) {
        res
          .status(400)
          .json({ error: 'Vehicle or trolley number is required.' });
        return;
      }

      const result = await store.createProcurementApplication({
        farmerId,
        scheduleId: Number(scheduleId),
        quantityQuintals: qty,
        preferredDate: preferredDate.trim(),
        vehicleNumber: vehicleNumber.trim().toUpperCase(),
        signQr: createSignedQrPayload,
      });

      if (result.errorStatus) {
        res.status(result.errorStatus).json({ error: result.errorMessage });
        return;
      }

      const appRec = result.application as Record<string, unknown> | undefined;
      if (appRec?.application_id) {
        try {
          saveApplicationBookingLocation(String(appRec.application_id), {
            taluka: typeof taluka === 'string' ? taluka : undefined,
            latitude:
              bookingLatitude !== undefined && bookingLatitude !== null
                ? Number(bookingLatitude)
                : null,
            longitude:
              bookingLongitude !== undefined && bookingLongitude !== null
                ? Number(bookingLongitude)
                : null,
            locationLabel:
              typeof bookingLocationLabel === 'string'
                ? bookingLocationLabel
                : undefined,
          });
          if (typeof taluka === 'string' && taluka.trim()) {
            appRec.taluka = taluka.trim().slice(0, 80);
          }
          if (typeof bookingLatitude === 'number') {
            appRec.booking_latitude = bookingLatitude;
          }
          if (typeof bookingLongitude === 'number') {
            appRec.booking_longitude = bookingLongitude;
          }
          if (typeof bookingLocationLabel === 'string') {
            appRec.booking_location_label = bookingLocationLabel.trim().slice(0, 180);
          }
        } catch {
          // Non-blocking optional metadata
        }
      }
      try {
        const farmerDash = await store.getFarmerDashboardData(farmerId);
        if (farmerDash?.farmer?.mobile) {
          logSmsDispatch({
            farmerId,
            mobile: String(farmerDash.farmer.mobile),
            channel: 'SMS',
            eventType: 'Token Booked',
            message: `AgriProcure: Token ${String(appRec?.token_number ?? '')} (${String(appRec?.application_id ?? '')}) confirmed for ${String(appRec?.crop_name ?? '')} (${qty} Qtls) on ${preferredDate.trim()}.`,
          });
        }
      } catch {
        // Non-blocking SMS log failure
      }

      broadcastLiveEvent({
        type: 'schedule:updated',
        action: 'slot_booked',
        scheduleId: Number(scheduleId),
        summary: `A slot was booked for ${String(result.application?.crop_name ?? 'crop')} (${String(result.application?.application_id ?? '')}). Live availability updated.`,
      });

      res.status(201).json({ application: result.application });
    })
  );

  // Protected Farmer: Cancel Active Procurement Order & Restore Centre Slot
  app.post(
    '/api/farmer/applications/:appId/cancel',
    requireFarmerAuth,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const farmerId = Number(req.auth?.sub);
      const appId = String(req.params.appId ?? '').trim();
      if (!appId) {
        res.status(400).json({ error: 'Order ID is required.' });
        return;
      }

      const rawReason = req.body?.reason;
      const reason =
        typeof rawReason === 'string' ? rawReason.trim().slice(0, 180) : undefined;

      const result = await store.cancelProcurementApplication(
        farmerId,
        appId,
        reason
      );
      if (!result.ok) {
        res
          .status(result.errorStatus ?? 409)
          .json({ error: result.errorMessage });
        return;
      }

      if (reason) {
        try {
          saveCancellationReason(appId, reason);
        } catch {
          // Non-blocking optional metadata
        }
      }

      try {
        const farmerDash = await store.getFarmerDashboardData(farmerId);
        if (farmerDash?.farmer?.mobile) {
          logSmsDispatch({
            farmerId,
            mobile: String(farmerDash.farmer.mobile),
            channel: 'SMS',
            eventType: 'Order Cancelled',
            message: `AgriProcure: Order ${appId} has been cancelled and your procurement slot has been released.${reason ? ` Reason: ${reason}` : ''}`,
          });
        }
      } catch {
        // Non-blocking SMS log failure
      }

      broadcastLiveEvent({
        type: 'schedule:updated',
        action: 'slot_cancelled',
        summary: `Order ${appId} was cancelled and its mandi slot has reopened.`,
      });

      res.json({ ok: true, application: result.application });
    })
  );

  // Protected Farmer: Cancel Warehouse e-NWR Booking & Restore Capacity
  app.post(
    '/api/farmer/warehouses/:enwrNumber/cancel',
    requireFarmerAuth,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const farmerId = Number(req.auth?.sub);
      const enwrNumber = String(req.params.enwrNumber ?? '').trim();
      if (!enwrNumber) {
        res.status(400).json({ error: 'e-NWR booking number is required.' });
        return;
      }

      const rawReason = req.body?.reason;
      const reason =
        typeof rawReason === 'string' ? rawReason.trim().slice(0, 180) : undefined;

      const result = await store.cancelWarehouseBooking(
        farmerId,
        enwrNumber,
        reason
      );
      if (!result.ok) {
        res
          .status(result.errorStatus ?? 409)
          .json({ error: result.errorMessage });
        return;
      }

      res.json({ ok: true, booking: result.booking });
    })
  );

  // Admin Status
  app.get(
    '/api/admin/status',
    asyncRoute(async (_req, res) => {
      const envConfigured = Boolean(
        process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0
      );
      const credStatus = await store.getAdminCredentialStatus();
      res.json({
        envConfigured,
        claimed: envConfigured || credStatus.claimed,
      });
    })
  );

  // Admin One-Time Claim
  app.post(
    '/api/admin/claim',
    asyncRoute(async (req, res) => {
      const envPass = process.env.ADMIN_PASSCODE?.trim();
      if (envPass) {
        res.status(403).json({
          error: 'Admin passcode is already configured in server environment.',
        });
        return;
      }

      const { password } = req.body ?? {};
      if (typeof password !== 'string' || password.length < 6) {
        res.status(400).json({
          error: 'Please choose an admin password of at least 6 characters.',
        });
        return;
      }

      const hash = hashPassword(password);
      const result = await store.claimAdminCredential(hash);
      if (!result.ok) {
        res
          .status(result.errorStatus ?? 409)
          .json({ error: result.errorMessage });
        return;
      }

      const token = signToken({ sub: 'admin', role: 'admin' });
      res.status(201).json({ token, username: 'admin' });
    })
  );

  // Admin Login
  app.post(
    '/api/admin/login',
    asyncRoute(async (req, res) => {
      const { username, password } = req.body ?? {};
      if (typeof username !== 'string' || typeof password !== 'string') {
        res.status(400).json({ error: 'Username and password are required.' });
        return;
      }
      if (username.trim() !== 'admin') {
        res.status(401).json({ error: 'Invalid administrator credentials.' });
        return;
      }

      const envPass = process.env.ADMIN_PASSCODE?.trim();
      if (envPass) {
        const a = Buffer.from(password);
        const b = Buffer.from(envPass);
        const match = a.length === b.length && crypto.timingSafeEqual(a, b);
        if (!match) {
          res.status(401).json({ error: 'Invalid administrator credentials.' });
          return;
        }
        const token = signToken({ sub: 'admin', role: 'admin' });
        res.json({ token, username: 'admin' });
        return;
      }

      const claimedRow = await store.getAdminCredential();
      if (!claimedRow || !verifyPassword(password, claimedRow.password_hash)) {
        res.status(401).json({ error: 'Invalid administrator credentials.' });
        return;
      }

      const token = signToken({ sub: 'admin', role: 'admin' });
      res.json({ token, username: 'admin' });
    })
  );

  // Admin Protected: Overview
  app.get(
    '/api/admin/overview',
    requireAdminAuth,
    asyncRoute(async (_req, res) => {
      const overview = await store.getAdminOverview();
      const applications = overview.applications.map((app) => ({
        ...app,
        offline_qr_payload:
          app.offline_qr_payload ||
          createSignedQrPayload(
            String(app.application_id),
            String(app.token_number),
            String(app.farmer_code),
            String(app.crop_name),
            Number(app.quantity_quintals),
            String(app.allocated_date ?? app.preferred_date)
          ),
      }));

      res.json({
        farmers: overview.farmers,
        centres: overview.centres,
        schedules: overview.schedules,
        applications,
        notifications: overview.notifications,
      });
    })
  );

  // Admin Protected: Offline QR Gate Scanner Verification
  app.post(
    '/api/admin/verify-qr',
    requireAdminAuth,
    asyncRoute(async (req, res) => {
      const { payload } = req.body ?? {};
      if (typeof payload !== 'string' || !payload.trim()) {
        res.status(400).json({ error: 'QR pass payload string is required.' });
        return;
      }

      const verified = verifySignedQrPayload(payload);
      if (!verified.validSignature || !verified.applicationId) {
        res.status(400).json({
          valid: false,
          error: 'Invalid or tampered offline QR gate signature.',
        });
        return;
      }

      const appRow = await store.verifyQrApplicationRecord(verified.applicationId);
      if (
        appRow &&
        (appRow.status === 'Cancelled' || appRow.status === 'Rejected')
      ) {
        res.status(409).json({
          valid: false,
          error: `Order ${String(appRow.application_id)} was ${String(appRow.status).toLowerCase()} and is not valid for gate entry.`,
          parsed: verified,
          databaseRecord: appRow,
        });
        return;
      }
      res.json({
        valid: true,
        parsed: verified,
        databaseRecord: appRow ?? null,
      });
    })
  );

  // Admin Protected: Lock Moisture, Quality Grade & Weighbridge J-Form Slip
  app.patch(
    '/api/admin/applications/:id/weighbridge',
    requireAdminAuth,
    asyncRoute(async (req, res) => {
      const id = Number(req.params.id);
      const { moistureReading, netWeightQuintals, qualityGrade } = req.body ?? {};
      const moisture = Number(moistureReading);
      const netWeight = Number(netWeightQuintals);
      const gradeLabel =
        typeof qualityGrade === 'string' && qualityGrade.trim()
          ? qualityGrade.trim()
          : moisture <= 12
          ? 'FAQ Grade A'
          : moisture <= 14
          ? 'FAQ Grade B'
          : 'Sub-FAQ (Drying Required)';

      if (
        !Number.isInteger(id) ||
        !Number.isFinite(moisture) ||
        moisture <= 0 ||
        moisture > 40 ||
        !Number.isFinite(netWeight) ||
        netWeight <= 0
      ) {
        res.status(400).json({
          error:
            'Valid moisture reading (%) and net weight (quintals) are required.',
        });
        return;
      }

      const result = await store.lockApplicationWeighbridge({
        id,
        moisture,
        netWeight,
        qualityGrade: gradeLabel,
        computeJFormHash: (
          applicationId,
          tokenNumber,
          m,
          nw,
          gl,
          np,
          nowIso
        ) =>
          'JFRM-' +
          crypto
            .createHash('sha256')
            .update(`${applicationId}|${tokenNumber}|${m}|${nw}|${gl}|${np}|${nowIso}`)
            .digest('hex')
            .slice(0, 12)
            .toUpperCase(),
      });

      if (!result.ok) {
        res
          .status(result.errorStatus ?? 400)
          .json({ error: result.errorMessage });
        return;
      }

      res.json({
        ok: true,
        jFormHash: result.jFormHash,
        netPayable: result.netPayable,
        qualityGrade: result.qualityGrade,
      });
    })
  );

  // Admin Protected: Flag / Clear Weather Alert on Schedule
  app.patch(
    '/api/admin/schedules/:id/weather',
    requireAdminAuth,
    asyncRoute(async (req, res) => {
      const id = Number(req.params.id);
      const { weatherRisk, rainProbability } = req.body ?? {};
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid schedule ID.' });
        return;
      }
      const nextRisk = weatherRisk === 'Rain Alert' ? 'Rain Alert' : 'Clear';
      const nextProb = Math.max(
        0,
        Math.min(
          100,
          Number(rainProbability ?? (nextRisk === 'Rain Alert' ? 80 : 10))
        )
      );

      await store.updateScheduleWeather(id, nextRisk, nextProb);
      const summary =
        nextRisk === 'Rain Alert'
          ? `Rain Alert (${nextProb}%) flagged on schedule #${id}. Farmers advised to monitor or reschedule.`
          : `Weather advisory cleared on schedule #${id} (${nextProb}% rain chance).`;
      broadcastLiveEvent({
        type: 'schedule:updated',
        action: 'weather_updated',
        scheduleId: id,
        summary,
      });
      broadcastLiveEvent({
        type: 'notification:created',
        action: 'created',
        scheduleId: id,
        summary,
      });
      res.json({ ok: true, weatherRisk: nextRisk, rainProbability: nextProb });
    })
  );

  // Admin Protected: Add Centre
  app.post(
    '/api/admin/centres',
    requireAdminAuth,
    asyncRoute(async (req, res) => {
      const { centreCode, name, village, district, state, contactPhone } =
        req.body ?? {};
      if (
        typeof centreCode !== 'string' ||
        typeof name !== 'string' ||
        typeof village !== 'string' ||
        typeof district !== 'string' ||
        typeof state !== 'string' ||
        typeof contactPhone !== 'string' ||
        !centreCode.trim() ||
        !name.trim()
      ) {
        res.status(400).json({ error: 'All centre details are required.' });
        return;
      }

      const result = await store.createCentre({
        centreCode: centreCode.trim().toUpperCase(),
        name: name.trim(),
        village: village.trim(),
        district: district.trim(),
        state: state.trim(),
        contactPhone: contactPhone.trim(),
        createdAt: new Date().toISOString(),
      });

      if (result.errorStatus) {
        res.status(result.errorStatus).json({ error: result.errorMessage });
        return;
      }
      res.status(201).json({ centre: result.centre });
    })
  );

  // Admin Protected: Update Centre Details (Live push + Farmer Notification)
  app.put(
    '/api/admin/centres/:id',
    requireAdminAuth,
    asyncRoute(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid centre ID.' });
        return;
      }

      const { centreCode, name, village, district, state, contactPhone } =
        req.body ?? {};
      const result = await store.updateCentre(id, {
        centreCode:
          typeof centreCode === 'string' && centreCode.trim()
            ? centreCode.trim().toUpperCase()
            : undefined,
        name: typeof name === 'string' && name.trim() ? name.trim() : undefined,
        village:
          typeof village === 'string' && village.trim()
            ? village.trim()
            : undefined,
        district:
          typeof district === 'string' && district.trim()
            ? district.trim()
            : undefined,
        state:
          typeof state === 'string' && state.trim() ? state.trim() : undefined,
        contactPhone:
          typeof contactPhone === 'string' && contactPhone.trim()
            ? contactPhone.trim()
            : undefined,
        updatedBy: 'Authorized Admin',
      });

      if (result.errorStatus) {
        res.status(result.errorStatus).json({ error: result.errorMessage });
        return;
      }

      const summary = result.summary ?? 'Procurement centre details updated.';
      broadcastLiveEvent({
        type: 'centre:updated',
        action: 'updated',
        centreId: id,
        summary,
      });
      broadcastLiveEvent({
        type: 'notification:created',
        action: 'created',
        centreId: id,
        summary,
      });

      res.json({ centre: result.centre, summary });
    })
  );

  // Admin Protected: Add Schedule
  app.post(
    '/api/admin/schedules',
    requireAdminAuth,
    asyncRoute(async (req, res) => {
      const {
        centreId,
        cropName,
        mspRate,
        startDate,
        lastDate,
        timings,
        targetQuantityQtls,
        procuredQuantityQtls,
        totalSlots,
        status,
        changeNote,
      } = req.body ?? {};

      const parsedCentreId = Number(centreId);
      const parsedMsp = Number(mspRate);
      const parsedSlots = Number(totalSlots);
      const parsedTargetQty =
        targetQuantityQtls !== undefined ? Number(targetQuantityQtls) : undefined;
      const parsedProcuredQty =
        procuredQuantityQtls !== undefined
          ? Number(procuredQuantityQtls)
          : undefined;

      if (
        !Number.isInteger(parsedCentreId) ||
        typeof cropName !== 'string' ||
        !cropName.trim() ||
        !Number.isFinite(parsedMsp) ||
        parsedMsp <= 0 ||
        typeof startDate !== 'string' ||
        !startDate.trim() ||
        typeof lastDate !== 'string' ||
        !lastDate.trim() ||
        !Number.isInteger(parsedSlots) ||
        parsedSlots <= 0
      ) {
        res.status(400).json({ error: 'Valid schedule fields are required.' });
        return;
      }

      if (startDate.trim() > lastDate.trim()) {
        res
          .status(400)
          .json({ error: 'Last procurement date must be on or after the start date.' });
        return;
      }

      if (
        status !== undefined &&
        (typeof status !== 'string' ||
          !(VALID_SCHEDULE_STATUSES as readonly string[]).includes(status))
      ) {
        res.status(400).json({ error: 'Invalid schedule status value.' });
        return;
      }

      const computedStatus = computeScheduleStatus(
        parsedSlots,
        parsedSlots,
        typeof status === 'string' ? status : undefined
      );

      const created = await store.createSchedule({
        centreId: parsedCentreId,
        cropName: cropName.trim(),
        mspRate: parsedMsp,
        startDate: startDate.trim(),
        lastDate: lastDate.trim(),
        timings: typeof timings === 'string' ? timings.trim().slice(0, 80) : undefined,
        targetQuantityQtls:
          parsedTargetQty !== undefined && Number.isFinite(parsedTargetQty) && parsedTargetQty > 0
            ? parsedTargetQty
            : undefined,
        procuredQuantityQtls:
          parsedProcuredQty !== undefined && Number.isFinite(parsedProcuredQty) && parsedProcuredQty >= 0
            ? parsedProcuredQty
            : undefined,
        totalSlots: parsedSlots,
        status: computedStatus,
        changeNote:
          typeof changeNote === 'string' ? changeNote.trim().slice(0, 200) : undefined,
        updatedBy: 'Authorized Admin',
        createdAt: new Date().toISOString(),
      });

      broadcastLiveEvent({
        type: 'schedule:updated',
        action: 'created',
        scheduleId: created.schedule.id,
        centreId: parsedCentreId,
        summary: created.summary,
      });
      broadcastLiveEvent({
        type: 'notification:created',
        action: 'created',
        scheduleId: created.schedule.id,
        summary: created.summary,
      });

      res.status(201).json({ schedule: created.schedule, summary: created.summary });
    })
  );

  // Admin Protected: Update Schedule
  app.put(
    '/api/admin/schedules/:id',
    requireAdminAuth,
    asyncRoute(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid schedule ID.' });
        return;
      }

      const {
        centreId,
        cropName,
        mspRate,
        startDate,
        lastDate,
        timings,
        targetQuantityQtls,
        procuredQuantityQtls,
        totalSlots,
        availableSlots,
        status,
        changeNote,
      } = req.body ?? {};

      if (
        typeof startDate === 'string' &&
        typeof lastDate === 'string' &&
        startDate.trim() &&
        lastDate.trim() &&
        startDate.trim() > lastDate.trim()
      ) {
        res
          .status(400)
          .json({ error: 'Last procurement date must be on or after the start date.' });
        return;
      }

      if (
        status !== undefined &&
        (typeof status !== 'string' ||
          !(VALID_SCHEDULE_STATUSES as readonly string[]).includes(status))
      ) {
        res.status(400).json({ error: 'Invalid schedule status value.' });
        return;
      }

      const result = await store.updateSchedule(id, {
        centreId: centreId !== undefined ? Number(centreId) : undefined,
        cropName:
          typeof cropName === 'string' && cropName.trim()
            ? cropName.trim()
            : undefined,
        mspRate: mspRate !== undefined ? Number(mspRate) : undefined,
        startDate:
          typeof startDate === 'string' && startDate.trim()
            ? startDate.trim()
            : undefined,
        lastDate:
          typeof lastDate === 'string' && lastDate.trim()
            ? lastDate.trim()
            : undefined,
        timings:
          typeof timings === 'string' && timings.trim()
            ? timings.trim().slice(0, 80)
            : undefined,
        targetQuantityQtls:
          targetQuantityQtls !== undefined && Number.isFinite(Number(targetQuantityQtls))
            ? Number(targetQuantityQtls)
            : undefined,
        procuredQuantityQtls:
          procuredQuantityQtls !== undefined && Number.isFinite(Number(procuredQuantityQtls))
            ? Number(procuredQuantityQtls)
            : undefined,
        totalSlots: totalSlots !== undefined ? Number(totalSlots) : undefined,
        availableSlots:
          availableSlots !== undefined ? Number(availableSlots) : undefined,
        status: typeof status === 'string' ? status : undefined,
        changeNote:
          typeof changeNote === 'string' ? changeNote.trim().slice(0, 200) : undefined,
        updatedBy: 'Authorized Admin',
      });

      if (result.errorStatus) {
        res.status(result.errorStatus).json({ error: result.errorMessage });
        return;
      }

      const summary = result.summary ?? `Schedule #${id} updated by admin.`;
      broadcastLiveEvent({
        type: 'schedule:updated',
        action: 'updated',
        scheduleId: id,
        centreId: result.schedule?.centre_id,
        summary,
      });
      broadcastLiveEvent({
        type: 'notification:created',
        action: 'created',
        scheduleId: id,
        summary,
      });

      res.json({ schedule: result.schedule, summary });
    })
  );

  // Admin Protected: Delete Schedule
  app.delete(
    '/api/admin/schedules/:id',
    requireAdminAuth,
    asyncRoute(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid schedule ID.' });
        return;
      }
      await store.deleteSchedule(id, 'Authorized Admin');
      broadcastLiveEvent({
        type: 'schedule:updated',
        action: 'deleted',
        scheduleId: id,
        summary: `Procurement schedule #${id} was removed by admin.`,
      });
      res.json({ ok: true });
    })
  );

  // Admin Protected: Update Application Status & Allocate Date
  app.patch(
    '/api/admin/applications/:id',
    requireAdminAuth,
    asyncRoute(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid application ID.' });
        return;
      }

      const { status, allocatedDate, remarks } = req.body ?? {};
      if (
        typeof status !== 'string' ||
        !(VALID_APP_STATUSES as readonly string[]).includes(status)
      ) {
        res.status(400).json({ error: 'Invalid application status value.' });
        return;
      }

      const result = await store.updateApplicationStatus(id, {
        status,
        allocatedDate:
          typeof allocatedDate === 'string' && allocatedDate.trim()
            ? allocatedDate.trim()
            : undefined,
        remarks: typeof remarks === 'string' ? remarks.trim() : undefined,
      });

      if (result.errorStatus) {
        res.status(result.errorStatus).json({ error: result.errorMessage });
        return;
      }
      res.json({ application: result.application });
    })
  );

  // Admin Protected: Broadcast Notification
  app.post(
    '/api/admin/notifications',
    requireAdminAuth,
    asyncRoute(async (req, res) => {
      const { category, title, message } = req.body ?? {};
      if (
        typeof category !== 'string' ||
        !(VALID_NOTIF_CATEGORIES as readonly string[]).includes(category) ||
        typeof title !== 'string' ||
        !title.trim() ||
        typeof message !== 'string' ||
        !message.trim()
      ) {
        res.status(400).json({
          error: 'Valid category, title, and message are required.',
        });
        return;
      }

      const created = await store.createBroadcastNotification({
        category,
        title: title.trim(),
        message: message.trim(),
        createdAt: new Date().toISOString(),
      });
      try {
        logSmsDispatch({
          farmerId: null,
          mobile: '9812456789',
          channel: 'In-App',
          eventType: 'Admin Broadcast',
          message: `${title.trim()}: ${message.trim()}`,
        });
      } catch {
        // Non-blocking SMS log failure
      }
      broadcastLiveEvent({
        type: 'notification:created',
        action: 'broadcast',
        summary: `${title.trim()} — ${message.trim()}`,
      });
      res.status(201).json({ notification: created });
    })
  );

  // Public: Live Mandi Queue Status across all procurement centres
  app.get('/api/queues', (req, res) => {
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const district =
      typeof req.query.district === 'string' ? req.query.district.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const queues = listMandiQueues({ state, district, q });
    res.json({ queues, serverTime: new Date().toISOString() });
  });

  // Admin Protected: Advance or Update Mandi Queue
  app.patch('/api/admin/queues/:centreId', requireAdminAuth, (req, res) => {
    const centreId = Number(req.params.centreId);
    if (!Number.isInteger(centreId)) {
      res.status(400).json({ error: 'Invalid centre ID.' });
      return;
    }

    const {
      action,
      queueStatus,
      waitingCount,
      activeCounters,
      avgServiceMinutes,
      currentToken,
    } = req.body ?? {};

    const validStatuses: QueueStatusType[] = ['Active', 'Busy', 'Paused', 'Closed'];
    if (
      queueStatus !== undefined &&
      !validStatuses.includes(queueStatus as QueueStatusType)
    ) {
      res.status(400).json({ error: 'Invalid queue status.' });
      return;
    }

    const result = advanceMandiQueue(centreId, {
      action: action === 'next' ? 'next' : 'update',
      queueStatus: queueStatus as QueueStatusType | undefined,
      waitingCount: waitingCount !== undefined ? Number(waitingCount) : undefined,
      activeCounters:
        activeCounters !== undefined ? Number(activeCounters) : undefined,
      avgServiceMinutes:
        avgServiceMinutes !== undefined ? Number(avgServiceMinutes) : undefined,
      currentToken: typeof currentToken === 'string' ? currentToken : undefined,
    });

    if (result.errorStatus) {
      res.status(result.errorStatus).json({ error: result.errorMessage });
      return;
    }

    broadcastLiveEvent({
      type: 'queue:updated',
      action: action === 'next' ? 'next_token' : 'updated',
      centreId,
      summary: result.summary ?? 'Mandi queue updated live.',
    });

    res.json({ queue: result.queue, summary: result.summary });
  });

  // Public / Farmer / Admin: SMS & In-App Notification Delivery Log
  app.get('/api/sms-logs', (req, res) => {
    const rawToken = extractBearer(req);
    const payload = rawToken ? verifyToken(rawToken) : null;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 30;
    const logs = listSmsLogs({
      role: payload ? payload.role : 'public',
      farmerId: payload?.role === 'farmer' ? Number(payload.sub) : undefined,
      limit,
    });
    res.json({ logs });
  });

  // Admin Protected: Send SMS / WhatsApp / In-App Notification Alert
  app.post(
    '/api/admin/sms-send',
    requireAdminAuth,
    asyncRoute(async (req, res) => {
      const { mobile, channel, eventType, message, farmerId } = req.body ?? {};
      if (typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ error: 'Alert message is required.' });
        return;
      }
      const cleanMobile =
        typeof mobile === 'string' && mobile.replace(/\D/g, '').length >= 10
          ? mobile.replace(/\D/g, '').slice(-10)
          : '9812456789';
      const safeChannel =
        channel === 'WhatsApp' || channel === 'In-App' ? channel : 'SMS';
      const safeEventType =
        typeof eventType === 'string' && eventType.trim()
          ? eventType.trim().slice(0, 40)
          : 'Admin Broadcast';

      const sms = logSmsDispatch({
        farmerId: Number.isInteger(Number(farmerId)) ? Number(farmerId) : null,
        mobile: cleanMobile,
        channel: safeChannel,
        eventType: safeEventType,
        message: message.trim(),
      });

      await store.createBroadcastNotification({
        category:
          safeEventType === 'Payment Update'
            ? 'Token Confirmation'
            : safeEventType === 'Schedule Alert'
            ? 'New Schedule'
            : 'Centre Guidelines',
        title: `${safeChannel} Alert: ${safeEventType}`,
        message: message.trim(),
        createdAt: new Date().toISOString(),
      });

      broadcastLiveEvent({
        type: 'notification:created',
        action: 'sms_sent',
        summary: `${safeChannel} alert sent (${safeEventType}): ${message.trim().slice(0, 120)}`,
      });

      res.status(201).json({ log: sms });
    })
  );

  // Admin Protected: Update Farmer Payment Status (Pending / Processing / Completed)
  app.patch('/api/admin/applications/:id/payment', requireAdminAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid application ID.' });
      return;
    }

    const { paymentStatus, paymentRef, remarks } = req.body ?? {};
    const validPaymentStatuses: PaymentStatusType[] = [
      'Pending',
      'Processing',
      'Completed',
      'Cancelled',
    ];
    if (
      typeof paymentStatus !== 'string' ||
      !validPaymentStatuses.includes(paymentStatus as PaymentStatusType)
    ) {
      res.status(400).json({
        error: 'Payment status must be Pending, Processing, Completed, or Cancelled.',
      });
      return;
    }

    const result = updateApplicationPaymentStatus(id, {
      paymentStatus: paymentStatus as PaymentStatusType,
      paymentRef: typeof paymentRef === 'string' ? paymentRef : undefined,
      remarks: typeof remarks === 'string' ? remarks : undefined,
    });

    if (result.errorStatus) {
      res.status(result.errorStatus).json({ error: result.errorMessage });
      return;
    }

    broadcastLiveEvent({
      type: 'payment:updated',
      action: 'payment_status',
      summary: result.summary ?? `Payment status updated to ${paymentStatus}.`,
    });

    res.json({ application: result.application, summary: result.summary });
  });

  // Admin Protected: Detailed Analytics Dashboard Data
  app.get('/api/admin/analytics/detailed', requireAdminAuth, (_req, res) => {
    const analytics = getAdminAnalyticsSummary();
    res.json({ analytics, serverTime: new Date().toISOString() });
  });

  // Public: Live Government Market Rates & Analysis (data.gov.in Agmarknet proxy + honest reference fallback)
  app.get(
    '/api/market/live-rates',
    asyncRoute(async (req, res) => {
      const state = typeof req.query.state === 'string' ? req.query.state.trim() : undefined;
      const district = typeof req.query.district === 'string' ? req.query.district.trim() : undefined;
      const crop = typeof req.query.crop === 'string' ? req.query.crop.trim() : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;

      const data = await fetchLiveGovtMarketRates({ state, district, crop, search });
      res.json(data);
    })
  );

  // Frontend middleware
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Procurement Portal running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
