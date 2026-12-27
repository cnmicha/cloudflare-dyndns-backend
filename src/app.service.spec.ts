import { inspect } from 'node:util';
import axios, { AxiosError, AxiosHeaders } from 'axios';
import { AppService } from './app.service';

const API = 'https://api.cloudflare.com/client/v4';

// Typed loosely: the contract's branded column types cannot be written as literals
const record: any = {
  id: 7,
  cloudflareDnsZoneId: 1,
  name: 'home.example.com',
  type: 'A',
  lastIpAddress: '192.0.2.1',
  lastIpAddressTimestamp: null,
  lastUpdateWasSuccessful: true,
  authKey: 'record-key',
  cloudflareDnsZone: { id: 1, name: 'example.com', authToken: 'zone-token' },
};

const zone = { id: 'zone-id', name: 'example.com' };
const apiRecord = {
  id: 'record-id',
  name: 'home.example.com',
  type: 'A',
  content: '192.0.2.1',
  proxied: false,
  ttl: 300,
};

const headers = { Authorization: 'Bearer zone-token', 'Content-Type': 'application/json' };

describe('AppService', () => {
  const updateFirst = vi.fn();
  const where = vi.fn(() => ({ updateFirst }));
  const prisma = { orm: { CloudflareDnsRecord: { where } } };
  let service: AppService;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    service = new AppService(prisma as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('notifyRecordIpAddress', () => {
    it('stores the IP address and the time it was seen', async () => {
      vi.useFakeTimers({ now: new Date('2026-01-02T03:04:05Z') });

      await service.notifyRecordIpAddress(record, '198.51.100.2');

      expect(where).toHaveBeenCalledWith({ id: 7 });
      expect(updateFirst).toHaveBeenCalledWith({
        lastIpAddress: '198.51.100.2',
        lastIpAddressTimestamp: new Date('2026-01-02T03:04:05Z'),
      });
    });
  });

  describe('isRecordUpdateRequired', () => {
    it.each([
      ['unchanged IP after a successful update', true, '192.0.2.1', false],
      ['changed IP', true, '198.51.100.2', true],
      ['unchanged IP after a failed update', false, '192.0.2.1', true],
      ['unchanged IP, never updated', null, '192.0.2.1', true],
    ])('%s', (_name, lastUpdateWasSuccessful, ip, expected) => {
      expect(service.isRecordUpdateRequired({ ...record, lastUpdateWasSuccessful }, ip)).toBe(expected);
    });

    it('is required if no IP address was stored yet', () => {
      expect(service.isRecordUpdateRequired({ ...record, lastIpAddress: null }, '192.0.2.1')).toBe(true);
    });
  });

  describe('updateRecordIpAddress', () => {
    const mockGet = (zones: object[], records: object[]) =>
      vi
        .spyOn(axios, 'get')
        .mockResolvedValueOnce({ data: { result: zones } })
        .mockResolvedValueOnce({ data: { result: records } });

    it('patches the matching record and returns only the client info', async () => {
      const get = mockGet(
        [{ id: 'other-zone', name: 'example.org' }, zone],
        [{ ...apiRecord, id: 'aaaa-id', type: 'AAAA' }, { ...apiRecord, id: 'www-id', name: 'www' }, apiRecord],
      );
      const patch = vi
        .spyOn(axios, 'patch')
        .mockResolvedValue({ data: { result: { ...apiRecord, content: '198.51.100.2' } } });

      await expect(service.updateRecordIpAddress(record, '198.51.100.2')).resolves.toEqual({
        name: 'home.example.com',
        type: 'A',
        content: '198.51.100.2',
        proxied: false,
        ttl: 300,
      });

      expect(get).toHaveBeenNthCalledWith(1, `${API}/zones?per_page=200`, { headers });
      expect(get).toHaveBeenNthCalledWith(2, `${API}/zones/zone-id/dns_records?per_page=200`, { headers });
      expect(patch).toHaveBeenCalledWith(
        `${API}/zones/zone-id/dns_records/record-id`,
        { content: '198.51.100.2' },
        { headers },
      );
      expect(where).toHaveBeenCalledWith({ id: 7 });
      expect(updateFirst).toHaveBeenCalledExactlyOnceWith({ lastUpdateWasSuccessful: true });
    });

    it.each([
      ['the zone does not exist', [], [apiRecord], 'zone'],
      ['the record does not exist', [zone], [], 'DNS record'],
      ['only a record of another type exists', [zone], [{ ...apiRecord, type: 'AAAA' }], 'DNS record'],
    ])('fails and marks the update as unsuccessful if %s', async (_name, zones, records, missing) => {
      mockGet(zones, records);
      const patch = vi.spyOn(axios, 'patch');

      await expect(service.updateRecordIpAddress(record, '198.51.100.2')).rejects.toThrow(
        `No matching Cloudflare API ${missing} found`,
      );

      expect(patch).not.toHaveBeenCalled();
      expect(updateFirst).toHaveBeenCalledExactlyOnceWith({ lastUpdateWasSuccessful: false });
    });

    it('does not leak the auth token through Axios errors', async () => {
      const config = { headers: new AxiosHeaders(headers) };
      const response = {
        status: 403,
        statusText: 'Forbidden',
        headers: {},
        config,
        data: { errors: [{ code: 9109 }] },
      };
      vi.spyOn(axios, 'get').mockRejectedValue(
        new AxiosError('Request failed with status code 403', 'ERR_BAD_REQUEST', config, {}, response),
      );

      const error = await service.updateRecordIpAddress(record, '198.51.100.2').catch((e) => e);

      expect(error.message).toBe('Cloudflare API request failed: Request failed with status code 403 [{"code":9109}]');
      expect(inspect(error, { depth: Infinity })).not.toContain('zone-token');
      expect(updateFirst).toHaveBeenCalledExactlyOnceWith({ lastUpdateWasSuccessful: false });
    });

    it('rethrows API errors and marks the update as unsuccessful', async () => {
      mockGet([zone], [apiRecord]);
      const error = new Error('Request failed with status code 403');
      vi.spyOn(axios, 'patch').mockRejectedValue(error);

      await expect(service.updateRecordIpAddress(record, '198.51.100.2')).rejects.toBe(error);

      expect(updateFirst).toHaveBeenCalledExactlyOnceWith({ lastUpdateWasSuccessful: false });
    });
  });
});
