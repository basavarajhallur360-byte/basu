import crypto from 'node:crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  computeCrowdMetrics,
  computeScheduleStatus,
  db,
  initializeDatabase,
  NON_BOOKABLE_SCHEDULE_STATUSES,
  getOrCreateHmacSecret as getSqliteHmacSecret,
} from './db.ts';
import {
  KARNATAKA_CENTRES,
  KARNATAKA_EXTRA_SCHEDULES,
  KARNATAKA_WAREHOUSES,
} from './karnatakaSeedData.ts';

export interface CentreRecord {
  id: number;
  centre_code: string;
  name: string;
  village: string;
  district: string;
  state: string;
  contact_phone: string;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
}

export interface ScheduleRecord {
  id: number;
  centre_id: number;
  crop_name: string;
  msp_rate: number;
  start_date: string;
  last_date: string;
  timings: string | null;
  target_quantity_qtls: number | null;
  procured_quantity_qtls: number | null;
  total_slots: number;
  available_slots: number;
  status: string;
  weather_risk: string | null;
  rain_probability: number | null;
  data_source: string | null;
  updated_by: string | null;
  change_note: string | null;
  updated_at: string | null;
  created_at: string;
}

export interface ScheduleJoinedRow {
  id: number;
  centre_id: number;
  crop_name: string;
  msp_rate: number;
  start_date: string;
  last_date: string;
  timings: string | null;
  target_quantity_qtls: number | null;
  procured_quantity_qtls: number | null;
  total_slots: number;
  available_slots: number;
  status: string;
  weather_risk: string | null;
  rain_probability: number | null;
  data_source: string | null;
  updated_by: string | null;
  change_note: string | null;
  updated_at: string | null;
  centre_code: string;
  centre_name: string;
  village: string;
  district: string;
  state: string;
  contact_phone: string;
  latitude: number | null;
  longitude: number | null;
}

export interface ScheduleUpdateHistoryRecord {
  id: number;
  schedule_id: number | null;
  centre_id: number | null;
  crop_name: string | null;
  centre_name: string | null;
  district: string | null;
  action: string;
  summary: string;
  changed_fields: string | null;
  updated_by: string;
  is_verified: number;
  created_at: string;
}

export interface ScheduleWeatherRow {
  id: number;
  weather_risk: string;
  rain_probability: number;
  centre_name: string;
  latitude: number;
  longitude: number;
}

export interface WarehouseRecord {
  id: number;
  warehouse_code: string;
  name: string;
  district: string;
  state: string;
  capacity_mt: number;
  available_mt: number;
  storage_rate_per_qtl_month: number;
  wdra_accredited: number;
  contact_phone: string;
  created_at?: string;
}

export interface NotificationRecord {
  id: number;
  category: string;
  title: string;
  message: string;
  target_farmer_id: number | null;
  created_at: string;
}

export interface FarmerPublicRecord {
  id: number;
  farmer_code: string;
  full_name: string;
  mobile: string;
  village: string;
  district: string;
  state: string;
  govt_id_masked: string | null;
  land_area_acres: number;
  main_crop: string;
  created_at: string;
}

export interface FarmerFullRecord extends FarmerPublicRecord {
  password_hash: string;
}

export interface ApplicationRecord {
  id: number;
  application_id: string;
  token_number: string;
  farmer_id: number;
  schedule_id: number;
  centre_id: number;
  crop_name: string;
  quantity_quintals: number;
  msp_rate: number;
  estimated_payout: number;
  preferred_date: string;
  allocated_date: string | null;
  vehicle_number: string;
  status: string;
  remarks: string | null;
  arrival_window: string | null;
  moisture_reading: number | null;
  net_weight_quintals: number | null;
  quality_grade: string | null;
  mandi_fee: number | null;
  net_payable: number | null;
  j_form_locked: number | null;
  j_form_hash: string | null;
  tractor_pool_joined: number | null;
  ivr_alerts_enabled: number | null;
  offline_qr_payload: string | null;
  created_at: string;
  updated_at: string;
}

export interface TractorPoolMatch {
  myApplicationId: string;
  partnerName: string;
  partnerVillage: string;
  partnerMobileMasked: string;
  partnerCrop: string;
  partnerQuantity: number;
  centreName: string;
  scheduledDate: string;
  vehicleNumber: string;
  estimatedSavingsInr: number;
}

export interface WarehouseBookingJoinedRow {
  id: number;
  enwr_number: string;
  farmer_id: number;
  warehouse_id: number;
  crop_name: string;
  quantity_quintals: number;
  duration_months: number;
  estimated_storage_fee: number;
  estimated_pledge_loan: number;
  deposit_date: string;
  status: string;
  qr_payload: string;
  created_at: string;
  warehouse_name: string;
  warehouse_code: string;
  warehouse_district: string;
}

export type SignQrFn = (
  applicationId: string,
  tokenNumber: string,
  farmerCode: string,
  cropName: string,
  qty: number,
  date: string
) => string;

export interface DataStore {
  readonly backendMode: 'supabase' | 'sqlite';
  init(): Promise<void>;
  getOrCreateHmacSecret(): Promise<string>;
  listCentres(): Promise<CentreRecord[]>;
  listSchedules(): Promise<ScheduleJoinedRow[]>;
  listScheduleHistory(
    scheduleId?: number,
    limit?: number
  ): Promise<ScheduleUpdateHistoryRecord[]>;
  getScheduleForWeather(scheduleId: number): Promise<ScheduleWeatherRow | null>;
  listWarehouses(): Promise<WarehouseRecord[]>;
  getPublicAnalytics(): Promise<{
    totalFarmers: number;
    totalCentres: number;
    activeSchedules: number;
    openSlots: number;
    totalSlots: number;
    totalApplications: number;
    totalQuintals: number;
    totalProjectedDbtInr: number;
    databaseMode: 'supabase' | 'sqlite';
    cropBreakdown: {
      crop_name: string;
      msp_rate: number;
      open_slots: number;
      total_slots: number;
      schedules_count: number;
    }[];
    stateBreakdown: {
      state: string;
      centres_count: number;
      open_slots: number;
    }[];
  }>;
  listNotifications(viewer: {
    role: 'public' | 'farmer' | 'admin';
    farmerId?: number;
    category?: string;
  }): Promise<NotificationRecord[]>;
  searchTracker(query: string): Promise<Record<string, unknown>[]>;
  findFarmerByMobile(mobile: string): Promise<FarmerFullRecord | null>;
  getFarmerById(id: number): Promise<FarmerPublicRecord | null>;
  createFarmer(input: {
    farmerCode: string;
    fullName: string;
    mobile: string;
    village: string;
    district: string;
    state: string;
    govtIdMasked: string | null;
    landAreaAcres: number;
    mainCrop: string;
    passwordHash: string;
    createdAt: string;
  }): Promise<FarmerPublicRecord>;
  updateFarmerPassword(farmerId: number, passwordHash: string): Promise<void>;
  getFarmerDashboardData(farmerId: number): Promise<{
    farmer: FarmerPublicRecord;
    applications: Record<string, unknown>[];
    tractorPoolMatches: TractorPoolMatch[];
    warehouseBookings: WarehouseBookingJoinedRow[];
    notifications: NotificationRecord[];
  } | null>;
  bookWarehouseSlot(input: {
    farmerId: number;
    warehouseId: number;
    cropName: string;
    quantityQuintals: number;
    durationMonths: number;
    depositDate: string;
    signQr: SignQrFn;
  }): Promise<{
    booking?: WarehouseBookingJoinedRow;
    errorStatus?: number;
    errorMessage?: string;
  }>;
  joinTractorPool(
    farmerId: number,
    applicationId: string
  ): Promise<{ ok: boolean; errorMessage?: string }>;
  rescheduleApplication(
    farmerId: number,
    applicationId: string,
    newDate: string
  ): Promise<{ ok: boolean; allocatedDate?: string; errorMessage?: string }>;
  updateApplicationIvr(
    farmerId: number,
    applicationId: string,
    enabled: boolean
  ): Promise<boolean>;
  createProcurementApplication(input: {
    farmerId: number;
    scheduleId: number;
    quantityQuintals: number;
    preferredDate: string;
    vehicleNumber: string;
    signQr: SignQrFn;
  }): Promise<{
    application?: Record<string, unknown>;
    errorStatus?: number;
    errorMessage?: string;
  }>;
  cancelProcurementApplication(
    farmerId: number,
    applicationId: string,
    reason?: string
  ): Promise<{
    ok: boolean;
    application?: Record<string, unknown>;
    errorStatus?: number;
    errorMessage?: string;
  }>;
  cancelWarehouseBooking(
    farmerId: number,
    enwrNumber: string,
    reason?: string
  ): Promise<{
    ok: boolean;
    booking?: WarehouseBookingJoinedRow;
    errorStatus?: number;
    errorMessage?: string;
  }>;
  getAdminCredentialStatus(): Promise<{ claimed: boolean }>;
  claimAdminCredential(
    passwordHash: string
  ): Promise<{ ok: boolean; errorStatus?: number; errorMessage?: string }>;
  getAdminCredential(): Promise<{
    username: string;
    password_hash: string;
  } | null>;
  getAdminOverview(): Promise<{
    farmers: FarmerPublicRecord[];
    centres: CentreRecord[];
    schedules: Record<string, unknown>[];
    applications: Record<string, unknown>[];
    notifications: NotificationRecord[];
  }>;
  verifyQrApplicationRecord(
    applicationId: string
  ): Promise<Record<string, unknown> | null>;
  lockApplicationWeighbridge(input: {
    id: number;
    moisture: number;
    netWeight: number;
    qualityGrade: string;
    computeJFormHash: (
      applicationId: string,
      tokenNumber: string,
      moisture: number,
      netWeight: number,
      gradeLabel: string,
      netPayable: number,
      nowIso: string
    ) => string;
  }): Promise<{
    ok: boolean;
    jFormHash?: string;
    netPayable?: number;
    qualityGrade?: string;
    errorStatus?: number;
    errorMessage?: string;
  }>;
  updateScheduleWeather(
    id: number,
    weatherRisk: 'Clear' | 'Rain Alert',
    rainProbability: number,
    updatedBy?: string
  ): Promise<{ summary?: string }>;
  createCentre(input: {
    centreCode: string;
    name: string;
    village: string;
    district: string;
    state: string;
    contactPhone: string;
    createdAt: string;
  }): Promise<{
    centre?: CentreRecord;
    errorStatus?: number;
    errorMessage?: string;
  }>;
  updateCentre(
    id: number,
    updates: {
      centreCode?: string;
      name?: string;
      village?: string;
      district?: string;
      state?: string;
      contactPhone?: string;
      updatedBy?: string;
    }
  ): Promise<{
    centre?: CentreRecord;
    summary?: string;
    errorStatus?: number;
    errorMessage?: string;
  }>;
  createSchedule(input: {
    centreId: number;
    cropName: string;
    mspRate: number;
    startDate: string;
    lastDate: string;
    timings?: string;
    targetQuantityQtls?: number;
    procuredQuantityQtls?: number;
    totalSlots: number;
    status: string;
    changeNote?: string;
    updatedBy?: string;
    createdAt: string;
  }): Promise<{ schedule: ScheduleRecord; summary: string }>;
  updateSchedule(
    id: number,
    updates: {
      centreId?: number;
      cropName?: string;
      mspRate?: number;
      startDate?: string;
      lastDate?: string;
      timings?: string;
      targetQuantityQtls?: number;
      procuredQuantityQtls?: number;
      totalSlots?: number;
      availableSlots?: number;
      status?: string;
      changeNote?: string;
      updatedBy?: string;
    }
  ): Promise<{
    schedule?: ScheduleRecord;
    summary?: string;
    changedFields?: string[];
    errorStatus?: number;
    errorMessage?: string;
  }>;
  deleteSchedule(
    id: number,
    updatedBy?: string
  ): Promise<{ summary?: string }>;
  updateApplicationStatus(
    id: number,
    input: { status: string; allocatedDate?: string; remarks?: string }
  ): Promise<{
    application?: ApplicationRecord;
    errorStatus?: number;
    errorMessage?: string;
  }>;
  createBroadcastNotification(input: {
    category: string;
    title: string;
    message: string;
    createdAt: string;
  }): Promise<NotificationRecord>;
}

const MSP_LOOKUP: Record<string, number> = {
  'Wheat (Sharbati)': 2425,
  'Paddy (Basmati)': 2320,
  'Soybean (Yellow)': 4892,
  'Maize (Yellow)': 2225,
  'Mustard (Rapeseed)': 5950,
  'Ragi (Finger Millet)': 4290,
  'Jowar (Sorghum)': 3371,
  'Tur / Arhar (Pigeon Pea)': 7550,
  'Moong (Green Gram)': 8682,
  'Chana (Bengal Gram)': 5650,
  'Groundnut (Peanut)': 6783,
  'Cotton (Medium Staple)': 7121,
  'Sunflower Seed': 7280,
};

function unwrapOne<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

function scheduleStatusOrder(status: string): number {
  if (status === 'Open') return 1;
  if (status === 'Filling Fast') return 2;
  if (status === 'Scheduled') return 3;
  if (status === 'Delayed') return 4;
  if (status === 'Slots Full') return 5;
  if (status === 'Completed') return 6;
  return 7;
}

class SqliteDataStore implements DataStore {
  readonly backendMode = 'sqlite' as const;

  async init(): Promise<void> {
    initializeDatabase();
  }

  async getOrCreateHmacSecret(): Promise<string> {
    return getSqliteHmacSecret();
  }

  async listCentres(): Promise<CentreRecord[]> {
    return db
      .prepare(
        'SELECT id, centre_code, name, village, district, state, contact_phone, latitude, longitude, created_at FROM centres ORDER BY state, district, name'
      )
      .all() as unknown as CentreRecord[];
  }

  async listSchedules(): Promise<ScheduleJoinedRow[]> {
    return db
      .prepare(
        `
        SELECT
          s.id, s.centre_id, s.crop_name, s.msp_rate, s.start_date, s.last_date,
          COALESCE(s.timings, '08:00 AM – 05:00 PM') AS timings,
          COALESCE(s.target_quantity_qtls, s.total_slots * 25) AS target_quantity_qtls,
          COALESCE(s.procured_quantity_qtls, 0) AS procured_quantity_qtls,
          s.total_slots, s.available_slots, s.status, s.weather_risk, s.rain_probability,
          COALESCE(s.data_source, 'demonstration') AS data_source,
          COALESCE(s.updated_by, 'Demo Seed') AS updated_by,
          s.change_note,
          COALESCE(s.updated_at, s.created_at) AS updated_at,
          c.centre_code, c.name AS centre_name, c.village, c.district, c.state, c.contact_phone,
          c.latitude, c.longitude
        FROM schedules s
        JOIN centres c ON c.id = s.centre_id
        ORDER BY
          CASE s.status
            WHEN 'Open' THEN 1
            WHEN 'Filling Fast' THEN 2
            WHEN 'Scheduled' THEN 3
            WHEN 'Delayed' THEN 4
            WHEN 'Slots Full' THEN 5
            WHEN 'Completed' THEN 6
            ELSE 7
          END,
          COALESCE(s.updated_at, s.created_at) DESC,
          s.start_date ASC
      `
      )
      .all() as unknown as ScheduleJoinedRow[];
  }

  async listScheduleHistory(
    scheduleId?: number,
    limit = 40
  ): Promise<ScheduleUpdateHistoryRecord[]> {
    const safeLimit = Math.max(1, Math.min(100, Number(limit) || 40));
    if (scheduleId && Number.isInteger(scheduleId)) {
      return db
        .prepare(
          `SELECT * FROM schedule_update_history
           WHERE schedule_id = ?
           ORDER BY created_at DESC, id DESC
           LIMIT ?`
        )
        .all(scheduleId, safeLimit) as unknown as ScheduleUpdateHistoryRecord[];
    }
    return db
      .prepare(
        `SELECT * FROM schedule_update_history
         ORDER BY created_at DESC, id DESC
         LIMIT ?`
      )
      .all(safeLimit) as unknown as ScheduleUpdateHistoryRecord[];
  }

  async getScheduleForWeather(
    scheduleId: number
  ): Promise<ScheduleWeatherRow | null> {
    const row = db
      .prepare(
        `SELECT s.id, s.weather_risk, s.rain_probability, c.name AS centre_name, c.latitude, c.longitude
         FROM schedules s JOIN centres c ON c.id = s.centre_id WHERE s.id = ?`
      )
      .get(scheduleId) as ScheduleWeatherRow | undefined;
    return row ?? null;
  }

  async listWarehouses(): Promise<WarehouseRecord[]> {
    return db
      .prepare(
        'SELECT id, warehouse_code, name, district, state, capacity_mt, available_mt, storage_rate_per_qtl_month, wdra_accredited, contact_phone FROM warehouses ORDER BY state, district, name'
      )
      .all() as unknown as WarehouseRecord[];
  }

  async getPublicAnalytics() {
    const farmerCountRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM farmers')
      .get() as { cnt: number };
    const centreCountRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM centres')
      .get() as { cnt: number };
    const appAggRow = db
      .prepare(
        "SELECT COUNT(*) AS cnt, COALESCE(SUM(quantity_quintals), 0) AS qtl, COALESCE(SUM(COALESCE(net_payable, estimated_payout)), 0) AS dbt FROM applications WHERE status NOT IN ('Rejected', 'Cancelled')"
      )
      .get() as { cnt: number; qtl: number; dbt: number };

    const schedules = await this.listSchedules();
    const centres = await this.listCentres();

    const cropMap = new Map<
      string,
      {
        crop_name: string;
        msp_rate: number;
        open_slots: number;
        total_slots: number;
        schedules_count: number;
      }
    >();
    for (const s of schedules) {
      const existing = cropMap.get(s.crop_name);
      if (existing) {
        existing.open_slots += s.available_slots;
        existing.total_slots += s.total_slots;
        existing.schedules_count += 1;
        existing.msp_rate = Math.max(existing.msp_rate, s.msp_rate);
      } else {
        cropMap.set(s.crop_name, {
          crop_name: s.crop_name,
          msp_rate: s.msp_rate,
          open_slots: s.available_slots,
          total_slots: s.total_slots,
          schedules_count: 1,
        });
      }
    }

    const stateMap = new Map<
      string,
      { state: string; centres_count: number; open_slots: number }
    >();
    for (const c of centres) {
      const st = stateMap.get(c.state) ?? {
        state: c.state,
        centres_count: 0,
        open_slots: 0,
      };
      st.centres_count += 1;
      stateMap.set(c.state, st);
    }
    for (const s of schedules) {
      const st = stateMap.get(s.state) ?? {
        state: s.state,
        centres_count: 0,
        open_slots: 0,
      };
      st.open_slots += s.available_slots;
      stateMap.set(s.state, st);
    }

    return {
      totalFarmers: farmerCountRow.cnt,
      totalCentres: centreCountRow.cnt,
      activeSchedules: schedules.filter(
        (s) => s.status !== 'Closed' && s.status !== 'Completed'
      ).length,
      openSlots: schedules.reduce((acc, s) => acc + s.available_slots, 0),
      totalSlots: schedules.reduce((acc, s) => acc + s.total_slots, 0),
      totalApplications: appAggRow.cnt,
      totalQuintals: Math.round(appAggRow.qtl * 10) / 10,
      totalProjectedDbtInr: Math.round(appAggRow.dbt),
      databaseMode: this.backendMode,
      cropBreakdown: Array.from(cropMap.values()).sort(
        (a, b) => b.open_slots - a.open_slots
      ),
      stateBreakdown: Array.from(stateMap.values()).sort(
        (a, b) => b.open_slots - a.open_slots
      ),
    };
  }

  async listNotifications(viewer: {
    role: 'public' | 'farmer' | 'admin';
    farmerId?: number;
    category?: string;
  }): Promise<NotificationRecord[]> {
    const params: (string | number)[] = [];
    let targetClause = 'target_farmer_id IS NULL';

    if (viewer.role === 'farmer' && viewer.farmerId) {
      targetClause = '(target_farmer_id IS NULL OR target_farmer_id = ?)';
      params.push(viewer.farmerId);
    } else if (viewer.role === 'admin') {
      targetClause = '1=1';
    }

    let categoryClause = '';
    if (viewer.category && viewer.category !== 'All') {
      categoryClause = 'AND category = ?';
      params.push(viewer.category);
    }

    return db
      .prepare(
        `
        SELECT id, category, title, message, target_farmer_id, created_at
        FROM notifications
        WHERE ${targetClause} ${categoryClause}
        ORDER BY created_at DESC, id DESC
      `
      )
      .all(...params) as unknown as NotificationRecord[];
  }

  async searchTracker(query: string): Promise<Record<string, unknown>[]> {
    const baseSql = `
      SELECT
        a.id,
        a.application_id,
        a.token_number,
        a.crop_name,
        a.quantity_quintals,
        a.msp_rate,
        a.estimated_payout,
        a.preferred_date,
        a.allocated_date,
        a.vehicle_number,
        a.status,
        a.remarks,
        a.arrival_window,
        a.moisture_reading,
        a.net_weight_quintals,
        a.quality_grade,
        a.mandi_fee,
        a.net_payable,
        a.j_form_locked,
        a.j_form_hash,
        a.tractor_pool_joined,
        a.ivr_alerts_enabled,
        a.offline_qr_payload,
        a.created_at,
        a.updated_at,
        f.farmer_code,
        f.full_name AS farmer_name,
        f.village AS farmer_village,
        f.district AS farmer_district,
        f.state AS farmer_state,
        c.centre_code,
        c.name AS centre_name,
        c.district AS centre_district,
        c.state AS centre_state,
        s.weather_risk,
        s.rain_probability
      FROM applications a
      JOIN farmers f ON f.id = a.farmer_id
      JOIN centres c ON c.id = a.centre_id
      JOIN schedules s ON s.id = a.schedule_id
    `;

    return (
      query
        ? db
            .prepare(
              `${baseSql} WHERE UPPER(a.application_id) = ? OR UPPER(a.token_number) = ? ORDER BY a.updated_at DESC`
            )
            .all(query, query)
        : db.prepare(`${baseSql} ORDER BY a.updated_at DESC LIMIT 8`).all()
    ) as Record<string, unknown>[];
  }

  async findFarmerByMobile(mobile: string): Promise<FarmerFullRecord | null> {
    const row = db
      .prepare('SELECT * FROM farmers WHERE mobile = ?')
      .get(mobile) as FarmerFullRecord | undefined;
    return row ?? null;
  }

  async getFarmerById(id: number): Promise<FarmerPublicRecord | null> {
    const row = db
      .prepare(
        'SELECT id, farmer_code, full_name, mobile, village, district, state, govt_id_masked, land_area_acres, main_crop, created_at FROM farmers WHERE id = ?'
      )
      .get(id) as FarmerPublicRecord | undefined;
    return row ?? null;
  }

  async createFarmer(input: {
    farmerCode: string;
    fullName: string;
    mobile: string;
    village: string;
    district: string;
    state: string;
    govtIdMasked: string | null;
    landAreaAcres: number;
    mainCrop: string;
    passwordHash: string;
    createdAt: string;
  }): Promise<FarmerPublicRecord> {
    const result = db
      .prepare(
        `
        INSERT INTO farmers (
          farmer_code, full_name, mobile, village, district, state,
          govt_id_masked, land_area_acres, main_crop, password_hash, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
      )
      .run(
        input.farmerCode,
        input.fullName,
        input.mobile,
        input.village,
        input.district,
        input.state,
        input.govtIdMasked,
        input.landAreaAcres,
        input.mainCrop,
        input.passwordHash,
        input.createdAt
      );

    const farmerId = Number(result.lastInsertRowid);
    return (await this.getFarmerById(farmerId))!;
  }

  async updateFarmerPassword(
    farmerId: number,
    passwordHash: string
  ): Promise<void> {
    db.prepare('UPDATE farmers SET password_hash = ? WHERE id = ?').run(
      passwordHash,
      farmerId
    );
  }

  async getFarmerDashboardData(farmerId: number) {
    const farmer = await this.getFarmerById(farmerId);
    if (!farmer) return null;

    const applications = db
      .prepare(
        `
        SELECT
          a.*,
          c.centre_code,
          c.name AS centre_name,
          c.district AS centre_district,
          c.state AS centre_state,
          s.weather_risk,
          s.rain_probability,
          s.start_date AS schedule_start_date,
          s.last_date AS schedule_last_date
        FROM applications a
        JOIN centres c ON c.id = a.centre_id
        JOIN schedules s ON s.id = a.schedule_id
        WHERE a.farmer_id = ?
        ORDER BY a.created_at DESC
      `
      )
      .all(farmerId) as Record<string, unknown>[];

    const tractorPoolMatches: TractorPoolMatch[] = [];
    for (const app of applications) {
      if (
        app.status === 'Rejected' ||
        app.status === 'Cancelled' ||
        app.status === 'Credited via DBT/UPI'
      ) {
        continue;
      }
      const targetDate = String(app.allocated_date ?? app.preferred_date);
      const matches = db
        .prepare(
          `
          SELECT
            a.quantity_quintals,
            a.crop_name,
            a.vehicle_number,
            f.full_name,
            f.village,
            f.mobile,
            c.name AS centre_name
          FROM applications a
          JOIN farmers f ON f.id = a.farmer_id
          JOIN centres c ON c.id = a.centre_id
          WHERE a.farmer_id != ?
            AND LOWER(f.village) = LOWER(?)
            AND a.centre_id = ?
            AND COALESCE(a.allocated_date, a.preferred_date) = ?
            AND a.status NOT IN ('Rejected', 'Cancelled')
          LIMIT 3
        `
        )
        .all(
          farmerId,
          farmer.village,
          Number(app.centre_id),
          targetDate
        ) as {
        quantity_quintals: number;
        crop_name: string;
        vehicle_number: string;
        full_name: string;
        village: string;
        mobile: string;
        centre_name: string;
      }[];

      for (const m of matches) {
        tractorPoolMatches.push({
          myApplicationId: String(app.application_id),
          partnerName: m.full_name,
          partnerVillage: m.village,
          partnerMobileMasked: `XXXXXX${m.mobile.slice(-4)}`,
          partnerCrop: m.crop_name,
          partnerQuantity: m.quantity_quintals,
          centreName: m.centre_name,
          scheduledDate: targetDate,
          vehicleNumber: m.vehicle_number,
          estimatedSavingsInr: 420,
        });
      }
    }

    const warehouseBookings = db
      .prepare(
        `
        SELECT wb.*, w.name AS warehouse_name, w.warehouse_code, w.district AS warehouse_district
        FROM warehouse_bookings wb
        JOIN warehouses w ON w.id = wb.warehouse_id
        WHERE wb.farmer_id = ?
        ORDER BY wb.created_at DESC
      `
      )
      .all(farmerId) as unknown as WarehouseBookingJoinedRow[];

    const notifications = db
      .prepare(
        `
        SELECT id, category, title, message, target_farmer_id, created_at
        FROM notifications
        WHERE target_farmer_id IS NULL OR target_farmer_id = ?
        ORDER BY created_at DESC, id DESC
        LIMIT 8
      `
      )
      .all(farmerId) as unknown as NotificationRecord[];

    return {
      farmer,
      applications,
      tractorPoolMatches,
      warehouseBookings,
      notifications,
    };
  }

  async bookWarehouseSlot(input: {
    farmerId: number;
    warehouseId: number;
    cropName: string;
    quantityQuintals: number;
    durationMonths: number;
    depositDate: string;
    signQr: SignQrFn;
  }) {
    const farmerRow = db
      .prepare('SELECT farmer_code FROM farmers WHERE id = ?')
      .get(input.farmerId) as { farmer_code: string } | undefined;
    const warehouse = db
      .prepare('SELECT * FROM warehouses WHERE id = ?')
      .get(input.warehouseId) as WarehouseRecord | undefined;

    if (!farmerRow || !warehouse) {
      return {
        errorStatus: 404,
        errorMessage: 'Selected accredited warehouse not found.',
      };
    }

    const requiredMt = Math.ceil((input.quantityQuintals / 10) * 10) / 10;
    if (warehouse.available_mt < requiredMt) {
      return {
        errorStatus: 409,
        errorMessage:
          'Selected warehouse does not have enough capacity for this batch.',
      };
    }

    const refMsp = MSP_LOOKUP[input.cropName] ?? 2425;
    const estimatedStorageFee = Math.round(
      input.quantityQuintals *
        warehouse.storage_rate_per_qtl_month *
        input.durationMonths
    );
    const estimatedPledgeLoan = Math.round(
      input.quantityQuintals * refMsp * 0.75
    );

    const countRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM warehouse_bookings')
      .get() as { cnt: number };
    const enwrNumber = `ENWR-2026-${8801 + countRow.cnt}`;
    const qrPayload = input.signQr(
      enwrNumber,
      warehouse.warehouse_code,
      farmerRow.farmer_code,
      input.cropName,
      input.quantityQuintals,
      input.depositDate
    );
    const nowIso = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(
        'UPDATE warehouses SET available_mt = MAX(0, available_mt - ?) WHERE id = ?'
      ).run(Math.max(1, Math.round(input.quantityQuintals / 10)), warehouse.id);

      db.prepare(
        `INSERT INTO warehouse_bookings (
           enwr_number, farmer_id, warehouse_id, crop_name, quantity_quintals,
           duration_months, estimated_storage_fee, estimated_pledge_loan,
           deposit_date, status, qr_payload, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        enwrNumber,
        input.farmerId,
        warehouse.id,
        input.cropName,
        input.quantityQuintals,
        input.durationMonths,
        estimatedStorageFee,
        estimatedPledgeLoan,
        input.depositDate,
        'e-NWR Issued',
        qrPayload,
        nowIso
      );

      db.prepare(
        `INSERT INTO notifications (category, title, message, target_farmer_id, created_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        'Centre Guidelines',
        `Digital e-NWR Issued: ${enwrNumber}`,
        `Reserved ${input.quantityQuintals} Qtls of ${input.cropName} for ${input.durationMonths} month(s) at ${warehouse.name}. Eligible WDRA bank pledge loan: ₹${estimatedPledgeLoan.toLocaleString('en-IN')}.`,
        input.farmerId,
        nowIso
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const booking = db
      .prepare(
        `SELECT wb.*, w.name AS warehouse_name, w.warehouse_code, w.district AS warehouse_district
         FROM warehouse_bookings wb
         JOIN warehouses w ON w.id = wb.warehouse_id
         WHERE wb.enwr_number = ?`
      )
      .get(enwrNumber) as unknown as WarehouseBookingJoinedRow;

    return { booking };
  }

  async joinTractorPool(farmerId: number, applicationId: string) {
    const appRow = db
      .prepare(
        'SELECT id, application_id, token_number, farmer_id FROM applications WHERE application_id = ? AND farmer_id = ?'
      )
      .get(applicationId, farmerId) as
      | { id: number; application_id: string; token_number: string }
      | undefined;

    if (!appRow) {
      return {
        ok: false,
        errorMessage: 'Application not found for your account.',
      };
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      'UPDATE applications SET tractor_pool_joined = 1, updated_at = ? WHERE id = ?'
    ).run(nowIso, appRow.id);

    db.prepare(
      `INSERT INTO notifications (category, title, message, target_farmer_id, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      'Centre Guidelines',
      `Tractor-Pool Confirmed for ${appRow.token_number}`,
      `Shared village transport linked to ${appRow.application_id}. Estimated trolley transport savings: ~28% (₹420).`,
      farmerId,
      nowIso
    );

    return { ok: true };
  }

  async rescheduleApplication(
    farmerId: number,
    applicationId: string,
    newDate: string
  ) {
    const appRow = db
      .prepare(
        `SELECT a.id, a.application_id, a.token_number, s.start_date, s.last_date
         FROM applications a JOIN schedules s ON s.id = a.schedule_id
         WHERE a.application_id = ? AND a.farmer_id = ?`
      )
      .get(applicationId, farmerId) as
      | { id: number; application_id: string; token_number: string }
      | undefined;

    if (!appRow) {
      return { ok: false, errorMessage: 'Application not found.' };
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE applications
       SET allocated_date = ?, status = 'Scheduled',
           remarks = 'Priority rescheduled due to mandi rain advisory.',
           updated_at = ?
       WHERE id = ?`
    ).run(newDate, nowIso, appRow.id);

    db.prepare(
      `INSERT INTO notifications (category, title, message, target_farmer_id, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      'Weather & Date Update',
      `Priority Rescheduled: ${appRow.token_number}`,
      `Your slot for ${appRow.application_id} has been moved to ${newDate} to protect your grain from predicted rain.`,
      farmerId,
      nowIso
    );

    return { ok: true, allocatedDate: newDate };
  }

  async updateApplicationIvr(
    farmerId: number,
    applicationId: string,
    enabled: boolean
  ): Promise<boolean> {
    const result = db
      .prepare(
        'UPDATE applications SET ivr_alerts_enabled = ? WHERE application_id = ? AND farmer_id = ?'
      )
      .run(enabled ? 1 : 0, applicationId, farmerId);
    return result.changes > 0;
  }

  async createProcurementApplication(input: {
    farmerId: number;
    scheduleId: number;
    quantityQuintals: number;
    preferredDate: string;
    vehicleNumber: string;
    signQr: SignQrFn;
  }) {
    const farmerRow = db
      .prepare('SELECT farmer_code FROM farmers WHERE id = ?')
      .get(input.farmerId) as { farmer_code: string } | undefined;

    const schedule = db
      .prepare(
        `
        SELECT s.*, c.name AS centre_name, c.centre_code
        FROM schedules s
        JOIN centres c ON c.id = s.centre_id
        WHERE s.id = ?
      `
      )
      .get(input.scheduleId) as
      | (ScheduleRecord & { centre_name: string; centre_code: string })
      | undefined;

    if (!schedule || !farmerRow) {
      return {
        errorStatus: 404,
        errorMessage: 'Selected procurement schedule not found.',
      };
    }
    if (
      NON_BOOKABLE_SCHEDULE_STATUSES.has(schedule.status) ||
      schedule.available_slots <= 0
    ) {
      const reasonText =
        schedule.status === 'Slots Full' || schedule.available_slots <= 0
          ? 'All slots for this schedule are currently full. Please choose an alternate centre.'
          : schedule.status === 'Delayed'
          ? 'This schedule is currently delayed. Please wait for the updated timing notification.'
          : schedule.status === 'Scheduled'
          ? 'This procurement schedule is upcoming and not yet open for booking.'
          : `This procurement schedule is ${schedule.status.toLowerCase()} and cannot accept new bookings.`;
      return {
        errorStatus: 409,
        errorMessage: reasonText,
      };
    }
    if (
      input.preferredDate < schedule.start_date ||
      input.preferredDate > schedule.last_date
    ) {
      return {
        errorStatus: 400,
        errorMessage: `Preferred date must fall between ${schedule.start_date} and ${schedule.last_date}.`,
      };
    }

    const maxRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM applications')
      .get() as { cnt: number };
    const seq = maxRow.cnt + 1;
    const appId = `APP-2026-${1000 + seq}`;
    const tokenNo = `TKN-${500 + seq}`;
    const grossPayout = Math.round(input.quantityQuintals * schedule.msp_rate);
    const mandiFee = 0;
    const netPayable = grossPayout - mandiFee;
    const crowd = computeCrowdMetrics(
      schedule.available_slots,
      schedule.total_slots,
      schedule.status
    );
    const qrPayload = input.signQr(
      appId,
      tokenNo,
      farmerRow.farmer_code,
      schedule.crop_name,
      input.quantityQuintals,
      input.preferredDate
    );
    const nowIso = new Date().toISOString();

    db.exec('BEGIN');
    try {
      const nextSlots = schedule.available_slots - 1;
      const nextSchedStatus = computeScheduleStatus(
        nextSlots,
        schedule.total_slots
      );

      db.prepare(
        'UPDATE schedules SET available_slots = ?, status = ?, updated_at = ? WHERE id = ?'
      ).run(nextSlots, nextSchedStatus, nowIso, schedule.id);

      db.prepare(
        `INSERT INTO schedule_update_history (
          schedule_id, centre_id, crop_name, centre_name, district,
          action, summary, changed_fields, updated_by, is_verified, created_at
        ) VALUES (?, ?, ?, ?, (SELECT district FROM centres WHERE id = ?), ?, ?, ?, ?, 1, ?)`
      ).run(
        schedule.id,
        schedule.centre_id,
        schedule.crop_name,
        schedule.centre_name,
        schedule.centre_id,
        'slot_booked',
        `1 slot booked (${input.quantityQuintals} Qtls). Remaining slots: ${nextSlots}/${schedule.total_slots} (${nextSchedStatus}).`,
        JSON.stringify({
          available_slots: `${schedule.available_slots} → ${nextSlots}`,
          status: nextSchedStatus,
        }),
        'Farmer Booking',
        nowIso
      );

      db.prepare(
        `
        INSERT INTO applications (
          application_id, token_number, farmer_id, schedule_id, centre_id,
          crop_name, quantity_quintals, msp_rate, estimated_payout,
          preferred_date, allocated_date, vehicle_number, status, remarks,
          arrival_window, mandi_fee, net_payable, offline_qr_payload, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
      ).run(
        appId,
        tokenNo,
        input.farmerId,
        schedule.id,
        schedule.centre_id,
        schedule.crop_name,
        input.quantityQuintals,
        schedule.msp_rate,
        grossPayout,
        input.preferredDate,
        input.preferredDate,
        input.vehicleNumber,
        'Application Submitted',
        `Digital token ${tokenNo} issued for ${schedule.centre_name}. Arrival window: ${crowd.suggestedWindow}.`,
        crowd.suggestedWindow,
        mandiFee,
        netPayable,
        qrPayload,
        nowIso,
        nowIso
      );

      db.prepare(
        `
        INSERT INTO notifications (category, title, message, target_farmer_id, created_at)
        VALUES (?, ?, ?, ?, ?)
      `
      ).run(
        'Token Confirmation',
        `Token ${tokenNo} Issued (${appId})`,
        `Slot confirmed for ${input.quantityQuintals} Qtls of ${schedule.crop_name} at ${schedule.centre_name} on ${input.preferredDate} (${crowd.suggestedWindow}).`,
        input.farmerId,
        nowIso
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const created = db
      .prepare(
        `
        SELECT a.*, c.name AS centre_name, c.centre_code
        FROM applications a
        JOIN centres c ON c.id = a.centre_id
        WHERE a.application_id = ?
      `
      )
      .get(appId) as Record<string, unknown>;

    return { application: created };
  }

  async cancelProcurementApplication(
    farmerId: number,
    applicationId: string,
    reason?: string
  ) {
    const appRow = db
      .prepare(
        `
        SELECT
          a.id, a.application_id, a.token_number, a.schedule_id, a.crop_name,
          a.status, a.j_form_locked,
          s.available_slots, s.total_slots,
          c.name AS centre_name
        FROM applications a
        JOIN schedules s ON s.id = a.schedule_id
        JOIN centres c ON c.id = a.centre_id
        WHERE a.application_id = ? AND a.farmer_id = ?
      `
      )
      .get(applicationId, farmerId) as
      | {
          id: number;
          application_id: string;
          token_number: string;
          schedule_id: number;
          crop_name: string;
          status: string;
          j_form_locked: number;
          available_slots: number;
          total_slots: number;
          centre_name: string;
        }
      | undefined;

    if (!appRow) {
      return {
        ok: false,
        errorStatus: 404,
        errorMessage: 'Order not found for your account.',
      };
    }

    const lockedStatuses = new Set([
      'Cancelled',
      'Rejected',
      'Weighment Locked',
      'Quality Approved',
      'Payment Sanctioned',
      'Credited via DBT/UPI',
    ]);
    if (appRow.j_form_locked === 1 || lockedStatuses.has(appRow.status)) {
      return {
        ok: false,
        errorStatus: 409,
        errorMessage:
          appRow.status === 'Cancelled'
            ? 'This order has already been cancelled.'
            : 'Orders at or past weighbridge J-Form lock cannot be cancelled online.',
      };
    }

    const cleanReason =
      typeof reason === 'string' ? reason.trim().slice(0, 180) : '';
    const nowIso = new Date().toISOString();
    const remarkText = cleanReason
      ? `Cancelled by farmer on ${nowIso.slice(0, 10)}: ${cleanReason}`
      : `Cancelled by farmer on ${nowIso.slice(0, 10)}. Slot returned to mandi pool.`;

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE applications
         SET status = 'Cancelled', remarks = ?, updated_at = ?
         WHERE id = ? AND farmer_id = ?`
      ).run(remarkText, nowIso, appRow.id, farmerId);

      const nextSlots = Math.min(
        appRow.total_slots,
        appRow.available_slots + 1
      );
      const nextSchedStatus = computeScheduleStatus(
        nextSlots,
        appRow.total_slots
      );
      db.prepare(
        'UPDATE schedules SET available_slots = ?, status = ?, updated_at = ? WHERE id = ?'
      ).run(nextSlots, nextSchedStatus, nowIso, appRow.schedule_id);

      db.prepare(
        `INSERT INTO schedule_update_history (
          schedule_id, centre_id, crop_name, centre_name, district,
          action, summary, changed_fields, updated_by, is_verified, created_at
        ) VALUES (?, NULL, ?, ?, NULL, ?, ?, ?, ?, 1, ?)`
      ).run(
        appRow.schedule_id,
        appRow.crop_name,
        appRow.centre_name,
        'slot_cancelled',
        `1 slot released after order cancellation (${appRow.application_id}). Available slots: ${nextSlots}/${appRow.total_slots} (${nextSchedStatus}).`,
        JSON.stringify({
          available_slots: `${appRow.available_slots} → ${nextSlots}`,
          status: nextSchedStatus,
        }),
        'Order Cancellation',
        nowIso
      );

      db.prepare(
        `INSERT INTO notifications (category, title, message, target_farmer_id, created_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        'Token Confirmation',
        `Order Cancelled: ${appRow.token_number} (${appRow.application_id})`,
        `Your procurement order for ${appRow.crop_name} at ${appRow.centre_name} was cancelled and 1 slot was released back to the centre schedule.${cleanReason ? ` Reason: ${cleanReason}` : ''}`,
        farmerId,
        nowIso
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const updated = db
      .prepare(
        `
        SELECT a.*, c.name AS centre_name, c.centre_code
        FROM applications a
        JOIN centres c ON c.id = a.centre_id
        WHERE a.id = ?
      `
      )
      .get(appRow.id) as Record<string, unknown>;

    return { ok: true, application: updated };
  }

  async cancelWarehouseBooking(
    farmerId: number,
    enwrNumber: string,
    reason?: string
  ) {
    const row = db
      .prepare(
        `
        SELECT wb.*, w.name AS warehouse_name, w.warehouse_code, w.district AS warehouse_district,
               w.capacity_mt, w.available_mt
        FROM warehouse_bookings wb
        JOIN warehouses w ON w.id = wb.warehouse_id
        WHERE wb.enwr_number = ? AND wb.farmer_id = ?
      `
      )
      .get(enwrNumber, farmerId) as
      | (WarehouseBookingJoinedRow & {
          capacity_mt: number;
          available_mt: number;
        })
      | undefined;

    if (!row) {
      return {
        ok: false,
        errorStatus: 404,
        errorMessage: 'Warehouse storage order not found for your account.',
      };
    }

    if (row.status === 'Cancelled') {
      return {
        ok: false,
        errorStatus: 409,
        errorMessage: 'This warehouse storage order is already cancelled.',
      };
    }

    const cleanReason =
      typeof reason === 'string' ? reason.trim().slice(0, 180) : '';
    const restoreMt = Math.max(1, Math.round(row.quantity_quintals / 10));
    const nowIso = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE warehouse_bookings
         SET status = 'Cancelled'
         WHERE id = ? AND farmer_id = ?`
      ).run(row.id, farmerId);

      db.prepare(
        `UPDATE warehouses
         SET available_mt = MIN(capacity_mt, available_mt + ?)
         WHERE id = ?`
      ).run(restoreMt, row.warehouse_id);

      db.prepare(
        `INSERT INTO notifications (category, title, message, target_farmer_id, created_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        'Centre Guidelines',
        `Warehouse Order Cancelled: ${row.enwr_number}`,
        `Storage reservation for ${row.quantity_quintals} Qtls of ${row.crop_name} at ${row.warehouse_name} was cancelled and ${restoreMt} MT capacity was restored.${cleanReason ? ` Reason: ${cleanReason}` : ''}`,
        farmerId,
        nowIso
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const updated = db
      .prepare(
        `
        SELECT wb.*, w.name AS warehouse_name, w.warehouse_code, w.district AS warehouse_district
        FROM warehouse_bookings wb
        JOIN warehouses w ON w.id = wb.warehouse_id
        WHERE wb.id = ?
      `
      )
      .get(row.id) as unknown as WarehouseBookingJoinedRow;

    return { ok: true, booking: updated };
  }

  async getAdminCredentialStatus() {
    const claimedRow = db
      .prepare('SELECT username, claimed_at FROM admin_credentials WHERE id = 1')
      .get() as { username: string; claimed_at: string } | undefined;
    return { claimed: Boolean(claimedRow) };
  }

  async claimAdminCredential(passwordHash: string) {
    const existing = db
      .prepare('SELECT id FROM admin_credentials WHERE id = 1')
      .get();
    if (existing) {
      return {
        ok: false,
        errorStatus: 409,
        errorMessage: 'Administrator password has already been claimed.',
      };
    }

    db.prepare(
      'INSERT INTO admin_credentials (id, username, password_hash, claimed_at) VALUES (1, ?, ?, ?)'
    ).run('admin', passwordHash, new Date().toISOString());

    return { ok: true };
  }

  async getAdminCredential() {
    const row = db
      .prepare(
        'SELECT username, password_hash FROM admin_credentials WHERE id = 1'
      )
      .get() as { username: string; password_hash: string } | undefined;
    return row ?? null;
  }

  async getAdminOverview() {
    const farmers = db
      .prepare(
        'SELECT id, farmer_code, full_name, mobile, village, district, state, govt_id_masked, land_area_acres, main_crop, created_at FROM farmers ORDER BY created_at DESC'
      )
      .all() as unknown as FarmerPublicRecord[];

    const centres = db
      .prepare('SELECT * FROM centres ORDER BY state, district, name')
      .all() as unknown as CentreRecord[];

    const schedules = db
      .prepare(
        `
        SELECT s.*, c.name AS centre_name, c.centre_code, c.district, c.state
        FROM schedules s
        JOIN centres c ON c.id = s.centre_id
        ORDER BY s.start_date ASC
      `
      )
      .all() as Record<string, unknown>[];

    const applications = db
      .prepare(
        `
        SELECT
          a.*,
          f.farmer_code,
          f.full_name AS farmer_name,
          f.mobile AS farmer_mobile,
          f.village AS farmer_village,
          c.name AS centre_name,
          c.centre_code
        FROM applications a
        JOIN farmers f ON f.id = a.farmer_id
        JOIN centres c ON c.id = a.centre_id
        ORDER BY a.created_at DESC
      `
      )
      .all() as Record<string, unknown>[];

    const notifications = db
      .prepare('SELECT * FROM notifications ORDER BY created_at DESC, id DESC')
      .all() as unknown as NotificationRecord[];

    return { farmers, centres, schedules, applications, notifications };
  }

  async verifyQrApplicationRecord(applicationId: string) {
    const row = db
      .prepare(
        `SELECT a.application_id, a.token_number, a.crop_name, a.quantity_quintals, a.status,
                a.allocated_date, a.arrival_window, f.full_name AS farmer_name, c.name AS centre_name
         FROM applications a
         JOIN farmers f ON f.id = a.farmer_id
         JOIN centres c ON c.id = a.centre_id
         WHERE a.application_id = ?`
      )
      .get(applicationId) as Record<string, unknown> | undefined;
    return row ?? null;
  }

  async lockApplicationWeighbridge(input: {
    id: number;
    moisture: number;
    netWeight: number;
    qualityGrade: string;
    computeJFormHash: (
      applicationId: string,
      tokenNumber: string,
      moisture: number,
      netWeight: number,
      gradeLabel: string,
      netPayable: number,
      nowIso: string
    ) => string;
  }) {
    const existing = db
      .prepare('SELECT * FROM applications WHERE id = ?')
      .get(input.id) as ApplicationRecord | undefined;

    if (!existing) {
      return { ok: false, errorStatus: 404, errorMessage: 'Application not found.' };
    }
    if (existing.status === 'Cancelled' || existing.status === 'Rejected') {
      return {
        ok: false,
        errorStatus: 409,
        errorMessage: 'Cannot lock weighbridge J-Form for a cancelled or rejected order.',
      };
    }
    if (existing.j_form_locked === 1) {
      return {
        ok: false,
        errorStatus: 409,
        errorMessage: 'Digital J-Form is already locked and tamper-proof.',
      };
    }

    const grossPayable = Math.round(input.netWeight * existing.msp_rate);
    const netPayable = grossPayable - (existing.mandi_fee ?? 0);
    const nowIso = new Date().toISOString();
    const jFormHash = input.computeJFormHash(
      existing.application_id,
      existing.token_number,
      input.moisture,
      input.netWeight,
      input.qualityGrade,
      netPayable,
      nowIso
    );

    db.prepare(
      `UPDATE applications
       SET moisture_reading = ?, net_weight_quintals = ?, quality_grade = ?, net_payable = ?,
           j_form_locked = 1, j_form_hash = ?, status = 'Weighment Locked',
           remarks = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      input.moisture,
      input.netWeight,
      input.qualityGrade,
      netPayable,
      jFormHash,
      `Digital J-Form ${jFormHash} locked: ${input.netWeight} Qtls @ ${input.moisture}% moisture (${input.qualityGrade}).`,
      nowIso,
      input.id
    );

    db.prepare(
      `INSERT INTO notifications (category, title, message, target_farmer_id, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      'Token Confirmation',
      `Digital J-Form Locked (${existing.token_number})`,
      `Electronic weighbridge recorded ${input.netWeight} Qtls at ${input.moisture}% moisture (${input.qualityGrade}). Net payable: ₹${netPayable.toLocaleString('en-IN')}. Slip Hash: ${jFormHash}.`,
      existing.farmer_id,
      nowIso
    );

    return {
      ok: true,
      jFormHash,
      netPayable,
      qualityGrade: input.qualityGrade,
    };
  }

  async updateScheduleWeather(
    id: number,
    weatherRisk: 'Clear' | 'Rain Alert',
    rainProbability: number,
    updatedBy = 'Authorized Admin'
  ) {
    const nowIso = new Date().toISOString();
    const existing = db
      .prepare(
        `SELECT s.id, s.centre_id, s.crop_name, s.weather_risk, c.name AS centre_name, c.district
         FROM schedules s JOIN centres c ON c.id = s.centre_id WHERE s.id = ?`
      )
      .get(id) as
      | {
          id: number;
          centre_id: number;
          crop_name: string;
          weather_risk: string;
          centre_name: string;
          district: string;
        }
      | undefined;

    db.prepare(
      `UPDATE schedules
       SET weather_risk = ?, rain_probability = ?, data_source = 'verified_admin',
           updated_by = ?, updated_at = ?
       WHERE id = ?`
    ).run(weatherRisk, rainProbability, updatedBy, nowIso, id);

    const summary = existing
      ? weatherRisk === 'Rain Alert'
        ? `Rain Alert (${rainProbability}%) flagged for ${existing.crop_name} at ${existing.centre_name}.`
        : `Weather cleared (${rainProbability}% rain) for ${existing.crop_name} at ${existing.centre_name}.`
      : `Weather advisory updated to ${weatherRisk} (${rainProbability}%).`;

    if (existing) {
      db.prepare(
        `INSERT INTO schedule_update_history (
          schedule_id, centre_id, crop_name, centre_name, district,
          action, summary, changed_fields, updated_by, is_verified, created_at
        ) VALUES (?, ?, ?, ?, ?, 'weather_updated', ?, ?, ?, 1, ?)`
      ).run(
        existing.id,
        existing.centre_id,
        existing.crop_name,
        existing.centre_name,
        existing.district,
        summary,
        JSON.stringify({
          weather_risk: `${existing.weather_risk ?? 'Clear'} → ${weatherRisk}`,
          rain_probability: `${rainProbability}%`,
        }),
        updatedBy,
        nowIso
      );

      db.prepare(
        `INSERT INTO notifications (category, title, message, target_farmer_id, created_at)
         VALUES ('Weather & Date Update', ?, ?, NULL, ?)`
      ).run(
        weatherRisk === 'Rain Alert'
          ? `Rain Alert: ${existing.centre_name} (${existing.crop_name})`
          : `Weather Cleared: ${existing.centre_name}`,
        summary,
        nowIso
      );
    }

    return { summary };
  }

  async createCentre(input: {
    centreCode: string;
    name: string;
    village: string;
    district: string;
    state: string;
    contactPhone: string;
    createdAt: string;
  }) {
    try {
      const result = db
        .prepare(
          `
          INSERT INTO centres (centre_code, name, village, district, state, contact_phone, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `
        )
        .run(
          input.centreCode,
          input.name,
          input.village,
          input.district,
          input.state,
          input.contactPhone,
          input.createdAt
        );
      const centre = db
        .prepare('SELECT * FROM centres WHERE id = ?')
        .get(Number(result.lastInsertRowid)) as unknown as CentreRecord;
      return { centre };
    } catch {
      return {
        errorStatus: 409,
        errorMessage: 'A centre with this code already exists.',
      };
    }
  }

  async updateCentre(
    id: number,
    updates: {
      centreCode?: string;
      name?: string;
      village?: string;
      district?: string;
      state?: string;
      contactPhone?: string;
      updatedBy?: string;
    }
  ) {
    const existing = db
      .prepare('SELECT * FROM centres WHERE id = ?')
      .get(id) as CentreRecord | undefined;
    if (!existing) {
      return { errorStatus: 404, errorMessage: 'Procurement centre not found.' };
    }

    const nextCode = updates.centreCode ?? existing.centre_code;
    const nextName = updates.name ?? existing.name;
    const nextVillage = updates.village ?? existing.village;
    const nextDistrict = updates.district ?? existing.district;
    const nextState = updates.state ?? existing.state;
    const nextPhone = updates.contactPhone ?? existing.contact_phone;
    const updatedBy = updates.updatedBy ?? 'Authorized Admin';
    const nowIso = new Date().toISOString();

    const changes: string[] = [];
    const changedFields: Record<string, string> = {};
    if (nextName !== existing.name) {
      changes.push(`Name: ${existing.name} → ${nextName}`);
      changedFields.name = `${existing.name} → ${nextName}`;
    }
    if (nextVillage !== existing.village) {
      changes.push(`Village: ${existing.village} → ${nextVillage}`);
      changedFields.village = `${existing.village} → ${nextVillage}`;
    }
    if (nextDistrict !== existing.district) {
      changes.push(`District: ${existing.district} → ${nextDistrict}`);
      changedFields.district = `${existing.district} → ${nextDistrict}`;
    }
    if (nextState !== existing.state) {
      changes.push(`State: ${existing.state} → ${nextState}`);
      changedFields.state = `${existing.state} → ${nextState}`;
    }
    if (nextPhone !== existing.contact_phone) {
      changes.push(`Phone: ${existing.contact_phone} → ${nextPhone}`);
      changedFields.contact_phone = `${existing.contact_phone} → ${nextPhone}`;
    }
    if (nextCode !== existing.centre_code) {
      changes.push(`Code: ${existing.centre_code} → ${nextCode}`);
      changedFields.centre_code = `${existing.centre_code} → ${nextCode}`;
    }

    try {
      db.prepare(
        `UPDATE centres
         SET centre_code = ?, name = ?, village = ?, district = ?, state = ?, contact_phone = ?
         WHERE id = ?`
      ).run(nextCode, nextName, nextVillage, nextDistrict, nextState, nextPhone, id);
    } catch {
      return {
        errorStatus: 409,
        errorMessage: 'A centre with this code already exists.',
      };
    }

    db.prepare(
      `UPDATE schedules SET updated_at = ?, updated_by = ?, data_source = 'verified_admin' WHERE centre_id = ?`
    ).run(nowIso, updatedBy, id);

    const summary =
      changes.length > 0
        ? `Centre updated (${nextName}, ${nextDistrict}): ${changes.join('; ')}.`
        : `Centre details confirmed for ${nextName} (${nextDistrict}).`;

    db.prepare(
      `INSERT INTO schedule_update_history (
        schedule_id, centre_id, crop_name, centre_name, district,
        action, summary, changed_fields, updated_by, is_verified, created_at
      ) VALUES (NULL, ?, 'All Crops', ?, ?, 'centre_updated', ?, ?, ?, 1, ?)`
    ).run(
      id,
      nextName,
      nextDistrict,
      summary,
      JSON.stringify(changedFields),
      updatedBy,
      nowIso
    );

    db.prepare(
      `INSERT INTO notifications (category, title, message, target_farmer_id, created_at)
       VALUES ('Centre Guidelines', ?, ?, NULL, ?)`
    ).run(`Centre Details Updated: ${nextName}`, summary, nowIso);

    const centre = db
      .prepare('SELECT * FROM centres WHERE id = ?')
      .get(id) as unknown as CentreRecord;
    return { centre, summary };
  }

  async createSchedule(input: {
    centreId: number;
    cropName: string;
    mspRate: number;
    startDate: string;
    lastDate: string;
    timings?: string;
    targetQuantityQtls?: number;
    procuredQuantityQtls?: number;
    totalSlots: number;
    status: string;
    changeNote?: string;
    updatedBy?: string;
    createdAt: string;
  }): Promise<{ schedule: ScheduleRecord; summary: string }> {
    const centre = db
      .prepare('SELECT name, district FROM centres WHERE id = ?')
      .get(input.centreId) as { name: string; district: string } | undefined;

    const timings = input.timings?.trim() || '08:00 AM – 05:00 PM';
    const targetQty =
      input.targetQuantityQtls && input.targetQuantityQtls > 0
        ? input.targetQuantityQtls
        : input.totalSlots * 25;
    const procuredQty =
      input.procuredQuantityQtls !== undefined && input.procuredQuantityQtls >= 0
        ? input.procuredQuantityQtls
        : 0;
    const updatedBy = input.updatedBy ?? 'Authorized Admin';
    const changeNote = input.changeNote?.trim() || null;

    const result = db
      .prepare(
        `
        INSERT INTO schedules (
          centre_id, crop_name, msp_rate, start_date, last_date, timings,
          target_quantity_qtls, procured_quantity_qtls, total_slots, available_slots,
          status, data_source, updated_by, change_note, updated_at, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified_admin', ?, ?, ?, ?)
      `
      )
      .run(
        input.centreId,
        input.cropName,
        input.mspRate,
        input.startDate,
        input.lastDate,
        timings,
        targetQty,
        procuredQty,
        input.totalSlots,
        input.totalSlots,
        input.status,
        updatedBy,
        changeNote,
        input.createdAt,
        input.createdAt
      );

    const schedule = db
      .prepare('SELECT * FROM schedules WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as unknown as ScheduleRecord;

    const centreName = centre?.name ?? `Centre #${input.centreId}`;
    const district = centre?.district ?? '';
    const summary = `New ${input.status} schedule published for ${input.cropName} at ${centreName} (${district}): ${input.startDate} to ${input.lastDate} (${timings}), ${input.totalSlots} slots, target ${targetQty} Qtls @ ₹${input.mspRate}/Qtl.${changeNote ? ` Note: ${changeNote}` : ''}`;

    db.prepare(
      `INSERT INTO schedule_update_history (
        schedule_id, centre_id, crop_name, centre_name, district,
        action, summary, changed_fields, updated_by, is_verified, created_at
      ) VALUES (?, ?, ?, ?, ?, 'created', ?, ?, ?, 1, ?)`
    ).run(
      schedule.id,
      input.centreId,
      input.cropName,
      centreName,
      district,
      summary,
      JSON.stringify({ status: input.status, dates: `${input.startDate} → ${input.lastDate}`, timings, slots: input.totalSlots, target_quantity_qtls: targetQty }),
      updatedBy,
      input.createdAt
    );

    db.prepare(
      `INSERT INTO notifications (category, title, message, target_farmer_id, created_at)
       VALUES ('New Schedule', ?, ?, NULL, ?)`
    ).run(`New Schedule: ${input.cropName} at ${centreName}`, summary, input.createdAt);

    return { schedule, summary };
  }

  async updateSchedule(
    id: number,
    updates: {
      centreId?: number;
      cropName?: string;
      mspRate?: number;
      startDate?: string;
      lastDate?: string;
      timings?: string;
      targetQuantityQtls?: number;
      procuredQuantityQtls?: number;
      totalSlots?: number;
      availableSlots?: number;
      status?: string;
      changeNote?: string;
      updatedBy?: string;
    }
  ) {
    const existing = db
      .prepare('SELECT * FROM schedules WHERE id = ?')
      .get(id) as ScheduleRecord | undefined;
    if (!existing) {
      return { errorStatus: 404, errorMessage: 'Schedule not found.' };
    }

    const nextCentreId = updates.centreId ?? existing.centre_id;
    const nextCrop = updates.cropName ?? existing.crop_name;
    const nextMsp = updates.mspRate ?? existing.msp_rate;
    const nextStart = updates.startDate ?? existing.start_date;
    const nextLast = updates.lastDate ?? existing.last_date;
    const nextTimings =
      updates.timings?.trim() || existing.timings || '08:00 AM – 05:00 PM';
    const nextTotal = updates.totalSlots ?? existing.total_slots;
    const nextAvailRaw = updates.availableSlots ?? existing.available_slots;
    const nextAvail = Math.max(0, Math.min(nextTotal, nextAvailRaw));
    const nextTargetQty =
      updates.targetQuantityQtls ?? existing.target_quantity_qtls ?? nextTotal * 25;
    const nextProcuredQty =
      updates.procuredQuantityQtls ?? existing.procured_quantity_qtls ?? 0;
    const nextStatus = computeScheduleStatus(
      nextAvail,
      nextTotal,
      updates.status
    );
    const updatedBy = updates.updatedBy ?? 'Authorized Admin';
    const changeNote = updates.changeNote?.trim() || null;
    const nowIso = new Date().toISOString();

    const changes: string[] = [];
    const changedFields: Record<string, string> = {};
    if (nextStart !== existing.start_date || nextLast !== existing.last_date) {
      const val = `${existing.start_date}→${existing.last_date} to ${nextStart}→${nextLast}`;
      changes.push(`Dates: ${val}`);
      changedFields.dates = val;
    }
    if (nextTimings !== (existing.timings || '08:00 AM – 05:00 PM')) {
      const val = `${existing.timings || '08:00 AM – 05:00 PM'} → ${nextTimings}`;
      changes.push(`Timings: ${val}`);
      changedFields.timings = val;
    }
    if (nextStatus !== existing.status) {
      const val = `${existing.status} → ${nextStatus}`;
      changes.push(`Status: ${val}`);
      changedFields.status = val;
    }
    if (nextAvail !== existing.available_slots || nextTotal !== existing.total_slots) {
      const val = `${existing.available_slots}/${existing.total_slots} → ${nextAvail}/${nextTotal}`;
      changes.push(`Slots: ${val}`);
      changedFields.slots = val;
    }
    if (nextMsp !== existing.msp_rate) {
      const val = `₹${existing.msp_rate} → ₹${nextMsp}/Qtl`;
      changes.push(`MSP: ${val}`);
      changedFields.msp_rate = val;
    }
    if (
      nextTargetQty !== (existing.target_quantity_qtls ?? existing.total_slots * 25) ||
      nextProcuredQty !== (existing.procured_quantity_qtls ?? 0)
    ) {
      const val = `${nextProcuredQty}/${nextTargetQty} Qtls`;
      changes.push(`Crop Qty: ${val}`);
      changedFields.quantity = val;
    }
    if (nextCrop !== existing.crop_name) {
      changes.push(`Crop: ${existing.crop_name} → ${nextCrop}`);
      changedFields.crop_name = `${existing.crop_name} → ${nextCrop}`;
    }

    db.prepare(
      `
      UPDATE schedules
      SET centre_id = ?, crop_name = ?, msp_rate = ?, start_date = ?, last_date = ?,
          timings = ?, target_quantity_qtls = ?, procured_quantity_qtls = ?,
          total_slots = ?, available_slots = ?, status = ?,
          data_source = 'verified_admin', updated_by = ?, change_note = ?, updated_at = ?
      WHERE id = ?
    `
    ).run(
      nextCentreId,
      nextCrop,
      nextMsp,
      nextStart,
      nextLast,
      nextTimings,
      nextTargetQty,
      nextProcuredQty,
      nextTotal,
      nextAvail,
      nextStatus,
      updatedBy,
      changeNote,
      nowIso,
      id
    );

    const centre = db
      .prepare('SELECT name, district FROM centres WHERE id = ?')
      .get(nextCentreId) as { name: string; district: string } | undefined;
    const centreName = centre?.name ?? `Centre #${nextCentreId}`;
    const district = centre?.district ?? '';
    const summary =
      changes.length > 0
        ? `Updated ${nextCrop} at ${centreName} (${district}): ${changes.join('; ')}.${changeNote ? ` Note: ${changeNote}` : ''}`
        : `Verified ${nextCrop} schedule at ${centreName} (${district}).${changeNote ? ` Note: ${changeNote}` : ''}`;

    const action =
      nextStatus !== existing.status && changes.length === 1
        ? 'status_changed'
        : 'updated';

    db.prepare(
      `INSERT INTO schedule_update_history (
        schedule_id, centre_id, crop_name, centre_name, district,
        action, summary, changed_fields, updated_by, is_verified, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(
      id,
      nextCentreId,
      nextCrop,
      centreName,
      district,
      action,
      summary,
      JSON.stringify(changedFields),
      updatedBy,
      nowIso
    );

    const category =
      changedFields.dates || changedFields.timings || nextStatus === 'Delayed'
        ? 'Weather & Date Update'
        : 'New Schedule';

    db.prepare(
      `INSERT INTO notifications (category, title, message, target_farmer_id, created_at)
       VALUES (?, ?, ?, NULL, ?)`
    ).run(category, `Schedule Updated: ${nextCrop} (${centreName})`, summary, nowIso);

    const schedule = db
      .prepare('SELECT * FROM schedules WHERE id = ?')
      .get(id) as unknown as ScheduleRecord;
    return { schedule, summary, changedFields: Object.keys(changedFields) };
  }

  async deleteSchedule(id: number, updatedBy = 'Authorized Admin') {
    const existing = db
      .prepare(
        `SELECT s.id, s.centre_id, s.crop_name, c.name AS centre_name, c.district
         FROM schedules s JOIN centres c ON c.id = s.centre_id WHERE s.id = ?`
      )
      .get(id) as
      | {
          id: number;
          centre_id: number;
          crop_name: string;
          centre_name: string;
          district: string;
        }
      | undefined;

    db.prepare('DELETE FROM schedules WHERE id = ?').run(id);

    const nowIso = new Date().toISOString();
    const summary = existing
      ? `Removed procurement schedule for ${existing.crop_name} at ${existing.centre_name} (${existing.district}).`
      : `Removed procurement schedule #${id}.`;

    if (existing) {
      db.prepare(
        `INSERT INTO schedule_update_history (
          schedule_id, centre_id, crop_name, centre_name, district,
          action, summary, changed_fields, updated_by, is_verified, created_at
        ) VALUES (?, ?, ?, ?, ?, 'deleted', ?, NULL, ?, 1, ?)`
      ).run(
        id,
        existing.centre_id,
        existing.crop_name,
        existing.centre_name,
        existing.district,
        summary,
        updatedBy,
        nowIso
      );

      db.prepare(
        `INSERT INTO notifications (category, title, message, target_farmer_id, created_at)
         VALUES ('Weather & Date Update', ?, ?, NULL, ?)`
      ).run(`Schedule Removed: ${existing.crop_name}`, summary, nowIso);
    }

    return { summary };
  }

  async updateApplicationStatus(
    id: number,
    input: { status: string; allocatedDate?: string; remarks?: string }
  ) {
    const existing = db
      .prepare('SELECT * FROM applications WHERE id = ?')
      .get(id) as ApplicationRecord | undefined;

    if (!existing) {
      return { errorStatus: 404, errorMessage: 'Application not found.' };
    }

    const nextAllocated = input.allocatedDate ?? existing.allocated_date;
    const nextRemarks =
      input.remarks !== undefined ? input.remarks : existing.remarks;
    const nowIso = new Date().toISOString();

    db.prepare(
      `
      UPDATE applications
      SET status = ?, allocated_date = ?, remarks = ?, updated_at = ?
      WHERE id = ?
    `
    ).run(input.status, nextAllocated, nextRemarks, nowIso, id);

    db.prepare(
      `
      INSERT INTO notifications (category, title, message, target_farmer_id, created_at)
      VALUES (?, ?, ?, ?, ?)
    `
    ).run(
      'Token Confirmation',
      `${existing.application_id} Updated: ${input.status}`,
      nextRemarks ||
        `Status for token ${existing.token_number} changed to ${input.status}.`,
      existing.farmer_id,
      nowIso
    );

    const application = db
      .prepare('SELECT * FROM applications WHERE id = ?')
      .get(id) as unknown as ApplicationRecord;
    return { application };
  }

  async createBroadcastNotification(input: {
    category: string;
    title: string;
    message: string;
    createdAt: string;
  }): Promise<NotificationRecord> {
    const result = db
      .prepare(
        `
        INSERT INTO notifications (category, title, message, target_farmer_id, created_at)
        VALUES (?, ?, ?, NULL, ?)
      `
      )
      .run(input.category, input.title, input.message, input.createdAt);

    return db
      .prepare('SELECT * FROM notifications WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as unknown as NotificationRecord;
  }
}

class SupabaseDataStore implements DataStore {
  readonly backendMode = 'supabase' as const;
  private client: SupabaseClient;
  private seedAttempted = false;

  constructor(supabaseUrl: string, supabaseKey: string) {
    this.client = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  private assertOk<T>(
    result: { data: T; error: { code?: string; message: string } | null },
    context: string
  ): T {
    if (result.error) {
      console.error(`Supabase error (${context}):`, result.error.message);
      if (result.error.code === '42P01' || result.error.code === 'PGRST205') {
        throw new Error(
          'Supabase schema tables are not initialized yet. Run /supabase/schema.sql in your Supabase SQL Editor.'
        );
      }
      throw new Error(`Database operation failed (${context}).`);
    }
    return result.data;
  }

  async checkReadyAndSeed(): Promise<{ ok: boolean; reason?: string }> {
    try {
      const { count, error } = await this.client
        .from('centres')
        .select('id', { count: 'exact', head: true });

      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') {
          return {
            ok: false,
            reason:
              'Supabase schema tables are not initialized yet (run /supabase/schema.sql in Supabase SQL Editor).',
          };
        }
        return {
          ok: false,
          reason: `Supabase connection check failed (${error.message}).`,
        };
      }

      // Verify server-side write access (RLS blocks sb_publishable_/anon keys)
      const probe = await this.client
        .from('portal_config')
        .upsert(
          { key: 'schema_verified_at', value: new Date().toISOString() },
          { onConflict: 'key' }
        );
      if (probe.error) {
        return {
          ok: false,
          reason:
            'Supabase Row Level Security blocked write access. Configure SUPABASE_SERVICE_ROLE_KEY (secret/service_role key) in Settings -> Secrets.',
        };
      }

      if (count === 0) {
        await this.seedInitialData();
      } else {
        await this.seedKarnatakaData();
      }
      this.seedAttempted = true;
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        reason: err instanceof Error ? err.message : 'Supabase check failed.',
      };
    }
  }

  async init(): Promise<void> {
    if (this.seedAttempted) return;
    const res = await this.checkReadyAndSeed();
    if (!res.ok && res.reason) {
      console.warn(res.reason);
    }
  }

  private async seedInitialData(): Promise<void> {
    const now = '2026-12-01T08:00:00.000Z';

    await this.client.from('warehouses').upsert(
      [
        {
          warehouse_code: 'WDRA-HR-101',
          name: 'Karnal CWC Accredited Silo & Grain Warehouse',
          district: 'Karnal',
          state: 'Haryana',
          capacity_mt: 5000,
          available_mt: 1420,
          storage_rate_per_qtl_month: 8.5,
          wdra_accredited: 1,
          contact_phone: '0184-2291120',
          created_at: now,
        },
        {
          warehouse_code: 'WDRA-HR-104',
          name: 'Kurukshetra State Warehousing Corp Depot',
          district: 'Kurukshetra',
          state: 'Haryana',
          capacity_mt: 3500,
          available_mt: 890,
          storage_rate_per_qtl_month: 8.0,
          wdra_accredited: 1,
          contact_phone: '01744-224490',
          created_at: now,
        },
        {
          warehouse_code: 'WDRA-PB-202',
          name: 'Ludhiana PUNGRAIN Modern Steel Silo',
          district: 'Ludhiana',
          state: 'Punjab',
          capacity_mt: 8000,
          available_mt: 2640,
          storage_rate_per_qtl_month: 9.0,
          wdra_accredited: 1,
          contact_phone: '0161-2548810',
          created_at: now,
        },
        {
          warehouse_code: 'WDRA-MP-301',
          name: 'Sehore MPWLC Soy & Pulse Cold-Dry Storage',
          district: 'Sehore',
          state: 'Madhya Pradesh',
          capacity_mt: 4200,
          available_mt: 1150,
          storage_rate_per_qtl_month: 7.5,
          wdra_accredited: 1,
          contact_phone: '07562-227190',
          created_at: now,
        },
      ],
      { onConflict: 'warehouse_code', ignoreDuplicates: true }
    );

    const { data: centres } = await this.client
      .from('centres')
      .upsert(
        [
          {
            centre_code: 'HR-KNL-01',
            name: 'Karnal New Grain Market — Gate 2',
            village: 'Nilokheri',
            district: 'Karnal',
            state: 'Haryana',
            contact_phone: '0184-2254102',
            latitude: 29.6857,
            longitude: 76.9905,
            created_at: now,
          },
          {
            centre_code: 'HR-KKR-02',
            name: 'Kurukshetra APMC Procurement Yard',
            village: 'Thanesar',
            district: 'Kurukshetra',
            state: 'Haryana',
            contact_phone: '01744-220918',
            latitude: 29.9695,
            longitude: 76.8783,
            created_at: now,
          },
          {
            centre_code: 'PB-KHN-01',
            name: 'Khanna Asia Grain Mandi',
            village: 'Samrala',
            district: 'Ludhiana',
            state: 'Punjab',
            contact_phone: '01628-231044',
            latitude: 30.7056,
            longitude: 76.2222,
            created_at: now,
          },
          {
            centre_code: 'PB-PTL-03',
            name: 'Patiala Rajpura Mandi Yard',
            village: 'Rajpura',
            district: 'Patiala',
            state: 'Punjab',
            contact_phone: '0175-2308411',
            latitude: 30.3398,
            longitude: 76.3869,
            created_at: now,
          },
          {
            centre_code: 'MP-SHR-01',
            name: 'Sehore Krishi Upaj Mandi',
            village: 'Ashta',
            district: 'Sehore',
            state: 'Madhya Pradesh',
            contact_phone: '07562-224019',
            latitude: 23.2032,
            longitude: 77.0844,
            created_at: now,
          },
          {
            centre_code: 'UP-HPR-02',
            name: 'Hapur Naveen Galla Mandi',
            village: 'Garhmukteshwar',
            district: 'Hapur',
            state: 'Uttar Pradesh',
            contact_phone: '0122-2315590',
            latitude: 28.7306,
            longitude: 77.7759,
            created_at: now,
          },
          {
            centre_code: 'HR-NLK-03',
            name: 'Nilokheri Sub-Yard Grain Mandi',
            village: 'Nilokheri',
            district: 'Karnal',
            state: 'Haryana',
            contact_phone: '01745-242190',
            latitude: 29.8321,
            longitude: 76.9255,
            created_at: now,
          },
        ],
        { onConflict: 'centre_code' }
      )
      .select('id, centre_code');

    const centreIdByCode = new Map<string, number>();
    for (const c of centres ?? []) {
      centreIdByCode.set(c.centre_code, c.id);
    }
    const c1 = centreIdByCode.get('HR-KNL-01');
    const c2 = centreIdByCode.get('HR-KKR-02');
    const c3 = centreIdByCode.get('PB-KHN-01');
    const c4 = centreIdByCode.get('PB-PTL-03');
    const c5 = centreIdByCode.get('MP-SHR-01');
    const c6 = centreIdByCode.get('UP-HPR-02');
    const c7 = centreIdByCode.get('HR-NLK-03');

    if (!c1 || !c2 || !c3 || !c4 || !c5 || !c6 || !c7) return;

    const { data: schedules } = await this.client
      .from('schedules')
      .insert([
        {
          centre_id: c1,
          crop_name: 'Wheat (Sharbati)',
          msp_rate: 2425,
          start_date: '2026-12-03',
          last_date: '2026-12-18',
          total_slots: 60,
          available_slots: 24,
          status: 'Open',
          weather_risk: 'Clear',
          rain_probability: 12,
          created_at: now,
        },
        {
          centre_id: c2,
          crop_name: 'Mustard (Rapeseed)',
          msp_rate: 5950,
          start_date: '2026-12-04',
          last_date: '2026-12-15',
          total_slots: 40,
          available_slots: 8,
          status: 'Filling Fast',
          weather_risk: 'Rain Alert',
          rain_probability: 78,
          created_at: now,
        },
        {
          centre_id: c3,
          crop_name: 'Paddy (Basmati)',
          msp_rate: 2320,
          start_date: '2026-12-03',
          last_date: '2026-12-16',
          total_slots: 80,
          available_slots: 31,
          status: 'Open',
          weather_risk: 'Clear',
          rain_probability: 8,
          created_at: now,
        },
        {
          centre_id: c4,
          crop_name: 'Wheat (Sharbati)',
          msp_rate: 2425,
          start_date: '2026-12-05',
          last_date: '2026-12-22',
          total_slots: 50,
          available_slots: 19,
          status: 'Open',
          weather_risk: 'Clear',
          rain_probability: 5,
          created_at: now,
        },
        {
          centre_id: c5,
          crop_name: 'Soybean (Yellow)',
          msp_rate: 4892,
          start_date: '2026-12-04',
          last_date: '2026-12-14',
          total_slots: 45,
          available_slots: 7,
          status: 'Filling Fast',
          weather_risk: 'Clear',
          rain_probability: 15,
          created_at: now,
        },
        {
          centre_id: c6,
          crop_name: 'Maize (Yellow)',
          msp_rate: 2225,
          start_date: '2026-12-06',
          last_date: '2026-12-20',
          total_slots: 35,
          available_slots: 22,
          status: 'Open',
          weather_risk: 'Clear',
          rain_probability: 10,
          created_at: now,
        },
        {
          centre_id: c7,
          crop_name: 'Wheat (Sharbati)',
          msp_rate: 2425,
          start_date: '2026-12-04',
          last_date: '2026-12-20',
          total_slots: 45,
          available_slots: 29,
          status: 'Open',
          weather_risk: 'Clear',
          rain_probability: 8,
          created_at: now,
        },
        {
          centre_id: c1,
          crop_name: 'Paddy (Basmati)',
          msp_rate: 2320,
          start_date: '2026-11-15',
          last_date: '2026-11-30',
          total_slots: 50,
          available_slots: 0,
          status: 'Closed',
          weather_risk: 'Clear',
          rain_probability: 0,
          created_at: now,
        },
      ])
      .select('id, centre_id, crop_name');

    const { data: farmers } = await this.client
      .from('farmers')
      .upsert(
        [
          {
            farmer_code: 'FMR-HR-4821',
            full_name: 'Rameshwar Singh',
            mobile: '9812456789',
            village: 'Nilokheri',
            district: 'Karnal',
            state: 'Haryana',
            govt_id_masked: 'XXXX-XXXX-4821',
            land_area_acres: 6.5,
            main_crop: 'Wheat (Sharbati)',
            password_hash: 'RESET_REQUIRED',
            created_at: now,
          },
          {
            farmer_code: 'FMR-PB-7310',
            full_name: 'Harpreet Kaur Gill',
            mobile: '9876501234',
            village: 'Samrala',
            district: 'Ludhiana',
            state: 'Punjab',
            govt_id_masked: 'XXXX-XXXX-7310',
            land_area_acres: 8.0,
            main_crop: 'Paddy (Basmati)',
            password_hash: 'RESET_REQUIRED',
            created_at: now,
          },
          {
            farmer_code: 'FMR-MP-2190',
            full_name: 'Mahendra Patel',
            mobile: '9826112233',
            village: 'Ashta',
            district: 'Sehore',
            state: 'Madhya Pradesh',
            govt_id_masked: 'XXXX-XXXX-2190',
            land_area_acres: 5.2,
            main_crop: 'Soybean (Yellow)',
            password_hash: 'RESET_REQUIRED',
            created_at: now,
          },
          {
            farmer_code: 'FMR-HR-5190',
            full_name: 'Sukhbir Singh',
            mobile: '9812400111',
            village: 'Nilokheri',
            district: 'Karnal',
            state: 'Haryana',
            govt_id_masked: 'XXXX-XXXX-5190',
            land_area_acres: 4.5,
            main_crop: 'Wheat (Sharbati)',
            password_hash: 'RESET_REQUIRED',
            created_at: now,
          },
        ],
        { onConflict: 'mobile' }
      )
      .select('id, mobile');

    const farmerByMobile = new Map<string, number>();
    for (const f of farmers ?? []) farmerByMobile.set(f.mobile, f.id);
    const f1 = farmerByMobile.get('9812456789');
    const f2 = farmerByMobile.get('9876501234');
    const f3 = farmerByMobile.get('9826112233');
    const f4 = farmerByMobile.get('9812400111');

    const findSched = (cid: number, crop: string) =>
      (schedules ?? []).find((s) => s.centre_id === cid && s.crop_name === crop)
        ?.id;
    const s1 = findSched(c1, 'Wheat (Sharbati)');
    const s2 = findSched(c2, 'Mustard (Rapeseed)');
    const s3 = findSched(c3, 'Paddy (Basmati)');
    const s5 = findSched(c5, 'Soybean (Yellow)');

    if (f1 && f2 && f3 && f4 && s1 && s2 && s3 && s5) {
      await this.client.from('applications').upsert(
        [
          {
            application_id: 'APP-2026-1001',
            token_number: 'TKN-501',
            farmer_id: f1,
            schedule_id: s1,
            centre_id: c1,
            crop_name: 'Wheat (Sharbati)',
            quantity_quintals: 48,
            msp_rate: 2425,
            estimated_payout: 116400,
            preferred_date: '2026-12-06',
            allocated_date: '2026-12-06',
            vehicle_number: 'HR-05-AT-4412',
            status: 'Scheduled',
            remarks:
              'Bay A-04 assigned. Arrive during allocated 2-hour window.',
            arrival_window: '08:00 AM – 10:00 AM',
            mandi_fee: 0,
            net_payable: 116400,
            j_form_locked: 0,
            created_at: '2026-12-01T10:15:00.000Z',
            updated_at: '2026-12-02T14:20:00.000Z',
          },
          {
            application_id: 'APP-2026-1002',
            token_number: 'TKN-502',
            farmer_id: f2,
            schedule_id: s3,
            centre_id: c3,
            crop_name: 'Paddy (Basmati)',
            quantity_quintals: 62,
            msp_rate: 2320,
            estimated_payout: 143840,
            preferred_date: '2026-12-07',
            allocated_date: null,
            vehicle_number: 'PB-10-GQ-8910',
            status: 'Under Verification',
            remarks:
              'Acreage and crop sowing verification in progress by Mandi Inspector.',
            arrival_window: '10:00 AM – 12:00 PM',
            mandi_fee: 0,
            net_payable: 143840,
            j_form_locked: 0,
            created_at: '2026-12-02T09:40:00.000Z',
            updated_at: '2026-12-02T16:10:00.000Z',
          },
          {
            application_id: 'APP-2026-1003',
            token_number: 'TKN-503',
            farmer_id: f1,
            schedule_id: s2,
            centre_id: c2,
            crop_name: 'Mustard (Rapeseed)',
            quantity_quintals: 18,
            msp_rate: 5950,
            estimated_payout: 107100,
            preferred_date: '2026-12-04',
            allocated_date: '2026-12-04',
            vehicle_number: 'HR-05-AT-4412',
            status: 'Credited via DBT/UPI',
            remarks:
              'Digital J-Form locked. DBT settlement credited to Aadhaar-linked account.',
            arrival_window: '08:00 AM – 10:00 AM',
            moisture_reading: 7.4,
            net_weight_quintals: 17.8,
            quality_grade: 'FAQ Grade A',
            mandi_fee: 0,
            net_payable: 105910,
            j_form_locked: 1,
            j_form_hash: 'JFRM-8F29A10C44E2',
            created_at: '2026-11-28T07:30:00.000Z',
            updated_at: '2026-12-02T17:50:00.000Z',
          },
          {
            application_id: 'APP-2026-1004',
            token_number: 'TKN-504',
            farmer_id: f3,
            schedule_id: s5,
            centre_id: c5,
            crop_name: 'Soybean (Yellow)',
            quantity_quintals: 30,
            msp_rate: 4892,
            estimated_payout: 146760,
            preferred_date: '2026-12-08',
            allocated_date: '2026-12-08',
            vehicle_number: 'MP-37-CA-7715',
            status: 'Approved',
            remarks: 'Slot approved. Bay allocation confirmed.',
            arrival_window: '10:00 AM – 12:00 PM',
            mandi_fee: 0,
            net_payable: 146760,
            j_form_locked: 0,
            created_at: '2026-12-02T11:00:00.000Z',
            updated_at: '2026-12-03T04:10:00.000Z',
          },
          {
            application_id: 'APP-2026-1005',
            token_number: 'TKN-505',
            farmer_id: f4,
            schedule_id: s1,
            centre_id: c1,
            crop_name: 'Wheat (Sharbati)',
            quantity_quintals: 32,
            msp_rate: 2425,
            estimated_payout: 77600,
            preferred_date: '2026-12-06',
            allocated_date: '2026-12-06',
            vehicle_number: 'HR-05-BK-2104',
            status: 'Scheduled',
            remarks:
              'Open for shared village tractor-pool transport from Nilokheri.',
            arrival_window: '08:00 AM – 10:00 AM',
            mandi_fee: 0,
            net_payable: 77600,
            j_form_locked: 0,
            created_at: '2026-12-02T12:00:00.000Z',
            updated_at: '2026-12-02T12:00:00.000Z',
          },
        ],
        { onConflict: 'application_id', ignoreDuplicates: true }
      );
    }

    await this.client.from('notifications').insert([
      {
        category: 'New Schedule',
        title: 'Rabi Wheat Procurement Window Extended at Karnal & Nilokheri',
        message:
          'Additional procurement slots have been released for Sharbati Wheat (MSP ₹2,425/Qtl) at Karnal New Grain Market and Nilokheri Sub-Yard through December 20.',
        target_farmer_id: null,
        created_at: '2026-12-03T04:30:00.000Z',
      },
      {
        category: 'Weather & Date Update',
        title: 'Rain Advisory Flagged for Kurukshetra Open-Air Mandi',
        message:
          'High rain probability (78%) forecasted around Kurukshetra APMC Yard. Farmers with scheduled Mustard slots can use one-click priority rescheduling.',
        target_farmer_id: null,
        created_at: '2026-12-02T18:00:00.000Z',
      },
      ...(f1
        ? [
            {
              category: 'Token Confirmation',
              title: 'Bay A-04 Confirmed for Token TKN-501',
              message:
                'Your Wheat procurement application APP-2026-1001 is scheduled for 2026-12-06 (09:15 AM – 10:00 AM) at Karnal New Grain Market — Gate 2.',
              target_farmer_id: f1,
              created_at: '2026-12-02T14:25:00.000Z',
            },
          ]
        : []),
      {
        category: 'Centre Guidelines',
        title: 'Pre-Visit Checklist & Offline QR Gate Pass Active',
        message:
          'Complete the 3-step readiness checklist before arrival and download your signed QR Gate Pass for zero-network verification at the mandi gate.',
        target_farmer_id: null,
        created_at: '2026-12-01T09:00:00.000Z',
      },
    ]);

    await this.seedKarnatakaData();
  }

  private async seedKarnatakaData(): Promise<void> {
    const kaNow = '2026-12-03T08:00:00.000Z';

    const { data: existingMultiCrop } = await this.client
      .from('schedules')
      .select('id')
      .eq('crop_name', 'Sunflower Seed')
      .limit(1)
      .maybeSingle();

    if (existingMultiCrop) return;

    await this.client.from('warehouses').upsert(
      KARNATAKA_WAREHOUSES.map((wh) => ({
        ...wh,
        created_at: kaNow,
      })),
      { onConflict: 'warehouse_code', ignoreDuplicates: true }
    );

    const { data: upsertedCentres } = await this.client
      .from('centres')
      .upsert(
        KARNATAKA_CENTRES.map((c) => ({
          centre_code: c.centre_code,
          name: c.name,
          village: c.village,
          district: c.district,
          state: c.state,
          contact_phone: c.contact_phone,
          latitude: c.latitude,
          longitude: c.longitude,
          created_at: kaNow,
        })),
        { onConflict: 'centre_code' }
      )
      .select('id, centre_code');

    const idByCode = new Map<string, number>();
    for (const row of upsertedCentres ?? []) {
      idByCode.set(row.centre_code, row.id);
    }

    const centreIds = Array.from(idByCode.values());
    if (centreIds.length === 0) return;

    const { data: existingScheds } = await this.client
      .from('schedules')
      .select('centre_id, crop_name')
      .in('centre_id', centreIds);

    const existingKeys = new Set(
      (existingScheds ?? []).map(
        (s: { centre_id: number; crop_name: string }) =>
          `${s.centre_id}:${s.crop_name}`
      )
    );

    const primaryMissing = KARNATAKA_CENTRES.flatMap((c) => {
      const cid = idByCode.get(c.centre_code);
      if (!cid || existingKeys.has(`${cid}:${c.crop_name}`)) return [];
      existingKeys.add(`${cid}:${c.crop_name}`);
      return [
        {
          centre_id: cid,
          crop_name: c.crop_name,
          msp_rate: c.msp_rate,
          start_date: c.start_date,
          last_date: c.last_date,
          total_slots: c.total_slots,
          available_slots: c.available_slots,
          status: c.status,
          weather_risk: c.weather_risk,
          rain_probability: c.rain_probability,
          created_at: kaNow,
        },
      ];
    });

    const extraMissing = KARNATAKA_EXTRA_SCHEDULES.flatMap((ex) => {
      const cid = idByCode.get(ex.centre_code);
      if (!cid || existingKeys.has(`${cid}:${ex.crop_name}`)) return [];
      existingKeys.add(`${cid}:${ex.crop_name}`);
      return [
        {
          centre_id: cid,
          crop_name: ex.crop_name,
          msp_rate: ex.msp_rate,
          start_date: ex.start_date,
          last_date: ex.last_date,
          total_slots: ex.total_slots,
          available_slots: ex.available_slots,
          status: ex.status,
          weather_risk: ex.weather_risk,
          rain_probability: ex.rain_probability,
          created_at: kaNow,
        },
      ];
    });

    const missingSchedules = [...primaryMissing, ...extraMissing];
    if (missingSchedules.length > 0) {
      await this.client.from('schedules').insert(missingSchedules);
    }
  }

  async getOrCreateHmacSecret(): Promise<string> {
    try {
      const { data: existing, error } = await this.client
        .from('portal_config')
        .select('value')
        .eq('key', 'hmac_secret')
        .maybeSingle();

      if (!error && existing?.value && existing.value.length >= 32) {
        return existing.value;
      }
      const generated = crypto.randomBytes(32).toString('hex');
      if (!error) {
        await this.client
          .from('portal_config')
          .upsert({ key: 'hmac_secret', value: generated }, { onConflict: 'key' });
      }
      return generated;
    } catch {
      return crypto.randomBytes(32).toString('hex');
    }
  }

  async listCentres(): Promise<CentreRecord[]> {
    const res = await this.client
      .from('centres')
      .select(
        'id, centre_code, name, village, district, state, contact_phone, latitude, longitude, created_at'
      )
      .order('state', { ascending: true })
      .order('district', { ascending: true })
      .order('name', { ascending: true });
    return (this.assertOk(res, 'listCentres') ?? []) as CentreRecord[];
  }

  async listSchedules(): Promise<ScheduleJoinedRow[]> {
    const res = await this.client
      .from('schedules')
      .select(
        `
        id, centre_id, crop_name, msp_rate, start_date, last_date,
        timings, target_quantity_qtls, procured_quantity_qtls,
        total_slots, available_slots, status, weather_risk, rain_probability,
        data_source, updated_by, change_note, updated_at, created_at,
        centres!inner(centre_code, name, village, district, state, contact_phone, latitude, longitude)
      `
      )
      .order('start_date', { ascending: true });

    const rows = (this.assertOk(res, 'listSchedules') ?? []) as Record<
      string,
      unknown
    >[];

    const mapped: ScheduleJoinedRow[] = rows.map((row) => {
      const c = unwrapOne(
        row.centres as
          | Record<string, unknown>
          | Record<string, unknown>[]
          | null
      );
      const totalSlots = Number(row.total_slots);
      const availSlots = Number(row.available_slots);
      return {
        id: Number(row.id),
        centre_id: Number(row.centre_id),
        crop_name: String(row.crop_name),
        msp_rate: Number(row.msp_rate),
        start_date: String(row.start_date),
        last_date: String(row.last_date),
        timings: String(row.timings ?? '08:00 AM – 05:00 PM'),
        target_quantity_qtls:
          row.target_quantity_qtls !== null && row.target_quantity_qtls !== undefined
            ? Number(row.target_quantity_qtls)
            : totalSlots * 25,
        procured_quantity_qtls:
          row.procured_quantity_qtls !== null && row.procured_quantity_qtls !== undefined
            ? Number(row.procured_quantity_qtls)
            : Math.max(0, (totalSlots - availSlots) * 20),
        total_slots: totalSlots,
        available_slots: availSlots,
        status: String(row.status),
        weather_risk: (row.weather_risk as string | null) ?? null,
        rain_probability:
          row.rain_probability !== null && row.rain_probability !== undefined
            ? Number(row.rain_probability)
            : null,
        data_source: String(row.data_source ?? 'demonstration'),
        updated_by: String(row.updated_by ?? 'Demo Seed'),
        change_note: (row.change_note as string | null) ?? null,
        updated_at: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
        centre_code: String(c?.centre_code ?? ''),
        centre_name: String(c?.name ?? ''),
        village: String(c?.village ?? ''),
        district: String(c?.district ?? ''),
        state: String(c?.state ?? ''),
        contact_phone: String(c?.contact_phone ?? ''),
        latitude:
          c?.latitude !== null && c?.latitude !== undefined
            ? Number(c.latitude)
            : null,
        longitude:
          c?.longitude !== null && c?.longitude !== undefined
            ? Number(c.longitude)
            : null,
      };
    });

    mapped.sort((a, b) => {
      const statusDiff =
        scheduleStatusOrder(a.status) - scheduleStatusOrder(b.status);
      if (statusDiff !== 0) return statusDiff;
      return String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? ''));
    });

    return mapped;
  }

  async listScheduleHistory(
    scheduleId?: number,
    limit = 40
  ): Promise<ScheduleUpdateHistoryRecord[]> {
    const safeLimit = Math.max(1, Math.min(100, Number(limit) || 40));
    try {
      let query = this.client
        .from('schedule_update_history')
        .select('*')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(safeLimit);
      if (scheduleId && Number.isInteger(scheduleId)) {
        query = query.eq('schedule_id', scheduleId);
      }
      const res = await query;
      if (res.error) return [];
      return (res.data ?? []) as ScheduleUpdateHistoryRecord[];
    } catch {
      return [];
    }
  }

  async getScheduleForWeather(
    scheduleId: number
  ): Promise<ScheduleWeatherRow | null> {
    const res = await this.client
      .from('schedules')
      .select(
        'id, weather_risk, rain_probability, centres!inner(name, latitude, longitude)'
      )
      .eq('id', scheduleId)
      .maybeSingle();

    const row = this.assertOk(res, 'getScheduleForWeather') as Record<
      string,
      unknown
    > | null;
    if (!row) return null;
    const c = unwrapOne(
      row.centres as Record<string, unknown> | Record<string, unknown>[] | null
    );
    return {
      id: Number(row.id),
      weather_risk: String(row.weather_risk ?? 'Clear'),
      rain_probability: Number(row.rain_probability ?? 10),
      centre_name: String(c?.name ?? ''),
      latitude: Number(c?.latitude ?? 29.6857),
      longitude: Number(c?.longitude ?? 76.9905),
    };
  }

  async listWarehouses(): Promise<WarehouseRecord[]> {
    const res = await this.client
      .from('warehouses')
      .select(
        'id, warehouse_code, name, district, state, capacity_mt, available_mt, storage_rate_per_qtl_month, wdra_accredited, contact_phone'
      )
      .order('state', { ascending: true })
      .order('district', { ascending: true })
      .order('name', { ascending: true });
    return (this.assertOk(res, 'listWarehouses') ?? []) as WarehouseRecord[];
  }

  async getPublicAnalytics() {
    const [farmersRes, appsRes, schedules, centres] = await Promise.all([
      this.client.from('farmers').select('id', { count: 'exact', head: true }),
      this.client
        .from('applications')
        .select('quantity_quintals, estimated_payout, net_payable, status'),
      this.listSchedules(),
      this.listCentres(),
    ]);

    const appRows = (this.assertOk(appsRes, 'analyticsApps') ?? []) as {
      quantity_quintals: number;
      estimated_payout: number;
      net_payable: number | null;
      status: string;
    }[];
    const activeApps = appRows.filter(
      (a) => a.status !== 'Rejected' && a.status !== 'Cancelled'
    );

    const cropMap = new Map<
      string,
      {
        crop_name: string;
        msp_rate: number;
        open_slots: number;
        total_slots: number;
        schedules_count: number;
      }
    >();
    for (const s of schedules) {
      const existing = cropMap.get(s.crop_name);
      if (existing) {
        existing.open_slots += s.available_slots;
        existing.total_slots += s.total_slots;
        existing.schedules_count += 1;
        existing.msp_rate = Math.max(existing.msp_rate, s.msp_rate);
      } else {
        cropMap.set(s.crop_name, {
          crop_name: s.crop_name,
          msp_rate: s.msp_rate,
          open_slots: s.available_slots,
          total_slots: s.total_slots,
          schedules_count: 1,
        });
      }
    }

    const stateMap = new Map<
      string,
      { state: string; centres_count: number; open_slots: number }
    >();
    for (const c of centres) {
      const st = stateMap.get(c.state) ?? {
        state: c.state,
        centres_count: 0,
        open_slots: 0,
      };
      st.centres_count += 1;
      stateMap.set(c.state, st);
    }
    for (const s of schedules) {
      const st = stateMap.get(s.state) ?? {
        state: s.state,
        centres_count: 0,
        open_slots: 0,
      };
      st.open_slots += s.available_slots;
      stateMap.set(s.state, st);
    }

    return {
      totalFarmers: farmersRes.count ?? 0,
      totalCentres: centres.length,
      activeSchedules: schedules.filter(
        (s) => s.status !== 'Closed' && s.status !== 'Completed'
      ).length,
      openSlots: schedules.reduce((acc, s) => acc + s.available_slots, 0),
      totalSlots: schedules.reduce((acc, s) => acc + s.total_slots, 0),
      totalApplications: activeApps.length,
      totalQuintals:
        Math.round(
          activeApps.reduce((acc, a) => acc + Number(a.quantity_quintals || 0), 0) *
            10
        ) / 10,
      totalProjectedDbtInr: Math.round(
        activeApps.reduce(
          (acc, a) =>
            acc + Number(a.net_payable ?? a.estimated_payout ?? 0),
          0
        )
      ),
      databaseMode: this.backendMode,
      cropBreakdown: Array.from(cropMap.values()).sort(
        (a, b) => b.open_slots - a.open_slots
      ),
      stateBreakdown: Array.from(stateMap.values()).sort(
        (a, b) => b.open_slots - a.open_slots
      ),
    };
  }

  async listNotifications(viewer: {
    role: 'public' | 'farmer' | 'admin';
    farmerId?: number;
    category?: string;
  }): Promise<NotificationRecord[]> {
    let q = this.client
      .from('notifications')
      .select('id, category, title, message, target_farmer_id, created_at');

    if (viewer.role === 'farmer' && viewer.farmerId) {
      q = q.or(
        `target_farmer_id.is.null,target_farmer_id.eq.${viewer.farmerId}`
      );
    } else if (viewer.role !== 'admin') {
      q = q.is('target_farmer_id', null);
    }

    if (viewer.category && viewer.category !== 'All') {
      q = q.eq('category', viewer.category);
    }

    const res = await q
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    return (this.assertOk(res, 'listNotifications') ??
      []) as NotificationRecord[];
  }

  async searchTracker(query: string): Promise<Record<string, unknown>[]> {
    const selectCols = `
      id, application_id, token_number, crop_name, quantity_quintals, msp_rate,
      estimated_payout, preferred_date, allocated_date, vehicle_number, status,
      remarks, arrival_window, moisture_reading, net_weight_quintals, quality_grade,
      mandi_fee, net_payable, j_form_locked, j_form_hash, tractor_pool_joined,
      ivr_alerts_enabled, offline_qr_payload, created_at, updated_at,
      farmers!inner(farmer_code, full_name, village, district, state),
      centres!inner(centre_code, name, district, state),
      schedules!inner(weather_risk, rain_probability)
    `;

    let q = this.client.from('applications').select(selectCols);
    if (query) {
      const sanitized = query.replace(/[^A-Z0-9-]/gi, '').toUpperCase();
      q = q.or(
        `application_id.ilike.${sanitized},token_number.ilike.${sanitized}`
      );
    } else {
      q = q.limit(8);
    }

    const res = await q.order('updated_at', { ascending: false });
    const rows = (this.assertOk(res, 'searchTracker') ?? []) as Record<
      string,
      unknown
    >[];

    return rows.map((row) => {
      const f = unwrapOne(
        row.farmers as
          | Record<string, unknown>
          | Record<string, unknown>[]
          | null
      );
      const c = unwrapOne(
        row.centres as
          | Record<string, unknown>
          | Record<string, unknown>[]
          | null
      );
      const s = unwrapOne(
        row.schedules as
          | Record<string, unknown>
          | Record<string, unknown>[]
          | null
      );
      const { farmers: _f, centres: _c, schedules: _s, ...appRest } = row;
      return {
        ...appRest,
        farmer_code: f?.farmer_code ?? '',
        farmer_name: f?.full_name ?? '',
        farmer_village: f?.village ?? '',
        farmer_district: f?.district ?? '',
        farmer_state: f?.state ?? '',
        centre_code: c?.centre_code ?? '',
        centre_name: c?.name ?? '',
        centre_district: c?.district ?? '',
        centre_state: c?.state ?? '',
        weather_risk: s?.weather_risk ?? 'Clear',
        rain_probability: s?.rain_probability ?? 10,
      };
    });
  }

  async findFarmerByMobile(mobile: string): Promise<FarmerFullRecord | null> {
    const res = await this.client
      .from('farmers')
      .select('*')
      .eq('mobile', mobile)
      .maybeSingle();
    return (this.assertOk(res, 'findFarmerByMobile') ??
      null) as FarmerFullRecord | null;
  }

  async getFarmerById(id: number): Promise<FarmerPublicRecord | null> {
    const res = await this.client
      .from('farmers')
      .select(
        'id, farmer_code, full_name, mobile, village, district, state, govt_id_masked, land_area_acres, main_crop, created_at'
      )
      .eq('id', id)
      .maybeSingle();
    return (this.assertOk(res, 'getFarmerById') ??
      null) as FarmerPublicRecord | null;
  }

  async createFarmer(input: {
    farmerCode: string;
    fullName: string;
    mobile: string;
    village: string;
    district: string;
    state: string;
    govtIdMasked: string | null;
    landAreaAcres: number;
    mainCrop: string;
    passwordHash: string;
    createdAt: string;
  }): Promise<FarmerPublicRecord> {
    const res = await this.client
      .from('farmers')
      .insert({
        farmer_code: input.farmerCode,
        full_name: input.fullName,
        mobile: input.mobile,
        village: input.village,
        district: input.district,
        state: input.state,
        govt_id_masked: input.govtIdMasked,
        land_area_acres: input.landAreaAcres,
        main_crop: input.mainCrop,
        password_hash: input.passwordHash,
        created_at: input.createdAt,
      })
      .select(
        'id, farmer_code, full_name, mobile, village, district, state, govt_id_masked, land_area_acres, main_crop, created_at'
      )
      .single();

    return this.assertOk(res, 'createFarmer') as FarmerPublicRecord;
  }

  async updateFarmerPassword(
    farmerId: number,
    passwordHash: string
  ): Promise<void> {
    const res = await this.client
      .from('farmers')
      .update({ password_hash: passwordHash })
      .eq('id', farmerId);
    this.assertOk(res, 'updateFarmerPassword');
  }

  async getFarmerDashboardData(farmerId: number) {
    const farmer = await this.getFarmerById(farmerId);
    if (!farmer) return null;

    const appRes = await this.client
      .from('applications')
      .select(
        `
        *,
        centres!inner(centre_code, name, district, state),
        schedules!inner(weather_risk, rain_probability, start_date, last_date)
      `
      )
      .eq('farmer_id', farmerId)
      .order('created_at', { ascending: false });

    const rawApps = (this.assertOk(appRes, 'getFarmerDashboardApps') ??
      []) as Record<string, unknown>[];

    const applications = rawApps.map((row): Record<string, unknown> => {
      const c = unwrapOne(
        row.centres as
          | Record<string, unknown>
          | Record<string, unknown>[]
          | null
      );
      const s = unwrapOne(
        row.schedules as
          | Record<string, unknown>
          | Record<string, unknown>[]
          | null
      );
      const { centres: _c, schedules: _s, ...appRest } = row;
      return {
        ...appRest,
        centre_code: c?.centre_code ?? '',
        centre_name: c?.name ?? '',
        centre_district: c?.district ?? '',
        centre_state: c?.state ?? '',
        weather_risk: s?.weather_risk ?? 'Clear',
        rain_probability: s?.rain_probability ?? 10,
        schedule_start_date: s?.start_date ?? '',
        schedule_last_date: s?.last_date ?? '',
      };
    });

    const tractorPoolMatches: TractorPoolMatch[] = [];
    const activeApps = applications.filter(
      (app) =>
        app.status !== 'Rejected' &&
        app.status !== 'Cancelled' &&
        app.status !== 'Credited via DBT/UPI'
    );

    if (activeApps.length > 0) {
      const centreIds = Array.from(
        new Set(activeApps.map((a) => Number(a.centre_id)))
      );
      const candRes = await this.client
        .from('applications')
        .select(
          `
          centre_id, allocated_date, preferred_date, quantity_quintals, crop_name, vehicle_number, status,
          farmers!inner(full_name, village, mobile),
          centres!inner(name)
        `
        )
        .neq('farmer_id', farmerId)
        .neq('status', 'Rejected')
        .neq('status', 'Cancelled')
        .in('centre_id', centreIds);

      const candRows = (this.assertOk(candRes, 'getTractorPoolMatches') ??
        []) as Record<string, unknown>[];

      const farmerVillageLower = farmer.village.trim().toLowerCase();

      for (const app of activeApps) {
        const targetDate = String(app.allocated_date ?? app.preferred_date);
        let matchedCount = 0;
        for (const cand of candRows) {
          if (matchedCount >= 3) break;
          const f = unwrapOne(
            cand.farmers as
              | Record<string, unknown>
              | Record<string, unknown>[]
              | null
          );
          const c = unwrapOne(
            cand.centres as
              | Record<string, unknown>
              | Record<string, unknown>[]
              | null
          );
          const candDate = String(cand.allocated_date ?? cand.preferred_date);
          const candVillage = String(f?.village ?? '').trim().toLowerCase();
          if (
            Number(cand.centre_id) === Number(app.centre_id) &&
            candDate === targetDate &&
            candVillage === farmerVillageLower
          ) {
            matchedCount += 1;
            const mobileStr = String(f?.mobile ?? '0000');
            tractorPoolMatches.push({
              myApplicationId: String(app.application_id),
              partnerName: String(f?.full_name ?? ''),
              partnerVillage: String(f?.village ?? ''),
              partnerMobileMasked: `XXXXXX${mobileStr.slice(-4)}`,
              partnerCrop: String(cand.crop_name ?? ''),
              partnerQuantity: Number(cand.quantity_quintals ?? 0),
              centreName: String(c?.name ?? ''),
              scheduledDate: targetDate,
              vehicleNumber: String(cand.vehicle_number ?? ''),
              estimatedSavingsInr: 420,
            });
          }
        }
      }
    }

    const whRes = await this.client
      .from('warehouse_bookings')
      .select(
        '*, warehouses!inner(name, warehouse_code, district)'
      )
      .eq('farmer_id', farmerId)
      .order('created_at', { ascending: false });

    const whRows = (this.assertOk(whRes, 'getFarmerWarehouseBookings') ??
      []) as Record<string, unknown>[];

    const warehouseBookings: WarehouseBookingJoinedRow[] = whRows.map((row) => {
      const w = unwrapOne(
        row.warehouses as
          | Record<string, unknown>
          | Record<string, unknown>[]
          | null
      );
      const { warehouses: _w, ...rest } = row;
      return {
        ...(rest as unknown as WarehouseBookingJoinedRow),
        warehouse_name: String(w?.name ?? ''),
        warehouse_code: String(w?.warehouse_code ?? ''),
        warehouse_district: String(w?.district ?? ''),
      };
    });

    const notifRes = await this.client
      .from('notifications')
      .select('id, category, title, message, target_farmer_id, created_at')
      .or(`target_farmer_id.is.null,target_farmer_id.eq.${farmerId}`)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(8);

    const notifications = (this.assertOk(
      notifRes,
      'getFarmerDashboardNotifications'
    ) ?? []) as NotificationRecord[];

    return {
      farmer,
      applications,
      tractorPoolMatches,
      warehouseBookings,
      notifications,
    };
  }

  async bookWarehouseSlot(input: {
    farmerId: number;
    warehouseId: number;
    cropName: string;
    quantityQuintals: number;
    durationMonths: number;
    depositDate: string;
    signQr: SignQrFn;
  }) {
    const [farmerRes, whRes, countRes] = await Promise.all([
      this.client
        .from('farmers')
        .select('farmer_code')
        .eq('id', input.farmerId)
        .maybeSingle(),
      this.client
        .from('warehouses')
        .select('*')
        .eq('id', input.warehouseId)
        .maybeSingle(),
      this.client
        .from('warehouse_bookings')
        .select('id', { count: 'exact', head: true }),
    ]);

    const farmerRow = this.assertOk(farmerRes, 'bookWhFarmer') as {
      farmer_code: string;
    } | null;
    const warehouse = this.assertOk(
      whRes,
      'bookWhWarehouse'
    ) as WarehouseRecord | null;

    if (!farmerRow || !warehouse) {
      return {
        errorStatus: 404,
        errorMessage: 'Selected accredited warehouse not found.',
      };
    }

    const decrementMt = Math.max(1, Math.round(input.quantityQuintals / 10));
    const requiredMt = Math.ceil((input.quantityQuintals / 10) * 10) / 10;
    if (warehouse.available_mt < requiredMt) {
      return {
        errorStatus: 409,
        errorMessage:
          'Selected warehouse does not have enough capacity for this batch.',
      };
    }

    const refMsp = MSP_LOOKUP[input.cropName] ?? 2425;
    const estimatedStorageFee = Math.round(
      input.quantityQuintals *
        warehouse.storage_rate_per_qtl_month *
        input.durationMonths
    );
    const estimatedPledgeLoan = Math.round(
      input.quantityQuintals * refMsp * 0.75
    );

    const existingCount = countRes.count ?? 0;
    const enwrNumber = `ENWR-2026-${8801 + existingCount + Math.floor(Math.random() * 50)}`;
    const qrPayload = input.signQr(
      enwrNumber,
      warehouse.warehouse_code,
      farmerRow.farmer_code,
      input.cropName,
      input.quantityQuintals,
      input.depositDate
    );
    const nowIso = new Date().toISOString();

    const updateWhRes = await this.client
      .from('warehouses')
      .update({ available_mt: Math.max(0, warehouse.available_mt - decrementMt) })
      .eq('id', warehouse.id)
      .gte('available_mt', Math.ceil(requiredMt))
      .select('id')
      .maybeSingle();

    const updatedWh = this.assertOk(updateWhRes, 'bookWhCapacity');
    if (!updatedWh) {
      return {
        errorStatus: 409,
        errorMessage:
          'Selected warehouse does not have enough capacity for this batch.',
      };
    }

    const insertBookingRes = await this.client
      .from('warehouse_bookings')
      .insert({
        enwr_number: enwrNumber,
        farmer_id: input.farmerId,
        warehouse_id: warehouse.id,
        crop_name: input.cropName,
        quantity_quintals: input.quantityQuintals,
        duration_months: input.durationMonths,
        estimated_storage_fee: estimatedStorageFee,
        estimated_pledge_loan: estimatedPledgeLoan,
        deposit_date: input.depositDate,
        status: 'e-NWR Issued',
        qr_payload: qrPayload,
        created_at: nowIso,
      })
      .select('*')
      .single();

    if (insertBookingRes.error) {
      await this.client
        .from('warehouses')
        .update({ available_mt: warehouse.available_mt })
        .eq('id', warehouse.id);
      this.assertOk(insertBookingRes, 'insertWarehouseBooking');
    }

    await this.client.from('notifications').insert({
      category: 'Centre Guidelines',
      title: `Digital e-NWR Issued: ${enwrNumber}`,
      message: `Reserved ${input.quantityQuintals} Qtls of ${input.cropName} for ${input.durationMonths} month(s) at ${warehouse.name}. Eligible WDRA bank pledge loan: ₹${estimatedPledgeLoan.toLocaleString('en-IN')}.`,
      target_farmer_id: input.farmerId,
      created_at: nowIso,
    });

    const createdBooking = insertBookingRes.data as Record<string, unknown>;
    return {
      booking: {
        ...(createdBooking as unknown as WarehouseBookingJoinedRow),
        warehouse_name: warehouse.name,
        warehouse_code: warehouse.warehouse_code,
        warehouse_district: warehouse.district,
      },
    };
  }

  async joinTractorPool(farmerId: number, applicationId: string) {
    const appRes = await this.client
      .from('applications')
      .select('id, application_id, token_number, farmer_id')
      .eq('application_id', applicationId)
      .eq('farmer_id', farmerId)
      .maybeSingle();

    const appRow = this.assertOk(appRes, 'joinTractorPoolLookup') as {
      id: number;
      application_id: string;
      token_number: string;
    } | null;

    if (!appRow) {
      return {
        ok: false,
        errorMessage: 'Application not found for your account.',
      };
    }

    const nowIso = new Date().toISOString();
    const updRes = await this.client
      .from('applications')
      .update({ tractor_pool_joined: 1, updated_at: nowIso })
      .eq('id', appRow.id);
    this.assertOk(updRes, 'joinTractorPoolUpdate');

    await this.client.from('notifications').insert({
      category: 'Centre Guidelines',
      title: `Tractor-Pool Confirmed for ${appRow.token_number}`,
      message: `Shared village transport linked to ${appRow.application_id}. Estimated trolley transport savings: ~28% (₹420).`,
      target_farmer_id: farmerId,
      created_at: nowIso,
    });

    return { ok: true };
  }

  async rescheduleApplication(
    farmerId: number,
    applicationId: string,
    newDate: string
  ) {
    const appRes = await this.client
      .from('applications')
      .select('id, application_id, token_number')
      .eq('application_id', applicationId)
      .eq('farmer_id', farmerId)
      .maybeSingle();

    const appRow = this.assertOk(appRes, 'rescheduleLookup') as {
      id: number;
      application_id: string;
      token_number: string;
    } | null;

    if (!appRow) {
      return { ok: false, errorMessage: 'Application not found.' };
    }

    const nowIso = new Date().toISOString();
    const updRes = await this.client
      .from('applications')
      .update({
        allocated_date: newDate,
        status: 'Scheduled',
        remarks: 'Priority rescheduled due to mandi rain advisory.',
        updated_at: nowIso,
      })
      .eq('id', appRow.id);
    this.assertOk(updRes, 'rescheduleUpdate');

    await this.client.from('notifications').insert({
      category: 'Weather & Date Update',
      title: `Priority Rescheduled: ${appRow.token_number}`,
      message: `Your slot for ${appRow.application_id} has been moved to ${newDate} to protect your grain from predicted rain.`,
      target_farmer_id: farmerId,
      created_at: nowIso,
    });

    return { ok: true, allocatedDate: newDate };
  }

  async updateApplicationIvr(
    farmerId: number,
    applicationId: string,
    enabled: boolean
  ): Promise<boolean> {
    const res = await this.client
      .from('applications')
      .update({ ivr_alerts_enabled: enabled ? 1 : 0 })
      .eq('application_id', applicationId)
      .eq('farmer_id', farmerId)
      .select('id');

    const rows = this.assertOk(res, 'updateApplicationIvr') as {
      id: number;
    }[];
    return rows.length > 0;
  }

  async createProcurementApplication(input: {
    farmerId: number;
    scheduleId: number;
    quantityQuintals: number;
    preferredDate: string;
    vehicleNumber: string;
    signQr: SignQrFn;
  }) {
    const [farmerRes, schedRes, maxAppRes] = await Promise.all([
      this.client
        .from('farmers')
        .select('farmer_code')
        .eq('id', input.farmerId)
        .maybeSingle(),
      this.client
        .from('schedules')
        .select('*, centres!inner(name, centre_code)')
        .eq('id', input.scheduleId)
        .maybeSingle(),
      this.client
        .from('applications')
        .select('id')
        .order('id', { ascending: false })
        .limit(1),
    ]);

    const farmerRow = this.assertOk(farmerRes, 'createAppFarmer') as {
      farmer_code: string;
    } | null;
    const schedRaw = this.assertOk(schedRes, 'createAppSchedule') as Record<
      string,
      unknown
    > | null;
    const maxAppRows = (this.assertOk(maxAppRes, 'createAppMax') ?? []) as {
      id: number;
    }[];

    if (!schedRaw || !farmerRow) {
      return {
        errorStatus: 404,
        errorMessage: 'Selected procurement schedule not found.',
      };
    }

    const centreObj = unwrapOne(
      schedRaw.centres as
        | Record<string, unknown>
        | Record<string, unknown>[]
        | null
    );
    const schedule = {
      id: Number(schedRaw.id),
      centre_id: Number(schedRaw.centre_id),
      crop_name: String(schedRaw.crop_name),
      msp_rate: Number(schedRaw.msp_rate),
      start_date: String(schedRaw.start_date),
      last_date: String(schedRaw.last_date),
      total_slots: Number(schedRaw.total_slots),
      available_slots: Number(schedRaw.available_slots),
      status: String(schedRaw.status),
      centre_name: String(centreObj?.name ?? ''),
      centre_code: String(centreObj?.centre_code ?? ''),
    };

    if (
      NON_BOOKABLE_SCHEDULE_STATUSES.has(schedule.status) ||
      schedule.available_slots <= 0
    ) {
      const reasonText =
        schedule.status === 'Slots Full' || schedule.available_slots <= 0
          ? 'All slots for this schedule are currently full. Please choose an alternate centre.'
          : schedule.status === 'Delayed'
          ? 'This schedule is currently delayed. Please wait for the updated timing notification.'
          : schedule.status === 'Scheduled'
          ? 'This procurement schedule is upcoming and not yet open for booking.'
          : `This procurement schedule is ${schedule.status.toLowerCase()} and cannot accept new bookings.`;
      return {
        errorStatus: 409,
        errorMessage: reasonText,
      };
    }
    if (
      input.preferredDate < schedule.start_date ||
      input.preferredDate > schedule.last_date
    ) {
      return {
        errorStatus: 400,
        errorMessage: `Preferred date must fall between ${schedule.start_date} and ${schedule.last_date}.`,
      };
    }

    const seq = Math.max(5, maxAppRows[0]?.id ?? 0) + 1;
    const appId = `APP-2026-${1000 + seq}`;
    const tokenNo = `TKN-${500 + seq}`;
    const grossPayout = Math.round(input.quantityQuintals * schedule.msp_rate);
    const mandiFee = 0;
    const netPayable = grossPayout - mandiFee;
    const crowd = computeCrowdMetrics(
      schedule.available_slots,
      schedule.total_slots,
      schedule.status
    );
    const qrPayload = input.signQr(
      appId,
      tokenNo,
      farmerRow.farmer_code,
      schedule.crop_name,
      input.quantityQuintals,
      input.preferredDate
    );
    const nowIso = new Date().toISOString();

    const nextSlots = schedule.available_slots - 1;
    const nextSchedStatus = computeScheduleStatus(
      nextSlots,
      schedule.total_slots
    );

    // Optimistic atomic slot decrement
    const slotRes = await this.client
      .from('schedules')
      .update({ available_slots: nextSlots, status: nextSchedStatus })
      .eq('id', schedule.id)
      .eq('available_slots', schedule.available_slots)
      .gte('available_slots', 1)
      .select('id')
      .maybeSingle();

    const slotUpdated = this.assertOk(slotRes, 'decrementScheduleSlot');
    if (!slotUpdated) {
      return {
        errorStatus: 409,
        errorMessage:
          'Slot availability changed while booking. Please retry or choose an alternate centre.',
      };
    }

    const insertRes = await this.client
      .from('applications')
      .insert({
        application_id: appId,
        token_number: tokenNo,
        farmer_id: input.farmerId,
        schedule_id: schedule.id,
        centre_id: schedule.centre_id,
        crop_name: schedule.crop_name,
        quantity_quintals: input.quantityQuintals,
        msp_rate: schedule.msp_rate,
        estimated_payout: grossPayout,
        preferred_date: input.preferredDate,
        allocated_date: input.preferredDate,
        vehicle_number: input.vehicleNumber,
        status: 'Application Submitted',
        remarks: `Digital token ${tokenNo} issued for ${schedule.centre_name}. Arrival window: ${crowd.suggestedWindow}.`,
        arrival_window: crowd.suggestedWindow,
        mandi_fee: mandiFee,
        net_payable: netPayable,
        offline_qr_payload: qrPayload,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('*')
      .single();

    if (insertRes.error) {
      await this.client
        .from('schedules')
        .update({
          available_slots: schedule.available_slots,
          status: schedule.status,
        })
        .eq('id', schedule.id);
      this.assertOk(insertRes, 'insertApplication');
    }

    await this.client.from('notifications').insert({
      category: 'Token Confirmation',
      title: `Token ${tokenNo} Issued (${appId})`,
      message: `Slot confirmed for ${input.quantityQuintals} Qtls of ${schedule.crop_name} at ${schedule.centre_name} on ${input.preferredDate} (${crowd.suggestedWindow}).`,
      target_farmer_id: input.farmerId,
      created_at: nowIso,
    });

    const created = insertRes.data as Record<string, unknown>;
    return {
      application: {
        ...created,
        centre_name: schedule.centre_name,
        centre_code: schedule.centre_code,
      },
    };
  }

  async cancelProcurementApplication(
    farmerId: number,
    applicationId: string,
    reason?: string
  ) {
    const appRes = await this.client
      .from('applications')
      .select(
        `
        id, application_id, token_number, schedule_id, crop_name, status, j_form_locked,
        schedules!inner(available_slots, total_slots),
        centres!inner(name, centre_code)
      `
      )
      .eq('application_id', applicationId)
      .eq('farmer_id', farmerId)
      .maybeSingle();

    const raw = this.assertOk(appRes, 'cancelAppLookup') as Record<
      string,
      unknown
    > | null;
    if (!raw) {
      return {
        ok: false,
        errorStatus: 404,
        errorMessage: 'Order not found for your account.',
      };
    }

    const lockedStatuses = new Set([
      'Cancelled',
      'Rejected',
      'Weighment Locked',
      'Quality Approved',
      'Payment Sanctioned',
      'Credited via DBT/UPI',
    ]);
    const currentStatus = String(raw.status);
    if (Number(raw.j_form_locked) === 1 || lockedStatuses.has(currentStatus)) {
      return {
        ok: false,
        errorStatus: 409,
        errorMessage:
          currentStatus === 'Cancelled'
            ? 'This order has already been cancelled.'
            : 'Orders at or past weighbridge J-Form lock cannot be cancelled online.',
      };
    }

    const schedObj = unwrapOne(
      raw.schedules as Record<string, unknown> | Record<string, unknown>[] | null
    );
    const centreObj = unwrapOne(
      raw.centres as Record<string, unknown> | Record<string, unknown>[] | null
    );
    const cleanReason =
      typeof reason === 'string' ? reason.trim().slice(0, 180) : '';
    const nowIso = new Date().toISOString();
    const remarkText = cleanReason
      ? `Cancelled by farmer on ${nowIso.slice(0, 10)}: ${cleanReason}`
      : `Cancelled by farmer on ${nowIso.slice(0, 10)}. Slot returned to mandi pool.`;

    const updAppRes = await this.client
      .from('applications')
      .update({
        status: 'Cancelled',
        remarks: remarkText,
        updated_at: nowIso,
      })
      .eq('id', Number(raw.id))
      .eq('farmer_id', farmerId)
      .neq('status', 'Cancelled')
      .select('*')
      .maybeSingle();

    const updatedApp = this.assertOk(updAppRes, 'cancelAppUpdate') as Record<
      string,
      unknown
    > | null;
    if (!updatedApp) {
      return {
        ok: false,
        errorStatus: 409,
        errorMessage: 'Order status changed while cancelling. Please refresh.',
      };
    }

    const availSlots = Number(schedObj?.available_slots ?? 0);
    const totalSlots = Number(schedObj?.total_slots ?? availSlots + 1);
    const nextSlots = Math.min(totalSlots, availSlots + 1);
    const nextSchedStatus = computeScheduleStatus(nextSlots, totalSlots);

    await this.client
      .from('schedules')
      .update({ available_slots: nextSlots, status: nextSchedStatus })
      .eq('id', Number(raw.schedule_id));

    const centreName = String(centreObj?.name ?? '');
    const tokenNumber = String(raw.token_number ?? '');
    const cropName = String(raw.crop_name ?? '');

    await this.client.from('notifications').insert({
      category: 'Token Confirmation',
      title: `Order Cancelled: ${tokenNumber} (${applicationId})`,
      message: `Your procurement order for ${cropName} at ${centreName} was cancelled and 1 slot was released back to the centre schedule.${cleanReason ? ` Reason: ${cleanReason}` : ''}`,
      target_farmer_id: farmerId,
      created_at: nowIso,
    });

    return {
      ok: true,
      application: {
        ...updatedApp,
        centre_name: centreName,
        centre_code: String(centreObj?.centre_code ?? ''),
      },
    };
  }

  async cancelWarehouseBooking(
    farmerId: number,
    enwrNumber: string,
    reason?: string
  ) {
    const whRes = await this.client
      .from('warehouse_bookings')
      .select(
        '*, warehouses!inner(name, warehouse_code, district, capacity_mt, available_mt)'
      )
      .eq('enwr_number', enwrNumber)
      .eq('farmer_id', farmerId)
      .maybeSingle();

    const raw = this.assertOk(whRes, 'cancelWhLookup') as Record<
      string,
      unknown
    > | null;
    if (!raw) {
      return {
        ok: false,
        errorStatus: 404,
        errorMessage: 'Warehouse storage order not found for your account.',
      };
    }

    if (String(raw.status) === 'Cancelled') {
      return {
        ok: false,
        errorStatus: 409,
        errorMessage: 'This warehouse storage order is already cancelled.',
      };
    }

    const whObj = unwrapOne(
      raw.warehouses as
        | Record<string, unknown>
        | Record<string, unknown>[]
        | null
    );
    const qtyQtls = Number(raw.quantity_quintals ?? 0);
    const restoreMt = Math.max(1, Math.round(qtyQtls / 10));
    const capacityMt = Number(whObj?.capacity_mt ?? 1000);
    const currentMt = Number(whObj?.available_mt ?? 0);
    const cleanReason =
      typeof reason === 'string' ? reason.trim().slice(0, 180) : '';
    const nowIso = new Date().toISOString();

    const updRes = await this.client
      .from('warehouse_bookings')
      .update({ status: 'Cancelled' })
      .eq('id', Number(raw.id))
      .eq('farmer_id', farmerId)
      .neq('status', 'Cancelled')
      .select('*')
      .maybeSingle();

    const updatedBooking = this.assertOk(updRes, 'cancelWhUpdate') as Record<
      string,
      unknown
    > | null;
    if (!updatedBooking) {
      return {
        ok: false,
        errorStatus: 409,
        errorMessage: 'Warehouse storage order is already cancelled.',
      };
    }

    await this.client
      .from('warehouses')
      .update({ available_mt: Math.min(capacityMt, currentMt + restoreMt) })
      .eq('id', Number(raw.warehouse_id));

    const warehouseName = String(whObj?.name ?? '');
    await this.client.from('notifications').insert({
      category: 'Centre Guidelines',
      title: `Warehouse Order Cancelled: ${enwrNumber}`,
      message: `Storage reservation for ${qtyQtls} Qtls of ${String(raw.crop_name ?? '')} at ${warehouseName} was cancelled and ${restoreMt} MT capacity was restored.${cleanReason ? ` Reason: ${cleanReason}` : ''}`,
      target_farmer_id: farmerId,
      created_at: nowIso,
    });

    return {
      ok: true,
      booking: {
        ...(updatedBooking as unknown as WarehouseBookingJoinedRow),
        warehouse_name: warehouseName,
        warehouse_code: String(whObj?.warehouse_code ?? ''),
        warehouse_district: String(whObj?.district ?? ''),
      },
    };
  }

  async getAdminCredentialStatus() {
    const res = await this.client
      .from('admin_credentials')
      .select('username, claimed_at')
      .eq('id', 1)
      .maybeSingle();
    const row = this.assertOk(res, 'getAdminCredentialStatus');
    return { claimed: Boolean(row) };
  }

  async claimAdminCredential(passwordHash: string) {
    const existingRes = await this.client
      .from('admin_credentials')
      .select('id')
      .eq('id', 1)
      .maybeSingle();
    const existing = this.assertOk(existingRes, 'claimAdminCheck');
    if (existing) {
      return {
        ok: false,
        errorStatus: 409,
        errorMessage: 'Administrator password has already been claimed.',
      };
    }

    const insertRes = await this.client.from('admin_credentials').insert({
      id: 1,
      username: 'admin',
      password_hash: passwordHash,
      claimed_at: new Date().toISOString(),
    });
    this.assertOk(insertRes, 'claimAdminInsert');
    return { ok: true };
  }

  async getAdminCredential() {
    const res = await this.client
      .from('admin_credentials')
      .select('username, password_hash')
      .eq('id', 1)
      .maybeSingle();
    return (this.assertOk(res, 'getAdminCredential') ?? null) as {
      username: string;
      password_hash: string;
    } | null;
  }

  async getAdminOverview() {
    const [farmersRes, centresRes, schedulesRes, appsRes, notifsRes] =
      await Promise.all([
        this.client
          .from('farmers')
          .select(
            'id, farmer_code, full_name, mobile, village, district, state, govt_id_masked, land_area_acres, main_crop, created_at'
          )
          .order('created_at', { ascending: false }),
        this.client
          .from('centres')
          .select('*')
          .order('state', { ascending: true })
          .order('district', { ascending: true })
          .order('name', { ascending: true }),
        this.client
          .from('schedules')
          .select('*, centres!inner(name, centre_code, district, state)')
          .order('start_date', { ascending: true }),
        this.client
          .from('applications')
          .select(
            '*, farmers!inner(farmer_code, full_name, mobile, village), centres!inner(name, centre_code)'
          )
          .order('created_at', { ascending: false }),
        this.client
          .from('notifications')
          .select('*')
          .order('created_at', { ascending: false })
          .order('id', { ascending: false }),
      ]);

    const farmers = (this.assertOk(farmersRes, 'overviewFarmers') ??
      []) as FarmerPublicRecord[];
    const centres = (this.assertOk(centresRes, 'overviewCentres') ??
      []) as CentreRecord[];

    const rawSchedules = (this.assertOk(schedulesRes, 'overviewSchedules') ??
      []) as Record<string, unknown>[];
    const schedules = rawSchedules.map((row) => {
      const c = unwrapOne(
        row.centres as
          | Record<string, unknown>
          | Record<string, unknown>[]
          | null
      );
      const { centres: _c, ...rest } = row;
      return {
        ...rest,
        centre_name: c?.name ?? '',
        centre_code: c?.centre_code ?? '',
        district: c?.district ?? '',
        state: c?.state ?? '',
      };
    });

    const rawApplications = (this.assertOk(appsRes, 'overviewApps') ??
      []) as Record<string, unknown>[];
    const applications = rawApplications.map((row) => {
      const f = unwrapOne(
        row.farmers as
          | Record<string, unknown>
          | Record<string, unknown>[]
          | null
      );
      const c = unwrapOne(
        row.centres as
          | Record<string, unknown>
          | Record<string, unknown>[]
          | null
      );
      const { farmers: _f, centres: _c, ...rest } = row;
      return {
        ...rest,
        farmer_code: f?.farmer_code ?? '',
        farmer_name: f?.full_name ?? '',
        farmer_mobile: f?.mobile ?? '',
        farmer_village: f?.village ?? '',
        centre_name: c?.name ?? '',
        centre_code: c?.centre_code ?? '',
      };
    });

    const notifications = (this.assertOk(notifsRes, 'overviewNotifs') ??
      []) as NotificationRecord[];

    return { farmers, centres, schedules, applications, notifications };
  }

  async verifyQrApplicationRecord(applicationId: string) {
    const res = await this.client
      .from('applications')
      .select(
        `
        application_id, token_number, crop_name, quantity_quintals, status,
        allocated_date, arrival_window,
        farmers!inner(full_name),
        centres!inner(name)
      `
      )
      .eq('application_id', applicationId)
      .maybeSingle();

    const row = this.assertOk(res, 'verifyQrApplicationRecord') as Record<
      string,
      unknown
    > | null;
    if (!row) return null;
    const f = unwrapOne(
      row.farmers as Record<string, unknown> | Record<string, unknown>[] | null
    );
    const c = unwrapOne(
      row.centres as Record<string, unknown> | Record<string, unknown>[] | null
    );
    const { farmers: _f, centres: _c, ...rest } = row;
    return {
      ...rest,
      farmer_name: f?.full_name ?? '',
      centre_name: c?.name ?? '',
    };
  }

  async lockApplicationWeighbridge(input: {
    id: number;
    moisture: number;
    netWeight: number;
    qualityGrade: string;
    computeJFormHash: (
      applicationId: string,
      tokenNumber: string,
      moisture: number,
      netWeight: number,
      gradeLabel: string,
      netPayable: number,
      nowIso: string
    ) => string;
  }) {
    const res = await this.client
      .from('applications')
      .select('*')
      .eq('id', input.id)
      .maybeSingle();

    const existing = this.assertOk(
      res,
      'weighbridgeLookup'
    ) as ApplicationRecord | null;
    if (!existing) {
      return { ok: false, errorStatus: 404, errorMessage: 'Application not found.' };
    }
    if (existing.status === 'Cancelled' || existing.status === 'Rejected') {
      return {
        ok: false,
        errorStatus: 409,
        errorMessage: 'Cannot lock weighbridge J-Form for a cancelled or rejected order.',
      };
    }
    if (existing.j_form_locked === 1) {
      return {
        ok: false,
        errorStatus: 409,
        errorMessage: 'Digital J-Form is already locked and tamper-proof.',
      };
    }

    const grossPayable = Math.round(input.netWeight * existing.msp_rate);
    const netPayable = grossPayable - (existing.mandi_fee ?? 0);
    const nowIso = new Date().toISOString();
    const jFormHash = input.computeJFormHash(
      existing.application_id,
      existing.token_number,
      input.moisture,
      input.netWeight,
      input.qualityGrade,
      netPayable,
      nowIso
    );

    const updRes = await this.client
      .from('applications')
      .update({
        moisture_reading: input.moisture,
        net_weight_quintals: input.netWeight,
        quality_grade: input.qualityGrade,
        net_payable: netPayable,
        j_form_locked: 1,
        j_form_hash: jFormHash,
        status: 'Weighment Locked',
        remarks: `Digital J-Form ${jFormHash} locked: ${input.netWeight} Qtls @ ${input.moisture}% moisture (${input.qualityGrade}).`,
        updated_at: nowIso,
      })
      .eq('id', input.id);
    this.assertOk(updRes, 'weighbridgeUpdate');

    await this.client.from('notifications').insert({
      category: 'Token Confirmation',
      title: `Digital J-Form Locked (${existing.token_number})`,
      message: `Electronic weighbridge recorded ${input.netWeight} Qtls at ${input.moisture}% moisture (${input.qualityGrade}). Net payable: ₹${netPayable.toLocaleString('en-IN')}. Slip Hash: ${jFormHash}.`,
      target_farmer_id: existing.farmer_id,
      created_at: nowIso,
    });

    return {
      ok: true,
      jFormHash,
      netPayable,
      qualityGrade: input.qualityGrade,
    };
  }

  async updateScheduleWeather(
    id: number,
    weatherRisk: 'Clear' | 'Rain Alert',
    rainProbability: number,
    updatedBy = 'Authorized Admin'
  ) {
    const nowIso = new Date().toISOString();
    const res = await this.client
      .from('schedules')
      .update({
        weather_risk: weatherRisk,
        rain_probability: rainProbability,
        data_source: 'verified_admin',
        updated_by: updatedBy,
        updated_at: nowIso,
      })
      .eq('id', id);
    this.assertOk(res, 'updateScheduleWeather');
    const summary = `Weather advisory updated to ${weatherRisk} (${rainProbability}%).`;
    await this.client.from('notifications').insert({
      category: 'Weather & Date Update',
      title: weatherRisk === 'Rain Alert' ? 'Mandi Rain Alert Issued' : 'Mandi Weather Cleared',
      message: summary,
      target_farmer_id: null,
      created_at: nowIso,
    });
    return { summary };
  }

  async createCentre(input: {
    centreCode: string;
    name: string;
    village: string;
    district: string;
    state: string;
    contactPhone: string;
    createdAt: string;
  }) {
    const res = await this.client
      .from('centres')
      .insert({
        centre_code: input.centreCode,
        name: input.name,
        village: input.village,
        district: input.district,
        state: input.state,
        contact_phone: input.contactPhone,
        created_at: input.createdAt,
      })
      .select('*')
      .single();

    if (res.error) {
      if (res.error.code === '23505') {
        return {
          errorStatus: 409,
          errorMessage: 'A centre with this code already exists.',
        };
      }
      this.assertOk(res, 'createCentre');
    }

    return { centre: res.data as CentreRecord };
  }

  async updateCentre(
    id: number,
    updates: {
      centreCode?: string;
      name?: string;
      village?: string;
      district?: string;
      state?: string;
      contactPhone?: string;
      updatedBy?: string;
    }
  ) {
    const existingRes = await this.client
      .from('centres')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    const existing = this.assertOk(existingRes, 'updateCentreLookup') as CentreRecord | null;
    if (!existing) {
      return { errorStatus: 404, errorMessage: 'Procurement centre not found.' };
    }
    const nextName = updates.name ?? existing.name;
    const nextDistrict = updates.district ?? existing.district;
    const nowIso = new Date().toISOString();
    const updRes = await this.client
      .from('centres')
      .update({
        centre_code: updates.centreCode ?? existing.centre_code,
        name: nextName,
        village: updates.village ?? existing.village,
        district: nextDistrict,
        state: updates.state ?? existing.state,
        contact_phone: updates.contactPhone ?? existing.contact_phone,
      })
      .eq('id', id)
      .select('*')
      .single();
    if (updRes.error?.code === '23505') {
      return { errorStatus: 409, errorMessage: 'A centre with this code already exists.' };
    }
    const centre = this.assertOk(updRes, 'updateCentre') as CentreRecord;
    const summary = `Centre details updated for ${nextName} (${nextDistrict}).`;
    await this.client
      .from('schedules')
      .update({ updated_at: nowIso, updated_by: updates.updatedBy ?? 'Authorized Admin', data_source: 'verified_admin' })
      .eq('centre_id', id);
    await this.client.from('notifications').insert({
      category: 'Centre Guidelines',
      title: `Centre Details Updated: ${nextName}`,
      message: summary,
      target_farmer_id: null,
      created_at: nowIso,
    });
    return { centre, summary };
  }

  async createSchedule(input: {
    centreId: number;
    cropName: string;
    mspRate: number;
    startDate: string;
    lastDate: string;
    timings?: string;
    targetQuantityQtls?: number;
    procuredQuantityQtls?: number;
    totalSlots: number;
    status: string;
    changeNote?: string;
    updatedBy?: string;
    createdAt: string;
  }): Promise<{ schedule: ScheduleRecord; summary: string }> {
    const timings = input.timings?.trim() || '08:00 AM – 05:00 PM';
    const targetQty = input.targetQuantityQtls && input.targetQuantityQtls > 0 ? input.targetQuantityQtls : input.totalSlots * 25;
    const updatedBy = input.updatedBy ?? 'Authorized Admin';
    const res = await this.client
      .from('schedules')
      .insert({
        centre_id: input.centreId,
        crop_name: input.cropName,
        msp_rate: input.mspRate,
        start_date: input.startDate,
        last_date: input.lastDate,
        timings,
        target_quantity_qtls: targetQty,
        procured_quantity_qtls: input.procuredQuantityQtls ?? 0,
        total_slots: input.totalSlots,
        available_slots: input.totalSlots,
        status: input.status,
        data_source: 'verified_admin',
        updated_by: updatedBy,
        change_note: input.changeNote?.trim() || null,
        updated_at: input.createdAt,
        created_at: input.createdAt,
      })
      .select('*')
      .single();

    const schedule = this.assertOk(res, 'createSchedule') as ScheduleRecord;
    const summary = `New ${input.status} schedule published for ${input.cropName}: ${input.startDate} to ${input.lastDate} (${timings}), ${input.totalSlots} slots, target ${targetQty} Qtls.`;
    await this.client.from('notifications').insert({
      category: 'New Schedule',
      title: `New Schedule: ${input.cropName}`,
      message: summary,
      target_farmer_id: null,
      created_at: input.createdAt,
    });
    return { schedule, summary };
  }

  async updateSchedule(
    id: number,
    updates: {
      centreId?: number;
      cropName?: string;
      mspRate?: number;
      startDate?: string;
      lastDate?: string;
      timings?: string;
      targetQuantityQtls?: number;
      procuredQuantityQtls?: number;
      totalSlots?: number;
      availableSlots?: number;
      status?: string;
      changeNote?: string;
      updatedBy?: string;
    }
  ) {
    const existingRes = await this.client
      .from('schedules')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    const existing = this.assertOk(
      existingRes,
      'updateScheduleLookup'
    ) as ScheduleRecord | null;
    if (!existing) {
      return { errorStatus: 404, errorMessage: 'Schedule not found.' };
    }

    const nextCentreId = updates.centreId ?? existing.centre_id;
    const nextCrop = updates.cropName ?? existing.crop_name;
    const nextMsp = updates.mspRate ?? existing.msp_rate;
    const nextStart = updates.startDate ?? existing.start_date;
    const nextLast = updates.lastDate ?? existing.last_date;
    const nextTimings = updates.timings?.trim() || existing.timings || '08:00 AM – 05:00 PM';
    const nextTotal = updates.totalSlots ?? existing.total_slots;
    const nextAvail = Math.max(0, Math.min(nextTotal, updates.availableSlots ?? existing.available_slots));
    const nextTargetQty = updates.targetQuantityQtls ?? existing.target_quantity_qtls ?? nextTotal * 25;
    const nextProcuredQty = updates.procuredQuantityQtls ?? existing.procured_quantity_qtls ?? 0;
    const nextStatus = computeScheduleStatus(
      nextAvail,
      nextTotal,
      updates.status
    );
    const updatedBy = updates.updatedBy ?? 'Authorized Admin';
    const nowIso = new Date().toISOString();

    const updRes = await this.client
      .from('schedules')
      .update({
        centre_id: nextCentreId,
        crop_name: nextCrop,
        msp_rate: nextMsp,
        start_date: nextStart,
        last_date: nextLast,
        timings: nextTimings,
        target_quantity_qtls: nextTargetQty,
        procured_quantity_qtls: nextProcuredQty,
        total_slots: nextTotal,
        available_slots: nextAvail,
        status: nextStatus,
        data_source: 'verified_admin',
        updated_by: updatedBy,
        change_note: updates.changeNote?.trim() || null,
        updated_at: nowIso,
      })
      .eq('id', id)
      .select('*')
      .single();

    const schedule = this.assertOk(updRes, 'updateSchedule') as ScheduleRecord;
    const summary = `Updated ${nextCrop} schedule: ${nextStart} to ${nextLast} (${nextTimings}), slots ${nextAvail}/${nextTotal}, status ${nextStatus}.`;
    await this.client.from('notifications').insert({
      category: 'Weather & Date Update',
      title: `Schedule Updated: ${nextCrop}`,
      message: summary,
      target_farmer_id: null,
      created_at: nowIso,
    });
    return { schedule, summary, changedFields: ['updated'] };
  }

  async deleteSchedule(id: number, _updatedBy = 'Authorized Admin') {
    const res = await this.client.from('schedules').delete().eq('id', id);
    this.assertOk(res, 'deleteSchedule');
    return { summary: `Removed procurement schedule #${id}.` };
  }

  async updateApplicationStatus(
    id: number,
    input: { status: string; allocatedDate?: string; remarks?: string }
  ) {
    const existingRes = await this.client
      .from('applications')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    const existing = this.assertOk(
      existingRes,
      'updateAppStatusLookup'
    ) as ApplicationRecord | null;
    if (!existing) {
      return { errorStatus: 404, errorMessage: 'Application not found.' };
    }

    const nextAllocated = input.allocatedDate ?? existing.allocated_date;
    const nextRemarks =
      input.remarks !== undefined ? input.remarks : existing.remarks;
    const nowIso = new Date().toISOString();

    const updRes = await this.client
      .from('applications')
      .update({
        status: input.status,
        allocated_date: nextAllocated,
        remarks: nextRemarks,
        updated_at: nowIso,
      })
      .eq('id', id)
      .select('*')
      .single();

    const application = this.assertOk(
      updRes,
      'updateApplicationStatus'
    ) as ApplicationRecord;

    await this.client.from('notifications').insert({
      category: 'Token Confirmation',
      title: `${existing.application_id} Updated: ${input.status}`,
      message:
        nextRemarks ||
        `Status for token ${existing.token_number} changed to ${input.status}.`,
      target_farmer_id: existing.farmer_id,
      created_at: nowIso,
    });

    return { application };
  }

  async createBroadcastNotification(input: {
    category: string;
    title: string;
    message: string;
    createdAt: string;
  }): Promise<NotificationRecord> {
    const res = await this.client
      .from('notifications')
      .insert({
        category: input.category,
        title: input.title,
        message: input.message,
        target_farmer_id: null,
        created_at: input.createdAt,
      })
      .select('*')
      .single();

    return this.assertOk(
      res,
      'createBroadcastNotification'
    ) as NotificationRecord;
  }
}

function resolveSupabaseConfig(): { url: string; key: string } | null {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  const projectId = process.env.SUPABASE_PROJECT_ID?.trim();
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_API_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim() ||
    '';

  if (!key) return null;

  let resolvedUrl = '';
  if (rawUrl) {
    if (!/^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?(\/.*)?$/.test(rawUrl)) {
      console.error('Invalid SUPABASE_URL format; falling back to SQLite.');
      return null;
    }
    resolvedUrl = rawUrl.replace(/\/+$/, '');
  } else if (projectId) {
    if (!/^[a-z0-9-]+$/i.test(projectId)) {
      console.error(
        'Invalid SUPABASE_PROJECT_ID format; falling back to SQLite.'
      );
      return null;
    }
    resolvedUrl = `https://${projectId}.supabase.co`;
  } else {
    return null;
  }

  return { url: resolvedUrl, key };
}

export function createDataStore(): DataStore {
  const supabaseConfig = resolveSupabaseConfig();
  if (supabaseConfig) {
    console.log(
      `Data store configured for Supabase (${supabaseConfig.url}).`
    );
    return new SupabaseDataStore(supabaseConfig.url, supabaseConfig.key);
  }
  console.log(
    'Supabase secrets not yet configured — using local SQLite (procurement.db) fallback.'
  );
  return new SqliteDataStore();
}

export async function createInitializedDataStore(): Promise<{
  store: DataStore;
  supabaseConfigured: boolean;
  supabaseActive: boolean;
  fallbackReason?: string;
}> {
  const supabaseConfig = resolveSupabaseConfig();
  if (supabaseConfig) {
    const sb = new SupabaseDataStore(supabaseConfig.url, supabaseConfig.key);
    const check = await sb.checkReadyAndSeed();
    if (check.ok) {
      console.log(`Connected live to Supabase (${supabaseConfig.url}).`);
      return {
        store: sb,
        supabaseConfigured: true,
        supabaseActive: true,
      };
    }
    console.warn(
      `Supabase configured (${supabaseConfig.url}) but not active yet: ${check.reason} Using SQLite fallback so the portal stays live.`
    );
    const sqlite = new SqliteDataStore();
    await sqlite.init();
    return {
      store: sqlite,
      supabaseConfigured: true,
      supabaseActive: false,
      fallbackReason: check.reason,
    };
  }

  console.log(
    'Supabase secrets not yet configured — using local SQLite (procurement.db) fallback.'
  );
  const sqlite = new SqliteDataStore();
  await sqlite.init();
  return {
    store: sqlite,
    supabaseConfigured: false,
    supabaseActive: false,
  };
}

