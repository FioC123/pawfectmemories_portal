import assert from "node:assert/strict";
import test from "node:test";
import {
  countExtraPax,
  extraStudioFromOrder,
  nextDeposit,
  packageExtraPaxFee,
  packageIncludedPeople,
  packageIncludedPets,
  packageOptionLabel,
  quoteBooking,
  resolveExtraPax,
  studioTopUpForReceipt,
  suggestedDeposit
} from "./booking-finance.js";
import { parseBookingMessage } from "./booking-parser.js";

const studio = { name: "Pawfect Studio", price: 3888, studioLimit: 1500 };
const signature = { name: "Pawfect Signature", price: 4888, studioLimit: 1500 };
const outdoor = { name: "Pawfect Outdoor", price: 2788, studioLimit: 0 };

test("included studio rental stays inside the package price", () => {
  const quote = quoteBooking({
    packagePrice: studio.price,
    studioLimit: studio.studioLimit,
    extraStudioFee: 0,
    manualOtherFee: 0,
    extraPaxCount: 0,
    discount: 0
  });
  assert.equal(quote.includedStudio, 1500);
  assert.equal(quote.extraStudioFee, 0);
  assert.equal(quote.otherFee, 0);
  assert.equal(quote.total, 3888);
});

test("only the amount over the included rental is added", () => {
  const quote = quoteBooking({
    packagePrice: signature.price,
    studioLimit: signature.studioLimit,
    extraStudioFee: 500,
    manualOtherFee: 200,
    discount: 100
  });
  assert.equal(quote.total, 4888 + 500 + 200 - 100);
  assert.equal(quote.otherFee, 700);
});

test("packages without included rental keep extras as add-ons and do not assume 1500", () => {
  const quote = quoteBooking({
    packagePrice: outdoor.price,
    studioLimit: 0,
    extraStudioFee: 800,
    manualOtherFee: 0,
    extraPaxCount: 1,
    discount: 300
  });
  assert.equal(quote.includedStudio, 0);
  assert.equal(quote.extraPaxCost, 300);
  assert.equal(quote.total, 2788 + 800 + 300 - 300);
  assert.equal(quote.otherFee, 1100);
});

test("blank fee inputs do not change the package price", () => {
  const quote = quoteBooking({ packagePrice: "3888", studioLimit: "1500", extraStudioFee: "", manualOtherFee: "", discount: "" });
  assert.equal(quote.total, 3888);
  assert.equal(quote.extraStudioFee, 0);
});

test("a full historical studio cost is converted to the overage only", () => {
  assert.equal(extraStudioFromOrder({ actualStudioCost: 2000 }, studio), 500);
  assert.equal(extraStudioFromOrder({ actualStudioCost: 1500 }, studio), 0);
  assert.equal(extraStudioFromOrder({ actualStudioCost: 800 }, outdoor), 800);
  assert.equal(extraStudioFromOrder({ extraStudioFee: 500, actualStudioCost: 2000 }, studio), 500);
  assert.equal(extraStudioFromOrder({ extraStudioFee: 0, actualStudioCost: 2000 }, studio), 0);
});

test("receipt uses the stored overage and falls back for older orders", () => {
  assert.equal(studioTopUpForReceipt({ extraStudioFee: 500, otherFee: 9999, manualOtherFee: 0 }), 500);
  assert.equal(studioTopUpForReceipt({ extraStudioFee: 0, otherFee: 800, manualOtherFee: 0 }), 0);
  assert.equal(studioTopUpForReceipt({ otherFee: 800, extraPaxCount: 1, manualOtherFee: 200 }), 300);
  assert.equal(studioTopUpForReceipt({ otherFee: 500, manualOtherFee: 500 }), 0);
});

test("two people and a second pet add one HK$300 head on Pawfect On-site", () => {
  const parsed = parseBookingMessage(`
主人稱呼： Evie Wong, Jay Hui
寵物稱呼： Cleo, Dio
拍攝人數：2人
電話號碼： 64881691
預想拍攝日期同時間：30/1 15:00-16:30
拍攝地點： 鴨脷洲海怡半島15座屋企
`, {
    packages: [{ name: "Pawfect On-site", price: 2388 }],
    now: new Date(2026, 11, 2)
  });
  const extra = countExtraPax({ peopleCount: parsed.peopleCount, petCount: parsed.petNames.length });
  assert.equal(extra, 1);
  const quote = quoteBooking({ packagePrice: 2388, extraPaxCount: extra });
  assert.equal(quote.extraPaxCost, 300);
  assert.equal(quote.total, 2688);
  assert.equal(suggestedDeposit(quote.total), 1344);
  assert.equal(suggestedDeposit(2388), 1194);
  assert.equal(nextDeposit({ edited: false, current: 1194, total: quote.total }), 1344);
  assert.equal(nextDeposit({ edited: true, current: 500, total: quote.total }), 500);
  assert.equal(nextDeposit({ edited: true, current: 0, total: quote.total }), 0);
});

test("pet rows recompute the extra count, and a typed count only moves with them", () => {
  assert.equal(countExtraPax({ peopleCount: 2, petCount: 1 }), 0);
  assert.equal(resolveExtraPax({ peopleCount: 2, petCount: 2 }), 1);
  assert.equal(resolveExtraPax({ peopleCount: 2, petCount: 3 }), 2);
  assert.equal(resolveExtraPax({ peopleCount: 3, petCount: 1 }), 1);
  assert.equal(resolveExtraPax({ peopleCount: 2, petCount: 2, includedPeople: 2, includedPets: 2 }), 0);
  const quoted = quoteBooking({ packagePrice: 2388, extraPaxCount: 1 });
  assert.equal(quoted.total, 2688);
  assert.equal(suggestedDeposit(quoted.total), 1344);
  const removed = quoteBooking({ packagePrice: 2388, extraPaxCount: resolveExtraPax({ peopleCount: 2, petCount: 1 }) });
  assert.equal(removed.total, 2388);
  assert.equal(suggestedDeposit(removed.total), 1194);

  assert.equal(resolveExtraPax({ manual: true, manualCount: 5, peopleCount: 2, petCount: 4 }), 5);
  assert.equal(resolveExtraPax({
    manual: true,
    manualCount: 5,
    petCount: 3,
    previousPetCount: 2
  }), 6);
  assert.equal(resolveExtraPax({
    manual: true,
    manualCount: 1,
    petCount: 1,
    previousPetCount: 2
  }), 0);
});

test("package records can override the included headcount and the extra fee", () => {
  const custom = { includedPeople: 1, includedPets: 1, extraPaxFee: 500 };
  assert.equal(packageIncludedPeople(custom), 1);
  assert.equal(packageIncludedPets({}), 1);
  assert.equal(packageIncludedPeople(null), 2);
  assert.equal(packageExtraPaxFee(custom), 500);
  assert.equal(packageExtraPaxFee({ price: 2388 }), 300);
  assert.equal(countExtraPax({
    peopleCount: 2,
    petCount: 2,
    includedPeople: packageIncludedPeople(custom),
    includedPets: packageIncludedPets(custom)
  }), 2);
  const quote = quoteBooking({ packagePrice: 2388, extraPaxCount: 1, extraPaxRate: 500 });
  assert.equal(quote.extraPaxCost, 500);
  assert.equal(quote.total, 2888);
});

test("package menu shows the included rental and leaves other packages unchanged", () => {
  assert.equal(packageOptionLabel(studio), "Pawfect Studio (HK$ 3888 · 已包租金 1500)");
  assert.equal(packageOptionLabel(outdoor), "Pawfect Outdoor (HK$ 2788)");
});
