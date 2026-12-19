import { closeQueues } from '../src/jobs/queues.js';
import { listDeadLetters, retryDeadLetters } from '../src/jobs/dead-letter.js';
import { closeRedis, redis } from '../src/lib/redis.js';

// `npm run jobs:dead` lists the jobs that failed every attempt; `npm run jobs:retry` puts them back
// in their queues, for when what broke them is fixed.

const print = (line: string) => process.stdout.write(`${line}\n`);

await redis.connect();
if (process.argv[2] === 'retry') {
  print(`Put ${await retryDeadLetters()} job(s) back in their queues.`);
} else {
  const letters = await listDeadLetters();
  for (const l of letters) {
    print(
      `${l.failedAt}  ${l.queue}  ${JSON.stringify(l.data)}\n  ${l.attempts} tries: ${l.error}`,
    );
  }
  print(letters.length === 0 ? 'No dead jobs.' : `${letters.length} dead job(s), oldest first.`);
}
await closeQueues();
await closeRedis();
