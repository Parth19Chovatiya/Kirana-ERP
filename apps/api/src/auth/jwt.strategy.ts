import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { JwtPayload, JwtUser } from './auth.types';

export function getJwtSecret(): string {
  return process.env.JWT_SECRET ?? 'kirana-erp-local-dev-jwt-secret-2026';
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(),
    });
  }

  validate(payload: JwtPayload): JwtUser {
    return {
      userId: payload.sub,
      phone: payload.phone,
      fullName: payload.fullName,
      role: payload.role,
      tenantId: payload.tenantId,
      supplierId: payload.supplierId,
    };
  }
}
