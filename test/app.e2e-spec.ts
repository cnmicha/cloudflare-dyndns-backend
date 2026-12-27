import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import axios from 'axios';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

// Runs against the real database from DATABASE_URL (`npm run db:up`), only the Cloudflare API is mocked.
describe('AppController (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let zoneId: number;
  let recordId: number;

  // Unique, so that the test never touches existing rows
  const zoneName = `e2e-${randomUUID()}.example.com`;
  const recordName = `home.${zoneName}`;
  const apiKey = 'e2e-record-key';

  const url = () => `/record/${recordId}/updateIpAddress`;
  const put = (ip: string) =>
    request(app.getHttpServer()).put(url()).set('x-api-key', apiKey).set('Cf-Connecting-Ip', ip);
  const storedRecord = () => prisma.orm.CloudflareDnsRecord.where({ id: recordId }).first();

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ logger: false });
    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});

    // Typed loosely: the contract's branded column types cannot be written as literals
    const zone = await prisma.orm.CloudflareDnsZone.create({ name: zoneName, authToken: 'e2e-zone-token' } as any);
    zoneId = zone.id;
    const record = await prisma.orm.CloudflareDnsRecord.create({
      cloudflareDnsZoneId: zoneId,
      name: recordName,
      type: 'A',
      authKey: apiKey,
    } as any);
    recordId = record.id;

    vi.spyOn(axios, 'get').mockImplementation(async (requestUrl) => ({
      data: {
        result: requestUrl.includes('/dns_records')
          ? [{ id: 'record-id', name: recordName, type: 'A', proxied: false, ttl: 300 }]
          : [{ id: 'zone-id', name: zoneName }],
      },
    }));
    vi.spyOn(axios, 'patch').mockImplementation(async (_url, body: any) => ({
      data: { result: { name: recordName, type: 'A', content: body.content, proxied: false, ttl: 300 } },
    }));
  });

  afterEach(async () => {
    await prisma.orm.CloudflareDnsRecord.where({ id: recordId }).deleteAndCount();
    await prisma.orm.CloudflareDnsZone.where({ id: zoneId }).deleteAndCount();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('PUT updates the DNS record only when the IP address changed', async () => {
    const updated = {
      success: true,
      updateWasRequired: true,
      record: { name: recordName, type: 'A', content: '198.51.100.2', proxied: false, ttl: 300 },
    };

    await put('198.51.100.2').expect(200, updated);
    await put('198.51.100.2').expect(200, { success: true, updateWasRequired: false });

    expect(axios.patch).toHaveBeenCalledOnce();
    await expect(storedRecord()).resolves.toMatchObject({
      lastIpAddress: '198.51.100.2',
      lastUpdateWasSuccessful: true,
    });
  });

  it('GET accepts the API key as query parameter', async () => {
    const response = await request(app.getHttpServer())
      .get(url())
      .query({ apiKey })
      .set('Cf-Connecting-Ip', '198.51.100.2')
      .expect(200);

    expect(response.body).toMatchObject({ success: true, updateWasRequired: true });
  });

  it('retries the update after the Cloudflare API failed', async () => {
    vi.mocked(axios.patch).mockRejectedValueOnce(new Error('Cloudflare unavailable'));

    await put('198.51.100.2').expect(500);
    await expect(storedRecord()).resolves.toMatchObject({ lastUpdateWasSuccessful: false });

    const response = await put('198.51.100.2').expect(200);
    expect(response.body.updateWasRequired).toBe(true);
    await expect(storedRecord()).resolves.toMatchObject({ lastUpdateWasSuccessful: true });
  });

  it('rejects a wrong or missing API key without storing anything', async () => {
    await request(app.getHttpServer()).put(url()).set('x-api-key', 'wrong').expect(403);
    await request(app.getHttpServer()).get(url()).expect(403);

    expect(axios.get).not.toHaveBeenCalled();
    await expect(storedRecord()).resolves.toMatchObject({ lastIpAddress: null });
  });

  it('returns 404 for an unknown record', async () => {
    await request(app.getHttpServer()).put('/record/2147483647/updateIpAddress').set('x-api-key', apiKey).expect(404);
  });
});
