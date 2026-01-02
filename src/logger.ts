import * as fs from "fs";
import * as path from "path";

const LOG_FILE = "/tmp/nb-mcp-debug.log";

/**
 * Log a message to a file for debugging.
 *
 * @param level Log level (INFO, ERROR, DEBUG)
 * @param message Log message
 * @param data Optional data to log
 */
export function log(level: string, message: string, data?: any): void {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] [${level}] ${message}`;

  // Log to file only (stderr output can interfere with MCP stdio protocol)
  try {
    let fileMessage = logMessage + "\n";
    if (data) {
      fileMessage += JSON.stringify(data, null, 2) + "\n";
    }
    fs.appendFileSync(LOG_FILE, fileMessage);
  } catch (error) {
    // Ignore logging errors to avoid interfering with MCP protocol
  }
}

/**
 * Clear the log file.
 */
export function clearLog(): void {
  try {
    fs.writeFileSync(LOG_FILE, "");
    log("INFO", "Log file cleared");
  } catch (error) {
    // Ignore errors - if we can't clear the log, we can't log it either
  }
}

/**
 * Get the log file path.
 */
export function getLogPath(): string {
  return LOG_FILE;
}
