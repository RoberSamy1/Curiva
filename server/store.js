import { MongoClient } from 'mongodb';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const collections = ['users', 'providers', 'bookings', 'reviews', 'settings', 'favorites'];
const indexes = [
  ['users', { email: 1 }, { unique: true }],
  ['providers', { userId: 1 }, { unique: true }],
  ['providers', { status: 1, cityKey: 1, services: 1 }],
  ['bookings', { patientId: 1, scheduledAt: -1 }],
  ['bookings', { providerId: 1, scheduledAt: -1 }],
  ['bookings', { providerId: 1, scheduledAt: 1 }, { unique: true, partialFilterExpression: { slotReserved: true } }],
  ['bookings', { providerId: 1, reservedMinutes: 1 }, {
    unique: true, partialFilterExpression: { reservedMinutes: { $exists: true } },
  }],
  ['reviews', { bookingId: 1 }, { unique: true }],
  ['reviews', { providerId: 1 }],
  ['favorites', { patientId: 1, savedAt: -1 }],
];

export async function mongoStore(uri) {
  if (!uri) throw new Error('Set MONGODB_URI or run npm run demo for a local sample workspace.');
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5_000 });
  try {
    await client.connect();
    const db = client.db();
    await Promise.all(indexes.map(([name, keys, options]) => db.collection(name).createIndex(keys, options)));
    return {
      find: (name, query = {}, options = {}) => db.collection(name).find(query, options).toArray(),
      one: (name, query, options = {}) => db.collection(name).findOne(query, options),
      insert: (name, document) => db.collection(name).insertOne(document),
      remove: (name, query) => db.collection(name).deleteOne(query),
      update: (name, query, fields) =>
        db.collection(name).findOneAndUpdate(query, { $set: fields }, { returnDocument: 'after' }),
      ensure: (name, document) => db.collection(name).updateOne(
        { _id: document._id }, { $setOnInsert: document }, { upsert: true },
      ),
      close: () => client.close(),
    };
  } catch (error) {
    await client.close();
    throw error;
  }
}

// The demo and test store mirrors the database operations used by the app.
export async function localStore(path) {
  let records = Object.fromEntries(collections.map((name) => [name, []]));
  if (path) {
    try {
      records = { ...records, ...JSON.parse(await readFile(path, 'utf8')) };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  let pending = Promise.resolve();
  function write(change) {
    const operation = pending.then(async () => {
      const draft = structuredClone(records);
      const result = change(draft);
      if (path && result !== null) {
        await mkdir(dirname(path), { recursive: true });
        await writeFile(`${path}.tmp`, JSON.stringify(draft), { mode: 0o600 });
        await rename(`${path}.tmp`, path);
      }
      records = draft;
      return structuredClone(result);
    });
    pending = operation.catch(() => {});
    return operation;
  }

  function matches(row, query) {
    return Object.entries(query).every(([key, value]) => {
      if (value && typeof value === 'object') {
        return Object.entries(value).every(([operator, operand]) => {
          if (operator === '$in') return operand.includes(row[key]);
          if (operator === '$exists') return Object.hasOwn(row, key) === operand;
          if (operator === '$gt') return row[key] > operand;
          if (operator === '$lt') return row[key] < operand;
          throw new Error(`Unsupported local store query operator: ${operator}`);
        });
      }
      return Array.isArray(row[key]) ? row[key].includes(value) : row[key] === value;
    });
  }

  function read(name, query, { sort = {}, projection = {} } = {}) {
    const keyOrder = Object.entries(sort);
    return records[name].filter((row) => matches(row, query)).sort((a, b) => {
      for (const [key, direction] of keyOrder) {
        if (a[key] !== b[key]) return (a[key] > b[key] ? 1 : -1) * direction;
      }
      return 0;
    }).map((row) => structuredClone(Object.fromEntries(
      Object.entries(row).filter(([key]) => projection[key] !== 0),
    )));
  }

  function checkUnique(name, rows, candidate, previous) {
    const rules = indexes.filter(([collection, , options]) => collection === name && options?.unique);
    const duplicate = rows.some((row) => row !== previous && (row._id === candidate._id ||
      rules.some(([, keys, { partialFilterExpression }]) =>
        (!partialFilterExpression || (matches(row, partialFilterExpression) && matches(candidate, partialFilterExpression))) &&
        Object.keys(keys).every((key) => {
          const previousValues = Array.isArray(row[key]) ? row[key] : [row[key]];
          const nextValues = Array.isArray(candidate[key]) ? candidate[key] : [candidate[key]];
          return nextValues.some((value) => previousValues.includes(value));
        }))));
    if (duplicate) throw Object.assign(new Error('Duplicate record'), { code: 11000 });
  }

  return {
    find: async (name, query = {}, options) => read(name, query, options),
    one: async (name, query, options) => read(name, query, options)[0] ?? null,
    insert: (name, document) => write((draft) => {
      checkUnique(name, draft[name], document);
      draft[name].push(document);
      return document;
    }),
    remove: (name, query) => write((draft) => {
      const index = draft[name].findIndex((row) => matches(row, query));
      if (index < 0) return null;
      return draft[name].splice(index, 1)[0];
    }),
    update: (name, query, fields) => write((draft) => {
      const row = draft[name].find((item) => matches(item, query));
      if (!row) return null;
      checkUnique(name, draft[name], { ...row, ...fields }, row);
      for (const [key, value] of Object.entries(fields)) {
        const [parent, child] = key.split('.');
        if (child) {
          row[parent] ??= {};
          row[parent][child] = value;
        } else {
          row[key] = value;
        }
      }
      return row;
    }),
    ensure: (name, document) => write((draft) => {
      if (draft[name].some((row) => row._id === document._id)) return null;
      checkUnique(name, draft[name], document);
      draft[name].push(document);
      return document;
    }),
    close: () => pending,
  };
}
