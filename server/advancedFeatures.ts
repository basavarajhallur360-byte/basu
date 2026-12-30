import crypto from 'node:crypto';
import { db } from './db.ts';

export type QueueStatusType = 'Active' | 'Busy' | 'Paused' | 'Closed';
export type PaymentStatusType = 'Pending' | 'Processing' | 'Completed' | 'Cancelled';

export interface MandiQueueView {
  centre_id: number;
  centre_code: string;
  centre_name: string;
  village: string;
  district: string;
  state: string;
  contact_phone: string;
  latitude: number | null;
  longitude: number | null;
  current_token: string;
  current_token_num: number;
  waiting_count: number;
  served_today: number;
  active_counters: number;
  avg_service_minutes: number;
  estimated_wait_minutes: number;
  queue_status: QueueStatusType;
  open_slots: number;
  total_slots: number;
  updated_at: string;
}

export interface SmsLogRecord {
  id: number;
  farmer_id: number | null;
  mobile: string;
  channel: string;
  event_type: string;
  message: string;
  delivery_status: string;
  created_at: string;
}

export function ensureQueuesAndSmsSeeded(): void {
  const centres = db
    .prepare('SELECT id, centre_code FROM centres ORDER BY id ASC')
    .all() as { id: number; centre_code: string }[];

  const insertQueue = db.prepare(
    `INSERT OR IGNORE INTO mandi_queues (
      centre_id, current_token, current_token_num, waiting_count,
      served_today, active_counters, avg_service_minutes, queue_status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const nowIso = new Date().toISOString();
  for (const c of centres) {
    const tokenNum = 100 + ((c.id * 7) % 45);
    const waiting = 3 + ((c.id * 5) % 14);
    const served = 12 + ((c.id * 9) % 36);
    const counters = 2 + (c.id % 3);
    const avgMin = 8 + (c.id % 6);
    const status: QueueStatusType = waiting >= 13 ? 'Busy' : 'Active';
    insertQueue.run(
      c.id,
      `TKN-${tokenNum}`,
      tokenNum,
      waiting,
      served,
      counters,
      avgMin,
      status,
      nowIso
    );
  }

  const smsCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM sms_logs')
    .get() as { cnt: number };

  if (smsCount.cnt === 0) {
    const insertSms = db.prepare(
      `INSERT INTO sms_logs (
        farmer_id, mobile, channel, event_type, message, delivery_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    insertSms.run(
      null,
      '9812456789',
      'SMS',
      'Schedule Alert',
      'AgriProcure: Live MSP procurement schedules are active across Karnataka 31 districts and national mandis. Check open slots before visiting.',
      'Demo Gateway (Logged)',
      nowIso
    );
    insertSms.run(
      null,
      '9812456789',
      'In-App',
      'Queue Update',
      'AgriProcure: Live mandi queue tracker enabled. Track current serving token and estimated waiting time before heading to the gate.',
      'Delivered (In-App)',
      nowIso
    );
  }
}

export function listMandiQueues(filters?: {
  state?: string;
  district?: string;
  q?: string;
}): MandiQueueView[] {
  ensureQueuesAndSmsSeeded();

  const rows = db
    .prepare(
      `SELECT
         c.id AS centre_id,
         c.centre_code,
         c.name AS centre_name,
         c.village,
         c.district,
         c.state,
         c.contact_phone,
         c.latitude,
         c.longitude,
         COALESCE(q.current_token, 'TKN-101') AS current_token,
         COALESCE(q.current_token_num, 101) AS current_token_num,
         COALESCE(q.waiting_count, 0) AS waiting_count,
         COALESCE(q.served_today, 0) AS served_today,
         COALESCE(q.active_counters, 2) AS active_counters,
         COALESCE(q.avg_service_minutes, 10) AS avg_service_minutes,
         COALESCE(q.queue_status, 'Active') AS queue_status,
         COALESCE(q.updated_at, c.created_at) AS updated_at,
         COALESCE(SUM(s.available_slots), 0) AS open_slots,
         COALESCE(SUM(s.total_slots), 0) AS total_slots
       FROM centres c
       LEFT JOIN mandi_queues q ON q.centre_id = c.id
       LEFT JOIN schedules s ON s.centre_id = c.id AND s.status NOT IN ('Closed', 'Completed')
       GROUP BY c.id
       ORDER BY c.state ASC, c.district ASC, c.name ASC`
    )
    .all() as unknown as Array<
    Omit<MandiQueueView, 'estimated_wait_minutes'>
  >;

  const lowerQ = filters?.q?.trim().toLowerCase() ?? '';

  return rows
    .filter((r) => {
      if (filters?.state && filters.state !== 'All' && r.state !== filters.state)
        return false;
      if (
        filters?.district &&
        filters.district !== 'All' &&
        r.district !== filters.district
      )
        return false;
      if (lowerQ) {
        const hay =
          `${r.centre_name} ${r.centre_code} ${r.village} ${r.district} ${r.state}`.toLowerCase();
        if (!hay.includes(lowerQ)) return false;
      }
      return true;
    })
    .map((r) => {
      const counters = Math.max(1, Number(r.active_counters) || 1);
      const wait =
        r.queue_status === 'Closed'
          ? 0
          : Math.round((Number(r.waiting_count) * Number(r.avg_service_minutes)) / counters);
      return {
        ...r,
        estimated_wait_minutes: wait,
      };
    });
}

export function advanceMandiQueue(
  centreId: number,
  options: {
    action?: 'next' | 'update';
    queueStatus?: QueueStatusType;
    waitingCount?: number;
    activeCounters?: number;
    avgServiceMinutes?: number;
    currentToken?: string;
  }
): { queue?: MandiQueueView; errorStatus?: number; errorMessage?: string; summary?: string } {
  ensureQueuesAndSmsSeeded();

  const existing = db
    .prepare(
      `SELECT q.*, c.name AS centre_name, c.district, c.centre_code
       FROM mandi_queues q
       JOIN centres c ON c.id = q.centre_id
       WHERE q.centre_id = ?`
    )
    .get(centreId) as
    | {
        centre_id: number;
        current_token: string;
        current_token_num: number;
        waiting_count: number;
        served_today: number;
        active_counters: number;
        avg_service_minutes: number;
        queue_status: QueueStatusType;
        centre_name: string;
        district: string;
        centre_code: string;
      }
    | undefined;

  if (!existing) {
    return { errorStatus: 404, errorMessage: 'Procurement centre queue not found.' };
  }

  const nowIso = new Date().toISOString();
  let nextNum = existing.current_token_num;
  let nextToken = existing.current_token;
  let nextWaiting = existing.waiting_count;
  let nextServed = existing.served_today;
  let nextCounters = existing.active_counters;
  let nextAvg = existing.avg_service_minutes;
  let nextStatus: QueueStatusType = existing.queue_status;

  if (options.action === 'next') {
    nextNum = existing.current_token_num + 1;
    nextToken = `TKN-${nextNum}`;
    nextWaiting = Math.max(0, existing.waiting_count - 1);
    nextServed = existing.served_today + 1;
    nextStatus = nextWaiting >= 12 ? 'Busy' : 'Active';
  } else {
    if (options.currentToken && options.currentToken.trim()) {
      nextToken = options.currentToken.trim().toUpperCase().slice(0, 20);
      const numMatch = nextToken.match(/\d+/);
      if (numMatch) nextNum = Number(numMatch[0]);
    }
    if (
      options.waitingCount !== undefined &&
      Number.isInteger(options.waitingCount) &&
      options.waitingCount >= 0
    ) {
      nextWaiting = Math.min(500, options.waitingCount);
    }
    if (
      options.activeCounters !== undefined &&
      Number.isInteger(options.activeCounters) &&
      options.activeCounters >= 1
    ) {
      nextCounters = Math.min(20, options.activeCounters);
    }
    if (
      options.avgServiceMinutes !== undefined &&
      Number.isInteger(options.avgServiceMinutes) &&
      options.avgServiceMinutes >= 1
    ) {
      nextAvg = Math.min(120, options.avgServiceMinutes);
    }
    if (options.queueStatus) {
      nextStatus = options.queueStatus;
    }
  }

  db.prepare(
    `UPDATE mandi_queues
     SET current_token = ?, current_token_num = ?, waiting_count = ?,
         served_today = ?, active_counters = ?, avg_service_minutes = ?,
         queue_status = ?, updated_at = ?
     WHERE centre_id = ?`
  ).run(
    nextToken,
    nextNum,
    nextWaiting,
    nextServed,
    nextCounters,
    nextAvg,
    nextStatus,
    nowIso,
    centreId
  );

  const summary =
    options.action === 'next'
      ? `Queue advanced at ${existing.centre_name}: now serving ${nextToken} (${nextWaiting} waiting, ${nextServed} served today).`
      : `Queue updated at ${existing.centre_name}: status ${nextStatus}, serving ${nextToken}, ${nextWaiting} waiting, ${nextCounters} active counter(s).`;

  const allQueues = listMandiQueues();
  const updated = allQueues.find((q) => q.centre_id === centreId);
  return { queue: updated, summary };
}

export function logSmsDispatch(input: {
  farmerId?: number | null;
  mobile: string;
  channel?: 'SMS' | 'WhatsApp' | 'In-App';
  eventType: string;
  message: string;
}): SmsLogRecord {
  const nowIso = new Date().toISOString();
  const channel = input.channel ?? 'SMS';
  const hasTwilio = Boolean(
    process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN
  );
  const deliveryStatus =
    channel === 'In-App'
      ? 'Delivered (In-App)'
      : hasTwilio
      ? 'Queued (SMS Gateway)'
      : 'Demo Gateway (Logged)';

  const cleanMobile = input.mobile.replace(/\D/g, '').slice(-10) || '0000000000';

  const result = db
    .prepare(
      `INSERT INTO sms_logs (
        farmer_id, mobile, channel, event_type, message, delivery_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.farmerId ?? null,
      cleanMobile,
      channel,
      input.eventType,
      input.message.slice(0, 480),
      deliveryStatus,
      nowIso
    );

  return db
    .prepare('SELECT * FROM sms_logs WHERE id = ?')
    .get(Number(result.lastInsertRowid)) as unknown as SmsLogRecord;
}

export function listSmsLogs(viewer: {
  role: 'public' | 'farmer' | 'admin';
  farmerId?: number;
  limit?: number;
}): SmsLogRecord[] {
  ensureQueuesAndSmsSeeded();
  const safeLimit = Math.max(1, Math.min(100, viewer.limit ?? 30));

  if (viewer.role === 'admin') {
    return db
      .prepare('SELECT * FROM sms_logs ORDER BY created_at DESC, id DESC LIMIT ?')
      .all(safeLimit) as unknown as SmsLogRecord[];
  }
  if (viewer.role === 'farmer' && viewer.farmerId) {
    return db
      .prepare(
        `SELECT * FROM sms_logs
         WHERE farmer_id = ? OR farmer_id IS NULL
         ORDER BY created_at DESC, id DESC LIMIT ?`
      )
      .all(viewer.farmerId, safeLimit) as unknown as SmsLogRecord[];
  }
  return db
    .prepare(
      `SELECT id, NULL AS farmer_id,
              'XXXXXX' || SUBSTR(mobile, -4) AS mobile,
              channel, event_type, message, delivery_status, created_at
       FROM sms_logs
       WHERE farmer_id IS NULL
       ORDER BY created_at DESC, id DESC LIMIT ?`
    )
    .all(safeLimit) as unknown as SmsLogRecord[];
}

export function updateApplicationPaymentStatus(
  id: number,
  input: {
    paymentStatus: PaymentStatusType;
    paymentRef?: string;
    remarks?: string;
  }
): {
  application?: Record<string, unknown>;
  errorStatus?: number;
  errorMessage?: string;
  summary?: string;
} {
  const existing = db
    .prepare(
      `SELECT a.*, f.mobile AS farmer_mobile, f.full_name AS farmer_name, c.name AS centre_name
       FROM applications a
       JOIN farmers f ON f.id = a.farmer_id
       JOIN centres c ON c.id = a.centre_id
       WHERE a.id = ?`
    )
    .get(id) as
    | {
        id: number;
        application_id: string;
        token_number: string;
        farmer_id: number;
        farmer_mobile: string;
        farmer_name: string;
        centre_name: string;
        crop_name: string;
        estimated_payout: number;
        net_payable: number | null;
        status: string;
        payment_ref: string | null;
        remarks: string | null;
      }
    | undefined;

  if (!existing) {
    return { errorStatus: 404, errorMessage: 'Application not found.' };
  }

  const nowIso = new Date().toISOString();
  const nextRef =
    input.paymentRef?.trim() ||
    existing.payment_ref ||
    (input.paymentStatus === 'Completed'
      ? `UTR-${new Date().getFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
      : input.paymentStatus === 'Processing'
      ? `DBT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
      : null);

  let nextAppStatus = existing.status;
  if (input.paymentStatus === 'Completed' && existing.status !== 'Cancelled') {
    nextAppStatus = 'Credited via DBT/UPI';
  } else if (
    input.paymentStatus === 'Processing' &&
    ['Application Submitted', 'Under Verification', 'Approved', 'Scheduled', 'Weighment Locked', 'Quality Approved'].includes(
      existing.status
    )
  ) {
    nextAppStatus = 'Payment Sanctioned';
  }

  const amount = Math.round(existing.net_payable ?? existing.estimated_payout);
  const nextRemarks =
    input.remarks?.trim() ||
    existing.remarks ||
    `Payment status set to ${input.paymentStatus}${nextRef ? ` (Ref: ${nextRef})` : ''}.`;

  db.prepare(
    `UPDATE applications
     SET payment_status = ?, payment_ref = ?, payment_updated_at = ?,
         status = ?, remarks = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    input.paymentStatus,
    nextRef,
    nowIso,
    nextAppStatus,
    nextRemarks,
    nowIso,
    id
  );

  const message = `Payment update for ${existing.application_id} (${existing.token_number}, ${existing.crop_name}): Status is now ${input.paymentStatus} for Rs. ${amount.toLocaleString('en-IN')}${nextRef ? `. Ref: ${nextRef}.` : '.'}`;

  db.prepare(
    `INSERT INTO notifications (category, title, message, target_farmer_id, created_at)
     VALUES ('Token Confirmation', ?, ?, ?, ?)`
  ).run(
    `Payment ${input.paymentStatus}: ${existing.application_id}`,
    message,
    existing.farmer_id,
    nowIso
  );

  logSmsDispatch({
    farmerId: existing.farmer_id,
    mobile: existing.farmer_mobile,
    channel: 'SMS',
    eventType: 'Payment Update',
    message,
  });

  const updated = db
    .prepare('SELECT * FROM applications WHERE id = ?')
    .get(id) as Record<string, unknown>;

  return { application: updated, summary: message };
}

export function getAdminAnalyticsSummary() {
  ensureQueuesAndSmsSeeded();

  const farmersCount = (
    db.prepare('SELECT COUNT(*) AS cnt FROM farmers').get() as { cnt: number }
  ).cnt;
  const centresCount = (
    db.prepare('SELECT COUNT(*) AS cnt FROM centres').get() as { cnt: number }
  ).cnt;
  const schedulesCount = (
    db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM schedules WHERE status NOT IN ('Closed', 'Completed')"
      )
      .get() as { cnt: number }
  ).cnt;
  const smsSentCount = (
    db.prepare('SELECT COUNT(*) AS cnt FROM sms_logs').get() as { cnt: number }
  ).cnt;

  const paymentRows = db
    .prepare(
      `SELECT COALESCE(NULLIF(payment_status, ''), 'Pending') AS payment_status,
              COUNT(*) AS count,
              COALESCE(SUM(COALESCE(net_payable, estimated_payout)), 0) AS total_amount
       FROM applications
       WHERE status != 'Cancelled'
       GROUP BY COALESCE(NULLIF(payment_status, ''), 'Pending')`
    )
    .all() as { payment_status: string; count: number; total_amount: number }[];

  const paymentBreakdown = {
    pendingCount: 0,
    pendingAmount: 0,
    processingCount: 0,
    processingAmount: 0,
    completedCount: 0,
    completedAmount: 0,
  };
  for (const row of paymentRows) {
    if (row.payment_status === 'Completed') {
      paymentBreakdown.completedCount = row.count;
      paymentBreakdown.completedAmount = Math.round(row.total_amount);
    } else if (row.payment_status === 'Processing') {
      paymentBreakdown.processingCount = row.count;
      paymentBreakdown.processingAmount = Math.round(row.total_amount);
    } else if (row.payment_status === 'Pending') {
      paymentBreakdown.pendingCount = row.count;
      paymentBreakdown.pendingAmount = Math.round(row.total_amount);
    }
  }

  const appTotals = db
    .prepare(
      `SELECT COUNT(*) AS total_apps,
              COALESCE(SUM(CASE WHEN status NOT IN ('Cancelled', 'Rejected') THEN quantity_quintals ELSE 0 END), 0) AS total_qtls,
              COALESCE(SUM(CASE WHEN status NOT IN ('Cancelled', 'Rejected') THEN COALESCE(net_payable, estimated_payout) ELSE 0 END), 0) AS total_payout,
              SUM(CASE WHEN status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelled_apps,
              SUM(CASE WHEN status = 'Credited via DBT/UPI' THEN 1 ELSE 0 END) AS completed_apps
       FROM applications`
    )
    .get() as {
    total_apps: number;
    total_qtls: number;
    total_payout: number;
    cancelled_apps: number;
    completed_apps: number;
  };

  const cropStats = db
    .prepare(
      `SELECT s.crop_name,
              ROUND(AVG(s.msp_rate)) AS avg_msp,
              SUM(s.total_slots) AS total_slots,
              SUM(s.available_slots) AS available_slots,
              SUM(s.total_slots - s.available_slots) AS booked_slots,
              ROUND(SUM(COALESCE(s.procured_quantity_qtls, 0))) AS procured_qtls,
              ROUND(SUM(COALESCE(s.target_quantity_qtls, s.total_slots * 25))) AS target_qtls
       FROM schedules s
       GROUP BY s.crop_name
       ORDER BY booked_slots DESC, total_slots DESC`
    )
    .all() as {
    crop_name: string;
    avg_msp: number;
    total_slots: number;
    available_slots: number;
    booked_slots: number;
    procured_qtls: number;
    target_qtls: number;
  }[];

  const districtStats = db
    .prepare(
      `SELECT c.district, c.state,
              COUNT(DISTINCT c.id) AS centres,
              SUM(s.total_slots) AS total_slots,
              SUM(s.available_slots) AS open_slots,
              SUM(s.total_slots - s.available_slots) AS booked_slots
       FROM centres c
       LEFT JOIN schedules s ON s.centre_id = c.id
       GROUP BY c.district, c.state
       ORDER BY booked_slots DESC, open_slots DESC
       LIMIT 12`
    )
    .all() as {
    district: string;
    state: string;
    centres: number;
    total_slots: number;
    open_slots: number;
    booked_slots: number;
  }[];

  const queueAgg = db
    .prepare(
      `SELECT COALESCE(SUM(waiting_count), 0) AS total_waiting,
              COALESCE(SUM(served_today), 0) AS total_served,
              COALESCE(SUM(active_counters), 0) AS total_counters,
              COUNT(*) AS total_queues
       FROM mandi_queues`
    )
    .get() as {
    total_waiting: number;
    total_served: number;
    total_counters: number;
    total_queues: number;
  };

  return {
    farmersCount,
    centresCount,
    activeSchedulesCount: schedulesCount,
    smsSentCount,
    totalApplications: appTotals.total_apps ?? 0,
    completedApplications: appTotals.completed_apps ?? 0,
    cancelledApplications: appTotals.cancelled_apps ?? 0,
    totalQuintals: Math.round((appTotals.total_qtls ?? 0) * 10) / 10,
    totalPayoutInr: Math.round(appTotals.total_payout ?? 0),
    paymentBreakdown,
    queueSummary: {
      totalWaiting: queueAgg.total_waiting,
      totalServedToday: queueAgg.total_served,
      totalActiveCounters: queueAgg.total_counters,
      totalMandisTracked: queueAgg.total_queues,
    },
    cropStats,
    districtStats,
  };
}
