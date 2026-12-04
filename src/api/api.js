const BASE = "/api/v1";

async function request(path, options) {
  const res = await fetch(BASE + path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error?.message) message = body.error.message;
    } catch {
      /* keep default message */
    }
    throw new Error(message);
  }
  return res.json();
}

const put = (body) => ({ method: "PUT", body: JSON.stringify(body) });

export const getStores = () => request("/stores");

export const getWait = (storeId) => request(`/stores/${storeId}/wait`);

export const getStandard = (section) => request(`/standards/${section}`);

export const saveStandard = (section, data) => request(`/standards/${section}`, put(data));

export const getStoreConfig = (storeId, section) => request(`/stores/${storeId}/config/${section}`);

// overrides: store-only fields + changed standard fields. A standard field set
// to null (or left out) means "no override, use the standard value".
export const saveStoreConfig = (storeId, section, overrides) =>
  request(`/stores/${storeId}/config/${section}`, put(overrides));

export const getSample = (section) => request(`/config/${section}/sample`);
