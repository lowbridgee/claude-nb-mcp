import { exec } from "child_process";
import { promisify } from "util";
import { log } from "./logger.js";

const execAsync = promisify(exec);

export interface NbResult {
  stdout: string;
  stderr: string;
  success: boolean;
  error?: string;
}

/**
 * Escape a shell argument by wrapping it in single quotes.
 * Single quotes prevent all shell expansion and interpretation.
 *
 * @param arg The argument to escape
 * @returns Escaped argument safe for shell execution
 */
function escapeShellArg(arg: string): string {
  // Always wrap in single quotes for maximum safety
  // Inside single quotes, everything is literal except single quote itself
  // To include a single quote, we end the quoted string, add an escaped quote, and start a new quoted string
  return `'${arg.replace(/'/g, "'\\''")}'`;
}

/**
 * Execute nb command with given arguments.
 *
 * Security notes:
 * - All arguments are unconditionally escaped to prevent command injection
 * - Timeout is set to 30 seconds to prevent hanging
 *
 * @param args Command arguments (e.g., ["add", "-c", "content"])
 * @returns Result object with stdout, stderr, and success flag
 */
export async function executeNb(args: string[]): Promise<NbResult> {
  log("DEBUG", "executeNb called", { args });

  // Escape all arguments unconditionally
  const escapedArgs = args.map(escapeShellArg);

  const command = `nb ${escapedArgs.join(" ")}`;
  log("DEBUG", "Executing command", { command });

  try {
    // Execute with 30 second timeout
    // IMPORTANT: Redirect stdin from /dev/null to prevent nb from waiting for input
    const commandWithStdin = `${command} </dev/null`;
    const { stdout, stderr } = await execAsync(commandWithStdin, {
      timeout: 30000,
      maxBuffer: 10 * 1024 * 1024, // 10MB buffer (increased from 1MB to handle large note collections)
    });

    log("DEBUG", "Command executed successfully", {
      stdoutLength: stdout.length,
      stderrLength: stderr.length,
    });

    return {
      stdout: stdout.trim(),
      stderr: stderr.trim(),
      success: true,
    };
  } catch (error: any) {
    log("ERROR", "Command execution failed", {
      error: error.message,
      code: error.code,
    });

    // Check if nb command exists
    if (error.code === 127 || error.message?.includes("command not found")) {
      return {
        stdout: "",
        stderr: "",
        success: false,
        error: "nb command not found. Please install nb: https://github.com/xwmx/nb",
      };
    }

    // Other execution errors
    return {
      stdout: error.stdout?.trim() || "",
      stderr: error.stderr?.trim() || "",
      success: false,
      error: error.message || "Unknown error occurred",
    };
  }
}

/**
 * Check if nb command is available in the system.
 *
 * @returns true if nb is available, false otherwise
 */
export async function checkNbAvailable(): Promise<boolean> {
  try {
    await execAsync("which nb", { timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}
