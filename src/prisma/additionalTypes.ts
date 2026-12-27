import type { Scalars, Shape } from '@prisma/orm-postgres/components/runtime';
import type { Models } from './contract.d';

export type CloudflareDnsRecord = Scalars<Models.public_CloudflareDnsRecord>;
export type CloudflareDnsZone = Scalars<Models.public_CloudflareDnsZone>;

export type CloudflareDnsRecordWithCloudflareDnsZone = Shape<
  Models.public_CloudflareDnsRecord,
  { '+': 'cloudflareDnsZone' }
>;
