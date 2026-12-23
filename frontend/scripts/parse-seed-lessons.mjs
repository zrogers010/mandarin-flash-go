#!/usr/bin/env node
/**
 * Parse slug/title/description from backend/db/migrations/004_seed_lessons.sql.
 * Shared by generate-sitemap.mjs and prerender.mjs — single source of truth.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const LESSONS_SQL_PATH = path.join(
  __dirname,
  '..',
  '..',
  'backend',
  'db',
  'migrations',
  '004_seed_lessons.sql'
);

/**
 * Parse a SQL single-quoted string starting at `start` (must point at opening ').
 * Handles escaped quotes (`''` → `'`).
 * @returns {{ value: string, end: number }}
 */
export function parseSqlString(sql, start) {
  if (sql[start] !== "'") {
    throw new Error(`Expected opening quote at index ${start}`);
  }

  let i = start + 1;
  let value = '';

  while (i < sql.length) {
    const ch = sql[i];
    if (ch === "'") {
      if (sql[i + 1] === "'") {
        value += "'";
        i += 2;
        continue;
      }
      return { value, end: i + 1 };
    }
    value += ch;
    i += 1;
  }

  throw new Error(`Unterminated SQL string starting at index ${start}`);
}

/**
 * After VALUES (, read the next N single-quoted string literals,
 * skipping whitespace/commas between them.
 */
function parseLeadingQuotedValues(valuesBlock, count) {
  const valuesIdx = valuesBlock.search(/VALUES\s*\(/i);
  if (valuesIdx === -1) {
    return null;
  }

  let i = valuesBlock.indexOf('(', valuesIdx) + 1;
  const values = [];

  for (let n = 0; n < count; n += 1) {
    while (i < valuesBlock.length && /[\s,]/.test(valuesBlock[i])) {
      i += 1;
    }
    if (valuesBlock[i] !== "'") {
      return null;
    }
    const parsed = parseSqlString(valuesBlock, i);
    values.push(parsed.value);
    i = parsed.end;
  }

  return values;
}

/**
 * Load seeded lessons from the SQL migration.
 * @returns {{ slug: string, title: string, description: string }[]}
 */
export function loadSeedLessons(sqlPath = LESSONS_SQL_PATH) {
  if (!fs.existsSync(sqlPath)) {
    console.error(`ERROR: Lesson seed file not found at ${sqlPath}`);
    console.error('This is required for sitemap generation and lesson prerendering.');
    process.exit(1);
  }

  const sqlContent = fs.readFileSync(sqlPath, 'utf-8');
  const insertBlocks = sqlContent.split(/INSERT\s+INTO\s+lessons/i);
  const lessons = [];

  for (const block of insertBlocks) {
    if (!/VALUES/i.test(block)) continue;

    const parsed = parseLeadingQuotedValues(block, 3);
    if (!parsed) continue;

    const [slug, title, description] = parsed;
    if (!slug) continue;

    lessons.push({ slug, title, description });
  }

  if (lessons.length === 0) {
    console.error('ERROR: No lessons found in seed file');
    console.error('Expected INSERT INTO lessons ... VALUES (\'slug\', \'title\', \'description\', ...)');
    process.exit(1);
  }

  return lessons;
}
