import { CanActivate, ExecutionContext, Inject, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { PERMISSIONS_KEY } from "./permissions.decorator.js";
import { hasManagementPermission } from "./permissions.js";

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    if (!requiredPermissions?.length) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user;
    return Boolean(user && requiredPermissions.every((permission) =>
      hasManagementPermission(user, permission)
    ));
  }
}
