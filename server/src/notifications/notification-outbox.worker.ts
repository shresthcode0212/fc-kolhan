import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit
} from "@nestjs/common";
import type { NotificationChannel } from "@prisma/client";
import { PrismaService } from "../prisma.service.js";

interface ClaimedNotification {
  id: string;
  channel: NotificationChannel;
  registrationNumber: string;
  recipientEncrypted: string | null;
  attempts: number;
  leaseToken: string;
}

@Injectable()
export class NotificationOutboxWorker
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(NotificationOutboxWorker.name);

  private readonly enabled =
    process.env.NOTIFICATION_WORKER_ENABLED === "true";

  private readonly dryRun =
    process.env.NOTIFICATION_WORKER_DRY_RUN !== "false";

  private readonly batchSize = 10;
  private readonly lockSeconds = 300;
  private readonly pollIntervalMs = 15000;
  private readonly maxAttempts = 5;

  private timer?: ReturnType<typeof setTimeout>;
  private stopping = false;
  private activeCycle?: Promise<void>;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    if (!this.enabled) {
      this.logger.log("Notification worker is disabled.");
      return;
    }

    if (!this.dryRun) {
      throw new Error(
        "Notification delivery is not implemented. " +
        "The worker cannot start outside dry-run mode."
      );
    }

    this.logger.warn(
      "Notification worker started in DRY-RUN mode. No messages will be sent."
    );

    this.startCycle();
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;

    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }

    // Allow the active database cycle to finish before Nest shuts down.
    await this.activeCycle;
  }

  private scheduleNextCycle(): void {
    if (this.stopping) return;

    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.startCycle();
    }, this.pollIntervalMs);
  }

  private startCycle(): void {
    if (this.stopping || this.activeCycle) return;

    this.activeCycle = this.runCycle().finally(() => {
      this.activeCycle = undefined;
    });
  }

  private async runCycle(): Promise<void> {
    if (this.stopping) return;

    try {
      const jobs = await this.claimBatch();

      if (jobs.length === 0) return;

      this.logger.log(
        `Dry-run claimed ${jobs.length} notification job(s).`
      );

      // If shutdown began during claiming, do not start another
      // operation. The database lease will recover these jobs.
      if (this.stopping) {
        this.logger.warn(
          `Shutdown requested with ${jobs.length} claimed job(s). ` +
          "Their processing locks will expire for recovery."
        );
        return;
      }

      await this.releaseDryRunJobs(jobs);
    } catch (error) {
      this.logger.error(
        "Notification worker cycle failed.",
        error instanceof Error ? error.stack : undefined
      );
    } finally {
      this.scheduleNextCycle();
    }
  }

  private async claimBatch(onlyIds?: string[]): Promise<ClaimedNotification[]> {
    return this.prisma.$transaction(async (transaction) => {
      // Permanently fail jobs that exhausted their attempts
      // and were abandoned while processing.
      await transaction.$executeRaw`
        UPDATE notification_outbox
        SET
          status = 'FAILED'::"NotificationStatus",
          locked_until = NULL,
          lease_token = NULL,
          last_error = 'Maximum processing attempts exceeded',
          updated_at = NOW()
        WHERE
          attempts >= ${this.maxAttempts}
          AND (
            (
              status = 'PROCESSING'::"NotificationStatus"
              AND locked_until <= NOW()
            )
            OR status = 'PENDING'::"NotificationStatus"
          )
          AND (${onlyIds === undefined} OR id = ANY(${onlyIds ?? []}::uuid[]))
      `;

      // Atomically claim available jobs. SKIP LOCKED allows
      // multiple workers to operate without claiming the same row.
      return transaction.$queryRaw<ClaimedNotification[]>`
        WITH candidates AS (
          SELECT id
          FROM notification_outbox
          WHERE
            (${onlyIds === undefined} OR id = ANY(${onlyIds ?? []}::uuid[]))
            AND (
              (
                status = 'PENDING'::"NotificationStatus"
                AND attempts < ${this.maxAttempts}
                AND next_attempt_at <= NOW()
              )
              OR
              (
                status = 'PROCESSING'::"NotificationStatus"
                AND locked_until <= NOW()
                AND attempts < ${this.maxAttempts}
              )
            )
          ORDER BY created_at ASC
          LIMIT ${this.batchSize}
          FOR UPDATE SKIP LOCKED
        )
        UPDATE notification_outbox AS jobs
        SET
          status = 'PROCESSING'::"NotificationStatus",
          locked_until = NOW() +
            (${this.lockSeconds} * INTERVAL '1 second'),
          lease_token = gen_random_uuid(),
          updated_at = NOW()
        FROM candidates
        WHERE jobs.id = candidates.id
        RETURNING
          jobs.id,
          jobs.channel,
          jobs.registration_number AS "registrationNumber",
          jobs.recipient_encrypted AS "recipientEncrypted",
          jobs.attempts,
          jobs.lease_token AS "leaseToken"
      `;
    });
  }

  private async releaseDryRunJobs(
    jobs: ClaimedNotification[]
  ): Promise<void> {
    const nextAttemptAt = new Date(
      Date.now() + this.pollIntervalMs
    );

    await Promise.all(jobs.map((job) =>
      this.prisma.notificationOutbox.updateMany({
        where: {
          id: job.id,
          status: "PROCESSING",
          leaseToken: job.leaseToken
        },
        data: {
          status: "PENDING",
          lockedUntil: null,
          leaseToken: null,
          nextAttemptAt
        }
      })
    ));

    // Never log recipients, encrypted payloads or applicant details.
    this.logger.log(
      `Dry-run released ${jobs.length} job(s). ` +
      "No messages were sent."
    );
  }
}
