// Runs one prompt through the locally installed Claude Code CLI ("claude -p").
// This uses your Claude Code login, so no Anthropic API key is needed.
import { spawn } from "node:child_process";
import os from "node:os";

export class ClaudeCodeError extends Error {}

const TIMEOUT_MS = 5 * 60 * 1000;

export function runClaudeCode(opts: {
  model: string;
  system: string;
  user: string;
  effort: string;
}): Promise<string> {
  const bin = process.env.CLAUDE_CODE_BIN || "claude";
  const args = [
    "-p", // print the answer and exit
    "--model", opts.model,
    "--system-prompt", opts.system, // replace Claude Code's own prompt with ours
    "--effort", opts.effort,
    "--tools", "", // plain text generation only: no file, shell or web tools
    "--strict-mcp-config", // no MCP servers
    "--setting-sources", "", // ignore user/project settings, hooks and CLAUDE.md
    "--disable-slash-commands",
    "--no-session-persistence", // do not save these calls as sessions
    "--output-format", "json",
  ];

  return new Promise((resolve, reject) => {
    // Run outside the project folder so nothing in it is picked up as context.
    const child = spawn(bin, args, { cwd: os.tmpdir(), stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new ClaudeCodeError("Claude Code took longer than 5 minutes to answer. Please try again."));
    }, TIMEOUT_MS);

    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(
        new ClaudeCodeError(
          error.code === "ENOENT"
            ? "Could not find the Claude Code CLI (\"claude\"). Install Claude Code and log in, set CLAUDE_CODE_BIN to its full path, or put ANTHROPIC_API_KEY in .env.local."
            : `Could not start Claude Code: ${error.message}`,
        ),
      );
    });
    child.on("close", () => {
      clearTimeout(timer);
      let parsed: { is_error?: boolean; result?: unknown; stop_reason?: string } | null = null;
      try {
        parsed = JSON.parse(stdout);
      } catch {
        /* handled below */
      }
      if (!parsed || typeof parsed.result !== "string") {
        const detail = (stderr || stdout).trim().slice(0, 300);
        return reject(
          new ClaudeCodeError(
            `Claude Code did not return an answer.${detail ? ` It said: ${detail}` : ""} Check that "claude" works in a terminal and that you are logged in.`,
          ),
        );
      }
      if (parsed.is_error) {
        return reject(new ClaudeCodeError(`Claude Code reported an error: ${parsed.result.slice(0, 300)}`));
      }
      if (parsed.stop_reason === "refusal") {
        return reject(new ClaudeCodeError("The model declined this request."));
      }
      if (parsed.stop_reason === "max_tokens") {
        return reject(new ClaudeCodeError("The model's answer was cut off. Please try again."));
      }
      resolve(parsed.result);
    });

    child.stdin.on("error", () => {}); // the "close" handler reports the real problem
    child.stdin.end(opts.user);
  });
}
