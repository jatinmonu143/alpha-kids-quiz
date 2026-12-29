// In-memory stand-in for the short-lived, server-side token table.
export function makeTokenStore() {
  const entries = new Map();
  return {
    create: async ({ data }) => entries.set(data.digest, data),
    findUnique: async ({ where }) => entries.get(where.digest),
    deleteMany: async ({ where }) => {
      let count = 0;
      for (const [key, row] of entries) {
        if (where.digest && key !== where.digest) continue;
        if (where.email && row.email !== where.email) continue;
        if (where.purpose?.in ? !where.purpose.in.includes(row.purpose) :
          where.purpose && row.purpose !== where.purpose) continue;
        if (where.expiresAt?.lte && row.expiresAt > where.expiresAt.lte) continue;
        if (where.expiresAt?.gt && row.expiresAt <= where.expiresAt.gt) continue;
        entries.delete(key);
        count++;
      }
      return { count };
    },
  };
}
