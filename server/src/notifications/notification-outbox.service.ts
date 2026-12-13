import { Inject, Injectable } from "@nestjs/common";
import {
  NotificationApplicationType,
  NotificationChannel,
  NotificationStatus
} from "@prisma/client";
import type { Prisma } from "@prisma/client";
import { ApplicationDataCipher } from "../academy-applications/application-data-cipher.service.js";

@Injectable()
export class NotificationOutboxService {
  constructor(
    @Inject(ApplicationDataCipher) private readonly cipher: ApplicationDataCipher
  ) {}

  async enqueueApproval(
    transaction: Prisma.TransactionClient,
    input: {
      applicationType: NotificationApplicationType;
      applicationId: string;
      registrationNumber: string;
      email: string;
      mobile: string;
    }
  ): Promise<void> {
    const notifications = [
      { channel: NotificationChannel.EMAIL, recipient: input.email },
      { channel: NotificationChannel.SMS, recipient: input.mobile },
      { channel: NotificationChannel.WHATSAPP, recipient: input.mobile }
    ];

    await transaction.notificationOutbox.createMany({
      data: notifications.map(({ channel, recipient }) => ({
        applicationType: input.applicationType,
        applicationId: input.applicationId,
        registrationNumber: input.registrationNumber,
        channel,
        recipientEncrypted: recipient
          ? this.cipher.encrypt({
              recipient,
              registrationNumber: input.registrationNumber
            })
          : null,
        status: recipient
          ? NotificationStatus.PENDING
          : NotificationStatus.SKIPPED
      }))
    });
  }
}
