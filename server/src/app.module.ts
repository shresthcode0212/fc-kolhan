import { Module } from "@nestjs/common";
import { AuthController } from "./auth/auth.controller.js";
import { AuthService } from "./auth/auth.service.js";
import { HealthController } from "./health.controller.js";
import { PlayersController } from "./players/players.controller.js";
import { TeamsController } from "./teams/teams.controller.js";
import { PublicTeamsController } from "./teams/public-teams.controller.js";
import { AcademyApplicationsController } from "./academy-applications/academy-applications.controller.js";
import { AcademyApplicationsService } from "./academy-applications/academy-applications.service.js";
import { ApplicationDataCipher } from "./academy-applications/application-data-cipher.service.js";
import { CoachApplicationsController } from "./coach-applications/coach-applications.controller.js";
import { CoachApplicationsService } from "./coach-applications/coach-applications.service.js";
import { PrismaService } from "./prisma.service.js";
import { AuthGuard } from "./auth/auth.guard.js";
import { RolesGuard } from "./auth/roles.guard.js";
import { PasswordChangeGuard } from "./auth/password-change.guard.js";
import { PermissionsGuard } from "./auth/permissions.guard.js";
import { SessionPoolService } from "./session-pool.service.js";
import { StaffController } from "./staff/staff.controller.js";
import { DashboardController } from "./dashboard/dashboard.controller.js";
import { NotificationOutboxService } from "./notifications/notification-outbox.service.js";
import { NotificationOutboxWorker } from "./notifications/notification-outbox.worker.js";
import { AccountController } from "./account.controller.js";
import { AccountService } from "./account.service.js";

@Module({
  controllers: [AccountController,
    AuthController,
    StaffController,
    DashboardController,
    HealthController,
    PlayersController,
    TeamsController,
    PublicTeamsController,
    AcademyApplicationsController,
    CoachApplicationsController],
  providers: [PrismaService,
    AccountService,
    AuthService,
    AuthGuard,
    RolesGuard,
    PermissionsGuard,
    PasswordChangeGuard,
    SessionPoolService,
    AcademyApplicationsService,
    CoachApplicationsService,
    ApplicationDataCipher,
    NotificationOutboxService,
    NotificationOutboxWorker]
})
export class AppModule {}
