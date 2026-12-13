import assert from "node:assert/strict";
import dotenv from "dotenv";
import { NotificationOutboxWorker } from "../dist/src/notifications/notification-outbox.worker.js";

dotenv.config();

process.env.NOTIFICATION_WORKER_ENABLED = "true";
process.env.NOTIFICATION_WORKER_DRY_RUN = "true";

let resolveClaim;
let releaseCalled = false;
let shutdownResolved = false;

const worker = new NotificationOutboxWorker({});

worker.claimBatch = () => new Promise((resolve) => {
  resolveClaim = resolve;
});

worker.releaseDryRunJobs = async () => {
  releaseCalled = true;
};

console.log("===== TEST 1: ACTIVE CYCLE SHUTDOWN =====");

worker.onModuleInit();

assert.equal(typeof resolveClaim, "function");

const shutdown = worker.onModuleDestroy().then(() => {
  shutdownResolved = true;
});

await Promise.resolve();

assert.equal(
  shutdownResolved,
  false,
  "Shutdown must wait while the active claim is unresolved."
);

console.log("PASS: shutdown waited for the active operation.");

console.log("===== TEST 2: NO RELEASE AFTER SHUTDOWN =====");

resolveClaim([
  {
    id: "00000000-0000-4000-8000-000000000001",
    channel: "EMAIL",
    registrationNumber: "SHUTDOWN-TEST",
    recipientEncrypted: null,
    attempts: 0
  }
]);

await shutdown;

assert.equal(shutdownResolved, true);
assert.equal(
  releaseCalled,
  false,
  "Worker must not release jobs after shutdown begins."
);

console.log("PASS: no dry-run release started after shutdown.");

console.log("===== TEST 3: SHUTDOWN COMPLETION =====");
assert.equal(worker["activeCycle"], undefined);
assert.equal(worker["timer"], undefined);

console.log("PASS: active cycle completed and no polling timer remains.");

console.log("ALL GRACEFUL-SHUTDOWN TESTS PASSED.");
