import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
  buildTasksConvergePlan,
  convergeTasks,
  repairArchivedLinks,
} from "../../src/commands/migrate-tasks.js";

const old = ".trellis/tasks/refund";
const topic = ".trellis/research/refund";
const prd = `${old}/prd.md`;
let root: string;

function put(relative: string, text: string): void {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

const read = (file: string): string =>
  fs.readFileSync(path.join(root, file), "utf8");

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "mini-task-links-"));
  put(prd, "Keep the original requirement.");
  put(`${old}/design.md`, "[Requirement](./prd.md#limits)");
  put(`${old}/research/test.md`, "[Requirement](../prd.md) [Local](prd.md)");
});

afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

it("previews and repairs task links in live knowledge without changing historical material", () => {
  const history = [
    ".trellis/workspace/alex/journal-1.md",
    ".trellis/research/archive/original.md",
    ".trellis/research/previous/legacy/prd.md",
  ];
  for (const note of history) put(note, prd);
  put(".trellis/spec/backend/index.md", `${prd} and other/${prd}`);
  put(".trellis/research/gateway.md", `${old}/design.md ${old}/research/`);
  put(".trellis/index.md", `- ${prd} — refund policy`);
  const plan = buildTasksConvergePlan(root);
  expect(plan.mentions.repoint).toBe(6);
  expect(read(".trellis/research/gateway.md")).toBe(
    `${old}/design.md ${old}/research/`,
  );
  expect(read(`${old}/design.md`)).toBe("[Requirement](./prd.md#limits)");

  expect(convergeTasks(root, plan, "archive").mentions).toEqual(plan.mentions);
  expect(read(`${topic}/design.md`)).toBe(
    "[Requirement](./legacy/prd.md#limits)",
  );
  expect(read(`${topic}/research/test.md`)).toBe(
    "[Requirement](../legacy/prd.md) [Local](prd.md)",
  );
  expect(read(".trellis/spec/backend/index.md")).toBe(
    `${topic}/legacy/prd.md and other/${prd}`,
  );
  expect(read(".trellis/research/gateway.md")).toBe(
    `${topic}/design.md ${topic}/research/`,
  );
  expect(read(".trellis/index.md")).toBe(
    `- ${topic}/legacy/prd.md — refund policy`,
  );
  for (const note of history) expect(read(note)).toBe(prd);
});

it("never fabricates destinations for missing or deleted files", () => {
  const original = `${prd} ${old}/research/missing.md ${old}/research/../../outside.md`;
  put(".trellis/spec/current.md", original);
  const report = convergeTasks(root, buildTasksConvergePlan(root), "delete");
  expect(report.mentions).toEqual({ repoint: 0, keep: 5 });
  expect(read(".trellis/spec/current.md")).toBe(original);
  expect(read(`${topic}/design.md`)).toBe("[Requirement](./prd.md#limits)");
});

it.skipIf(process.platform === "win32")(
  "does not follow links from the spec tree",
  () => {
    put("outside/note.md", prd);
    fs.symlinkSync(
      path.join(root, "outside"),
      path.join(root, ".trellis/spec"),
    );
    convergeTasks(root, buildTasksConvergePlan(root), "archive");
    expect(read("outside/note.md")).toBe(prd);
  },
);

it("repairs older migrations only when the archived source is present and the link is stale", () => {
  convergeTasks(root, buildTasksConvergePlan(root), "archive");
  put(`${topic}/design.md`, "[Requirement](./prd.md)");
  put(`${topic}/research/test.md`, `[Requirement](../prd.md) ${prd}`);
  put(".trellis/spec/backend.md", `${old}/design.md`);
  put(".trellis/research/gateway.md", prd);
  const protectedNotes = [
    `${topic}/legacy/prd.md`,
    ".trellis/research/archive/old/design.md",
    ".trellis/research/unrelated/design.md",
    ".trellis/research/other/design.md",
  ];
  put(".trellis/research/other/prd.md", "Current");
  put(".trellis/research/other/legacy/prd.md", "Original");
  for (const note of protectedNotes) put(note, "[Local](./prd.md)");

  expect(repairArchivedLinks(root)).toBe(5);
  expect(read(`${topic}/design.md`)).toBe("[Requirement](./prd.md)");
  expect(repairArchivedLinks(root, true)).toBe(5);
  expect(read(`${topic}/design.md`)).toBe("[Requirement](./legacy/prd.md)");
  expect(read(`${topic}/research/test.md`)).toBe(
    `[Requirement](../legacy/prd.md) ${topic}/legacy/prd.md`,
  );
  expect(read(".trellis/spec/backend.md")).toBe(`${topic}/design.md`);
  expect(read(".trellis/research/gateway.md")).toBe(`${topic}/legacy/prd.md`);
  for (const note of protectedNotes)
    expect(read(note)).toBe("[Local](./prd.md)");
  expect(repairArchivedLinks(root)).toBe(0);
});
