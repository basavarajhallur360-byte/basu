import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { usePortal } from '../context/PortalContext';
import { CATEGORY_ICONS } from '../data/cropCatalog';

export const OrderBagDrawer: React.FC = () => {
  const {
    isBagOpen,
    closeBag,
    orderBag,
    updateBagQty,
    removeFromBag,
    clearBag,
    bagTotalQtl,
    bagTotalValue,
    navigate,
    currentFarmer,
    schedules,
    setSelectedScheduleIdForApply,
  } = usePortal();

  const handleCheckout = () => {
    const primary = orderBag[0];
    if (primary) {
      const normalized = primary.commodity.toLowerCase().split(' (')[0];
      const match = schedules.find(
        (s) =>
          s.available_slots > 0 &&
          s.crop_name.toLowerCase().includes(normalized)
      );
      if (match) {
        setSelectedScheduleIdForApply(match.id);
      }
    }
    closeBag();
    navigate(currentFarmer ? 'apply' : 'login');
  };

  return (
    <AnimatePresence>
      {isBagOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Order Bag"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={closeBag}
            className="fixed inset-0 bg-black/45"
            aria-hidden="true"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-[430px] h-full bg-light-surface-container-lowest border-l border-light-outline-variant shadow-xl flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-[18px] font-bold text-light-on-surface">
                  Order Bag
                </h2>
                <p className="font-body text-[12px] text-light-on-surface-variant tabular-nums">
                  {orderBag.length} {orderBag.length === 1 ? 'crop' : 'crops'} · {bagTotalQtl} Qtl total
                </p>
              </div>

              <div className="flex items-center gap-2">
                {orderBag.length > 0 && (
                  <button
                    type="button"
                    onClick={clearBag}
                    className="font-label text-[12px] font-semibold text-light-error hover:underline px-2 py-1 whitespace-nowrap"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeBag}
                  aria-label="Close Order Bag"
                  className="w-9 h-9 rounded-lg border border-light-outline-variant flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {orderBag.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center gap-4 py-12">
                  <div className="w-16 h-16 rounded-2xl bg-light-surface-container flex items-center justify-center text-light-primary">
                    <span className="material-symbols-outlined text-[32px]" aria-hidden="true">
                      shopping_bag
                    </span>
                  </div>
                  <div className="max-w-[260px]">
                    <p className="font-headline text-[16px] font-bold text-light-on-surface">
                      Your order bag is empty
                    </p>
                    <p className="font-body text-[13px] text-light-on-surface-variant mt-1">
                      Add crops from the Crop Store to estimate your payout and book mandi slots in one checkout.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      closeBag();
                      navigate('store');
                    }}
                    className="btn-tactile min-h-[42px] px-5 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:bg-forest-emerald whitespace-nowrap"
                  >
                    Browse Crop Store
                  </button>
                </div>
              ) : (
                <div className="flex flex-col divide-y divide-light-outline-variant">
                  {orderBag.map((item) => {
                    const effectiveRate = item.mspRate ?? item.modalPrice;
                    const lineTotal = effectiveRate * item.quantityQtl;
                    return (
                      <div key={item.id} className="py-4 first:pt-0 flex gap-3.5">
                        <div className="w-20 h-20 rounded-xl overflow-hidden bg-light-surface-container shrink-0 relative">
                          <img
                            src={item.imageUrl}
                            alt={item.commodity}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                          <div className="sr-only">{CATEGORY_ICONS[item.category]}</div>
                        </div>

                        <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-label text-[11px] text-light-on-surface-variant truncate">
                                {item.category} · {item.variety}
                              </p>
                              <h3 className="font-headline text-[14px] font-bold text-light-on-surface truncate">
                                {item.commodity}
                              </h3>
                              <p className="font-mono text-[12px] text-light-primary font-semibold tabular-nums mt-0.5">
                                ₹{effectiveRate.toLocaleString('en-IN')} / Qtl
                                <span className="font-body text-[11px] font-normal text-light-on-surface-variant ml-1">
                                  ({item.mspRate ? 'MSP' : 'Market'})
                                </span>
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeFromBag(item.id)}
                              aria-label={`Remove ${item.commodity}`}
                              className="text-light-on-surface-variant hover:text-light-error p-1"
                            >
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                delete
                              </span>
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <div className="inline-flex items-center border border-light-outline-variant rounded-lg overflow-hidden bg-light-surface-container-low">
                              <button
                                type="button"
                                onClick={() => updateBagQty(item.id, item.quantityQtl - 5)}
                                aria-label="Decrease quantity"
                                className="w-8 h-8 flex items-center justify-center text-light-on-surface hover:bg-light-surface-container font-bold"
                              >
                                −
                              </button>
                              <span className="px-2.5 font-mono text-[12px] font-semibold text-light-on-surface tabular-nums whitespace-nowrap">
                                {item.quantityQtl} Qtl
                              </span>
                              <button
                                type="button"
                                onClick={() => updateBagQty(item.id, item.quantityQtl + 5)}
                                aria-label="Increase quantity"
                                className="w-8 h-8 flex items-center justify-center text-light-on-surface hover:bg-light-surface-container font-bold"
                              >
                                +
                              </button>
                            </div>
                            <span className="font-mono text-[14px] font-bold text-light-on-surface tabular-nums">
                              ₹{lineTotal.toLocaleString('en-IN')}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer Summary */}
            {orderBag.length > 0 && (
              <div className="px-5 py-4 border-t border-light-outline-variant bg-light-surface-container-low flex flex-col gap-3">
                <div className="flex flex-col gap-1.5 text-[13px]">
                  <div className="flex items-center justify-between text-light-on-surface-variant">
                    <span>Total Harvest Weight</span>
                    <span className="font-mono font-semibold text-light-on-surface tabular-nums">
                      {bagTotalQtl} Qtl
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-light-on-surface-variant">
                    <span>Mandi Commission Fee</span>
                    <span className="font-mono font-semibold text-light-primary tabular-nums">
                      ₹0 (Direct DBT)
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant text-[15px]">
                    <span className="font-headline font-bold text-light-on-surface">
                      Estimated Payout
                    </span>
                    <span className="font-mono font-extrabold text-light-primary tabular-nums">
                      ₹{bagTotalValue.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCheckout}
                  className="btn-tactile w-full min-h-[46px] px-4 py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-[14px] font-semibold hover:bg-forest-emerald whitespace-nowrap"
                >
                  {currentFarmer
                    ? 'Proceed to Mandi Checkout →'
                    : 'Sign In to Checkout →'}
                </button>
                <p className="font-body text-[11px] text-light-on-surface-variant text-center">
                  Zero gate fees · Final payout verified after digital weighment
                </p>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
