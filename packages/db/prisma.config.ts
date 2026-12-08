import path from 'node:path';
import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// Load the repo-root .env so Prisma CLI commands work from any workspace.
config({ path: path.resolve(__dirname, '../../.env') });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Optional here so `prisma generate` works without a database; migrate needs it set.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
