import { Test, TestingModule } from '@nestjs/testing';
import { db } from './db';
import { PrismaService } from './prisma.service';

describe('PrismaService', () => {
  let service: PrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PrismaService],
    }).compile();

    service = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('exposes the models of the public schema', () => {
    expect(service.orm.CloudflareDnsRecord).toBeDefined();
    expect(service.orm.CloudflareDnsZone).toBeDefined();
  });

  it('closes the database connection when the module is destroyed', async () => {
    const close = vi.spyOn(db, 'close').mockResolvedValue();

    await service.onModuleDestroy();

    expect(close).toHaveBeenCalledOnce();
    close.mockRestore();
  });
});
