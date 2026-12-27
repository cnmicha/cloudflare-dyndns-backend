import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AppController } from './app.controller';

const record = { id: 7, authKey: 'record-key' };

const request = (headers: Record<string, string> = {}) => ({
  header: (name: string) => headers[name],
  socket: { remoteAddress: '203.0.113.9' },
});

describe('AppController', () => {
  const first = vi.fn();
  const include = vi.fn(() => ({ first }));
  const where = vi.fn(() => ({ include }));
  const prisma = { orm: { CloudflareDnsRecord: { where } } };
  const appService = {
    notifyRecordIpAddress: vi.fn(),
    isRecordUpdateRequired: vi.fn(),
    updateRecordIpAddress: vi.fn(),
  };
  let controller: AppController;

  beforeEach(() => {
    vi.resetAllMocks();
    where.mockReturnValue({ include });
    include.mockReturnValue({ first });
    first.mockResolvedValue(record);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    controller = new AppController(appService as any, prisma as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('getClientIpAddress', () => {
    it('prefers the Cf-Connecting-Ip header', () => {
      expect(controller.getClientIpAddress(request({ 'Cf-Connecting-Ip': '198.51.100.2' }))).toBe('198.51.100.2');
    });

    it('falls back to the socket address', () => {
      expect(controller.getClientIpAddress(request())).toBe('203.0.113.9');
    });
  });

  describe('routes', () => {
    it('PUT reads the API key from the x-api-key header', async () => {
      await controller.putRecordIpAddress('7', request({ 'x-api-key': 'record-key' }));

      expect(appService.notifyRecordIpAddress).toHaveBeenCalledWith(record, '203.0.113.9');
    });

    it('GET takes the API key from the query', async () => {
      await controller.getRecordIpAddress('7', 'record-key', request());

      expect(appService.notifyRecordIpAddress).toHaveBeenCalledWith(record, '203.0.113.9');
    });
  });

  describe('updateRecordIpAddress', () => {
    const update = (apiKey: string = 'record-key') => controller.updateRecordIpAddress('7', apiKey, '198.51.100.2');

    it('loads the record by numeric id together with its zone', async () => {
      await update();

      expect(where).toHaveBeenCalledWith({ id: 7 });
      expect(include).toHaveBeenCalledWith('cloudflareDnsZone');
    });

    it('does not log the auth key or the auth token', async () => {
      first.mockResolvedValue({ ...record, cloudflareDnsZone: { authToken: 'zone-token' } });

      await update();

      const logged = vi.mocked(console.log).mock.calls.join('\n');
      expect(logged).not.toContain('record-key');
      expect(logged).not.toContain('zone-token');
    });

    it('throws NotFoundException for an unknown record', async () => {
      first.mockResolvedValue(null);

      await expect(update()).rejects.toThrow(NotFoundException);
      expect(appService.notifyRecordIpAddress).not.toHaveBeenCalled();
    });

    it.each([['wrong-key'], [''], [undefined]])('throws ForbiddenException for API key %j', async (apiKey) => {
      // Called directly, so that `undefined` is not replaced by the default of `update`
      await expect(controller.updateRecordIpAddress('7', apiKey!, '198.51.100.2')).rejects.toThrow(ForbiddenException);

      expect(appService.notifyRecordIpAddress).not.toHaveBeenCalled();
      expect(appService.updateRecordIpAddress).not.toHaveBeenCalled();
    });

    it('records the IP address but skips the update if none is required', async () => {
      appService.isRecordUpdateRequired.mockReturnValue(false);

      await expect(update()).resolves.toEqual({ success: true, updateWasRequired: false });

      expect(appService.notifyRecordIpAddress).toHaveBeenCalledWith(record, '198.51.100.2');
      expect(appService.updateRecordIpAddress).not.toHaveBeenCalled();
    });

    it('returns the updated record if an update is required', async () => {
      const updated = { name: 'home.example.com', content: '198.51.100.2' };
      appService.isRecordUpdateRequired.mockReturnValue(true);
      appService.updateRecordIpAddress.mockResolvedValue(updated);

      await expect(update()).resolves.toEqual({ success: true, updateWasRequired: true, record: updated });

      expect(appService.updateRecordIpAddress).toHaveBeenCalledWith(record, '198.51.100.2');
    });

    it('propagates update errors', async () => {
      const error = new Error('Cloudflare unavailable');
      appService.isRecordUpdateRequired.mockReturnValue(true);
      appService.updateRecordIpAddress.mockRejectedValue(error);

      await expect(update()).rejects.toBe(error);
    });
  });
});
