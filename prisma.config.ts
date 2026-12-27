import 'dotenv/config';
import { defineConfig as ormConfig } from '@prisma/orm-postgres/config';
import { definePrismaConfig } from 'prisma/config';

export default definePrismaConfig({
  orm: ormConfig({
    contract: './src/prisma/contract.prisma',
    // Not required for `prisma contract emit` (e.g. during the Docker build), only for commands that connect to the database.
    db: { connection: process.env['DATABASE_URL'] ?? '' },
  }),
});
