import { Controller, ForbiddenException, Get, NotFoundException, Param, Put, Query, Req } from '@nestjs/common';
import { AppService } from './app.service';
import { PrismaService } from './prisma/prisma.service';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly prisma: PrismaService,
  ) {}

  @Put('record/:id/updateIpAddress')
  async putRecordIpAddress(@Param('id') id: string, @Req() req) {
    return this.updateRecordIpAddress(id, req.header('x-api-key'), this.getClientIpAddress(req));
  }

  @Get('record/:id/updateIpAddress')
  async getRecordIpAddress(@Param('id') id: string, @Query('apiKey') apiKey: string, @Req() req) {
    return this.updateRecordIpAddress(id, apiKey, this.getClientIpAddress(req));
  }

  getClientIpAddress(@Req() req): string {
    return req.header('Cf-Connecting-Ip') || req.socket.remoteAddress;
  }

  async updateRecordIpAddress(id: string, apiKey: string, clientIpAddress: string) {
    const record = await this.prisma.orm.CloudflareDnsRecord.where({ id: Number(id) })
      .include('cloudflareDnsZone')
      .first();
    // Don't log the whole record: it contains the record's authKey and the zone's Cloudflare authToken
    console.log('Got record: ' + JSON.stringify(record && { id: record.id, name: record.name, type: record.type }));

    if (!record) {
      throw new NotFoundException();
    }

    // Check auth
    if (apiKey !== record.authKey) {
      throw new ForbiddenException();
    }

    console.log('Client IP address: ' + JSON.stringify(clientIpAddress));

    await this.appService.notifyRecordIpAddress(record, clientIpAddress);

    const isUpdateRequired = this.appService.isRecordUpdateRequired(record, clientIpAddress);
    console.log('Is DNS record update required? ' + JSON.stringify(isUpdateRequired));

    if (isUpdateRequired) {
      console.log('New client IP address: ' + clientIpAddress);
      const updatedRecord = await this.appService.updateRecordIpAddress(record, clientIpAddress);
      return { success: true, updateWasRequired: true, record: updatedRecord };
    }

    return { success: true, updateWasRequired: false };
  }
}
