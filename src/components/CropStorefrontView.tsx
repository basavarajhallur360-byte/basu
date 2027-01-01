import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { usePortal } from '../context/PortalContext';
import {
  CATEGORY_ICONS,
  CATEGORY_IMAGES,
  classifyCropCategory,
  getCropImage,
  STORE_CATEGORIES,
  STORE_HERO_IMAGE,
} from '../data/cropCatalog';
import {
  CropStoreCategory,
  LiveMarketResponse,
  MarketRateRecord,
  ProcurementScheduleItem,
} from '../types';
import { CustomerBookingStatusPanel } from './CustomerBookingStatusPanel';

type SortOption = 'featured' | 'price-desc' | 'price-asc' | 'above-msp';

interface StoreCrop extends MarketRateRecord {
  category: Exclude<CropStoreCategory, 'All'>;
  imageUrl: string;
}

interface HeroSlide {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  image: string;
  ctaLabel: string;
  ctaAction: 'catalog' | 'slots' | 'market';
  secondaryLabel: string;
  secondaryAction: 'bag' | 'locator' | 'apply';
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'marketplace',
    eyebrow: 'Direct Farmer Marketplace · Zero Commission',
    title: 'Sell Your Harvest Like an Online Store',
    subtitle:
      'Browse real-time crop rates across India, compare open market prices with MSP, add lots to your Booking Cart, and check out at your nearest mandi.',
    image: STORE_HERO_IMAGE,
    ctaLabel: 'Browse All Crops',
    ctaAction: 'catalog',
    secondaryLabel: 'Open Booking Cart',
    secondaryAction: 'bag',
  },
  {
    id: 'slots',
    eyebrow: 'Real-Time Mandi Booking Dashboard',
    title: 'Add Open Procurement Slots Straight to Cart',
    subtitle:
      'Live slot counts update automatically as centres open or fill. Detect your GPS location to book the nearest APMC centre with a verified QR token.',
    image: '/src/assets/images/mandi_grain_inspection_1796305770031.jpg',
    ctaLabel: 'View Live Slots',
    ctaAction: 'slots',
    secondaryLabel: 'Nearby Centre Map',
    secondaryAction: 'locator',
  },
  {
    id: 'rates',
    eyebrow: 'Live Market Rate & MSP Analysis',
    title: 'Compare Daily Min, Modal & Max Rates Instantly',
    subtitle:
      'Review 7-day price trends before selling, track your payout in real time, and cancel any booked order anytime with a reason.',
    image: CATEGORY_IMAGES['Cereals & Millets'],
    ctaLabel: 'Open Market Analysis',
    ctaAction: 'market',
    secondaryLabel: 'Go to Checkout',
    secondaryAction: 'apply',
  },
];

const CropImageCard: React.FC<{
  src: string;
  alt: string;
  category: Exclude<CropStoreCategory, 'All'>;
  className?: string;
}> = ({ src, alt, category, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-light-surface-container to-light-secondary-container text-light-primary ${className}`}
      >
        <span className="material-symbols-outlined text-[42px]" aria-hidden="true">
          {CATEGORY_ICONS[category]}
        </span>
        <span className="font-label text-[12px] font-semibold">{category}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
};

export const CropStorefrontView: React.FC = () => {
  const {
    orderBag,
    addToBag,
    updateBagQty,
    removeFromBag,
    openBag,
    bagTotalQtl,
    bagTotalValue,
    navigate,
    currentFarmer,
    schedules,
    setSelectedScheduleIdForApply,
    userLocation,
    detectUserLocation,
    detectingLocation,
  } = usePortal();

  const [market, setMarket] = useState<LiveMarketResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [slideIdx, setSlideIdx] = useState(0);

  const [category, setCategory] = useState<CropStoreCategory>('All');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [aboveMspOnly, setAboveMspOnly] = useState(false);

  const [selectedCrop, setSelectedCrop] = useState<StoreCrop | null>(null);
  const [pdpQty, setPdpQty] = useState<number>(20);
  const [addedFlashId, setAddedFlashId] = useState<string | null>(null);

  const loadMarket = async () => {
    setLoading(true);
    setError(null);
    try {
      let res: Response | null = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          res = await fetch('/api/market/live-rates');
          break;
        } catch (err) {
          if (attempt === 0) {
            await new Promise((resolve) => window.setTimeout(resolve, 600));
          } else {
            throw err;
          }
        }
      }
      if (!res || !res.ok) throw new Error('Unable to load crop rates');
      const data = (await res.json()) as LiveMarketResponse;
      setMarket(data);
    } catch {
      setError('Could not load live crop listings. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMarket();
    const id = window.setInterval(() => void loadMarket(), 60000);
    return () => window.clearInterval(id);
  }, []);

  // Gentle auto-advance carousel every 7s
  useEffect(() => {
    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 7000);
    return () => window.clearInterval(id);
  }, []);

  const currentSlide = HERO_SLIDES[slideIdx];
  const prevSlide = () =>
    setSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  const nextSlide = () => setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);

  const openSchedules = useMemo(
    () =>
      schedules.filter(
        (s) =>
          (s.status === 'Open' || s.status === 'Filling Fast') &&
          s.available_slots > 0
      ),
    [schedules]
  );

  const totalOpenSlots = useMemo(
    () => openSchedules.reduce((sum, s) => sum + s.available_slots, 0),
    [openSchedules]
  );

  const allCrops: StoreCrop[] = useMemo(() => {
    return (market?.records ?? []).map((rec) => {
      const cat = classifyCropCategory(rec.commodity);
      return {
        ...rec,
        category: cat,
        imageUrl: getCropImage(rec.commodity, cat),
      };
    });
  }, [market]);

  const filteredCrops = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = allCrops.filter((c) => {
      if (category !== 'All' && c.category !== category) return false;
      if (aboveMspOnly && !(c.mspRate && c.modalPrice >= c.mspRate)) return false;
      if (
        q &&
        !c.commodity.toLowerCase().includes(q) &&
        !c.variety.toLowerCase().includes(q) &&
        !c.market.toLowerCase().includes(q) &&
        !c.state.toLowerCase().includes(q) &&
        !c.district.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (sortBy === 'price-desc') {
      list = [...list].sort((a, b) => b.modalPrice - a.modalPrice);
    } else if (sortBy === 'price-asc') {
      list = [...list].sort((a, b) => a.modalPrice - b.modalPrice);
    } else if (sortBy === 'above-msp') {
      list = [...list].sort(
        (a, b) =>
          (b.mspRate ? b.modalPrice - b.mspRate : -99999) -
          (a.mspRate ? a.modalPrice - a.mspRate : -99999)
      );
    }
    return list;
  }, [allCrops, category, aboveMspOnly, search, sortBy]);

  const handleQuickAdd = (crop: StoreCrop, qty = 10) => {
    addToBag({
      id: crop.id,
      commodity: crop.commodity,
      category: crop.category,
      variety: crop.variety,
      state: crop.state,
      district: crop.district,
      market: crop.market,
      modalPrice: crop.modalPrice,
      mspRate: crop.mspRate,
      quantityQtl: qty,
      imageUrl: crop.imageUrl,
      season: crop.season,
      maxMoisturePercent: crop.maxMoisturePercent,
    });
    setAddedFlashId(crop.id);
    window.setTimeout(() => {
      setAddedFlashId((prev) => (prev === crop.id ? null : prev));
    }, 1400);
  };

  const handleAddSlotToCart = (item: ProcurementScheduleItem) => {
    const cat = classifyCropCategory(item.crop_name);
    addToBag({
      id: `slot-${item.id}`,
      commodity: item.crop_name,
      category: cat,
      variety: `Slot ${item.start_date}`,
      state: item.state,
      district: item.district,
      market: item.centre_name,
      modalPrice: item.msp_rate,
      mspRate: item.msp_rate,
      quantityQtl: 10,
      imageUrl: getCropImage(item.crop_name, cat),
      season: item.timings ?? 'Mandi Slot',
      maxMoisturePercent: null,
    });
    setAddedFlashId(`slot-${item.id}`);
    window.setTimeout(() => {
      setAddedFlashId((prev) => (prev === `slot-${item.id}` ? null : prev));
    }, 1400);
  };

  const handleBuyNow = (crop: StoreCrop, qty: number) => {
    handleQuickAdd(crop, qty);
    const normalized = crop.commodity.toLowerCase().split(' (')[0];
    const match = openSchedules.find((s) =>
      s.crop_name.toLowerCase().includes(normalized)
    );
    if (match) {
      setSelectedScheduleIdForApply(match.id);
    }
    setSelectedCrop(null);
    navigate(currentFarmer ? 'apply' : 'login');
  };

  const handleProceedCheckout = () => {
    const primary = orderBag[0];
    if (primary) {
      const normalized = primary.commodity.toLowerCase().split(' (')[0];
      const match = openSchedules.find((s) =>
        s.crop_name.toLowerCase().includes(normalized)
      );
      if (match) {
        setSelectedScheduleIdForApply(match.id);
      }
    }
    navigate(currentFarmer ? 'apply' : 'login');
  };

  const getQtyInBag = (id: string) =>
    orderBag.find((item) => item.id === id)?.quantityQtl ?? 0;

  return (
    <div className="flex flex-col gap-8">
      {/* Amazon-Style Hero Carousel with Previous / Next Slide Arrows */}
      <section
        aria-label="Featured Marketplace Slides"
        className="relative rounded-2xl overflow-hidden border border-light-outline-variant min-h-[300px] md:min-h-[340px] flex items-end bg-light-primary-container"
      >
        <AnimatePresence mode="wait">
          <motion.img
            key={currentSlide.id}
            src={currentSlide.image}
            alt={currentSlide.title}
            referrerPolicy="no-referrer"
            initial={{ opacity: 0.35, scale: 1.02 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0.35 }}
            transition={{ duration: 0.32 }}
            className="absolute inset-0 w-full h-full object-cover"
          />
        </AnimatePresence>
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/45 to-black/15"
          aria-hidden="true"
        />

        {/* Slide Prev / Next Arrows */}
        <button
          type="button"
          onClick={prevSlide}
          aria-label="Previous slide"
          className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/55 text-white border border-white/25 hover:bg-black/75 flex items-center justify-center transition-colors"
        >
          <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
            chevron_left
          </span>
        </button>
        <button
          type="button"
          onClick={nextSlide}
          aria-label="Next slide"
          className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/55 text-white border border-white/25 hover:bg-black/75 flex items-center justify-center transition-colors"
        >
          <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
            chevron_right
          </span>
        </button>

        <div className="relative z-10 w-full px-14 sm:px-16 pb-8 pt-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl flex flex-col gap-2 text-white">
            <p className="font-label text-[13px] font-semibold text-harvest-yellow">
              {currentSlide.eyebrow}
            </p>
            <h1
              className="font-display text-[28px] md:text-[40px] leading-[34px] md:leading-[46px] font-extrabold tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              {currentSlide.title}
            </h1>
            <p className="font-body text-[14px] md:text-[15px] leading-[22px] text-white/90 max-w-[56ch]">
              {currentSlide.subtitle}
            </p>
          </div>

          <div className="flex flex-col items-start md:items-end gap-3 shrink-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (currentSlide.ctaAction === 'catalog') {
                    document.getElementById('crop-catalog')?.scrollIntoView({ behavior: 'smooth' });
                  } else if (currentSlide.ctaAction === 'slots') {
                    document.getElementById('live-booking-dashboard')?.scrollIntoView({ behavior: 'smooth' });
                  } else {
                    navigate('market');
                  }
                }}
                className="btn-tactile inline-flex items-center justify-center min-h-[42px] px-5 py-2 rounded-lg bg-harvest-yellow text-on-harvest font-label text-[13px] font-bold hover:brightness-95 whitespace-nowrap"
              >
                {currentSlide.ctaLabel}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (currentSlide.secondaryAction === 'bag') openBag();
                  else if (currentSlide.secondaryAction === 'locator') navigate('locator');
                  else handleProceedCheckout();
                }}
                className="btn-tactile inline-flex items-center justify-center min-h-[42px] px-4 py-2 rounded-lg bg-white text-light-on-surface font-label text-[13px] font-semibold hover:bg-light-surface-container whitespace-nowrap"
              >
                {currentSlide.secondaryLabel}
              </button>
            </div>

            {/* Slide Indicator Dots */}
            <div className="flex items-center gap-2">
              {HERO_SLIDES.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setSlideIdx(idx)}
                  aria-label={`Go to slide ${idx + 1}: ${slide.title}`}
                  className={`h-2 rounded-full transition-all ${
                    idx === slideIdx ? 'w-7 bg-harvest-yellow' : 'w-2 bg-white/55 hover:bg-white'
                  }`}
                />
              ))}
              <span className="font-mono text-[11px] text-white/85 ml-1 tabular-nums">
                {slideIdx + 1} / {HERO_SLIDES.length}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Real-Time Booking Dashboard Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
            Open Mandi Slots
          </span>
          <span className="font-mono text-[24px] font-extrabold text-light-primary tabular-nums">
            {totalOpenSlots.toLocaleString('en-IN')}
          </span>
          <span className="font-body text-[12px] text-light-on-surface-variant tabular-nums">
            Across {openSchedules.length} active schedules
          </span>
        </div>

        <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
            Avg. Market Modal Rate
          </span>
          <span className="font-mono text-[24px] font-extrabold text-light-on-surface tabular-nums">
            ₹{(market?.summary?.avgModalPrice ?? 0).toLocaleString('en-IN')}
          </span>
          <span className="font-body text-[12px] text-light-on-surface-variant">
            {market?.apiConfigured ? 'Live data.gov.in API' : 'MSP Reference (Demo)'}
          </span>
        </div>

        <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
            Your Location
          </span>
          <span className="font-headline text-[16px] font-bold text-light-on-surface truncate">
            {userLocation ? userLocation.label : 'Not detected yet'}
          </span>
          <button
            type="button"
            onClick={detectUserLocation}
            className="text-left font-label text-[12px] font-semibold text-light-primary hover:underline w-fit"
          >
            {detectingLocation ? 'Detecting GPS...' : userLocation ? 'Refresh GPS' : 'Detect live GPS →'}
          </button>
        </div>

        <div className="rounded-xl border border-harvest-yellow/70 bg-harvest-cream/55 p-4 flex flex-col gap-1">
          <span className="font-label text-[12px] font-semibold text-on-harvest/80">
            Booking Cart Total
          </span>
          <span className="font-mono text-[24px] font-extrabold text-on-harvest tabular-nums">
            ₹{bagTotalValue.toLocaleString('en-IN')}
          </span>
          <button
            type="button"
            onClick={openBag}
            className="text-left font-label text-[12px] font-semibold text-on-harvest hover:underline tabular-nums w-fit"
          >
            {orderBag.length} items · {bagTotalQtl} Qtl →
          </button>
        </div>
      </section>

      {/* Main Amazon-Style 2-Column Layout: Catalog + Live Slots | Sticky Booking Cart Buy-Box */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-9 flex flex-col gap-10 min-w-0">
          {/* Catalog Toolbar: Search, Categories, Sort */}
          <section id="crop-catalog" className="flex flex-col gap-5 scroll-mt-24">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-light-outline-variant pb-4">
              <div>
                <h2 className="font-headline text-[22px] font-bold text-light-on-surface">
                  All Crops &amp; Current Mandi Rates
                </h2>
                <p className="font-body text-[13px] text-light-on-surface-variant mt-0.5 tabular-nums">
                  {filteredCrops.length} crops · {market?.source ?? 'Loading live rates...'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px] sm:flex-initial sm:w-[240px]">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search crop, district..."
                    aria-label="Search crops"
                    className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-light-outline bg-white font-body text-[13px] text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
                </div>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Sort crops"
                  className="min-h-[40px] px-3 rounded-lg border border-light-outline bg-white font-label text-[13px] font-semibold text-light-on-surface"
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="above-msp">Best Above MSP</option>
                </select>

                <button
                  type="button"
                  onClick={() => setAboveMspOnly((prev) => !prev)}
                  className={`min-h-[40px] px-3 rounded-lg border font-label text-[13px] font-semibold whitespace-nowrap transition-colors ${
                    aboveMspOnly
                      ? 'bg-light-primary text-light-on-primary border-light-primary'
                      : 'bg-white text-light-on-surface border-light-outline hover:bg-light-surface-container'
                  }`}
                >
                  Above MSP
                </button>
              </div>
            </div>

            {/* Category Tabs */}
            <div
              className="flex items-center gap-1.5 overflow-x-auto pb-1"
              role="tablist"
              aria-label="Crop Categories"
            >
              {STORE_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategory(cat)}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-lg font-label text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-light-primary text-light-on-primary'
                        : 'bg-light-surface-container text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-highest'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Loading / Error / Empty / 3-Col Grid */}
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden animate-pulse"
                  >
                    <div className="aspect-[4/3] bg-light-surface-container" />
                    <div className="p-4 flex flex-col gap-2.5">
                      <div className="h-3 w-24 rounded bg-light-surface-container" />
                      <div className="h-5 w-40 rounded bg-light-surface-container" />
                      <div className="h-9 w-full rounded-lg bg-light-surface-container mt-2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-light-error/30 bg-light-error-container/30 p-8 text-center flex flex-col items-center gap-3">
                <p className="font-headline text-[16px] font-bold text-light-on-surface">
                  {error}
                </p>
                <button
                  type="button"
                  onClick={() => void loadMarket()}
                  className="btn-tactile min-h-[40px] px-5 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-[13px] font-semibold"
                >
                  Retry
                </button>
              </div>
            ) : filteredCrops.length === 0 ? (
              <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-10 text-center flex flex-col items-center gap-3">
                <p className="font-headline text-[18px] font-bold text-light-on-surface">
                  No matching crops found
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCategory('All');
                    setSearch('');
                    setAboveMspOnly(false);
                  }}
                  className="btn-tactile min-h-[40px] px-4 py-2 rounded-lg border border-light-outline bg-white font-label text-[13px] font-semibold"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredCrops.map((crop) => {
                  const qtyInBag = getQtyInBag(crop.id);
                  const isFlashing = addedFlashId === crop.id;
                  const diffFromMsp =
                    crop.mspRate !== null ? crop.modalPrice - crop.mspRate : null;

                  return (
                    <article
                      key={crop.id}
                      className="group rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-light-primary/60"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCrop(crop);
                          setPdpQty(qtyInBag > 0 ? qtyInBag : 20);
                        }}
                        className="block w-full aspect-[4/3] overflow-hidden bg-light-surface-container text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-light-primary"
                        aria-label={`View details for ${crop.commodity}`}
                      >
                        <CropImageCard
                          src={crop.imageUrl}
                          alt={`${crop.commodity} — ${crop.variety}`}
                          category={crop.category}
                          className="transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="flex flex-col gap-1">
                          <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                            {crop.category} · {crop.season}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCrop(crop);
                              setPdpQty(qtyInBag > 0 ? qtyInBag : 20);
                            }}
                            className="text-left font-headline text-[16px] font-bold text-light-on-surface hover:text-light-primary transition-colors line-clamp-1"
                          >
                            {crop.commodity}
                          </button>
                          <p className="font-body text-[12px] text-light-on-surface-variant truncate">
                            {crop.variety} · {crop.market}
                          </p>

                          <div className="pt-1.5 flex items-baseline justify-between gap-2">
                            <span className="font-mono text-[18px] font-extrabold text-light-on-surface tabular-nums">
                              ₹{crop.modalPrice.toLocaleString('en-IN')}
                              <span className="font-body text-[11px] font-normal text-light-on-surface-variant ml-1">
                                / Qtl
                              </span>
                            </span>
                            <span
                              className={`font-mono text-[12px] font-semibold tabular-nums whitespace-nowrap ${
                                crop.dailyChangePct >= 0
                                  ? 'text-light-primary'
                                  : 'text-light-error'
                              }`}
                            >
                              {crop.dailyChangePct >= 0 ? '+' : ''}
                              {crop.dailyChangePct.toFixed(1)}%
                            </span>
                          </div>

                          <p className="font-body text-[11px] text-light-on-surface-variant tabular-nums">
                            {crop.mspRate !== null ? (
                              <>
                                MSP ₹{crop.mspRate.toLocaleString('en-IN')} ·{' '}
                                <span
                                  className={
                                    (diffFromMsp ?? 0) >= 0
                                      ? 'text-light-primary font-semibold'
                                      : 'text-on-harvest font-semibold'
                                  }
                                >
                                  {(diffFromMsp ?? 0) >= 0
                                    ? `+₹${diffFromMsp} above`
                                    : `-₹${Math.abs(diffFromMsp ?? 0)} below`}
                                </span>
                              </>
                            ) : (
                              `Range ₹${crop.minPrice.toLocaleString('en-IN')}–₹${crop.maxPrice.toLocaleString('en-IN')}`
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-light-outline-variant">
                          <button
                            type="button"
                            onClick={() => handleQuickAdd(crop, 10)}
                            className={`btn-tactile flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg font-label text-[12px] font-semibold whitespace-nowrap transition-colors ${
                              isFlashing
                                ? 'bg-forest-emerald text-white'
                                : qtyInBag > 0
                                ? 'bg-light-secondary-container text-light-on-secondary-container hover:bg-light-primary hover:text-white'
                                : 'bg-light-primary text-light-on-primary hover:bg-forest-emerald'
                            }`}
                          >
                            {isFlashing
                              ? 'Added +10'
                              : qtyInBag > 0
                              ? `In Cart (${qtyInBag}) · +10`
                              : '+ Add to Cart'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCrop(crop);
                              setPdpQty(qtyInBag > 0 ? qtyInBag : 20);
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-light-outline bg-white font-label text-[12px] font-semibold text-light-on-surface hover:bg-light-surface-container whitespace-nowrap"
                          >
                            View
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Real-Time Booking Dashboard: Live Open Mandi Slots */}
          <section
            id="live-booking-dashboard"
            className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5 md:p-6 flex flex-col gap-4 scroll-mt-24"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline-variant pb-3.5">
              <div>
                <h2 className="font-headline text-[20px] font-bold text-light-on-surface">
                  Real-Time Booking Dashboard · Open Mandi Slots
                </h2>
                <p className="font-body text-[13px] text-light-on-surface-variant">
                  Add an open procurement centre slot directly into your Booking Cart or proceed straight to booking.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('schedules')}
                className="font-label text-[13px] font-semibold text-light-primary hover:underline whitespace-nowrap"
              >
                All Schedules →
              </button>
            </div>

            {openSchedules.length === 0 ? (
              <p className="font-body text-[14px] text-light-on-surface-variant py-4">
                No open procurement slots available right now. Check Live Schedules for upcoming dates.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {openSchedules.slice(0, 6).map((slot) => {
                  const slotCartId = `slot-${slot.id}`;
                  const slotQty = getQtyInBag(slotCartId);
                  const isFlashing = addedFlashId === slotCartId;
                  return (
                    <div
                      key={slot.id}
                      className="rounded-xl border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-headline text-[15px] font-bold text-light-on-surface leading-snug">
                            {slot.centre_name}
                          </h3>
                          <span className="font-label text-[11px] font-bold text-light-primary whitespace-nowrap">
                            {slot.status}
                          </span>
                        </div>
                        <p className="font-body text-[12px] text-light-on-surface-variant mt-0.5">
                          {slot.crop_name} · {slot.district}, {slot.state}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] mt-2 font-mono tabular-nums">
                          <span className="font-bold text-light-primary">
                            ₹{slot.msp_rate.toLocaleString('en-IN')}/Qtl
                          </span>
                          <span className="text-light-on-surface-variant">
                            {slot.available_slots} slots open
                          </span>
                          <span className="text-light-on-surface-variant">
                            {slot.start_date}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-light-outline-variant">
                        <button
                          type="button"
                          onClick={() => handleAddSlotToCart(slot)}
                          className={`btn-tactile flex-1 min-h-[38px] px-3 py-1.5 rounded-lg border font-label text-[12px] font-semibold whitespace-nowrap transition-colors ${
                            isFlashing
                              ? 'bg-forest-emerald text-white border-forest-emerald'
                              : 'bg-white text-light-primary border-light-primary hover:bg-light-secondary-container/40'
                          }`}
                        >
                          {isFlashing
                            ? 'Slot Added!'
                            : slotQty > 0
                            ? `In Cart (${slotQty} Qtl) +10`
                            : '+ Add Slot to Cart'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedScheduleIdForApply(slot.id);
                            navigate(currentFarmer ? 'apply' : 'login');
                          }}
                          className="btn-tactile min-h-[38px] px-3.5 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-label text-[12px] font-semibold hover:bg-forest-emerald whitespace-nowrap"
                        >
                          Book Now
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <CustomerBookingStatusPanel />
        </div>

        {/* Right Sticky Amazon-Style Booking Cart (Buy-Box) */}
        <aside className="xl:col-span-3 xl:sticky xl:top-20 rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2 border-b border-light-outline-variant pb-3">
            <div>
              <h2 className="font-headline text-[17px] font-bold text-light-on-surface">
                Booking Cart
              </h2>
              <p className="font-body text-[12px] text-light-on-surface-variant tabular-nums">
                {orderBag.length} items · {bagTotalQtl} Qtl
              </p>
            </div>
            <span className="material-symbols-outlined text-[24px] text-light-primary" aria-hidden="true">
              shopping_bag
            </span>
          </div>

          {orderBag.length === 0 ? (
            <div className="py-6 text-center flex flex-col gap-2">
              <p className="font-body text-[13px] text-light-on-surface-variant">
                Your booking cart is empty. Click <strong>+ Add to Cart</strong> on any crop or open mandi slot to build your booking.
              </p>
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-light-outline-variant max-h-[300px] overflow-y-auto pr-1">
              {orderBag.map((item) => (
                <div key={item.id} className="py-3 first:pt-0 flex flex-col gap-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-headline text-[13px] font-bold text-light-on-surface truncate">
                        {item.commodity}
                      </p>
                      <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                        {item.market}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromBag(item.id)}
                      aria-label={`Remove ${item.commodity}`}
                      className="text-light-on-surface-variant hover:text-light-error"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        close
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center border border-light-outline-variant rounded-md overflow-hidden">
                      <button
                        type="button"
                        onClick={() => updateBagQty(item.id, item.quantityQtl - 5)}
                        className="w-7 h-7 flex items-center justify-center hover:bg-light-surface-container font-bold text-[13px]"
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <span className="px-2 font-mono text-[11px] font-semibold tabular-nums">
                        {item.quantityQtl}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateBagQty(item.id, item.quantityQtl + 5)}
                        className="w-7 h-7 flex items-center justify-center hover:bg-light-surface-container font-bold text-[13px]"
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>
                    <span className="font-mono text-[12px] font-bold text-light-primary tabular-nums">
                      ₹
                      {(
                        item.quantityQtl * (item.mspRate ?? item.modalPrice)
                      ).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-light-outline-variant pt-3 flex flex-col gap-2 text-[13px]">
            <div className="flex justify-between text-light-on-surface-variant">
              <span>Gate Fee</span>
              <span className="font-semibold text-light-primary">FREE (₹0)</span>
            </div>
            <div className="flex justify-between text-[15px] font-bold text-light-on-surface">
              <span>Est. Payout</span>
              <span className="font-mono text-light-primary tabular-nums">
                ₹{bagTotalValue.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={orderBag.length === 0}
              onClick={handleProceedCheckout}
              className={`btn-tactile w-full min-h-[44px] px-4 py-2 rounded-lg font-label text-[13px] font-bold whitespace-nowrap transition-colors ${
                orderBag.length > 0
                  ? 'bg-harvest-yellow text-on-harvest hover:brightness-95'
                  : 'bg-light-surface-container text-light-on-surface-variant cursor-not-allowed'
              }`}
            >
              {currentFarmer ? 'Proceed to Book →' : 'Sign In to Book →'}
            </button>
            <button
              type="button"
              onClick={openBag}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-light-outline bg-white font-label text-[12px] font-semibold text-light-on-surface hover:bg-light-surface-container whitespace-nowrap"
            >
              Open Full Cart Drawer
            </button>
          </div>

          <p className="font-body text-[11px] text-light-on-surface-variant leading-snug">
            Cancel anytime before weighment lock by selecting a cancellation reason. Direct DBT payment after digital receipt.
          </p>
        </aside>
      </div>

      {/* Product Detail Modal (PDP) */}
      <AnimatePresence>
        {selectedCrop && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={selectedCrop.commodity}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setSelectedCrop(null)}
              className="fixed inset-0 bg-black/50"
              aria-hidden="true"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-[920px] max-h-[90vh] overflow-y-auto rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant shadow-2xl grid grid-cols-1 md:grid-cols-12"
            >
              <div className="md:col-span-6 bg-light-surface-container flex flex-col">
                <div className="aspect-[4/3] md:aspect-auto md:flex-1 relative overflow-hidden">
                  <CropImageCard
                    src={selectedCrop.imageUrl}
                    alt={selectedCrop.commodity}
                    category={selectedCrop.category}
                  />
                </div>
                <div className="p-4 bg-light-surface-container-low border-t border-light-outline-variant">
                  <p className="font-label text-[12px] font-semibold text-light-on-surface-variant mb-2">
                    7-Day Modal Price Trend (₹ / Qtl)
                  </p>
                  <div className="h-[110px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={selectedCrop.trend7d}>
                        <XAxis dataKey="day" tick={{ fontSize: 10 }} stroke="#6b7280" />
                        <YAxis hide domain={['dataMin - 100', 'dataMax + 100']} />
                        <Tooltip
                          formatter={(val: unknown) => [
                            `₹${Number(val ?? 0).toLocaleString('en-IN')}`,
                            'Rate',
                          ]}
                        />
                        <Line
                          type="monotone"
                          dataKey="price"
                          stroke="#1b5e20"
                          strokeWidth={2.5}
                          dot={{ r: 3 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <div className="md:col-span-6 p-6 flex flex-col justify-between gap-5">
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-body text-[12px] text-light-on-surface-variant">
                        {selectedCrop.category} · {selectedCrop.season}
                      </p>
                      <h2 className="font-headline text-[24px] font-extrabold text-light-on-surface leading-tight mt-0.5">
                        {selectedCrop.commodity}
                      </h2>
                      <p className="font-body text-[13px] text-light-on-surface-variant mt-0.5">
                        {selectedCrop.variety} · {selectedCrop.market}, {selectedCrop.district}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedCrop(null)}
                      aria-label="Close product details"
                      className="w-9 h-9 rounded-lg border border-light-outline-variant flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container shrink-0"
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        close
                      </span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 pt-2">
                    <div className="rounded-xl bg-light-surface-container-low p-3">
                      <span className="font-body text-[11px] text-light-on-surface-variant block">
                        Min Price
                      </span>
                      <span className="font-mono text-[15px] font-bold text-light-on-surface tabular-nums">
                        ₹{selectedCrop.minPrice.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="rounded-xl bg-light-secondary-container/70 p-3">
                      <span className="font-body text-[11px] text-light-on-secondary-container block">
                        Modal Rate
                      </span>
                      <span className="font-mono text-[16px] font-extrabold text-light-primary tabular-nums">
                        ₹{selectedCrop.modalPrice.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="rounded-xl bg-light-surface-container-low p-3">
                      <span className="font-body text-[11px] text-light-on-surface-variant block">
                        Max Price
                      </span>
                      <span className="font-mono text-[15px] font-bold text-light-on-surface tabular-nums">
                        ₹{selectedCrop.maxPrice.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-light-outline-variant p-3.5 flex flex-col gap-1">
                    <p className="font-label text-[12px] font-bold text-light-primary">
                      Recommendation: {selectedCrop.recommendation}
                    </p>
                    <p className="font-body text-[13px] text-light-on-surface-variant leading-snug">
                      {selectedCrop.advice}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-light-on-surface-variant tabular-nums">
                    {selectedCrop.mspRate !== null && (
                      <span>
                        Govt MSP:{' '}
                        <strong className="font-mono text-light-on-surface">
                          ₹{selectedCrop.mspRate.toLocaleString('en-IN')}/Qtl
                        </strong>
                      </span>
                    )}
                    {selectedCrop.maxMoisturePercent !== null && (
                      <span>
                        Max Moisture:{' '}
                        <strong className="font-mono text-light-on-surface">
                          {selectedCrop.maxMoisturePercent}%
                        </strong>
                      </span>
                    )}
                    <span>
                      Arrival:{' '}
                      <strong className="font-mono text-light-on-surface">
                        {selectedCrop.arrivalTonnes} T
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="pt-4 border-t border-light-outline-variant flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="font-label text-[13px] font-semibold text-light-on-surface block">
                        Harvest Quantity
                      </span>
                      <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                        Est. payout: ₹
                        {(
                          (selectedCrop.mspRate ?? selectedCrop.modalPrice) * pdpQty
                        ).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="inline-flex items-center border border-light-outline rounded-lg overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setPdpQty((q) => Math.max(5, q - 5))}
                        className="w-10 h-10 flex items-center justify-center hover:bg-light-surface-container font-bold"
                        aria-label="Decrease quintals"
                      >
                        −
                      </button>
                      <span className="px-3 font-mono text-[14px] font-bold tabular-nums whitespace-nowrap">
                        {pdpQty} Qtl
                      </span>
                      <button
                        type="button"
                        onClick={() => setPdpQty((q) => Math.min(500, q + 5))}
                        className="w-10 h-10 flex items-center justify-center hover:bg-light-surface-container font-bold"
                        aria-label="Increase quintals"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        handleQuickAdd(selectedCrop, pdpQty);
                        setSelectedCrop(null);
                        openBag();
                      }}
                      className="btn-tactile min-h-[44px] px-4 py-2.5 rounded-lg border border-light-primary text-light-primary bg-white font-label text-[13px] font-semibold hover:bg-light-secondary-container/40 whitespace-nowrap"
                    >
                      Add to Cart
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBuyNow(selectedCrop, pdpQty)}
                      className="btn-tactile min-h-[44px] px-4 py-2.5 rounded-lg bg-harvest-yellow text-on-harvest font-label text-[13px] font-bold hover:brightness-95 whitespace-nowrap"
                    >
                      Book Now →
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
