import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { usePortal } from '../context/PortalContext';
import { translateStatus } from '../i18n/translations';
import { MandiQueueItem } from '../types';

function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

const DEFAULT_CENTER: [number, number] = [14.5, 75.7]; // Central Karnataka

export const CentreLocatorView: React.FC = () => {
  const {
    queues,
    schedules,
    currentFarmer,
    language,
    t,
    navigate,
    setSelectedScheduleIdForApply,
  } = usePortal();

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);

  const [stateFilter, setStateFilter] = useState<string>('Karnataka');
  const [districtFilter, setDistrictFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [maxRadiusKm, setMaxRadiusKm] = useState<number>(0);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [selectedCentreId, setSelectedCentreId] = useState<number | null>(null);

  const states = useMemo(
    () => Array.from(new Set(queues.map((q) => q.state))).sort(),
    [queues]
  );

  const districts = useMemo(
    () =>
      Array.from(
        new Set(
          queues
            .filter((q) => stateFilter === 'All' || q.state === stateFilter)
            .map((q) => q.district)
        )
      ).sort(),
    [queues, stateFilter]
  );

  const enrichedCentres = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    const list = queues
      .filter((c) => c.latitude !== null && c.longitude !== null)
      .filter((c) => stateFilter === 'All' || c.state === stateFilter)
      .filter((c) => districtFilter === 'All' || c.district === districtFilter)
      .filter((c) => {
        if (!qLower) return true;
        return `${c.centre_name} ${c.centre_code} ${c.village} ${c.district} ${c.state}`
          .toLowerCase()
          .includes(qLower);
      })
      .map((c) => {
        const distanceKm =
          userCoords && c.latitude !== null && c.longitude !== null
            ? haversineDistanceKm(
                userCoords.lat,
                userCoords.lng,
                c.latitude,
                c.longitude
              )
            : null;
        return { ...c, distanceKm };
      })
      .filter((c) => {
        if (maxRadiusKm > 0 && c.distanceKm !== null) {
          return c.distanceKm <= maxRadiusKm;
        }
        return true;
      });

    if (userCoords) {
      list.sort(
        (a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999)
      );
    }
    return list;
  }, [queues, stateFilter, districtFilter, searchQuery, userCoords, maxRadiusKm]);

  const selectedCentre: (MandiQueueItem & { distanceKm: number | null }) | null =
    useMemo(() => {
      if (!selectedCentreId) return enrichedCentres[0] ?? null;
      return (
        enrichedCentres.find((c) => c.centre_id === selectedCentreId) ??
        enrichedCentres[0] ??
        null
      );
    }, [enrichedCentres, selectedCentreId]);

  const handleUseMyLocation = () => {
    setGeoMessage('Detecting your current location...');
    if (!('geolocation' in navigator)) {
      setGeoMessage(
        'Location services are unavailable in this browser. Showing default Karnataka view.'
      );
      setUserCoords({ lat: 12.9716, lng: 77.5946 });
      setStateFilter('All');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setStateFilter('All');
        setDistrictFilter('All');
        setGeoMessage(
          `Sorted centres by distance from your GPS location (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)}).`
        );
      },
      () => {
        setUserCoords({ lat: 12.9716, lng: 77.5946 });
        setStateFilter('Karnataka');
        setGeoMessage(
          'Location permission declined. Using Bengaluru, Karnataka as reference point to sort distances.'
        );
      },
      { timeout: 6000 }
    );
  };

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: DEFAULT_CENTER,
      zoom: 7,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    markerLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
    };
  }, []);

  // Sync markers whenever filtered centres or user coordinates change
  useEffect(() => {
    const map = mapRef.current;
    const layer = markerLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const boundsPoints: [number, number][] = [];

    if (userCoords) {
      const userPin = L.circleMarker([userCoords.lat, userCoords.lng], {
        radius: 9,
        fillColor: '#FBC02D',
        color: '#261A00',
        weight: 2.5,
        fillOpacity: 1,
      }).bindPopup('<strong>Your Reference Location</strong>');
      userPin.addTo(layer);
      boundsPoints.push([userCoords.lat, userCoords.lng]);
    }

    for (const c of enrichedCentres) {
      if (c.latitude === null || c.longitude === null) continue;
      const isSelected = selectedCentre?.centre_id === c.centre_id;
      const fillColor =
        c.queue_status === 'Closed' || c.open_slots <= 0
          ? '#BA1A1A'
          : c.queue_status === 'Busy'
          ? '#D97706'
          : '#1B5E20';

      const marker = L.circleMarker([c.latitude, c.longitude], {
        radius: isSelected ? 11 : 7.5,
        fillColor,
        color: '#FFFFFF',
        weight: isSelected ? 3 : 2,
        fillOpacity: 0.95,
      });

      const popupEl = document.createElement('div');
      popupEl.style.fontFamily = 'sans-serif';
      popupEl.style.minWidth = '190px';
      const titleEl = document.createElement('div');
      titleEl.style.fontWeight = '700';
      titleEl.style.color = '#00450D';
      titleEl.textContent = c.centre_name;
      const metaEl = document.createElement('div');
      metaEl.style.fontSize = '12px';
      metaEl.style.marginTop = '3px';
      metaEl.textContent = `${c.village}, ${c.district} (${c.centre_code})`;
      const statsEl = document.createElement('div');
      statsEl.style.fontSize = '12px';
      statsEl.style.marginTop = '4px';
      statsEl.textContent = `Queue: ${c.queue_status} · Serving ${c.current_token} · Wait ~${c.estimated_wait_minutes} min · Open Slots: ${c.open_slots}`;
      popupEl.appendChild(titleEl);
      popupEl.appendChild(metaEl);
      popupEl.appendChild(statsEl);

      if (c.distanceKm !== null) {
        const distEl = document.createElement('div');
        distEl.style.fontSize = '12px';
        distEl.style.fontWeight = '600';
        distEl.style.marginTop = '3px';
        distEl.textContent = `Distance: ${c.distanceKm} km`;
        popupEl.appendChild(distEl);
      }

      marker.bindPopup(popupEl);
      marker.on('click', () => {
        setSelectedCentreId(c.centre_id);
      });
      marker.addTo(layer);
      boundsPoints.push([c.latitude, c.longitude]);
    }

    if (boundsPoints.length > 0) {
      map.fitBounds(boundsPoints, { padding: [36, 36], maxZoom: 12 });
    }
  }, [enrichedCentres, userCoords, selectedCentre?.centre_id]);

  const handleBookFromCentre = (centreId: number) => {
    const firstOpen = schedules.find(
      (s) =>
        s.centre_id === centreId &&
        (s.status === 'Open' || s.status === 'Filling Fast') &&
        s.available_slots > 0
    );
    if (firstOpen) {
      setSelectedScheduleIdForApply(firstOpen.id);
    }
    navigate(currentFarmer ? 'apply' : 'login');
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-5">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-light-outline-variant pb-4">
          <div>
            <h1 className="font-headline text-[24px] md:text-[32px] font-bold text-light-on-surface">
              {t.locatorTitle}
            </h1>
            <p className="font-body text-[15px] text-light-on-surface-variant mt-1">
              Locate nearby APMC &amp; MSP procurement centres on the OpenStreetMap view, check live queue wait times, and book directly.
            </p>
          </div>
          <button
            type="button"
            onClick={handleUseMyLocation}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:bg-forest-emerald whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              my_location
            </span>
            <span>Use My Location</span>
          </button>
        </header>

        {geoMessage && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[13px] text-emerald-950 font-medium">
            {geoMessage}
          </div>
        )}

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search centre, town, district..."
            className="min-h-[44px] rounded-md border border-light-outline bg-white px-3.5 text-[14px]"
          />
          <select
            aria-label="Filter State"
            value={stateFilter}
            onChange={(e) => {
              setStateFilter(e.target.value);
              setDistrictFilter('All');
            }}
            className="min-h-[44px] rounded-md border border-light-outline bg-white px-3.5 text-[14px]"
          >
            <option value="All">All States</option>
            {states.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter District"
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            className="min-h-[44px] rounded-md border border-light-outline bg-white px-3.5 text-[14px]"
          >
            <option value="All">All Districts ({districts.length})</option>
            {districts.map((dist) => (
              <option key={dist} value={dist}>
                {dist}
              </option>
            ))}
          </select>
          <select
            aria-label="Max Distance"
            value={maxRadiusKm}
            onChange={(e) => setMaxRadiusKm(Number(e.target.value))}
            disabled={!userCoords}
            className="min-h-[44px] rounded-md border border-light-outline bg-white px-3.5 text-[14px] disabled:opacity-60"
          >
            <option value={0}>Any Distance</option>
            <option value={25}>Within 25 km</option>
            <option value={75}>Within 75 km</option>
            <option value={150}>Within 150 km</option>
            <option value={300}>Within 300 km</option>
          </select>
        </div>

        {/* Map Legend */}
        <div className="flex flex-wrap items-center gap-4 text-[12px] font-label font-semibold text-light-on-surface-variant">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#1B5E20] inline-block" />
            Active &amp; Open Slots
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#D97706] inline-block" />
            Busy Queue
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#BA1A1A] inline-block" />
            Closed / Full
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#FBC02D] border border-[#261A00] inline-block" />
            Your Reference Point
          </span>
          <span className="ml-auto font-mono tabular-nums">
            {enrichedCentres.length} centres plotted
          </span>
        </div>

        {/* Map + Side List Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 flex flex-col gap-3">
            <div
              ref={mapContainerRef}
              className="w-full h-[460px] rounded-xl border border-light-outline-variant overflow-hidden z-0"
              aria-label="Interactive Procurement Centre Map"
            />
            {selectedCentre && (
              <div className="rounded-xl border border-light-primary/35 bg-emerald-50/70 p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-headline text-[17px] font-bold text-light-primary">
                      {selectedCentre.centre_name}
                    </h2>
                    <span className="font-mono text-[12px] font-semibold text-emerald-900">
                      {selectedCentre.centre_code}
                    </span>
                  </div>
                  <p className="font-body text-[13px] text-light-on-surface">
                    {selectedCentre.village}, {selectedCentre.district},{' '}
                    {selectedCentre.state} · Tel: {selectedCentre.contact_phone}
                  </p>
                  <p className="font-mono text-[12px] text-emerald-950 tabular-nums">
                    Queue: {translateStatus(selectedCentre.queue_status, language)} · Serving{' '}
                    {selectedCentre.current_token} · Wait ~
                    {selectedCentre.estimated_wait_minutes}m · Open Slots:{' '}
                    {selectedCentre.open_slots}
                    {selectedCentre.distanceKm !== null
                      ? ` · ${selectedCentre.distanceKm} km away`
                      : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedCentre.open_slots <= 0}
                    onClick={() => handleBookFromCentre(selectedCentre.centre_id)}
                    className="min-h-[40px] px-4 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:bg-forest-emerald disabled:opacity-50"
                  >
                    {selectedCentre.open_slots > 0 ? 'Book Slot' : 'Slots Full'}
                  </button>
                  {selectedCentre.latitude !== null &&
                    selectedCentre.longitude !== null && (
                      <a
                        href={`https://www.openstreetmap.org/directions?to=${selectedCentre.latitude},${selectedCentre.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 min-h-[40px] px-3.5 py-1.5 rounded-md border border-light-primary text-light-primary bg-white font-label text-[13px] font-semibold hover:bg-emerald-50"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          directions
                        </span>
                        Directions
                      </a>
                    )}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 border border-light-outline-variant rounded-xl bg-white overflow-hidden">
            <div className="px-4 py-3 bg-emerald-50 border-b border-light-outline-variant flex items-center justify-between">
              <span className="font-headline text-[15px] font-bold text-emerald-950">
                Centres Directory
              </span>
              <span className="font-mono text-[12px] text-emerald-900 tabular-nums">
                {userCoords ? 'Sorted by distance' : 'Tap to focus pin'}
              </span>
            </div>
            <div className="divide-y divide-light-outline-variant max-h-[540px] overflow-y-auto">
              {enrichedCentres.length === 0 ? (
                <div className="p-6 text-center text-[14px] text-light-on-surface-variant">
                  No procurement centres match your filters.
                </div>
              ) : (
                enrichedCentres.map((c) => {
                  const active = selectedCentre?.centre_id === c.centre_id;
                  return (
                    <button
                      key={c.centre_id}
                      type="button"
                      onClick={() => {
                        setSelectedCentreId(c.centre_id);
                        if (
                          mapRef.current &&
                          c.latitude !== null &&
                          c.longitude !== null
                        ) {
                          mapRef.current.flyTo([c.latitude, c.longitude], 12, {
                            duration: 0.6,
                          });
                        }
                      }}
                      className={`w-full text-left p-4 flex flex-col gap-1 transition-colors ${
                        active ? 'bg-emerald-50' : 'hover:bg-light-surface-container-low'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-headline text-[14px] font-bold text-light-on-surface">
                          {c.centre_name}
                        </span>
                        {c.distanceKm !== null && (
                          <span className="font-mono text-[12px] font-bold text-light-primary tabular-nums whitespace-nowrap">
                            {c.distanceKm} km
                          </span>
                        )}
                      </div>
                      <span className="font-body text-[12px] text-light-on-surface-variant">
                        {c.village}, {c.district}, {c.state} · {c.centre_code}
                      </span>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] font-label font-semibold">
                        <span
                          className={`px-2 py-0.5 rounded border ${
                            c.queue_status === 'Active'
                              ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                              : c.queue_status === 'Busy'
                              ? 'bg-amber-50 text-amber-900 border-amber-300'
                              : 'bg-light-error-container text-light-on-error-container border-light-error/30'
                          }`}
                        >
                          {translateStatus(c.queue_status, language)} ·{' '}
                          {c.current_token}
                        </span>
                        <span className="text-light-on-surface-variant font-mono tabular-nums">
                          Wait ~{c.estimated_wait_minutes}m
                        </span>
                        <span className="text-light-primary font-mono tabular-nums">
                          {c.open_slots} open slots
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
