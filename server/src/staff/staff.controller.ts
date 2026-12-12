import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards
} from "@nestjs/common";
import { UserRole, Prisma } from "@prisma/client";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { randomBytes } from "node:crypto";
import type { Request } from "express";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard.js";
import { PasswordChangeGuard } from "../auth/password-change.guard.js";
import { Permissions } from "../auth/permissions.decorator.js";
import { PermissionsGuard } from "../auth/permissions.guard.js";
import { Roles } from "../auth/roles.decorator.js";
import { RolesGuard } from "../auth/roles.guard.js";
import { defaultPermissionsForRole, managementPermissions } from "../auth/permissions.js";
import { hashPassword } from "../auth/password.js";
import { PrismaService } from "../prisma.service.js";

const staffRoleSchema = z.enum([UserRole.MANAGER, UserRole.VIEWER]);
const permissionSchema = z.enum(managementPermissions);
const emailSchema = z.string().trim().email().max(254).transform((email) => email.toLowerCase());
const displayNameSchema = z.string().trim().min(2).max(120);
const designationSchema = z.string().trim().min(2).max(80);

const createStaffSchema = z.object({
  displayName: displayNameSchema,
  designation: designationSchema,
  email: emailSchema,
  role: staffRoleSchema,
  permissions: z.array(permissionSchema).optional(),
  temporaryPassword: z.string().min(12).max(128).optional()
});

const updateStaffSchema = z.object({
  displayName: displayNameSchema.optional(),
  designation: designationSchema.optional(),
  role: staffRoleSchema.optional(),
  permissions: z.array(permissionSchema).optional(),
  isActive: z.boolean().optional()
}).refine((value) => Object.keys(value).length > 0, "Provide at least one staff field to update.");

const safeStaffSelect = {
  id: true,
  email: true,
  displayName: true,
  designation: true,
  role: true,
  permissions: true,
  isActive: true,
  mustChangePassword: true,
  createdAt: true
} as const;

@ApiTags("Staff")
@Controller("staff")
@UseGuards(AuthGuard, PasswordChangeGuard, RolesGuard, PermissionsGuard)
@Roles(UserRole.ADMIN)
@Permissions("staff:manage")
export class StaffController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: "List staff accounts" })
  list() {
    return this.prisma.user.findMany({
      where: { role: { in: [UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER] } },
      select: safeStaffSelect,
      orderBy: [{ role: "asc" }, { displayName: "asc" }, { email: "asc" }]
    });
  }

  @Post()
  @ApiOperation({ summary: "Create a staff account with a temporary password" })
  async create(@Body() body: unknown, @Req() request: Request) {
    const parsed = createStaffSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map(({ path, message }) => ({
        path: path.join("."),
        message
      })));
    }

    const temporaryPassword = parsed.data.temporaryPassword ?? randomBytes(18).toString("base64url");
    const passwordHash = await hashPassword(temporaryPassword);
    try {
      const user = await this.prisma.$transaction(async (transaction) => {
        const created = await transaction.user.create({
          data: {
            email: parsed.data.email,
            displayName: parsed.data.displayName,
            designation: parsed.data.designation,
            role: parsed.data.role,
            permissions: parsed.data.permissions ?? defaultPermissionsForRole(parsed.data.role),
            passwordHash,
            mustChangePassword: true
          },
          select: safeStaffSelect
        });
        await transaction.auditLog.create({
          data: {
            actorUserId: request.user!.id,
            action: "staff.created",
            entity: "user",
            entityId: created.id,
            details: { role: created.role, permissions: created.permissions }
          }
        });
        return created;
      });
      return { ...user, temporaryPassword };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("An account with this email already exists.");
      }
      throw error;
    }
  }

  @Patch(":id")
  @ApiOperation({ summary: "Update staff details, role, permissions, or account status" })
  async update(@Param("id") id: string, @Body() body: unknown, @Req() request: Request) {
    if (!z.string().uuid().safeParse(id).success) {
      throw new BadRequestException("A valid staff account ID is required.");
    }
    const parsed = updateStaffSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map(({ path, message }) => ({
        path: path.join("."),
        message
      })));
    }

    const current = await this.prisma.user.findFirst({
      where: { id, role: { in: [UserRole.MANAGER, UserRole.VIEWER] } },
      select: { id: true, role: true, isActive: true }
    });
    if (!current) throw new NotFoundException("The staff account could not be found.");

    const nextRole = parsed.data.role ?? current.role;
    const permissions = parsed.data.permissions ??
      (parsed.data.role ? defaultPermissionsForRole(nextRole) : undefined);
    const updateData = {
      ...parsed.data,
      ...(permissions ? { permissions } : {})
    };
    const invalidateSessions =
     (parsed.data.isActive === false && current.isActive) ||
      parsed.data.role !== undefined ||
      parsed.data.permissions !== undefined;

    const updated = await this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.update({
        where: { id },
        data: {
          ...updateData,
          ...(invalidateSessions
          ? { sessionVersion: { increment: 1 } }
          : {})
    },
        select: safeStaffSelect
      });
      await transaction.auditLog.create({
        data: {
          actorUserId: request.user!.id,
          action: "staff.updated",
          entity: "user",
          entityId: id,
          details: {
            changedFields: Object.keys(parsed.data),
            role: user.role,
            isActive: user.isActive,
            permissions: user.permissions
          }
        }
      });
      return user;
    });
    return updated;
  }

  @Post(":id/reset-password")
  @ApiOperation({ summary: "Reset a staff password and require a change on next sign-in" })
  async resetPassword(@Param("id") id: string, @Req() request: Request) {
    if (!z.string().uuid().safeParse(id).success) {
      throw new BadRequestException("A valid staff account ID is required.");
    }
    const user = await this.prisma.user.findFirst({
      where: { id, role: { in: [UserRole.MANAGER, UserRole.VIEWER] } },
      select: safeStaffSelect
    });
    if (!user) throw new NotFoundException("The staff account could not be found.");

    const temporaryPassword = randomBytes(18).toString("base64url");
    const passwordHash = await hashPassword(temporaryPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: {
            passwordHash,
            mustChangePassword: true,
            sessionVersion: { increment: 1 }
          }
      }),
      this.prisma.auditLog.create({
        data: {
          actorUserId: request.user!.id,
          action: "staff.password.reset",
          entity: "user",
          entityId: id
        }
      })
    ]);
    return { temporaryPassword };
  }

  @Get("activity")
  @Permissions("activity-logs:read")
  @ApiOperation({ summary: "List recent account and management activity" })
  async activity(@Query("limit") limitValue?: string) {
    const parsedLimit = z.coerce.number().int().min(1).max(200).default(100).safeParse(limitValue);
    if (!parsedLimit.success) {
      throw new BadRequestException("Activity limit must be a number from 1 to 200.");
    }
    return this.prisma.auditLog.findMany({
      take: parsedLimit.data,
      include: {
        actor: { select: { email: true, displayName: true, role: true } }
      },
      orderBy: { createdAt: "desc" }
    });
  }
}
