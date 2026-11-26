const dateTime = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
const number = new Intl.NumberFormat("th-TH");

/** 26 พ.ย. 2569 14:00 (Buddhist year, Bangkok time) */
export const formatDateTime = (d: Date | string | number) => dateTime.format(new Date(d));
export const formatNumber = (n: number) => number.format(n);
