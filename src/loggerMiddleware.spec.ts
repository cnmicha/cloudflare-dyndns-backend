import { EventEmitter } from 'node:events';
import { Logger } from '@nestjs/common';
import { LoggerMiddleware } from './loggerMiddleware';

describe('LoggerMiddleware', () => {
  const request = { ip: '203.0.113.9', method: 'PUT', originalUrl: '/record/7/updateIpAddress', get: vi.fn() };
  const response = () => Object.assign(new EventEmitter(), { statusCode: 200, get: () => '42' });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not log the query string', () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    const originalUrl = '/record/7/updateIpAddress?apiKey=record-key';

    new LoggerMiddleware().use({ ...request, originalUrl } as any, response() as any, vi.fn());

    expect(log.mock.calls[0][0]).toContain('/record/7/updateIpAddress?[REDACTED] - ');
    expect(log.mock.calls[0][0]).not.toContain('record-key');
  });

  it('logs the start, finish and close of a request under one request id', () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    request.get.mockReturnValue('test-agent');
    const res = response();
    const next = vi.fn();

    new LoggerMiddleware().use(request as any, res as any, next);
    expect(next).toHaveBeenCalledOnce();
    res.emit('finish');
    res.emit('close');

    const messages = log.mock.calls.map(([message]) => message as string);
    const [requestId] = messages[0].split(' ');
    expect(messages).toEqual([
      `${requestId} [START] PUT /record/7/updateIpAddress - test-agent - 203.0.113.9`,
      `${requestId} [FINISHED] status 200, 42 bytes`,
      `${requestId} [CLOSED]`,
    ]);
  });
});
