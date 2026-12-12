import { UserRole } from '@kirana-erp/database';

export interface JwtUser {
  userId: string;
  phone: string;
  fullName: string;
  role: UserRole;
  tenantId: string | null;
  supplierId: string | null;
}

export interface JwtPayload {
  sub: string;
  phone: string;
  fullName: string;
  role: UserRole;
  tenantId: string | null;
  supplierId: string | null;
}
