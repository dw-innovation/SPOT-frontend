// A small in-memory MongoDB for the route tests: the calls the app makes
// (insertOne, findOne by _id or fields, updateOne with $set/$push and upsert,
// findOneAndUpdate with $inc/$setOnInsert, deleteOne, the index calls).

type Doc = Record<string, unknown>;

const matches = (doc: Doc, filter: Doc) =>
  Object.entries(filter).every(([key, want]) => {
    const have = doc[key];
    if (want && typeof want === "object" && !Array.isArray(want) && !(want instanceof Date)) {
      const ops = want as Record<string, unknown>;
      if ("$lte" in ops) return have instanceof Date && have <= (ops.$lte as Date);
      if ("$gte" in ops) return have instanceof Date && have >= (ops.$gte as Date);
    }
    return have === want;
  });

export const fakeMongo = () => {
  const store = new Map<string, Doc[]>();
  const docs = (name: string) => {
    if (!store.has(name)) store.set(name, []);
    return store.get(name)!;
  };
  const collection = (name: string) => ({
    insertOne: async (doc: Doc) => {
      docs(name).push({ ...doc });
      return { acknowledged: true };
    },
    findOne: async (filter: Doc) => docs(name).find((d) => matches(d, filter)) ?? null,
    countDocuments: async (filter: Doc) => docs(name).filter((d) => matches(d, filter)).length,
    deleteOne: async (filter: Doc) => {
      const list = docs(name);
      const i = list.findIndex((d) => matches(d, filter));
      if (i >= 0) list.splice(i, 1);
      return { deletedCount: i >= 0 ? 1 : 0 };
    },
    updateOne: async (filter: Doc, update: Doc, options: { upsert?: boolean } = {}) => {
      let doc = docs(name).find((d) => matches(d, filter));
      if (!doc && options.upsert) {
        doc = { ...filter };
        docs(name).push(doc);
      }
      if (!doc) return { matchedCount: 0 };
      Object.assign(doc, update.$set ?? {});
      for (const [key, value] of Object.entries((update.$push ?? {}) as Doc)) {
        const each = (value as { $each?: unknown[] }).$each ?? [value];
        const slice = (value as { $slice?: number }).$slice;
        const list = [...((doc[key] as unknown[]) ?? []), ...each];
        doc[key] = slice !== undefined ? list.slice(slice) : list;
      }
      return { matchedCount: 1 };
    },
    findOneAndUpdate: async (filter: Doc, update: Doc, options: { upsert?: boolean } = {}) => {
      let doc = docs(name).find((d) => matches(d, filter));
      if (!doc && options.upsert) {
        doc = { ...filter, ...((update.$setOnInsert as Doc) ?? {}) };
        docs(name).push(doc);
      }
      if (!doc) return null;
      for (const [key, by] of Object.entries((update.$inc ?? {}) as Record<string, number>)) {
        doc[key] = ((doc[key] as number) ?? 0) + by;
      }
      return doc;
    },
    createIndexes: async () => [],
    createIndex: async () => "ok",
  });
  return {
    store,
    docs,
    db: { collection, command: async () => ({ ok: 1 }) },
    client: { db: () => ({ collection, command: async () => ({ ok: 1 }) }) },
  };
};
