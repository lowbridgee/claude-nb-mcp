import * as path from "path";

/**
 * Get the notebook name based on the current working directory.
 *
 * Logic:
 * 1. If NB_NOTEBOOK environment variable is set, use it
 * 2. Otherwise, use the basename of PWD (e.g., /Users/user/dotfiles -> "dotfiles")
 *
 * @returns Sanitized notebook name
 */
export function getNotebookName(): string {
  // 1. Check environment variable override
  if (process.env.NB_NOTEBOOK) {
    return sanitizeNotebookName(process.env.NB_NOTEBOOK);
  }

  // 2. Use working directory basename
  const workingDir = process.env.PWD || process.cwd();
  const baseName = path.basename(workingDir);

  return sanitizeNotebookName(baseName);
}

/**
 * Get the folder name for Claude-generated notes.
 *
 * All notes created by Claude will be organized in this subfolder
 * within the notebook, keeping them separate from manual notes.
 *
 * @returns Folder name (always "claude")
 */
export function getClaudeFolder(): string {
  return "claude";
}

/**
 * Sanitize notebook name to ensure it's valid for nb.
 *
 * Rules:
 * - Only alphanumeric, underscore, and hyphen allowed
 * - Invalid characters replaced with underscore
 *
 * @param name Raw notebook name
 * @returns Sanitized notebook name
 */
function sanitizeNotebookName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]/g, "_");
}
