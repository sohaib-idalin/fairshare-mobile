import { defineConfig } from 'drizzle-kit';

// Used only to write the SQL for a new migration: `npx drizzle-kit generate`,
// then `node tools/bundle-migrations.mjs` copies it into src/data/migrations.ts.
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/data/schema.ts',
  out: './drizzle',
});
