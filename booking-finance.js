// Booking totals for packages that already include studio rental.
// studioLimit (設定裡的「包底租金上限」) is inside the package price.
// extraStudioFee is only the amount above that allowance. It is not the full rent,
// and it must not be typed again into 附加費項目金額.

export const EXTRA_PAX_RATE = 300;
// A package covers two people and the first pet. Kids under 6 stay on kidsCount and are free.
export const INCLUDED_PEOPLE = 2;
export const INCLUDED_PETS = 1;

export function amount(value) {
  const n = typeof value === "string" ? Number(String(value).replace(/,/g, "")) : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

export function includedStudioLimit(pkg) {
  return Math.max(0, amount(pkg && pkg.studioLimit));
}

export function packageIncludesStudio(pkg) {
  return includedStudioLimit(pkg) > 0;
}

function wholeCount(value, fallback) {
  if (value == null || value === "") return fallback;
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, n);
}

export function packageIncludedPeople(pkg) {
  return wholeCount(pkg && pkg.includedPeople, INCLUDED_PEOPLE);
}

export function packageIncludedPets(pkg) {
  return wholeCount(pkg && pkg.includedPets, INCLUDED_PETS);
}

export function packageExtraPaxFee(pkg) {
  if (!pkg || pkg.extraPaxFee == null || pkg.extraPaxFee === "") return EXTRA_PAX_RATE;
  return Math.max(0, amount(pkg.extraPaxFee));
}

// Extra heads are people beyond the included adults, plus pets beyond the included pet.
// Kids are not passed in here.
export function countExtraPax({
  peopleCount = 0,
  petCount = 0,
  includedPeople = INCLUDED_PEOPLE,
  includedPets = INCLUDED_PETS
} = {}) {
  const people = Math.max(0, Math.floor(Number(peopleCount) || 0));
  const pets = Math.max(0, Math.floor(Number(petCount) || 0));
  const peopleAllowance = Math.max(0, Math.floor(Number(includedPeople) || 0));
  const petAllowance = Math.max(0, Math.floor(Number(includedPets) || 0));
  return Math.max(0, people - peopleAllowance) + Math.max(0, pets - petAllowance);
}

// Until someone types the extra field, recompute from people and pets.
// After that, add or remove pet rows as a delta on the typed number so it is not replaced.
export function resolveExtraPax({
  manual = false,
  manualCount = 0,
  peopleCount = 0,
  petCount = 0,
  previousPetCount = null,
  includedPeople = INCLUDED_PEOPLE,
  includedPets = INCLUDED_PETS
} = {}) {
  if (!manual) return countExtraPax({ peopleCount, petCount, includedPeople, includedPets });
  const previous = previousPetCount == null ? Math.floor(Number(petCount) || 0) : Math.floor(Number(previousPetCount) || 0);
  const delta = Math.floor(Number(petCount) || 0) - previous;
  return Math.max(0, Math.floor(Number(manualCount) || 0) + delta);
}

export function suggestedDeposit(total) {
  return Math.max(0, Math.round(amount(total) * 0.5));
}

export function nextDeposit({ edited = false, current = 0, total = 0 } = {}) {
  if (edited) return Math.max(0, amount(current));
  return suggestedDeposit(total);
}

export function packageOptionLabel(pkg) {
  const name = pkg && pkg.name ? pkg.name : "套餐";
  const price = amount(pkg && pkg.price);
  const limit = includedStudioLimit(pkg);
  if (limit > 0) return `${name} (HK$ ${price} · 已包租金 ${limit})`;
  return `${name} (HK$ ${price})`;
}

// Staff enter only the overage. The included rental is never added on top of the package.
export function quoteBooking(input = {}) {
  const packagePrice = Math.max(0, amount(input.packagePrice));
  const extraStudioFee = Math.max(0, amount(input.extraStudioFee));
  const manualOtherFee = amount(input.manualOtherFee);
  const extraPaxCount = Math.max(0, Math.floor(Number(input.extraPaxCount) || 0));
  const extraPaxRate = input.extraPaxRate == null || input.extraPaxRate === ""
    ? EXTRA_PAX_RATE
    : Math.max(0, amount(input.extraPaxRate));
  const extraPaxCost = extraPaxCount * extraPaxRate;
  const discount = Math.max(0, amount(input.discount));
  const includedStudio = Math.max(0, amount(input.studioLimit));
  const otherFee = round2(extraStudioFee + extraPaxCost + manualOtherFee);
  const total = Math.max(0, round2(packagePrice + extraStudioFee + manualOtherFee + extraPaxCost - discount));
  return {
    packagePrice,
    includedStudio,
    extraStudioFee,
    manualOtherFee,
    extraPaxCount,
    extraPaxCost,
    discount,
    otherFee,
    total
  };
}

function hasAmount(value) {
  return value != null && value !== "";
}

// Older bookings stored the full studio rent in actualStudioCost.
// Convert that to the overage so the included HK$1500 is not charged again.
export function extraStudioFromOrder(order, pkg) {
  if (order && hasAmount(order.extraStudioFee)) return Math.max(0, amount(order.extraStudioFee));
  if (order && hasAmount(order.actualStudioCost)) {
    const actual = amount(order.actualStudioCost);
    const limit = includedStudioLimit(pkg);
    if (limit > 0) return Math.max(0, round2(actual - limit));
    return Math.max(0, actual);
  }
  return 0;
}

// Receipt line for studio rent above the included allowance.
// A stored extraStudioFee of 0 stays 0. Orders from before the field existed
// still recover the overage from otherFee minus pax and other surcharges.
export function studioTopUpForReceipt(order = {}) {
  if (hasAmount(order.extraStudioFee)) return Math.max(0, amount(order.extraStudioFee));
  const extraPaxCost = Math.max(0, Math.floor(Number(order.extraPaxCount) || 0)) * EXTRA_PAX_RATE;
  const manual = amount(order.manualOtherFee);
  const remainder = round2(amount(order.otherFee) - extraPaxCost - manual);
  return remainder > 0 ? remainder : 0;
}
