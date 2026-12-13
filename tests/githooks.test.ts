import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const ROOT = process.cwd();
const COMMIT_MSG_HOOK = path.join(ROOT, ".githooks/commit-msg");
const PRE_COMMIT_HOOK = path.join(ROOT, ".githooks/pre-commit");

test(".githooks/commit-msg rejects empty messages and AI Co-authored-by trailers, accepts valid messages", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naila-hook-msg-"));
  try {
    const validFile = path.join(dir, "valid.txt");
    fs.writeFileSync(validFile, "Add template invariant checks\n");
    const validRes = spawnSync(COMMIT_MSG_HOOK, [validFile], { encoding: "utf8" });
    assert.equal(validRes.status, 0, validRes.stderr);

    const emptyFile = path.join(dir, "empty.txt");
    fs.writeFileSync(emptyFile, "# only comment\n   \n");
    const emptyRes = spawnSync(COMMIT_MSG_HOOK, [emptyFile], { encoding: "utf8" });
    assert.notEqual(emptyRes.status, 0, "expected empty commit message to be rejected");

    const trailerFile = path.join(dir, "trailer.txt");
    fs.writeFileSync(trailerFile, "Update docs\n\nCo-authored-by: Claude <noreply@anthropic.com>\n");
    const trailerRes = spawnSync(COMMIT_MSG_HOOK, [trailerFile], { encoding: "utf8" });
    assert.notEqual(trailerRes.status, 0, "expected AI Co-authored-by trailer to be rejected");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test(".githooks/pre-commit blocks staged secrets (.env.local, SETUP-CODE.txt) while allowing .env.example", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naila-hook-pre-"));
  try {
    execFileSync("git", ["init", "-q"], { cwd: dir });

    fs.writeFileSync(path.join(dir, ".env.example"), "ADMIN_TOKEN=\n");
    execFileSync("git", ["add", ".env.example"], { cwd: dir });
    const allowRes = spawnSync(PRE_COMMIT_HOOK, [], {
      cwd: dir,
      env: { ...process.env, SKIP_INVARIANTS: "1" },
      encoding: "utf8",
    });
    assert.equal(allowRes.status, 0, allowRes.stderr);

    fs.writeFileSync(path.join(dir, ".env.local"), "ADMIN_TOKEN=secret\n");
    execFileSync("git", ["add", "-f", ".env.local"], { cwd: dir });
    const blockEnv = spawnSync(PRE_COMMIT_HOOK, [], {
      cwd: dir,
      env: { ...process.env, SKIP_INVARIANTS: "1" },
      encoding: "utf8",
    });
    assert.notEqual(blockEnv.status, 0, "expected staged .env.local to be rejected");

    execFileSync("git", ["rm", "--cached", "-q", ".env.local"], { cwd: dir });
    fs.writeFileSync(path.join(dir, "SETUP-CODE.txt"), "123456\n");
    execFileSync("git", ["add", "-f", "SETUP-CODE.txt"], { cwd: dir });
    const blockSetup = spawnSync(PRE_COMMIT_HOOK, [], {
      cwd: dir,
      env: { ...process.env, SKIP_INVARIANTS: "1" },
      encoding: "utf8",
    });
    assert.notEqual(blockSetup.status, 0, "expected staged SETUP-CODE.txt to be rejected");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
