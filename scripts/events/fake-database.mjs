export function fakeDatabase(seed = []) {
  const db = {
    tables: { external_events: structuredClone(seed), external_ingestion_runs: [], external_event_rejections: [], external_geocode_cache: [] },
    calls: [], leased: false, failTable: null, id: 0,
    rpc: async (name) => {
      db.calls.push({ rpc: name });
      if (name === "external_ingest_acquire") {
        if (db.leased) return { data: false, error: null };
        db.leased = true; return { data: true, error: null };
      }
      db.leased = false; return { data: null, error: null };
    },
    from(table) {
      const filters = [];
      let action = "read", payload, cap = Infinity;
      const q = {
        select() { return q; },
        eq(k, v) { filters.push((r) => r[k] === v); return q; },
        in(k, values) { filters.push((r) => values.includes(r[k])); return q; },
        lt(k, v) { filters.push((r) => r[k] < v); return q; },
        gt(k, v) { filters.push((r) => r[k] > v); return q; },
        lte(k, v) { filters.push((r) => r[k] <= v); return q; },
        contains(k, values) {
          filters.push((r) => values.every((v) => (r[k] ?? []).some((a) => Object.entries(v).every(([key, value]) => a[key] === value))));
          return q;
        },
        limit(n) { cap = n; return q; },
        update(row) { action = "update"; payload = structuredClone(row); return q; },
        insert(row) { action = "insert"; payload = structuredClone(row); return q; },
        async maybeSingle() {
          const result = await execute();
          return { data: result.data?.length === 1 ? result.data[0] : null,
            error: result.error ?? (result.data?.length > 1 ? { message: "multiple rows" } : null) };
        },
        then(resolve, reject) { return execute().then(resolve, reject); },
      };
      async function execute() {
        db.calls.push({ table, action, payload });
        if (db.failTable === table) return { data: null, error: { message: "injected database failure" } };
        const rows = db.tables[table] ?? (db.tables[table] = []);
        const selected = rows.filter((r) => filters.every((f) => f(r))).slice(0, cap);
        if (action === "insert") {
          const inserted = (Array.isArray(payload) ? payload : [payload]).map((r) => ({ id: "row-" + (++db.id), ...r }));
          if (table === "external_events" && inserted.some((r) => rows.some((old) =>
            (r.source === old.source && r.source_event_id === old.source_event_id) || r.fingerprint === old.fingerprint
          ))) return { data: null, error: { message: "unique constraint" } };
          rows.push(...inserted);
          return { data: structuredClone(inserted), error: null };
        }
        if (action === "update") selected.forEach((r) => Object.assign(r, payload));
        return { data: structuredClone(selected), error: null };
      }
      return q;
    },
  };
  return db;
}
