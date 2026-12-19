// Minimal Durable Object binding for deterministic local tests.
// One in-memory object per name. No persistence, retries, alarm scheduler or eviction.
export function namespace(Type, env) {
  const entries = new Map();
  function get(name) {
    if (entries.has(name)) return entries.get(name);
    const rows = new Map();
    let alarm,
      queue = Promise.resolve();
    function serial(fn) {
      const result = queue.then(fn);
      queue = result.catch(() => {});
      return result;
    }
    const storage = {
      get: async (key) => structuredClone(rows.get(key)),
      put: async (key, value) => {
        rows.set(key, structuredClone(value));
      },
      delete: async (key) => rows.delete(key),
      deleteAll: async () => rows.clear(),
      list: async ({ prefix, limit }) =>
        new Map([...rows].filter(([k]) => k.startsWith(prefix)).slice(0, limit)),
      deleteAlarm: async () => {
        alarm = undefined;
      },
      setAlarm: async (value) => {
        alarm = value;
      },
      getAlarm: async () => alarm,
      transaction: (fn) => serial(() => fn(storage)),
    };
    const instance = new Type(
      {
        storage,
        blockConcurrencyWhile: serial,
        waitUntil: (promise) =>
          promise.catch((e) => {
            throw e;
          }),
      },
      env,
    );
    const stub = {
      fetch: (input, init) =>
        instance.fetch(typeof input === "string" ? new Request(input, init) : input),
    };
    entries.set(name, stub);
    return stub;
  }
  return { idFromName: (x) => x, get, getByName: get };
}
