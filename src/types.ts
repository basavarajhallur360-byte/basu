export type RouteView =
  | 'home'
  | 'mandi-3d'
  | 'schedules'
  | 'store'
  | 'queues'
  | 'locator'
  | 'market'
  | 'apply'
  | 'tracker'
  | 'notifications'
  | 'about'
  | 'register'
  | 'login'
  | 'forgot-password'
  | 'dashboard';

export type LanguageCode = 'en' | 'hi' | 'kn' | 'mr' | 'pa';

export type IndianState =
  | 'Andhra Pradesh'
  | 'Arunachal Pradesh'
  | 'Assam'
  | 'Bihar'
  | 'Chhattisgarh'
  | 'Goa'
  | 'Gujarat'
  | 'Haryana'
  | 'Himachal Pradesh'
  | 'Jharkhand'
  | 'Karnataka'
  | 'Kerala'
  | 'Madhya Pradesh'
  | 'Maharashtra'
  | 'Manipur'
  | 'Meghalaya'
  | 'Mizoram'
  | 'Nagaland'
  | 'Odisha'
  | 'Punjab'
  | 'Rajasthan'
  | 'Sikkim'
  | 'Tamil Nadu'
  | 'Telangana'
  | 'Tripura'
  | 'Uttar Pradesh'
  | 'Uttarakhand'
  | 'West Bengal'
  | 'Andaman and Nicobar Islands'
  | 'Chandigarh'
  | 'Dadra and Nagar Haveli and Daman and Diu'
  | 'Delhi'
  | 'Jammu and Kashmir'
  | 'Ladakh'
  | 'Lakshadweep'
  | 'Puducherry';

export type CropType =
  | 'Wheat (Sharbati)'
  | 'Paddy (Basmati)'
  | 'Soybean (Yellow)'
  | 'Maize (Yellow)'
  | 'Mustard (Rapeseed)'
  | 'Ragi (Finger Millet)'
  | 'Jowar (Sorghum)'
  | 'Tur / Arhar (Pigeon Pea)'
  | 'Moong (Green Gram)'
  | 'Chana (Bengal Gram)'
  | 'Groundnut (Peanut)'
  | 'Cotton (Medium Staple)'
  | 'Sunflower Seed'
  | 'Sugarcane';

export type ScheduleStatus =
  | 'Scheduled'
  | 'Open'
  | 'Filling Fast'
  | 'Slots Full'
  | 'Delayed'
  | 'Completed'
  | 'Closed';

export type CrowdLevel = 'Green' | 'Amber' | 'Red';

export type ApplicationStatus =
  | 'Application Submitted'
  | 'Under Verification'
  | 'Approved'
  | 'Scheduled'
  | 'Weighment Locked'
  | 'Quality Approved'
  | 'Payment Sanctioned'
  | 'Credited via DBT/UPI'
  | 'Rejected'
  | 'Cancelled';

export type PaymentStatus = 'Pending' | 'Processing' | 'Completed' | 'Cancelled';

export type QueueStatus = 'Active' | 'Busy' | 'Paused' | 'Closed';

export type NotificationCategory =
  | 'New Schedule'
  | 'Weather & Date Update'
  | 'Token Confirmation'
  | 'Centre Guidelines';

export interface CropRate {
  crop: CropType;
  mspPerQuintal: number;
  maxMoisturePercent: number;
  season: string;
}

export interface FarmerProfile {
  id: number;
  farmer_code: string;
  full_name: string;
  mobile: string;
  village: string;
  taluka?: string;
  district: string;
  state: IndianState;
  govt_id_masked: string | null;
  land_area_acres: number;
  main_crop: CropType;
  created_at: string;
}

export interface ProcurementCentre {
  id: number;
  centre_code: string;
  name: string;
  village: string;
  district: string;
  state: string;
  contact_phone: string;
  latitude?: number;
  longitude?: number;
  created_at: string;
}

export interface AlternateMandiOption {
  schedule_id: number;
  centre_name: string;
  centre_code: string;
  district: string;
  distance_km: number;
  available_slots: number;
  msp_rate: number;
}

export interface ProcurementScheduleItem {
  id: number;
  centre_id: number;
  crop_name: CropType | string;
  msp_rate: number;
  start_date: string;
  last_date: string;
  timings?: string;
  target_quantity_qtls?: number;
  procured_quantity_qtls?: number;
  total_slots: number;
  available_slots: number;
  status: ScheduleStatus;
  weather_risk: 'Clear' | 'Rain Alert' | string;
  rain_probability: number;
  data_source?: 'demonstration' | 'verified_admin' | string;
  updated_by?: string;
  change_note?: string | null;
  updated_at?: string;
  crowd_level: CrowdLevel;
  crowd_label: string;
  wait_minutes: number;
  suggested_window: string;
  nearby_alternates?: AlternateMandiOption[];
  centre_code: string;
  centre_name: string;
  village: string;
  district: string;
  state: string;
  contact_phone?: string;
}

export interface ScheduleUpdateHistoryItem {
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

export interface LiveScheduleEvent {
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

export interface MandiQueueItem {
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
  queue_status: QueueStatus;
  open_slots: number;
  total_slots: number;
  updated_at: string;
}

export interface SmsLogItem {
  id: number;
  farmer_id: number | null;
  mobile: string;
  channel: 'SMS' | 'WhatsApp' | 'In-App' | string;
  event_type: string;
  message: string;
  delivery_status: string;
  created_at: string;
}

export interface AdminDetailedAnalytics {
  farmersCount: number;
  centresCount: number;
  activeSchedulesCount: number;
  smsSentCount: number;
  totalApplications: number;
  completedApplications: number;
  cancelledApplications: number;
  totalQuintals: number;
  totalPayoutInr: number;
  paymentBreakdown: {
    pendingCount: number;
    pendingAmount: number;
    processingCount: number;
    processingAmount: number;
    completedCount: number;
    completedAmount: number;
  };
  queueSummary: {
    totalWaiting: number;
    totalServedToday: number;
    totalActiveCounters: number;
    totalMandisTracked: number;
  };
  cropStats: {
    crop_name: string;
    avg_msp: number;
    total_slots: number;
    available_slots: number;
    booked_slots: number;
    procured_qtls: number;
    target_qtls: number;
  }[];
  districtStats: {
    district: string;
    state: string;
    centres: number;
    total_slots: number;
    open_slots: number;
    booked_slots: number;
  }[];
}

export interface MarketRateRecord {
  id: string;
  commodity: string;
  state: string;
  district: string;
  market: string;
  variety: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  mspRate: number | null;
  arrivalTonnes: number;
  dailyChangePct: number;
  maxMoisturePercent: number | null;
  season: string;
  arrivalDate: string;
  trend7d: { day: string; price: number }[];
  recommendation: 'Sell in Open Market' | 'Sell at Govt MSP' | 'Store / Wait';
  advice: string;
  source: string;
}

export interface LiveMarketResponse {
  source: string;
  apiConfigured: boolean;
  lastUpdated: string;
  totalRecords: number;
  records: MarketRateRecord[];
  summary: {
    avgModalPrice: number;
    highestCrop: { commodity: string; modalPrice: number } | null;
    lowestCrop: { commodity: string; modalPrice: number } | null;
    aboveMspCount: number;
    belowMspCount: number;
    totalArrivalTonnes: number;
  };
}

export type CropStoreCategory =
  | 'All'
  | 'Cereals & Millets'
  | 'Pulses'
  | 'Oilseeds'
  | 'Cash Crops'
  | 'Spices & Plantation'
  | 'Fruits & Vegetables';

export interface OrderBagItem {
  id: string;
  commodity: string;
  category: Exclude<CropStoreCategory, 'All'>;
  variety: string;
  state: string;
  district: string;
  market: string;
  modalPrice: number;
  mspRate: number | null;
  quantityQtl: number;
  imageUrl: string;
  season: string;
  maxMoisturePercent: number | null;
}

export interface ProcurementApplication {
  id?: number;
  application_id: string;
  token_number: string;
  farmer_id?: number;
  schedule_id?: number;
  centre_id?: number;
  crop_name: string;
  quantity_quintals: number;
  msp_rate: number;
  estimated_payout: number;
  preferred_date: string;
  allocated_date: string | null;
  vehicle_number: string;
  status: ApplicationStatus;
  remarks: string | null;
  arrival_window?: string | null;
  moisture_reading?: number | null;
  net_weight_quintals?: number | null;
  quality_grade?: string | null;
  mandi_fee?: number | null;
  net_payable?: number | null;
  j_form_locked?: number;
  j_form_hash?: string | null;
  payment_status?: PaymentStatus;
  payment_ref?: string | null;
  payment_updated_at?: string | null;
  taluka?: string | null;
  booking_latitude?: number | null;
  booking_longitude?: number | null;
  booking_location_label?: string | null;
  cancellation_reason?: string | null;
  tractor_pool_joined?: number;
  ivr_alerts_enabled?: number;
  offline_qr_payload?: string | null;
  weather_risk?: string;
  rain_probability?: number;
  schedule_start_date?: string;
  schedule_last_date?: string;
  created_at: string;
  updated_at: string;
  farmer_code?: string;
  farmer_name?: string;
  farmer_mobile?: string;
  farmer_village?: string;
  farmer_district?: string;
  farmer_state?: string;
  centre_code?: string;
  centre_name?: string;
  centre_district?: string;
  centre_state?: string;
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

export interface WarehouseItem {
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
}

export interface WarehouseBooking {
  id: number;
  enwr_number: string;
  farmer_id: number;
  warehouse_id: number;
  warehouse_name?: string;
  warehouse_code?: string;
  warehouse_district?: string;
  crop_name: string;
  quantity_quintals: number;
  duration_months: number;
  estimated_storage_fee: number;
  estimated_pledge_loan: number;
  deposit_date: string;
  status: string;
  qr_payload: string;
  created_at: string;
}

export interface PortalNotification {
  id: number;
  category: NotificationCategory;
  title: string;
  message: string;
  target_farmer_id: number | null;
  created_at: string;
}

export interface GrainGradeAssessment {
  brokenGrainPercent: number;
  discolorationPercent: number;
  foreignMatterPercent: number;
  meetsFaqNorms: boolean;
  estimatedGrade: string;
  summary: string;
  recommendations: string[];
}

export interface PortalAnalytics {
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
}

