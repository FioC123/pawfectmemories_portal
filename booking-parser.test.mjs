import assert from "node:assert/strict";
import test from "node:test";
import { parseBookingMessage, SHOOT_LOCATION_PRESETS, splitPetNames } from "./booking-parser.js";

const NOW = new Date(2026, 11, 1);
const PACKAGES = [
  { name: "室內家庭", price: 1800 },
  { name: "上門拍攝", price: 2200 },
  { name: "戶外公園", price: 2000 }
];

function parse(text, packages = PACKAGES) {
  return parseBookingMessage(text, { packages, now: NOW });
}

test("a labelled WhatsApp message fills every booking field", () => {
  const result = parse(`
主人：陳大文
電話：9123 4567
毛孩：Mochi
日期：2026/12/20
時間：下午3點
地點：西九藝術公園
套餐：上門
`);
  assert.equal(result.phone, "91234567");
  assert.equal(result.clientName, "陳大文");
  assert.equal(result.petName, "Mochi");
  assert.equal(result.shootDate, "2026-12-20");
  assert.equal(result.shootTime, "15:00");
  assert.equal(result.location, "西九藝術公園");
  assert.equal(result.packageName, "上門拍攝");
  assert.match(result.summary.join("、"), /電話 91234567/);
  assert.match(result.summary.join("、"), /毛孩 Mochi/);
});

test("phone numbers keep the 8 Hong Kong digits", () => {
  assert.equal(parse("電話 91234567").phone, "91234567");
  assert.equal(parse("電話：9123-4567").phone, "91234567");
  assert.equal(parse("WhatsApp +852 9123 4567").phone, "91234567");
  assert.equal(parse("聯絡 85291234567").phone, "91234567");
  assert.equal(parse("手機：6123 4567").phone, "61234567");
  assert.equal(parse("20/12/2026 電話 91234567").phone, "91234567");
  assert.equal(parse("日期 2026-12-01 想預約").phone, "");
  assert.equal(parse("沒有電話").phone, "");
});

test("shoot dates accept the formats guests actually send", () => {
  assert.equal(parse("2026-12-20").shootDate, "2026-12-20");
  assert.equal(parse("2026/12/20").shootDate, "2026-12-20");
  assert.equal(parse("2026年12月20日").shootDate, "2026-12-20");
  assert.equal(parse("20/12/2026").shootDate, "2026-12-20");
  assert.equal(parse("20-12-26").shootDate, "2026-12-20");
  assert.equal(parse("12月20日").shootDate, "2026-12-20");
  assert.equal(parse("12月20號").shootDate, "2026-12-20");
  assert.equal(parse("20/12").shootDate, "2026-12-20");
  assert.equal(parse("15/11").shootDate, "2027-11-15");
  assert.equal(parse("11月15日").shootDate, "2027-11-15");
  assert.equal(parse("31/02/2026").shootDate, "");
});

test("shoot times cover 24-hour, am/pm, and Chinese periods", () => {
  assert.equal(parse("14:00").shootTime, "14:00");
  assert.equal(parse("2:30pm").shootTime, "14:30");
  assert.equal(parse("2:30 pm").shootTime, "14:30");
  assert.equal(parse("2.30pm").shootTime, "14:30");
  assert.equal(parse("2pm").shootTime, "14:00");
  assert.equal(parse("下午3點").shootTime, "15:00");
  assert.equal(parse("下午3點30分").shootTime, "15:30");
  assert.equal(parse("下午3點半").shootTime, "15:30");
  assert.equal(parse("上午11:30").shootTime, "11:30");
  assert.equal(parse("上午12點").shootTime, "00:00");
  assert.equal(parse("晚上8點").shootTime, "20:00");
  assert.equal(parse("中午12點").shootTime, "12:00");
  assert.equal(parse("時間：3點").shootTime, "15:00");
  assert.equal(parse("時間：10點").shootTime, "10:00");
  assert.equal(parse("14：00").shootTime, "14:00");
});

test("packages match a full name or a 上門 / 室內 / 戶外 keyword", () => {
  assert.equal(parse("套餐：室內家庭").packageName, "室內家庭");
  assert.equal(parse("想約上門拍攝").packageName, "上門拍攝");
  assert.equal(parse("戶外可以嗎").packageName, "戶外公園");
  assert.equal(parse("室內", []).packageName, "");
  assert.equal(parseBookingMessage("上門", { packages: [{ name: "日系" }], now: NOW }).packageName, "");
});

test("locations prefer a label, then a known park, then studio words", () => {
  assert.equal(parse("地點：家中客廳").location, "家中客廳");
  assert.equal(parse("場地：啟德空中花園").location, "啟德空中花園");
  assert.equal(parse("數碼港海濱公園 室內").location, "數碼港海濱公園");
  assert.equal(parse("想室內影").location, "室內 Studio");
  assert.equal(parse("上門幾多錢").location, "上門拍攝");
  assert.equal(SHOOT_LOCATION_PRESETS.includes("彭福公園"), true);
  assert.equal(parse("彭福公園見").location, "彭福公園");
});

test("names stay on their own labels", () => {
  assert.equal(parse("姓名：陳大文 電話：91234567").clientName, "陳大文");
  assert.equal(parse("寵物：豆豆").petName, "豆豆");
  assert.equal(parse("狗狗：Mochi").petName, "Mochi");
  assert.equal(parse("毛孩名：Boba").petName, "Boba");
});

test("a loose message still separates date, time, park, and phone", () => {
  const result = parse("哈囉 12月5日 2:30pm 數碼港海濱公園 室內 電話852 6123-4567");
  assert.equal(result.shootDate, "2026-12-05");
  assert.equal(result.shootTime, "14:30");
  assert.equal(result.location, "數碼港海濱公園");
  assert.equal(result.packageName, "室內家庭");
  assert.equal(result.phone, "61234567");
});

const FIO_MESSAGE = `
主人稱呼： Evie Wong, Jay Hui
寵物稱呼： Cleo, Dio
拍攝人數：2人
電話號碼： 64881691
預想拍攝日期同時間：30/1 15:00-16:30
拍攝地點： 鴨脷洲海怡半島15座屋企
`;

const FIO_PACKAGES = [
  { name: "Pawfect Studio", price: 3888 },
  { name: "Pawfect On-site", price: 2388 },
  { name: "Pawfect Outdoor", price: 2788 }
];

test("Fio's WhatsApp message fills both owners, both pets, and the next 30/1", () => {
  const result = parseBookingMessage(FIO_MESSAGE, {
    packages: FIO_PACKAGES,
    now: new Date(2026, 11, 2)
  });
  assert.equal(result.clientName, "Evie Wong, Jay Hui");
  assert.deepEqual(result.petNames, ["Cleo", "Dio"]);
  assert.equal(result.petName, "Cleo、Dio");
  assert.equal(result.peopleCount, 2);
  assert.equal(result.kidsCount, 0);
  assert.equal(result.peopleFound, true);
  assert.equal(result.phone, "64881691");
  assert.equal(result.shootDate, "2027-01-30");
  assert.equal(result.shootTime, "15:00");
  assert.equal(result.location, "鴨脷洲海怡半島15座屋企");
  assert.equal(result.packageName, "Pawfect On-site");
  assert.match(result.summary.join("、"), /客人 Evie Wong, Jay Hui/);
  assert.match(result.summary.join("、"), /毛孩 Cleo、Dio/);
});

test("a missing year rolls to the next upcoming date", () => {
  const onDec = { now: new Date(2026, 11, 2) };
  assert.equal(parseBookingMessage("日期：30/1", onDec).shootDate, "2027-01-30");
  assert.equal(parseBookingMessage("30/1", { now: new Date(2027, 0, 15) }).shootDate, "2027-01-30");
  assert.equal(parseBookingMessage("30/1", { now: new Date(2027, 0, 30) }).shootDate, "2027-01-30");
  assert.equal(parseBookingMessage("30/1", { now: new Date(2027, 1, 1) }).shootDate, "2028-01-30");
});

test("a time range keeps the start and is not read as a date", () => {
  assert.equal(parse("預想拍攝日期同時間：30/1 15:00-16:30").shootTime, "15:00");
  assert.equal(parse("時間：15:00-16:30").shootTime, "15:00");
  assert.equal(parse("時間：9:30-10:45").shootDate, "");
  assert.equal(parse("下午3:00-4:30").shootTime, "15:00");
});

test("pet names split on the separators guests actually type", () => {
  assert.deepEqual(splitPetNames("Cleo, Dio"), ["Cleo", "Dio"]);
  assert.deepEqual(splitPetNames("Cleo，Dio、Mochi/Luna & Bean 和 Max 同 Milo 及 Coco"), ["Cleo", "Dio", "Mochi", "Luna", "Bean", "Max", "Milo", "Coco"]);
  assert.deepEqual(splitPetNames("同同"), ["同同"]);
  assert.deepEqual(parse("寵物稱呼： Cleo, Dio").petNames, ["Cleo", "Dio"]);
  assert.deepEqual(parse("毛孩稱呼：Mochi／豆豆").petNames, ["Mochi", "豆豆"]);
  assert.deepEqual(parse("寵物名稱：Boba & Mochi").petNames, ["Boba", "Mochi"]);
  assert.deepEqual(parse("寵物：Cleo和Dio").petNames, ["Cleo", "Dio"]);
  assert.equal(parse("狗狗：Mochi").petName, "Mochi");
});

test("headcount keeps adults and free kids apart", () => {
  const family = parse("拍攝人數：2大1細");
  assert.equal(family.peopleCount, 2);
  assert.equal(family.kidsCount, 1);
  const plain = parse("人數：3位");
  assert.equal(plain.peopleCount, 3);
  assert.equal(plain.kidsCount, 0);
  assert.equal(parse("人數：2 人").peopleCount, 2);
  assert.equal(parse("沒有人數").peopleFound, false);
});

test("older name labels still work and keep both owners", () => {
  assert.equal(parse("客人稱呼：Evie Wong, Jay Hui").clientName, "Evie Wong, Jay Hui");
  assert.equal(parse("主人：Evie Wong, Jay Hui").clientName, "Evie Wong, Jay Hui");
  assert.equal(parse("姓名：陳大文 電話：91234567").clientName, "陳大文");
});

test("home wording picks On-site when the guest did not name a package", () => {
  const packages = FIO_PACKAGES;
  const home = (text) => parseBookingMessage(text, { packages, now: NOW }).packageName;
  assert.equal(home("拍攝地點：家中客廳"), "Pawfect On-site");
  assert.equal(home("地點：屋苑會所"), "Pawfect On-site");
  assert.equal(home("地點：海怡半島15座"), "Pawfect On-site");
  assert.equal(home("想上門影"), "Pawfect On-site");
  assert.equal(home("地點：西九藝術公園"), "");
  assert.equal(home("套餐：Pawfect Outdoor\n地點：鴨脷洲屋企"), "Pawfect Outdoor");
  assert.equal(parseBookingMessage("地點：家中", {
    packages: [{ name: "上門拍攝", price: 2200 }],
    now: NOW
  }).packageName, "上門拍攝");
});

test("blank or unrelated text stays empty", () => {
  const result = parse("   ");
  assert.deepEqual(result.summary, []);
  assert.equal(result.phone, "");
  const noise = parse("你好，可唔可以再平啲？");
  assert.equal(noise.phone, "");
  assert.equal(noise.shootDate, "");
  assert.equal(noise.shootTime, "");
  assert.equal(noise.clientName, "");
});
