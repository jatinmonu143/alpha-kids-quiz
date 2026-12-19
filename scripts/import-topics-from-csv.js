const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");

function loadDatabaseUrl() {
  if (process.env.PRISMA_DATABASE_URL) return;
  const envPath = path.join(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  const line = content
    .split(/\r?\n/)
    .find((l) => l.trim().startsWith("PRISMA_DATABASE_URL="));
  if (!line) return;
  const raw = line.split("=").slice(1).join("=").trim();
  if (!raw) return;
  const quote = raw[0];
  if (quote === '"' || quote === "'") {
    const end = raw.indexOf(quote, 1);
    process.env.PRISMA_DATABASE_URL = end > 0 ? raw.slice(1, end) : raw.slice(1);
    return;
  }
  const hashIndex = raw.indexOf(" #");
  process.env.PRISMA_DATABASE_URL = (hashIndex > -1 ? raw.slice(0, hashIndex) : raw).trim();
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(current);
      current = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(current);
      rows.push(row);
      row = [];
      current = "";
      continue;
    }

    current += char;
  }

  if (current.length || row.length) {
    row.push(current);
    rows.push(row);
  }

  return rows;
}

function toBoolean(value) {
  const v = String(value || "").trim().toLowerCase();
  if (v === "true" || v === "1" || v === "yes") return true;
  return false;
}

function toNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isNaN(n) ? fallback : n;
}

async function main() {
  loadDatabaseUrl();
  const filePath = process.argv[2] || "topic-seeds/grade-4-math-topics.csv";
  const abs = path.isAbsolute(filePath) ? filePath : path.join(process.cwd(), filePath);

  if (!fs.existsSync(abs)) {
    throw new Error(`CSV not found: ${abs}`);
  }

  const raw = fs.readFileSync(abs, "utf8");
  const rows = parseCsv(raw).filter((r) => r.length && r.some((c) => String(c || "").trim()));
  if (rows.length < 2) throw new Error("CSV has no data rows.");

  const headers = rows[0].map((h) => String(h || "").trim());
  const dataRows = rows.slice(1);

  const prisma = new PrismaClient();
  let created = 0;
  let updated = 0;

  for (const row of dataRows) {
    const record = {};
    headers.forEach((h, idx) => {
      record[h] = row[idx] ?? "";
    });

    const subject = String(record.subject || "").trim();
    const grade = toNumber(record.grade, 4);
    const title = String(record.title || "").trim();
    const slug = String(record.slug || "").trim();
    const intro = String(record.intro || "").trim();
    const metaTitle = String(record.metaTitle || "").trim();
    const metaDescription = String(record.metaDescription || "").trim();
    const published = toBoolean(record.published);
    const sortOrder = toNumber(record.sortOrder, 0);

    if (!subject || !title || !slug) continue;

    const payload = {
      subject,
      grade,
      title,
      slug,
      intro: intro || null,
      metaTitle: metaTitle || null,
      metaDescription: metaDescription || null,
      published,
      sortOrder,
    };

    const existing = await prisma.topic.findUnique({
      where: { subject_grade_slug: { subject, grade, slug } },
      select: { id: true },
    });

    if (existing) {
      await prisma.topic.update({ where: { id: existing.id }, data: payload });
      updated += 1;
    } else {
      await prisma.topic.create({ data: payload });
      created += 1;
    }
  }

  await prisma.$disconnect();
  console.log(`Topics import complete. Created: ${created}, Updated: ${updated}`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
