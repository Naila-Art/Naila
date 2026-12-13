#!/usr/bin/env node
/**
 * Validate Google Flow prompt files (start_prompt.txt, end_prompt.txt, motion.txt)
 * against Naila's non-negotiable template prompt rules.
 *
 * Usage:
 *   node scripts/validate-prompt.mjs --dir <folder>
 *   node scripts/validate-prompt.mjs <start.txt> <end.txt> <motion.txt>
 */
import fs from "node:fs";
import path from "node:path";
import "../tests/register.mjs";
const { validatePromptPack } = await import("../src/lib/template-validation.ts");

const args = process.argv.slice(2);
let startPath;
let endPath;
let motionPath;

if (args[0] === "--dir" && args[1]) {
  const dir = path.resolve(args[1]);
  startPath = path.join(dir, "start_prompt.txt");
  endPath = path.join(dir, "end_prompt.txt");
  motionPath = path.join(dir, "motion.txt");
} else if (args.length === 3) {
  [startPath, endPath, motionPath] = args.map((p) => path.resolve(p));
} else {
  console.error("usage: node scripts/validate-prompt.mjs --dir <folder> | <start.txt> <end.txt> <motion.txt>");
  process.exit(2);
}

for (const file of [startPath, endPath, motionPath]) {
  if (!fs.existsSync(file)) {
    console.error(`missing file: ${file}`);
    process.exit(2);
  }
}

const errors = validatePromptPack({
  startPrompt: fs.readFileSync(startPath, "utf8"),
  endPrompt: fs.readFileSync(endPath, "utf8"),
  motionPrompt: fs.readFileSync(motionPath, "utf8"),
});

if (errors.length > 0) {
  console.error("Prompt validation failed:");
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log("Prompt pack valid.");
