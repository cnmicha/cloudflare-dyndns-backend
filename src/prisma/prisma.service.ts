import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { db } from './db';

@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly db = db;

  get orm() {
    return this.db.orm.public;
  }

  async onModuleDestroy() {
    await this.db.close();
  }
}
