import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { ShopModule } from './shop/shop.module';
import { HealthController } from './health.controller';

@Module({
  imports: [PrismaModule, AuthModule, ShopModule],
  controllers: [HealthController],
})
export class AppModule {}
