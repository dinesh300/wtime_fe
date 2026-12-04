// Single source of truth for which config fields are standard (company-wide,
// overridable per store) and which are store-only.
export const FIELDS = {
  checkin: {
    standard: ["checkInMinutesPerPerson", "urgentPromiseMinutes", "treatAllAsUrgent", "countChildWithAdult", "excludePersonBeingServed"],
    storeOnly: ["windowsOpen", "videoSource"],
  },
  pharmacy: {
    standard: ["rxPerPharmacistPerMinute", "avgRxPerCustomer", "includedPickupTypes"],
    storeOnly: ["dataSource", "latestPromiseTime", "lateBacklogRx", "pharmacistsOnShift"],
  },
  rules: {
    standard: ["minimumWaitMinutes", "alertWhenLateByMinutes", "backlogLimitRx"],
    storeOnly: ["storeCloseTime"],
  },
};

export const isStandard = (section, name) => FIELDS[section].standard.includes(name);

export const pick = (obj, keys) =>
  Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]]));

// Deep equality; arrays compare order-insensitively (pickup type lists).
export function sameValue(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) {
    return JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  }
  return JSON.stringify(a) === JSON.stringify(b);
}

// Overrides to save for a store: all store-only fields, plus standard fields
// whose value differs from the standard.
export function toOverrides(section, effective, standard) {
  const out = pick(effective, FIELDS[section].storeOnly);
  for (const k of FIELDS[section].standard) {
    if (k in effective && !sameValue(effective[k], standard[k])) out[k] = effective[k];
  }
  return out;
}
