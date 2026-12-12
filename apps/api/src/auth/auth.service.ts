import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ShopKycTier,
  StorageZoneType,
  TaxProfile,
  UserRole,
} from '@kirana-erp/database';
import { LoginDto, RegisterShopDto } from '@kirana-erp/shared';
import bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { JwtPayload } from './auth.types';

@Injectable()
export class AuthService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(JwtService) private readonly jwtService: JwtService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ phone: dto.identifier }, { email: dto.identifier }],
      },
      include: {
        tenant: true,
        supplier: true,
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const payload: JwtPayload = {
      sub: user.id,
      phone: user.phone,
      fullName: user.fullName,
      role: user.role,
      tenantId: user.tenantId,
      supplierId: user.supplierId,
    };

    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      user: {
        id: user.id,
        phone: user.phone,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        tenantId: user.tenantId,
        supplierId: user.supplierId,
      },
      tenant: user.tenant,
      supplier: user.supplier,
    };
  }

  async registerShop(dto: RegisterShopDto) {
    const existingPhone = await this.prisma.user.findUnique({
      where: { phone: dto.phone },
    });
    if (existingPhone) {
      throw new ConflictException('A user with this phone number already exists');
    }

    const cleanEmail = dto.email && dto.email.trim().length > 0 ? dto.email.trim() : null;
    if (cleanEmail) {
      const existingEmail = await this.prisma.user.findUnique({
        where: { email: cleanEmail },
      });
      if (existingEmail) {
        throw new ConflictException('A user with this email already exists');
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const cleanGstin = dto.gstin && dto.gstin.trim().length > 0 ? dto.gstin.trim().toUpperCase() : null;

    if (dto.taxProfile === 'REGULAR_GST' && !cleanGstin) {
      throw new BadRequestException('GSTIN is required for Regular GST shops');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          shopName: dto.shopName,
          ownerName: dto.ownerName,
          phone: dto.phone,
          addressLine: dto.addressLine,
          pincode: dto.pincode,
          city: dto.city,
          state: dto.state,
          kycTier:
            dto.taxProfile === 'REGULAR_GST' && cleanGstin
              ? ShopKycTier.GST_VERIFIED
              : ShopKycTier.BASIC_UNVERIFIED,
          taxProfile: dto.taxProfile as TaxProfile,
          gstin: cleanGstin,
          warehouseMode: false,
          dataOptIn: false,
        },
      });

      await tx.storageZone.createMany({
        data: [
          {
            tenantId: tenant.id,
            name: 'Main Shop',
            zoneType: StorageZoneType.AMBIENT_RACK,
            maxVolumeCc: 2000000,
            maxWeightGrams: 500000,
          },
          {
            tenantId: tenant.id,
            name: 'Fridge / Cooler',
            zoneType: StorageZoneType.COLD_COOLER,
            maxVolumeCc: 320000,
            maxWeightGrams: 120000,
            tempMinC: 2,
            tempMaxC: 6,
          },
        ],
      });

      const user = await tx.user.create({
        data: {
          phone: dto.phone,
          email: cleanEmail,
          passwordHash,
          fullName: dto.ownerName,
          role: UserRole.SHOP_OWNER,
          tenantId: tenant.id,
        },
      });

      return { tenant, user };
    });

    const payload: JwtPayload = {
      sub: created.user.id,
      phone: created.user.phone,
      fullName: created.user.fullName,
      role: created.user.role,
      tenantId: created.user.tenantId,
      supplierId: null,
    };

    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      user: {
        id: created.user.id,
        phone: created.user.phone,
        email: created.user.email,
        fullName: created.user.fullName,
        role: created.user.role,
        tenantId: created.user.tenantId,
        supplierId: null,
      },
      tenant: created.tenant,
    };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { tenant: true, supplier: true },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return {
      user: {
        id: user.id,
        phone: user.phone,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        tenantId: user.tenantId,
        supplierId: user.supplierId,
      },
      tenant: user.tenant,
      supplier: user.supplier,
    };
  }
}
