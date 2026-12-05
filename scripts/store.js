// localStorage with safe defaults: bad JSON or the wrong shape falls back, and failed writes are ignored.
const store = {
  get(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(fallback)) return Array.isArray(value) ? value.filter(Boolean) : fallback;
      if (fallback && typeof fallback === "object") return value && typeof value === "object" && !Array.isArray(value) ? value : fallback;
      return typeof value === typeof fallback ? value : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // storage is full or blocked: the app keeps working, it just won't remember
    }
  }
};
