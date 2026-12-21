const USAGE_KEY = "talaadarna_admin_usage";

const LIMITS = {
  reads: 50000,
  writes: 20000,
  deletes: 20000,
  cloudinary: 25,
};

function firestoreDayKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map(({ type, value }) => [type, value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
}

function cloudinaryMonthKey(date = new Date()) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function storedUsage() {
  const raw = localStorage.getItem(USAGE_KEY);
  return raw ? JSON.parse(raw) : {};
}

function countIfPeriodMatches(value, matchesPeriod) {
  return matchesPeriod ? Number(value) || 0 : 0;
}

export function getUsage() {
  const saved = storedUsage();
  const currentFirestoreDay = firestoreDayKey();
  const currentCloudinaryMonth = cloudinaryMonthKey();
  const sameFirestoreDay = saved.firestoreDay === currentFirestoreDay;
  const sameCloudinaryMonth =
    saved.cloudinaryMonth === currentCloudinaryMonth ||
    saved.month === currentCloudinaryMonth;

  return {
    firestoreDay: currentFirestoreDay,
    cloudinaryMonth: currentCloudinaryMonth,
    reads: countIfPeriodMatches(saved.reads, sameFirestoreDay),
    writes: countIfPeriodMatches(saved.writes, sameFirestoreDay),
    deletes: countIfPeriodMatches(saved.deletes, sameFirestoreDay),
    cloudinary: countIfPeriodMatches(saved.cloudinary, sameCloudinaryMonth),
  };
}

export function recordUsage(type, amount = 1) {
  const usage = getUsage();
  usage[type] = (Number(usage[type]) || 0) + amount;
  localStorage.setItem(USAGE_KEY, JSON.stringify(usage));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("usage-updated"));
  }
  return usage;
}

export function usageLimits() {
  return LIMITS;
}
