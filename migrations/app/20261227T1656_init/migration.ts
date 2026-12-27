#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/5613eb1577ef48179e4c5b42e4aa11e61ba239952d401de53b1876513a1bf8b4/contract';
import endContract from '../../snapshots/5613eb1577ef48179e4c5b42e4aa11e61ba239952d401de53b1876513a1bf8b4/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'CloudflareDnsRecord',
        columns: [
          col('authKey', 'character varying(64)', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1', typeParams: { length: 64 } },
          }),
          col('cloudflareDnsZoneId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('lastIpAddress', 'character varying(45)', {
            codecRef: { codecId: 'sql/varchar@1', typeParams: { length: 45 } },
          }),
          col('lastIpAddressTimestamp', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('lastUpdateWasSuccessful', 'bool', { codecRef: { codecId: 'pg/bool@1' } }),
          col('name', 'character varying(255)', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1', typeParams: { length: 255 } },
          }),
          col('type', 'character varying(8)', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1', typeParams: { length: 8 } },
          }),
        ],
        constraints: [primaryKey(['id'], { name: 'CloudflareDnsRecord_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'CloudflareDnsZone',
        columns: [
          col('authToken', 'character varying(255)', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1', typeParams: { length: 255 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('name', 'character varying(255)', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1', typeParams: { length: 255 } },
          }),
        ],
        constraints: [primaryKey(['id'], { name: 'CloudflareDnsZone_pkey' })],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CloudflareDnsRecord',
        index: 'CloudflareDnsRecord_name_type_key',
        columns: ['name', 'type'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'CloudflareDnsZone',
        index: 'CloudflareDnsZone_name_key',
        columns: ['name'],
        extras: { unique: true },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'CloudflareDnsRecord',
        foreignKey: {
          name: 'CloudflareDnsRecord_cloudflareDnsZoneId_fkey',
          columns: ['cloudflareDnsZoneId'],
          references: { schema: 'public', table: 'CloudflareDnsZone', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
