import { expect, test } from "nsh/test";
import { createSuggestController, type SuggestRequest } from "./suggestions";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function tick() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

test("cancels old requests and ignores stale results", async () => {
  const requests: SuggestRequest[] = [];
  const pending: ReturnType<typeof deferred<{ items: { id: string; title: string }[] }>>[] = [];
  const controller = createSuggestController(
    (request) => {
      requests.push(request);
      const next = deferred<{ items: { id: string; title: string }[] }>();
      pending.push(next);
      return next.promise;
    },
    { throttleMs: 0 }
  );
  controller.update("a");
  controller.update("ab");
  expect(requests.length).toBe(2);
  expect(requests[0].signal.aborted).toBe(true);
  pending[0].resolve({ items: [{ id: "old", title: "old" }] });
  await tick();
  expect(controller.state().items).toEqual([]);
  pending[1].resolve({ items: [{ id: "new", title: "new" }] });
  await tick();
  expect(controller.state().items).toEqual([{ id: "new", title: "new" }]);
  expect(controller.state().loading).toBe(false);
});

test("throttles updates and exposes loading state", async () => {
  let calls = 0;
  const controller = createSuggestController(
    async (request) => {
      calls += 1;
      return { items: [{ id: request.query, title: request.query }] };
    },
    { throttleMs: 20 }
  );
  controller.update("a");
  controller.update("ab");
  expect(calls).toBe(0);
  expect(controller.state().loading).toBe(false);
  await new Promise((resolve) => setTimeout(resolve, 40));
  expect(calls).toBe(1);
  expect(controller.state().query).toBe("ab");
  await tick();
  expect(controller.state().items[0]?.id).toBe("ab");
  expect(controller.state().loading).toBe(false);
});

test("paginates and reports errors", async () => {
  const controller = createSuggestController(
    async (request) => {
      if (request.query === "fail") throw new Error("boom");
      return {
        items: [{ id: `${request.query}:${request.page}`, title: "x" }],
        hasMore: request.page === 0,
      };
    },
    { throttleMs: 0 }
  );
  controller.update("q");
  await tick();
  expect(controller.state().hasMore).toBe(true);
  controller.loadMore();
  await tick();
  expect(controller.state().items.length).toBe(2);
  expect(controller.state().hasMore).toBe(false);
  expect(controller.state().page).toBe(1);
  controller.update("fail");
  await tick();
  expect(controller.state().error).toBe("boom");
  expect(controller.state().loading).toBe(false);
});
