import { expect, test } from "nsh/test";
import { createScheduler } from "./scheduler";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

test("skips a tick when canRun is false and drops overlapping runs", async () => {
  let allowed = false;
  let calls = 0;
  const holder: { release: (() => void) | null } = { release: null };
  const scheduler = createScheduler([
    {
      id: "a",
      intervalMs: 1000,
      timeoutMs: 1000,
      concurrency: "drop",
      canRun: () => allowed,
      run: async () => {
        calls += 1;
        await new Promise<void>((resolve) => {
          holder.release = resolve;
        });
        return { ok: true };
      },
    },
  ]);
  await scheduler.tick("a");
  expect(calls).toBe(0);
  allowed = true;
  const first = scheduler.tick("a");
  await scheduler.tick("a");
  expect(calls).toBe(1);
  expect(scheduler.state().a.running).toBe(true);
  holder.release?.();
  await first;
  expect(scheduler.state().a.running).toBe(false);
  scheduler.dispose();
});

test("queues one run and replaces the running one", async () => {
  const pending: ReturnType<typeof deferred<{ ok: boolean }>>[] = [];
  let cancelled = 0;
  const scheduler = createScheduler([
    {
      id: "queue",
      intervalMs: 1000,
      timeoutMs: 1000,
      concurrency: "queue",
      run: () => {
        const next = deferred<{ ok: boolean }>();
        pending.push(next);
        return next.promise;
      },
    },
    {
      id: "replace",
      intervalMs: 1000,
      timeoutMs: 1000,
      concurrency: "replace",
      cancel: () => {
        cancelled += 1;
      },
      run: () => {
        const next = deferred<{ ok: boolean }>();
        pending.push(next);
        return next.promise;
      },
    },
  ]);
  const q1 = scheduler.tick("queue");
  await scheduler.tick("queue");
  await scheduler.tick("queue");
  expect(pending.length).toBe(1);
  pending[0].resolve({ ok: true });
  await q1;
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(pending.length).toBe(2);
  pending[1].resolve({ ok: true });

  const r1 = scheduler.tick("replace");
  const r2 = scheduler.tick("replace");
  expect(cancelled).toBe(1);
  pending[2].resolve({ ok: false });
  pending[3].resolve({ ok: true });
  await r1;
  await r2;
  scheduler.dispose();
});

test("pauses after max failures and resets", async () => {
  let ok = false;
  let calls = 0;
  const scheduler = createScheduler([
    {
      id: "retry",
      intervalMs: 1000,
      timeoutMs: 1000,
      maxFailures: 2,
      run: async () => {
        calls += 1;
        return { ok };
      },
    },
  ]);
  await scheduler.tick("retry");
  await scheduler.tick("retry");
  expect(scheduler.state().retry.paused).toBe(true);
  await scheduler.tick("retry");
  expect(calls).toBe(2);
  scheduler.reset("retry");
  ok = true;
  await scheduler.tick("retry");
  expect(calls).toBe(3);
  expect(scheduler.state().retry.paused).toBe(false);
  expect(scheduler.state().retry.failures).toBe(0);
  scheduler.dispose();
});
