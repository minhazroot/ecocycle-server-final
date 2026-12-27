import test from "node:test";
import assert from "node:assert/strict";
import { fee, splitValid } from "../utils/calculation.js";
import {
  BEFORE_COLLECTION,
  REQUEST_STATUSES,
  PAYMENT_STATUSES,
} from "../constants/status.js";
test("final fee uses saved price and actual weight", () =>
  assert.equal(
    fee(
      [
        { unitPrice: 10, actualWeight: 2.5, estimatedWeight: 10 },
        { unitPrice: 30, actualWeight: 1 },
      ],
      "actualWeight",
    ),
    55,
  ));
test("processing quantities must balance", () => {
  assert.equal(splitValid(20, 15, 5), true);
  assert.equal(splitValid(20, 18, 3), false);
  assert.equal(splitValid(20, -5, 25), false);
});
test("cancellation not allowed after collection", () => {
  assert.ok(BEFORE_COLLECTION.includes("SCHEDULED"));
  assert.ok(!BEFORE_COLLECTION.includes("COLLECTED"));
  assert.equal(REQUEST_STATUSES.length, 9);
  assert.equal(PAYMENT_STATUSES.length, 4);
});
