#!/usr/bin/env node
/**
 * Unattended daily poster: picks the next topic from scripts/topics.txt,
 * drafts a post about it with the Claude API, and publishes it to
 * LinkedIn directly - no preview/confirm step, by design (run via cron;
 * nobody is there to approve it). Logs every post to logs/daily-post.jsonl
 * so there's an audit trail even without manual review.
 *
 * Run with `npm run daily-post`. Needs ANTHROPIC_API_KEY set (see
 * .env.example) and a saved login (`npm run login`).
 */
import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { loadConfig } from "../src/config.js";
import { BrowserSession } from "../src/browser/session.js";
import { LinkedInClient } from "../src/linkedin/client.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const TOPICS_PATH = path.join(ROOT, "scripts", "topics.txt");
const STATE_PATH = path.join(ROOT, "scripts", ".daily-post-state.json");
const LOG_PATH = path.join(ROOT, "logs", "daily-post.jsonl");

function loadTopics(): string[] {
  const topics = fs
    .readFileSync(TOPICS_PATH, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
  if (topics.length === 0) throw new Error(`No topics found in ${TOPICS_PATH}`);
  return topics;
}

function nextTopic(topics: string[]): string {
  let index = 0;
  if (fs.existsSync(STATE_PATH)) {
    const state = JSON.parse(fs.readFileSync(STATE_PATH, "utf8")) as { lastIndex: number };
    index = (state.lastIndex + 1) % topics.length;
  }
  fs.writeFileSync(STATE_PATH, JSON.stringify({ lastIndex: index }), "utf8");
  return topics[index];
}

async function draftPost(topic: string): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("Set ANTHROPIC_API_KEY in .env to generate post text.");
  }
  const anthropic = new Anthropic({ apiKey });
  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-5",
    max_tokens: 500,
    messages: [
      {
        role: "user",
        content: [
          `Write a LinkedIn post (120-220 words) about: "${topic}".`,
          "Write it as a genuine first-person professional perspective, not generic marketing copy.",
          "No hashtag spam, no emoji overload, no \"let's dive in\"-style filler.",
          "Return only the post text, nothing else (no preamble, no quotes around it).",
        ].join(" "),
      },
    ],
  });
  const block = message.content[0];
  if (!block || block.type !== "text") {
    throw new Error("Unexpected response shape from the Anthropic API.");
  }
  return block.text.trim();
}

function appendLog(entry: Record<string, unknown>): void {
  fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
  fs.appendFileSync(LOG_PATH, JSON.stringify(entry) + "\n", "utf8");
}

async function main(): Promise<void> {
  const topics = loadTopics();
  const topic = nextTopic(topics);
  const text = await draftPost(topic);

  const config = loadConfig();
  const session = new BrowserSession(config);
  if (!session.hasSavedLogin()) {
    throw new Error("No saved login found. Run `npm run login` first.");
  }

  const client = new LinkedInClient(session);
  try {
    await client.createPost(text);
  } finally {
    await session.close();
  }

  appendLog({ ts: new Date().toISOString(), topic, text, status: "posted" });
  console.log(`Posted about "${topic}".`);
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : String(err);
  appendLog({ ts: new Date().toISOString(), status: "failed", error: message });
  console.error("Daily post failed:", message);
  process.exit(1);
});
