/**
 * What tests get instead of BullMQ (see vitest.config.ts). Given a mocked Redis client, the real one
 * would connect to localhost:6379 by itself and leave test jobs in a developer's queues.
 */
export class Queue {
  on = () => this;
  add = async () => ({});
  close = async () => undefined;
}
