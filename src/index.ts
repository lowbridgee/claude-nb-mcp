#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { getNotebookName, getClaudeFolder } from "./notebook.js";
import { executeNb, checkNbAvailable } from "./nb-executor.js";
import { log, clearLog, getLogPath } from "./logger.js";

const server = new Server(
  {
    name: "claude-nb-mcp",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Clear log file on startup
clearLog();

// Get notebook name and folder on startup
const notebookName = getNotebookName();
const claudeFolder = getClaudeFolder();
log("INFO", `Using notebook: ${notebookName}`);
log("INFO", `Claude folder: ${claudeFolder}`);
log("INFO", `Log file: ${getLogPath()}`);

/**
 * List available tools
 */
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "nb_add",
        description:
          "Add a new note to nb. The note will be saved in the notebook corresponding to the current working directory.",
        inputSchema: {
          type: "object",
          properties: {
            content: {
              type: "string",
              description: "Content of the note (required)",
            },
            title: {
              type: "string",
              description: "Title of the note (optional)",
            },
            tags: {
              type: "array",
              items: { type: "string" },
              description: "Tags for the note (optional)",
            },
          },
          required: ["content"],
        },
      },
      {
        name: "nb_list",
        description:
          "List notes from the current working directory's notebook. Returns a formatted list of notes with IDs and titles.",
        inputSchema: {
          type: "object",
          properties: {
            limit: {
              type: "number",
              description: "Maximum number of notes to return (default: 20)",
            },
            type: {
              type: "string",
              description: "Filter by type (e.g., 'note', 'bookmark', 'todo')",
            },
          },
        },
      },
      {
        name: "nb_search",
        description:
          "Search notes in the current working directory's notebook by keyword or phrase.",
        inputSchema: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "Search query (required)",
            },
            limit: {
              type: "number",
              description: "Maximum number of results to return (default: 10)",
            },
          },
          required: ["query"],
        },
      },
      {
        name: "nb_show",
        description:
          "Show the full content of a specific note by ID from the current working directory's notebook.",
        inputSchema: {
          type: "object",
          properties: {
            id: {
              type: ["string", "number"],
              description: "Note ID (required)",
            },
          },
          required: ["id"],
        },
      },
    ],
  };
});

/**
 * Handle tool calls
 */
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  log("INFO", `Tool called: ${name}`, { args });

  try {
    switch (name) {
      case "nb_add": {
        log("DEBUG", "Handling nb_add");
        const { content, title, tags } = args as {
          content: string;
          title?: string;
          tags?: string[];
        };

        const nbArgs = [`${notebookName}:add`, "--folder", `${claudeFolder}/`];

        if (title) {
          nbArgs.push(title);
        }

        nbArgs.push("-c", content);

        if (tags && tags.length > 0) {
          nbArgs.push("--tags", tags.join(","));
        }

        log("DEBUG", "Calling executeNb for nb_add", { nbArgs });
        const result = await executeNb(nbArgs);
        log("DEBUG", "nb_add result", { success: result.success });

        if (!result.success) {
          log("ERROR", "nb_add failed", { error: result.error });
          return {
            content: [
              {
                type: "text",
                text: `Error: ${result.error}\n${result.stderr}`,
              },
            ],
            isError: true,
          };
        }

        log("INFO", "nb_add succeeded");
        return {
          content: [
            {
              type: "text",
              text: `Note added successfully to notebook "${notebookName}".\n${result.stdout}`,
            },
          ],
        };
      }

      case "nb_list": {
        const { limit = 20, type } = args as {
          limit?: number;
          type?: string;
        };

        const nbArgs = ["list", `${notebookName}:${claudeFolder}/`, "--limit", String(limit)];

        if (type) {
          nbArgs.push("--type", type);
        }

        const result = await executeNb(nbArgs);

        if (!result.success) {
          return {
            content: [
              {
                type: "text",
                text: `Error: ${result.error}\n${result.stderr}`,
              },
            ],
            isError: true,
          };
        }

        return {
          content: [
            {
              type: "text",
              text: result.stdout || "No notes found.",
            },
          ],
        };
      }

      case "nb_search": {
        const { query, limit = 10 } = args as {
          query: string;
          limit?: number;
        };

        const nbArgs = [
          "search",
          `${notebookName}:${claudeFolder}/`,
          query,
          "--limit",
          String(limit),
        ];

        const result = await executeNb(nbArgs);

        if (!result.success) {
          return {
            content: [
              {
                type: "text",
                text: `Error: ${result.error}\n${result.stderr}`,
              },
            ],
            isError: true,
          };
        }

        return {
          content: [
            {
              type: "text",
              text: result.stdout || `No results found for "${query}".`,
            },
          ],
        };
      }

      case "nb_show": {
        const { id } = args as { id: string | number };

        const nbArgs = ["show", `${notebookName}:${claudeFolder}/${id}`];

        const result = await executeNb(nbArgs);

        if (!result.success) {
          return {
            content: [
              {
                type: "text",
                text: `Error: ${result.error}\n${result.stderr}`,
              },
            ],
            isError: true,
          };
        }

        return {
          content: [
            {
              type: "text",
              text: result.stdout,
            },
          ],
        };
      }

      default:
        return {
          content: [
            {
              type: "text",
              text: `Unknown tool: ${name}`,
            },
          ],
          isError: true,
        };
    }
  } catch (error: any) {
    log("ERROR", "Unexpected error in tool handler", {
      error: error.message,
      stack: error.stack,
    });
    return {
      content: [
        {
          type: "text",
          text: `Unexpected error: ${error.message}`,
        },
      ],
      isError: true,
    };
  }
});

/**
 * Ensure that the notebook exists.
 * Creates the notebook if it doesn't exist.
 * Throws an error if notebook creation fails.
 */
async function ensureNotebook(): Promise<void> {
  log("DEBUG", `Ensuring notebook "${notebookName}" exists`);

  // Get list of existing notebooks
  const listResult = await executeNb(["notebooks"]);

  if (!listResult.success) {
    const errorMsg = `Failed to list notebooks: ${listResult.error}\n${listResult.stderr}`;
    log("ERROR", errorMsg);
    throw new Error(errorMsg);
  }

  // Parse the output to check if our notebook exists
  // nb notebooks output format: one notebook per line, current notebook is underlined
  const notebooks = listResult.stdout
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    // Remove ANSI color codes and underline sequences
    .map((line) => line.replace(/\x1b\[[0-9;]*m/g, ""));

  const notebookExists = notebooks.some((name) => name === notebookName);

  if (notebookExists) {
    log("INFO", `Notebook "${notebookName}" already exists`);
    return;
  }

  // Notebook doesn't exist, create it
  log("INFO", `Creating notebook "${notebookName}"`);
  const createResult = await executeNb(["notebooks", "add", notebookName]);

  if (!createResult.success) {
    const errorMsg = `Failed to create notebook "${notebookName}": ${createResult.error}\n${createResult.stderr}`;
    log("ERROR", errorMsg);
    throw new Error(errorMsg);
  }

  log("INFO", `Notebook "${notebookName}" created successfully`);
}

/**
 * Ensure that the claude folder exists in the current notebook.
 * Creates the folder if it doesn't exist.
 * Throws an error if folder creation fails.
 */
async function ensureClaudeFolder(): Promise<void> {
  log("DEBUG", "Ensuring claude folder exists");

  // First, check if the folder already exists by trying to list it
  const listResult = await executeNb([
    "list",
    `${notebookName}:${claudeFolder}/`,
    "--limit",
    "1",
  ]);

  if (listResult.success) {
    log("INFO", "Claude folder already exists");
    return;
  }

  // Folder doesn't exist, try to create it
  log("DEBUG", "Creating claude folder");
  const createResult = await executeNb([
    `${notebookName}:folders`,
    "add",
    claudeFolder,
  ]);

  if (!createResult.success) {
    // Folder creation failed - this is a critical error
    const errorMsg = `Failed to create claude folder "${claudeFolder}" in notebook "${notebookName}": ${createResult.error}\n${createResult.stderr}`;
    log("ERROR", errorMsg);
    throw new Error(errorMsg);
  }

  log("INFO", "Claude folder created successfully");
}

/**
 * Main function to start the server
 */
async function main() {
  log("INFO", "Starting MCP server");

  // Check if nb is available
  const isNbAvailable = await checkNbAvailable();
  if (!isNbAvailable) {
    log("ERROR", "nb command not found. Please install nb from https://github.com/xwmx/nb");
    process.exit(1);
  }

  log("INFO", "nb command found");

  // Ensure notebook exists (create if needed)
  await ensureNotebook();

  // Create claude folder if it doesn't exist
  await ensureClaudeFolder();

  const transport = new StdioServerTransport();
  await server.connect(transport);

  log("INFO", "Server started successfully");
  log("INFO", `Notebook: ${notebookName}`);
  log("INFO", `Claude folder: ${claudeFolder}`);
}

main().catch((error) => {
  log("ERROR", "Fatal error during startup", {
    error: error.message,
    stack: error.stack,
  });
  process.exit(1);
});
