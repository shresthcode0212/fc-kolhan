import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { NotificationOutboxWorker } from "../dist/src/notifications/notification-outbox.worker.js";

dotenv.config();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL must be configured.");

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl })
});

const worker = new NotificationOutboxWorker(prisma);
const testIds = Array.from({ length: 6 }, () => randomUUID());
const applicationIds = testIds.map(() => randomUUID());
const createdJobIds = [];

async function createJob(index, data = {}) {
  const job = await prisma.notificationOutbox.create({
    data: {
      applicationType: "ACADEMY",
      applicationId: applicationIds[index],
      registrationNumber: `WORKER-TEST-${testIds[index].slice(0, 8)}`,
      channel: "EMAIL",
      status: "PENDING",
      nextAttemptAt: new Date(Date.now() - 60000),
      ...data
    }
  });

  createdJobIds.push(job.id);
  return job;
}

try {
  console.log("===== TEST 1: CONCURRENT CLAIMING =====");

  const first = await createJob(0);
  const second = await createJob(1);

  const [claimA, claimB] = await Promise.all([
    worker["claimBatch"](createdJobIds),
    worker["claimBatch"](createdJobIds)
  ]);

  const claimedIds = [...claimA, ...claimB].map((job) => job.id);

  assert.equal(claimedIds.length, 2);
  assert.equal(new Set(claimedIds).size, 2);
  assert.ok(claimedIds.includes(first.id));
  assert.ok(claimedIds.includes(second.id));

  console.log("PASS: concurrent claims did not duplicate jobs.");

  console.log("===== TEST 2: DRY-RUN RELEASE =====");

  await worker["releaseDryRunJobs"]([...claimA, ...claimB]);

  const released = await prisma.notificationOutbox.findMany({
    where: { id: { in: [first.id, second.id] } }
  });

  assert.ok(released.every((job) => job.status === "PENDING"));
  assert.ok(released.every((job) => job.lockedUntil === null));
  assert.ok(released.every((job) => job.sentAt === null));

  console.log("PASS: dry-run released jobs without marking them sent.");

  console.log("===== TEST 3: EXPIRED LOCK RECOVERY =====");

  const expired = await createJob(2, {
    status: "PROCESSING",
    attempts: 1,
    lockedUntil: new Date(Date.now() - 60000)
  });

  const recovered = await worker["claimBatch"](createdJobIds);

  assert.ok(recovered.some((job) => job.id === expired.id));

  const recoveredRecord = await prisma.notificationOutbox.findUnique({
    where: { id: expired.id }
  });

  assert.equal(recoveredRecord.status, "PROCESSING");
  assert.ok(recoveredRecord.lockedUntil > new Date());

  console.log("PASS: expired processing lock was recovered.");

  console.log("===== TEST 4: EXHAUSTED ATTEMPTS =====");

  await worker["releaseDryRunJobs"](
    recovered.filter((job) => job.id === expired.id)
  );

  const exhausted = await createJob(3, {
    status: "PROCESSING",
    attempts: 5,
    lockedUntil: new Date(Date.now() - 60000)
  });

  await worker["claimBatch"](createdJobIds);

  const failed = await prisma.notificationOutbox.findUnique({
    where: { id: exhausted.id }
  });

  assert.equal(failed.status, "FAILED");
  assert.equal(failed.lockedUntil, null);
  assert.ok(failed.lastError);

  console.log("PASS: exhausted processing job was marked FAILED.");

  console.log("===== TEST 5: EXHAUSTED PENDING JOB =====");

  const exhaustedPending = await createJob(4, {
    status: "PENDING",
    attempts: 5,
    nextAttemptAt: new Date(Date.now() - 60000)
  });

  const pendingClaim = await worker["claimBatch"](createdJobIds);

  assert.ok(!pendingClaim.some((job) => job.id === exhaustedPending.id));

  const failedPending = await prisma.notificationOutbox.findUnique({
    where: { id: exhaustedPending.id }
  });

  assert.equal(failedPending.status, "FAILED");
  assert.equal(failedPending.lockedUntil, null);
  assert.ok(failedPending.lastError);

  console.log("PASS: exhausted pending job was marked FAILED and not claimed.");

  console.log("===== TEST 6: STALE LEASE TOKEN PROTECTION =====");

  const staleJob = await createJob(5, {
    status: "PROCESSING",
    attempts: 1,
    lockedUntil: new Date(Date.now() - 60000)
  });

  // Worker A's lease is expired. Worker B reclaims the same job.
  const workerA = await worker["claimBatch"](createdJobIds);
  const oldLease = workerA.find((job) => job.id === staleJob.id);

  assert.ok(oldLease, "Worker A should claim the expired job.");

  await prisma.notificationOutbox.update({
    where: { id: staleJob.id },
    data: {
      lockedUntil: new Date(Date.now() - 60000)
    }
  });

  const workerB = await worker["claimBatch"](createdJobIds);
  const newLease = workerB.find((job) => job.id === staleJob.id);

  assert.ok(newLease, "Worker B should reclaim the expired job.");
  assert.notEqual(newLease.leaseToken, oldLease.leaseToken);

  // Worker A tries to release using its stale token.
  await worker["releaseDryRunJobs"]([oldLease]);

  const afterStaleRelease = await prisma.notificationOutbox.findUnique({
    where: { id: staleJob.id }
  });

  assert.equal(afterStaleRelease.status, "PROCESSING");
  assert.equal(afterStaleRelease.leaseToken, newLease.leaseToken);
  assert.ok(afterStaleRelease.lockedUntil > new Date());

  // Worker B still owns the lease and can release it.
  await worker["releaseDryRunJobs"]([newLease]);

  const afterValidRelease = await prisma.notificationOutbox.findUnique({
    where: { id: staleJob.id }
  });

  assert.equal(afterValidRelease.status, "PENDING");
  assert.equal(afterValidRelease.leaseToken, null);
  assert.equal(afterValidRelease.lockedUntil, null);

  console.log("PASS: stale worker could not modify a reclaimed job.");
  console.log("PASS: current lease owner successfully released the job.");
  console.log("ALL SIX NOTIFICATION WORKER TESTS PASSED.");
} finally {
  await prisma.notificationOutbox.deleteMany({
    where: { id: { in: createdJobIds } }
  });
  await prisma.$disconnect();
}
