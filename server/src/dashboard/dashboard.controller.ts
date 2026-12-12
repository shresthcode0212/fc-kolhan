import { Controller, Get, Inject, UseGuards } from "@nestjs/common";
import { AcademyApplicationStatus, PlayerStatus } from "@prisma/client";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "../auth/auth.guard.js";
import { PasswordChangeGuard } from "../auth/password-change.guard.js";
import { Permissions } from "../auth/permissions.decorator.js";
import { PermissionsGuard } from "../auth/permissions.guard.js";
import { PrismaService } from "../prisma.service.js";

@ApiTags("Dashboard")
@Controller("dashboard")
@UseGuards(AuthGuard, PasswordChangeGuard, PermissionsGuard)
export class DashboardController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  @Permissions("dashboard:read")
  @ApiOperation({ summary: "Get live dashboard counts and recent activity" })
  async summary() {
    const [
      totalPlayers,
      activePlayers,
      pendingPlayers,
      teams,
      academyApplications,
      pendingAcademyApplications,
      coachApplications,
      pendingCoachApplications,
      recentActivity
    ] = await Promise.all([
      this.prisma.player.count(),
      this.prisma.player.count({ where: { status: PlayerStatus.Active } }),
      this.prisma.player.count({ where: { status: PlayerStatus.Pending } }),
      this.prisma.team.count(),
      this.prisma.academyApplication.count(),
      this.prisma.academyApplication.count({ where: { status: AcademyApplicationStatus.PENDING } }),
      this.prisma.coachApplication.count(),
      this.prisma.coachApplication.count({ where: { status: AcademyApplicationStatus.PENDING } }),
      this.prisma.auditLog.findMany({
        take: 5,
        select: { id: true, action: true, entity: true, createdAt: true },
        orderBy: { createdAt: "desc" }
      })
    ]);

    return {
      players: { total: totalPlayers, active: activePlayers, pending: pendingPlayers },
      teams,
      academyApplications: { total: academyApplications, pending: pendingAcademyApplications },
      coachApplications: { total: coachApplications, pending: pendingCoachApplications },
      recentActivity
    };
  }
}
