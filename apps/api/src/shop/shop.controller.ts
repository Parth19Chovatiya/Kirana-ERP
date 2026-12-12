import fs from 'node:fs';
import path from 'node:path';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  UsePipes,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { UserRole } from '@kirana-erp/database';
import {
  CreateCustomerDto,
  createCustomerSchema,
  CreateStorageZoneDto,
  createStorageZoneSchema,
  ManualGrnDto,
  manualGrnSchema,
  PosBillDto,
  posBillSchema,
  ShopOnboardingDto,
  shopOnboardingSchema,
  UpdateSkuMaxStockDto,
  updateSkuMaxStockSchema,
  WeeklyStockCountDto,
  weeklyStockCountSchema,
} from '@kirana-erp/shared';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ShopService } from './shop.service';

@Controller('shop')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SHOP_OWNER, UserRole.SHOP_STAFF)
export class ShopController {
  constructor(@Inject(ShopService) private readonly shopService: ShopService) {}

  @Get('profile')
  getProfile(@CurrentUser() user: JwtUser) {
    return this.shopService.getProfile(user.tenantId);
  }

  @Patch('onboarding')
  @UsePipes(new ZodValidationPipe(shopOnboardingSchema))
  updateOnboarding(
    @CurrentUser() user: JwtUser,
    @Body() body: ShopOnboardingDto,
  ) {
    return this.shopService.updateOnboarding(user.tenantId, body);
  }

  @Post('kyc/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          const dir = path.resolve(process.cwd(), 'uploads', 'kyc');
          fs.mkdirSync(dir, { recursive: true });
          cb(null, dir);
        },
        filename: (_req, file, cb) => {
          const safeBase = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
          cb(null, `${Date.now()}-${safeBase}`);
        },
      }),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  uploadKycFile(@UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) {
      throw new BadRequestException('File upload is required');
    }
    return {
      url: `/uploads/kyc/${file.filename}`,
      originalName: file.originalname,
      size: file.size,
    };
  }

  @Get('zones')
  getZones(@CurrentUser() user: JwtUser) {
    return this.shopService.getZones(user.tenantId);
  }

  @Post('zones')
  @UsePipes(new ZodValidationPipe(createStorageZoneSchema))
  createZone(
    @CurrentUser() user: JwtUser,
    @Body() body: CreateStorageZoneDto,
  ) {
    return this.shopService.createZone(user.tenantId, body);
  }

  @Get('catalog')
  getCatalog(@CurrentUser() user: JwtUser) {
    return this.shopService.getCatalog(user.tenantId);
  }

  @Patch('catalog/:variantId/max-stock')
  @UsePipes(new ZodValidationPipe(updateSkuMaxStockSchema))
  updateSkuMaxStock(
    @CurrentUser() user: JwtUser,
    @Param('variantId') variantId: string,
    @Body() body: UpdateSkuMaxStockDto,
  ) {
    return this.shopService.updateSkuMaxStock(user.tenantId, variantId, body);
  }

  @Get('inventory')
  getInventory(@CurrentUser() user: JwtUser) {
    return this.shopService.getInventory(user.tenantId);
  }

  @Post('inventory/grn')
  @UsePipes(new ZodValidationPipe(manualGrnSchema))
  createGrn(@CurrentUser() user: JwtUser, @Body() body: ManualGrnDto) {
    return this.shopService.createGrn(user.tenantId, body);
  }

  @Get('customers')
  getCustomers(@CurrentUser() user: JwtUser, @Query('q') query?: string) {
    return this.shopService.getCustomers(user.tenantId, query);
  }

  @Post('customers')
  @UsePipes(new ZodValidationPipe(createCustomerSchema))
  createCustomer(
    @CurrentUser() user: JwtUser,
    @Body() body: CreateCustomerDto,
  ) {
    return this.shopService.createCustomer(user.tenantId, body);
  }

  @Post('pos/bill')
  @UsePipes(new ZodValidationPipe(posBillSchema))
  createPosBill(@CurrentUser() user: JwtUser, @Body() body: PosBillDto) {
    return this.shopService.createPosBill(user.tenantId, body);
  }

  @Get('pos/invoices')
  getInvoices(@CurrentUser() user: JwtUser) {
    return this.shopService.getInvoices(user.tenantId);
  }

  @Get('pos/invoices/:id')
  getInvoiceById(@CurrentUser() user: JwtUser, @Param('id') id: string) {
    return this.shopService.getInvoiceById(user.tenantId, id);
  }

  @Get('stock-count/preview')
  getStockCountPreview(@CurrentUser() user: JwtUser) {
    return this.shopService.getStockCountPreview(user.tenantId);
  }

  @Post('stock-count')
  @UsePipes(new ZodValidationPipe(weeklyStockCountSchema))
  submitWeeklyStockCount(
    @CurrentUser() user: JwtUser,
    @Body() body: WeeklyStockCountDto,
  ) {
    return this.shopService.submitWeeklyStockCount(user.tenantId, body);
  }

  @Get('ledger')
  getLedger(@CurrentUser() user: JwtUser) {
    return this.shopService.getLedger(user.tenantId);
  }
}
