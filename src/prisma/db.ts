import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from './contract.d';
import contractJson from './contract.json';

export const contract = contractFromJson<Contract>(contractJson);

// Connects lazily, so importing this module does not need DATABASE_URL to be set yet.
export const db = postgres({
  contract,
  url: process.env.DATABASE_URL,
});
