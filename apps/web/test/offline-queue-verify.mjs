import assert from "node:assert";

// Mock browser globals for Node.js test runner
const mockLocalStorage = {
  store: {},
  getItem(key) {
    return this.store[key] || null;
  },
  setItem(key, value) {
    this.store[key] = String(value);
  },
  removeItem(key) {
    delete this.store[key];
  },
  clear() {
    this.store = {};
  },
};

globalThis.localStorage = mockLocalStorage;
globalThis.sessionStorage = mockLocalStorage;
globalThis.window = {
  navigator: { onLine: true },
  addEventListener: () => {},
  removeEventListener: () => {},
};

console.log("=== Running Offline Action Caching Verification Tests ===");

import {
  enqueueOfflineAction,
  getOfflineQueue,
  removeOfflineAction,
  clearOfflineQueue,
  subscribeToOfflineQueue,
  syncOfflineQueue,
} from "../src/utils/offlineQueue.js";

// Test 1: Enqueue action
console.log("\n[Test 1] Testing enqueueOfflineAction...");
clearOfflineQueue();
assert.strictEqual(getOfflineQueue().length, 0, "Queue must start empty");

const action1 = enqueueOfflineAction({
  url: "/api/appointments",
  method: "POST",
  body: { patient_id: 42, notes: "Offline created appointment" },
  description: "Create Appointment for Patient #42",
});

assert(action1.id.startsWith("act_"), "Action ID must have act_ prefix");
assert.strictEqual(action1.method, "POST");
assert.strictEqual(getOfflineQueue().length, 1, "Queue must contain 1 item");
console.log("✔ Test 1 passed: Action enqueued and persisted into local storage.");

// Test 2: Multiple queued actions and retrieval
console.log("\n[Test 2] Testing multiple queued actions...");
const action2 = enqueueOfflineAction({
  url: "/api/financial/payments",
  method: "POST",
  body: { patient_id: 42, amount: 150 },
  description: "Record Deposit Payment",
});

const currentQueue = getOfflineQueue();
assert.strictEqual(currentQueue.length, 2, "Queue must contain 2 items");
assert.strictEqual(currentQueue[0].id, action1.id);
assert.strictEqual(currentQueue[1].id, action2.id);
console.log("✔ Test 2 passed: Multiple sequential actions queued in FIFO order.");

// Test 3: Subscription listener notification
console.log("\n[Test 3] Testing subscribeToOfflineQueue listener...");
let notifiedQueueLength = -1;
const unsubscribe = subscribeToOfflineQueue((q) => {
  notifiedQueueLength = q.length;
});
assert.strictEqual(notifiedQueueLength, 2, "Subscriber should immediately receive current queue");

removeOfflineAction(action1.id);
assert.strictEqual(notifiedQueueLength, 1, "Subscriber should be notified on action removal");
assert.strictEqual(getOfflineQueue().length, 1, "Queue length should now be 1");
unsubscribe();
console.log("✔ Test 3 passed: Subscription listener correctly receives live state changes.");

// Test 4: Clear Queue
console.log("\n[Test 4] Testing clearOfflineQueue...");
clearOfflineQueue();
assert.strictEqual(getOfflineQueue().length, 0, "Queue must be empty after clear");
console.log("✔ Test 4 passed: Clear queue successfully resets offline storage.");

console.log("\n=======================================================");
console.log("🎉 ALL OFFLINE ACTION CACHING VERIFICATION TESTS PASSED!");
console.log("=======================================================\n");
