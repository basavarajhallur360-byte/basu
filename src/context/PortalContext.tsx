import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { TRANSLATIONS, TranslationBundle } from '../i18n/translations';
import {
  FarmerProfile,
  LanguageCode,
  LiveScheduleEvent,
  MandiQueueItem,
  OrderBagItem,
  PortalAnalytics,
  PortalNotification,
  ProcurementApplication,
  ProcurementScheduleItem,
  RouteView,
  ScheduleUpdateHistoryItem,
} from '../types';

export type LiveConnectionStatus = 'live' | 'reconnecting' | 'offline';

export interface DetectedUserLocation {
  lat: number;
  lng: number;
  label: string;
  city?: string;
  state?: string;
  updatedAt: string;
}

interface PortalContextValue {
  route: RouteView;
  navigate: (view: RouteView) => void;
  canGoBack: boolean;
  canGoForward: boolean;
  previousRoute: RouteView | null;
  nextRoute: RouteView | null;
  goBack: () => void;
  goForward: () => void;
  userLocation: DetectedUserLocation | null;
  detectingLocation: boolean;
  locationError: string | null;
  detectUserLocation: () => void;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: TranslationBundle;

  farmerToken: string | null;
  currentFarmer: FarmerProfile | null;
  adminToken: string | null;

  schedules: ProcurementScheduleItem[];
  queues: MandiQueueItem[];
  scheduleHistory: ScheduleUpdateHistoryItem[];
  notifications: PortalNotification[];
  analytics: PortalAnalytics | null;
  loadingSchedules: boolean;
  liveStatus: LiveConnectionStatus;
  lastSyncedAt: string | null;
  liveToast: LiveScheduleEvent | null;
  dismissLiveToast: () => void;
  refreshSchedules: (opts?: { silent?: boolean }) => Promise<void>;
  refreshQueues: () => Promise<void>;
  refreshScheduleHistory: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  refreshAnalytics: () => Promise<void>;

  setFarmerSession: (token: string, farmer: FarmerProfile) => void;
  logoutFarmer: () => void;
  setAdminSession: (token: string) => void;
  logoutAdmin: () => void;

  selectedScheduleIdForApply: number | null;
  setSelectedScheduleIdForApply: (id: number | null) => void;
  selectedTrackerQuery: string;
  setSelectedTrackerQuery: (query: string) => void;

  orderBag: OrderBagItem[];
  isBagOpen: boolean;
  openBag: () => void;
  closeBag: () => void;
  addToBag: (item: OrderBagItem) => void;
  updateBagQty: (id: string, quantityQtl: number) => void;
  removeFromBag: (id: string) => void;
  clearBag: () => void;
  bagTotalQtl: number;
  bagTotalValue: number;
}

const PortalContext = createContext<PortalContextValue | null>(null);

export const PortalProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [route, setRoute] = useState<RouteView>('login');
  const [language, setLanguage] = useState<LanguageCode>('en');

  // Security: auth tokens live strictly in JS/React memory (never localStorage/sessionStorage)
  const [farmerToken, setFarmerToken] = useState<string | null>(null);
  const [currentFarmer, setCurrentFarmer] = useState<FarmerProfile | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const [schedules, setSchedules] = useState<ProcurementScheduleItem[]>([]);
  const [queues, setQueues] = useState<MandiQueueItem[]>([]);
  const [scheduleHistory, setScheduleHistory] = useState<
    ScheduleUpdateHistoryItem[]
  >([]);
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [analytics, setAnalytics] = useState<PortalAnalytics | null>(null);
  const [loadingSchedules, setLoadingSchedules] = useState<boolean>(true);
  const [liveStatus, setLiveStatus] =
    useState<LiveConnectionStatus>('reconnecting');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [liveToast, setLiveToast] = useState<LiveScheduleEvent | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const hasConnectedOnceRef = useRef<boolean>(false);

  const [selectedScheduleIdForApply, setSelectedScheduleIdForApply] = useState<
    number | null
  >(null);
  const [selectedTrackerQuery, setSelectedTrackerQuery] = useState<string>('');
  const [orderBag, setOrderBag] = useState<OrderBagItem[]>([]);
  const [isBagOpen, setIsBagOpen] = useState<boolean>(false);

  const [routeHistory, setRouteHistory] = useState<RouteView[]>(['login']);
  const [historyIndex, setHistoryIndex] = useState<number>(0);
  const routeRef = useRef<RouteView>('login');
  const historyRef = useRef<RouteView[]>(['login']);
  const historyIndexRef = useRef<number>(0);
  const [userLocation, setUserLocation] = useState<DetectedUserLocation | null>(null);
  const [detectingLocation, setDetectingLocation] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const navigate = useCallback((view: RouteView) => {
    if (routeRef.current === view) return;
    const nextHist = [...historyRef.current.slice(0, historyIndexRef.current + 1), view];
    const nextIdx = nextHist.length - 1;
    routeRef.current = view;
    historyRef.current = nextHist;
    historyIndexRef.current = nextIdx;
    setRoute(view);
    setRouteHistory(nextHist);
    setHistoryIndex(nextIdx);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < routeHistory.length - 1;
  const previousRoute = canGoBack ? routeHistory[historyIndex - 1] : null;
  const nextRoute = canGoForward ? routeHistory[historyIndex + 1] : null;

  const goBack = useCallback(() => {
    if (historyIndexRef.current <= 0) return;
    const targetIdx = historyIndexRef.current - 1;
    const targetView = historyRef.current[targetIdx];
    historyIndexRef.current = targetIdx;
    routeRef.current = targetView;
    setHistoryIndex(targetIdx);
    setRoute(targetView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const goForward = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    const targetIdx = historyIndexRef.current + 1;
    const targetView = historyRef.current[targetIdx];
    historyIndexRef.current = targetIdx;
    routeRef.current = targetView;
    setHistoryIndex(targetIdx);
    setRoute(targetView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const detectUserLocation = useCallback(() => {
    setLocationError(null);
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setLocationError('GPS not supported in this browser.');
      return;
    }
    setDetectingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let label = `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
        let city: string | undefined;
        let state: string | undefined;
        try {
          const ctrl = new AbortController();
          const timer = window.setTimeout(() => ctrl.abort(), 3500);
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
            { signal: ctrl.signal }
          );
          window.clearTimeout(timer);
          if (geoRes.ok) {
            const data = (await geoRes.json()) as {
              address?: {
                city?: string;
                town?: string;
                village?: string;
                county?: string;
                state_district?: string;
                state?: string;
              };
              display_name?: string;
            };
            const addr = data.address;
            city = addr?.city || addr?.town || addr?.village || addr?.state_district || addr?.county;
            state = addr?.state;
            if (city && state) {
              label = `${city}, ${state}`;
            } else if (data.display_name) {
              label = data.display_name.split(',').slice(0, 2).join(', ');
            }
          }
        } catch {
          // Keep coordinate fallback
        }
        setUserLocation({
          lat,
          lng,
          label,
          city,
          state,
          updatedAt: new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        });
        setDetectingLocation(false);
      },
      () => {
        setLocationError('Location blocked');
        setDetectingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 }
    );
  }, []);

  const dismissLiveToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setLiveToast(null);
  }, []);

  const showLiveToast = useCallback((evt: LiveScheduleEvent) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setLiveToast(evt);
    toastTimerRef.current = window.setTimeout(() => {
      setLiveToast(null);
      toastTimerRef.current = null;
    }, 7500);
  }, []);

  const refreshAnalytics = useCallback(async () => {
    try {
      const res = await fetch('/api/analytics');
      if (res.ok) {
        const data = (await res.json()) as { analytics: PortalAnalytics };
        setAnalytics(data.analytics);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const refreshScheduleHistory = useCallback(async () => {
    try {
      const res = await fetch('/api/schedules/history?limit=40');
      if (res.ok) {
        const data = (await res.json()) as {
          history: ScheduleUpdateHistoryItem[];
        };
        setScheduleHistory(data.history);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const refreshQueues = useCallback(async () => {
    try {
      const res = await fetch('/api/queues');
      if (res.ok) {
        const data = (await res.json()) as { queues: MandiQueueItem[] };
        setQueues(data.queues);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const refreshSchedules = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) {
        setLoadingSchedules(true);
      }
      try {
        let res: Response | null = null;
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            res = await fetch('/api/schedules');
            break;
          } catch (err) {
            if (attempt === 0) {
              await new Promise((resolve) => window.setTimeout(resolve, 600));
            } else {
              throw err;
            }
          }
        }
        if (res && res.ok) {
          const data = (await res.json()) as {
            schedules: ProcurementScheduleItem[];
            serverTime?: string;
          };
          setSchedules(data.schedules);
          setLastSyncedAt(data.serverTime ?? new Date().toISOString());
        }
        void refreshAnalytics();
      } catch {
        // Ignore transient network errors (SSE & manual refresh will resync)
      } finally {
        if (!opts?.silent) {
          setLoadingSchedules(false);
        }
      }
    },
    [refreshAnalytics]
  );

  const refreshNotifications = useCallback(async () => {
    const activeToken = adminToken || farmerToken;
    try {
      const res = await fetch('/api/notifications', {
        headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : {},
      });
      if (res.ok) {
        const data = (await res.json()) as {
          notifications: PortalNotification[];
        };
        setNotifications(data.notifications);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [adminToken, farmerToken]);

  useEffect(() => {
    void refreshSchedules();
    void refreshScheduleHistory();
    void refreshQueues();
  }, [refreshSchedules, refreshScheduleHistory, refreshQueues]);

  useEffect(() => {
    void refreshNotifications();
  }, [refreshNotifications]);

  // Real-time Server-Sent Events subscription for instant schedule & centre updates
  useEffect(() => {
    if (typeof window === 'undefined' || !('EventSource' in window)) {
      setLiveStatus('offline');
      return;
    }

    const es = new EventSource('/api/events/schedules');

    const handleLivePayload = (event: MessageEvent) => {
      try {
        const parsed = JSON.parse(event.data) as LiveScheduleEvent;
        if (parsed.type === 'connected') {
          setLiveStatus('live');
          if (hasConnectedOnceRef.current) {
            void refreshSchedules({ silent: true });
            void refreshScheduleHistory();
            void refreshQueues();
            void refreshNotifications();
          }
          hasConnectedOnceRef.current = true;
          return;
        }
        setLastSyncedAt(parsed.timestamp ?? new Date().toISOString());
        if (parsed.type === 'queue:updated') {
          void refreshQueues();
        } else if (parsed.type === 'payment:updated') {
          void refreshNotifications();
        } else {
          void refreshSchedules({ silent: true });
          void refreshScheduleHistory();
          void refreshQueues();
          void refreshNotifications();
        }
        showLiveToast(parsed);
      } catch {
        // Ignore malformed event frames
      }
    };

    es.onopen = () => {
      setLiveStatus('live');
    };

    es.onerror = () => {
      setLiveStatus(
        es.readyState === EventSource.CLOSED ? 'offline' : 'reconnecting'
      );
    };

    es.addEventListener('connected', handleLivePayload);
    es.addEventListener('schedule:updated', handleLivePayload);
    es.addEventListener('centre:updated', handleLivePayload);
    es.addEventListener('notification:created', handleLivePayload);
    es.addEventListener('queue:updated', handleLivePayload);
    es.addEventListener('payment:updated', handleLivePayload);

    return () => {
      es.close();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [
    refreshSchedules,
    refreshScheduleHistory,
    refreshQueues,
    refreshNotifications,
    showLiveToast,
  ]);

  const setFarmerSession = useCallback(
    (token: string, farmer: FarmerProfile) => {
      setFarmerToken(token);
      setCurrentFarmer(farmer);
    },
    []
  );

  const logoutFarmer = useCallback(() => {
    setFarmerToken(null);
    setCurrentFarmer(null);
    setRoute('login');
  }, []);

  const setAdminSession = useCallback((token: string) => {
    setAdminToken(token);
  }, []);

  const logoutAdmin = useCallback(() => {
    setAdminToken(null);
    setRoute('home');
  }, []);

  const openBag = useCallback(() => setIsBagOpen(true), []);
  const closeBag = useCallback(() => setIsBagOpen(false), []);

  const addToBag = useCallback((item: OrderBagItem) => {
    setOrderBag((prev) => {
      const existing = prev.find((p) => p.id === item.id);
      if (existing) {
        return prev.map((p) =>
          p.id === item.id
            ? { ...p, quantityQtl: Math.min(500, p.quantityQtl + item.quantityQtl) }
            : p
        );
      }
      return [...prev, item];
    });
  }, []);

  const updateBagQty = useCallback((id: string, quantityQtl: number) => {
    const clamped = Math.max(1, Math.min(500, Math.round(quantityQtl)));
    setOrderBag((prev) =>
      prev.map((p) => (p.id === id ? { ...p, quantityQtl: clamped } : p))
    );
  }, []);

  const removeFromBag = useCallback((id: string) => {
    setOrderBag((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const clearBag = useCallback(() => {
    setOrderBag([]);
  }, []);

  const bagTotalQtl = orderBag.reduce((sum, item) => sum + item.quantityQtl, 0);
  const bagTotalValue = orderBag.reduce(
    (sum, item) => sum + item.quantityQtl * (item.mspRate ?? item.modalPrice),
    0
  );

  return (
    <PortalContext.Provider
      value={{
        route,
        navigate,
        canGoBack,
        canGoForward,
        previousRoute,
        nextRoute,
        goBack,
        goForward,
        userLocation,
        detectingLocation,
        locationError,
        detectUserLocation,
        language,
        setLanguage,
        t: TRANSLATIONS[language],
        farmerToken,
        currentFarmer,
        adminToken,
        schedules,
        queues,
        scheduleHistory,
        notifications,
        analytics,
        loadingSchedules,
        liveStatus,
        lastSyncedAt,
        liveToast,
        dismissLiveToast,
        refreshSchedules,
        refreshQueues,
        refreshScheduleHistory,
        refreshNotifications,
        refreshAnalytics,
        setFarmerSession,
        logoutFarmer,
        setAdminSession,
        logoutAdmin,
        selectedScheduleIdForApply,
        setSelectedScheduleIdForApply,
        selectedTrackerQuery,
        setSelectedTrackerQuery,
        orderBag,
        isBagOpen,
        openBag,
        closeBag,
        addToBag,
        updateBagQty,
        removeFromBag,
        clearBag,
        bagTotalQtl,
        bagTotalValue,
      }}
    >
      {children}
    </PortalContext.Provider>
  );
};

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) {
    throw new Error('usePortal must be used within a PortalProvider');
  }
  return ctx;
}

export type { ProcurementApplication };
