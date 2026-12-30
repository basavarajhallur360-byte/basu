document.addEventListener("DOMContentLoaded", () => {
  // Language toggle placeholder for rural accessibility
  const langSelect = document.getElementById("lang-toggle");
  const subtitleEl = document.getElementById("portal-brand-sub");
  const LABELS = {
    en: "Farmers' Procurement Schedule & Status System",
    hi: "किसान खरीद अनुसूची एवं स्थिति सूचना प्रणाली",
    kn: "ರೈತರ ಖರೀದಿ ವೇಳಾಪಟ್ಟಿ ಮತ್ತು ಸ್ಥಿತಿ ಮಾಹಿತಿ ವ್ಯವಸ್ಥೆ",
  };
  if (langSelect && subtitleEl) {
    langSelect.addEventListener("change", (e) => {
      const val = e.target.value;
      if (LABELS[val]) subtitleEl.textContent = LABELS[val];
    });
  }

  // Live Estimated MSP Payout Calculator on Apply page
  const schedSelect = document.getElementById("apply-schedule-select");
  const qtyInput = document.getElementById("apply-qty-input");
  const payoutEl = document.getElementById("estimated-payout-display");

  function updatePayout() {
    if (!schedSelect || !qtyInput || !payoutEl) return;
    const selectedOption = schedSelect.options[schedSelect.selectedIndex];
    const rate = parseFloat(selectedOption?.dataset?.msp || "0");
    const qty = parseFloat(qtyInput.value || "0");
    const total = Math.round(rate * qty);
    payoutEl.textContent = `Rs ${total.toLocaleString("en-IN")}`;
  }

  if (schedSelect && qtyInput) {
    schedSelect.addEventListener("change", updatePayout);
    qtyInput.addEventListener("input", updatePayout);
    updatePayout();
  }
});
