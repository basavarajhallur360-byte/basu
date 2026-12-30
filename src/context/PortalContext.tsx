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
  PortalAnalytics,
  PortalNotification,
  ProcurementApplication,
  ProcurementScheduleItem,
  RouteView,
  ScheduleUpdateHistoryItem,
} from '../types';

export type LiveConnectionStatus = 'live' | 'reconnecting' | 'offline';

interface PortalContextValue {
  route: RouteView;
  navigate: (view: RouteView) => void;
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

  const navigate = useCallback((view: RouteView) => {
    setRoute(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
        const res = await fetch('/api/schedules');
        if (res.ok) {
          const data = (await res.json()) as {
            schedules: ProcurementScheduleItem[];
            serverTime?: string;
          };
          setSchedules(data.schedules);
          setLastSyncedAt(data.serverTime ?? new Date().toISOString());
        }
        void refreshAnalytics();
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

  return (
    <PortalContext.Provider
      value={{
        route,
        navigate,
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
