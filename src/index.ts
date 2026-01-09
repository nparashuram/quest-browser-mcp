#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { Browser } from "./browser.js";
import { ADBManager } from "./adb.js";

const CDP_ENDPOINT = process.env.CDP_ENDPOINT || "http://localhost:9222";
const ADB_PATH = process.env.ADB_PATH || "adb";

class BrowserMCPServer {
  private server: Server;
  private browser: Browser;
  private adb: ADBManager;

  constructor() {
    this.server = new Server(
      {
        name: "quest-browser-mcp",
        version: "1.0.0",
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.browser = new Browser(CDP_ENDPOINT);
    this.adb = new ADBManager(ADB_PATH);

    this.setupHandlers();
    this.initializeADB();
  }

  private async initializeADB() {
    try {
      const isAvailable = await this.adb.checkADBAvailable();
      if (!isAvailable) {
        console.error("ADB is not available in system path");
        return;
      }

      const hasDevices = await this.adb.hasConnectedDevices();
      if (!hasDevices) {
        console.error("No ADB devices connected");
        return;
      }

      await this.adb.ensurePortForwarding(9222, "chrome_devtools_remote");
      console.error(
        "ADB port forwarding set up: tcp:9222 -> localabstract:chrome_devtools_remote"
      );
    } catch (error: any) {
      console.error(`ADB initialization error: ${error.message}`);
    }
  }

  private setupHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: this.getTools(),
    }));

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      return this.handleTool(
        request.params.name,
        request.params.arguments || {}
      );
    });
  }

  private getTools(): Tool[] {
    return [
      {
        name: "adb_check",
        description: "Check if ADB is available and get version",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "adb_list_devices",
        description: "List all ADB devices (connected and disconnected)",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "adb_get_connected_devices",
        description: "Get only connected ADB devices",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "adb_forward_port",
        description:
          "Set up ADB port forwarding (default: tcp:9222 -> localabstract:chrome_devtools_remote)",
        inputSchema: {
          type: "object",
          properties: {
            localPort: {
              type: "number",
              description: "Local port (default: 9222)",
            },
            remoteAbstract: {
              type: "string",
              description:
                "Remote abstract socket (default: chrome_devtools_remote)",
            },
          },
        },
      },
      {
        name: "adb_list_forwardings",
        description: "List all active ADB port forwardings",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "adb_remove_forwarding",
        description: "Remove ADB port forwarding",
        inputSchema: {
          type: "object",
          properties: {
            localPort: {
              type: "number",
              description:
                "Local port to remove forwarding for (default: 9222)",
            },
          },
        },
      },
      {
        name: "adb_ensure_forwarding",
        description:
          "Ensure port forwarding is set up (check first, then set up if needed)",
        inputSchema: {
          type: "object",
          properties: {
            localPort: {
              type: "number",
              description: "Local port (default: 9222)",
            },
            remoteAbstract: {
              type: "string",
              description:
                "Remote abstract socket (default: chrome_devtools_remote)",
            },
          },
        },
      },
      {
        name: "browser_initialize",
        description: "Initialize browser connection and get available pages",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "browser_connect",
        description: "Connect to a specific page by index (default: 0)",
        inputSchema: {
          type: "object",
          properties: {
            pageIndex: {
              type: "number",
              description: "Index of the page to connect to (default: 0)",
            },
          },
        },
      },
      {
        name: "browser_navigate",
        description: "Navigate to a URL",
        inputSchema: {
          type: "object",
          properties: {
            url: {
              type: "string",
              description: "URL to navigate to",
            },
          },
          required: ["url"],
        },
      },
      {
        name: "browser_wait_for_load",
        description: "Wait for page to finish loading",
        inputSchema: {
          type: "object",
          properties: {
            timeout: {
              type: "number",
              description: "Timeout in milliseconds (default: 30000)",
            },
          },
        },
      },
      {
        name: "browser_evaluate",
        description: "Evaluate JavaScript expression in the page context",
        inputSchema: {
          type: "object",
          properties: {
            expression: {
              type: "string",
              description: "JavaScript expression to evaluate",
            },
          },
          required: ["expression"],
        },
      },
      {
        name: "browser_get_title",
        description: "Get the page title",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "browser_get_url",
        description: "Get the current page URL",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "browser_screenshot",
        description: "Take a screenshot of the current page",
        inputSchema: {
          type: "object",
          properties: {
            format: {
              type: "string",
              enum: ["png", "jpeg"],
              description: "Image format (default: png)",
            },
            quality: {
              type: "number",
              description: "Image quality 0-100 (for JPEG, default: 90)",
            },
          },
        },
      },
      {
        name: "browser_get_content",
        description: "Get the full HTML content of the page",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "browser_click",
        description: "Click an element by CSS selector",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector of the element to click",
            },
          },
          required: ["selector"],
        },
      },
      {
        name: "browser_type",
        description: "Type text into an element",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector of the input element",
            },
            text: {
              type: "string",
              description: "Text to type",
            },
          },
          required: ["selector", "text"],
        },
      },
      {
        name: "browser_wait_for_selector",
        description: "Wait for an element to appear in the page",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector to wait for",
            },
            timeout: {
              type: "number",
              description: "Timeout in milliseconds (default: 30000)",
            },
          },
          required: ["selector"],
        },
      },
      {
        name: "browser_list_pages",
        description: "List all available pages",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "browser_get_current_page",
        description: "Get information about the currently connected page",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "browser_go_back",
        description: "Navigate back in browser history",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "browser_go_forward",
        description: "Navigate forward in browser history",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "browser_reload",
        description: "Reload the current page",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "browser_wait_for_navigation",
        description: "Wait for navigation to complete",
        inputSchema: {
          type: "object",
          properties: {
            timeout: {
              type: "number",
              description: "Timeout in milliseconds (default: 30000)",
            },
          },
        },
      },
      {
        name: "browser_wait_for_url",
        description: "Wait for URL to match pattern",
        inputSchema: {
          type: "object",
          properties: {
            urlPattern: {
              type: "string",
              description: "URL pattern (regex string)",
            },
            timeout: {
              type: "number",
              description: "Timeout in milliseconds (default: 30000)",
            },
          },
          required: ["urlPattern"],
        },
      },
      {
        name: "browser_fill",
        description: "Fill form field with value (more robust than type)",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector of the input element",
            },
            value: {
              type: "string",
              description: "Value to fill",
            },
          },
          required: ["selector", "value"],
        },
      },
      {
        name: "browser_select_option",
        description: "Select option(s) in a dropdown",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector of the select element",
            },
            value: {
              oneOf: [
                { type: "string" },
                { type: "array", items: { type: "string" } },
              ],
              description: "Option value(s) to select",
            },
          },
          required: ["selector", "value"],
        },
      },
      {
        name: "browser_check",
        description: "Check a checkbox or radio button",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector of the checkbox/radio element",
            },
          },
          required: ["selector"],
        },
      },
      {
        name: "browser_uncheck",
        description: "Uncheck a checkbox",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector of the checkbox element",
            },
          },
          required: ["selector"],
        },
      },
      {
        name: "browser_hover",
        description: "Hover over an element",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector of the element",
            },
          },
          required: ["selector"],
        },
      },
      {
        name: "browser_double_click",
        description: "Double click an element",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector of the element",
            },
          },
          required: ["selector"],
        },
      },
      {
        name: "browser_right_click",
        description: "Right click an element",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector of the element",
            },
          },
          required: ["selector"],
        },
      },
      {
        name: "browser_press_key",
        description: "Press a keyboard key",
        inputSchema: {
          type: "object",
          properties: {
            key: {
              type: "string",
              description: 'Key to press (e.g., "Enter", "Escape", "Tab")',
            },
          },
          required: ["key"],
        },
      },
      {
        name: "browser_drag_and_drop",
        description: "Drag and drop an element",
        inputSchema: {
          type: "object",
          properties: {
            sourceSelector: {
              type: "string",
              description: "CSS selector of the source element",
            },
            targetSelector: {
              type: "string",
              description: "CSS selector of the target element",
            },
          },
          required: ["sourceSelector", "targetSelector"],
        },
      },
      {
        name: "browser_query_selector",
        description: "Query a single element by CSS selector",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector",
            },
          },
          required: ["selector"],
        },
      },
      {
        name: "browser_query_selector_all",
        description: "Query multiple elements by CSS selector",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector",
            },
          },
          required: ["selector"],
        },
      },
      {
        name: "browser_get_text",
        description: "Get text content of an element",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector of the element",
            },
          },
          required: ["selector"],
        },
      },
      {
        name: "browser_get_attribute",
        description: "Get attribute value of an element",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector of the element",
            },
            attribute: {
              type: "string",
              description: "Attribute name",
            },
          },
          required: ["selector", "attribute"],
        },
      },
      {
        name: "browser_get_inner_html",
        description: "Get inner HTML of an element",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector of the element",
            },
          },
          required: ["selector"],
        },
      },
      {
        name: "browser_get_outer_html",
        description: "Get outer HTML of an element",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector of the element",
            },
          },
          required: ["selector"],
        },
      },
      {
        name: "browser_wait_for_timeout",
        description: "Wait for specified time",
        inputSchema: {
          type: "object",
          properties: {
            ms: {
              type: "number",
              description: "Milliseconds to wait",
            },
          },
          required: ["ms"],
        },
      },
      {
        name: "browser_wait_for_response",
        description: "Wait for network response matching URL pattern",
        inputSchema: {
          type: "object",
          properties: {
            urlPattern: {
              type: "string",
              description: "URL pattern (regex string)",
            },
            timeout: {
              type: "number",
              description: "Timeout in milliseconds (default: 30000)",
            },
          },
          required: ["urlPattern"],
        },
      },
      {
        name: "browser_get_network_logs",
        description: "Get network activity logs",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "browser_set_viewport_size",
        description: "Set viewport size",
        inputSchema: {
          type: "object",
          properties: {
            width: {
              type: "number",
              description: "Viewport width in pixels",
            },
            height: {
              type: "number",
              description: "Viewport height in pixels",
            },
          },
          required: ["width", "height"],
        },
      },
      {
        name: "browser_set_geolocation",
        description: "Set geolocation",
        inputSchema: {
          type: "object",
          properties: {
            latitude: {
              type: "number",
              description: "Latitude",
            },
            longitude: {
              type: "number",
              description: "Longitude",
            },
          },
          required: ["latitude", "longitude"],
        },
      },
      {
        name: "browser_set_permissions",
        description: "Set browser permissions",
        inputSchema: {
          type: "object",
          properties: {
            origin: {
              type: "string",
              description: "Origin URL",
            },
            permissions: {
              type: "array",
              items: { type: "string" },
              description: "List of permissions",
            },
          },
          required: ["origin", "permissions"],
        },
      },
      {
        name: "browser_add_init_script",
        description: "Add initialization script to run on every page load",
        inputSchema: {
          type: "object",
          properties: {
            script: {
              type: "string",
              description: "JavaScript code to execute",
            },
          },
          required: ["script"],
        },
      },
      {
        name: "browser_get_accessibility_tree",
        description: "Get accessibility tree snapshot (Playwright MCP specific)",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "browser_close",
        description: "Close the browser connection",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "browser_console_messages",
        description: "Get console messages from the page",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "browser_file_upload",
        description: "Upload a file to a file input element",
        inputSchema: {
          type: "object",
          properties: {
            selector: {
              type: "string",
              description: "CSS selector of the file input element",
            },
            filePath: {
              type: "string",
              description: "Path to the file to upload",
            },
          },
          required: ["selector", "filePath"],
        },
      },
      {
        name: "browser_fill_form",
        description: "Fill multiple form fields at once",
        inputSchema: {
          type: "object",
          properties: {
            fields: {
              type: "object",
              description: "Object mapping selectors to values",
            },
          },
          required: ["fields"],
        },
      },
      {
        name: "browser_handle_dialog",
        description: "Handle a JavaScript dialog (alert, confirm, prompt)",
        inputSchema: {
          type: "object",
          properties: {
            accept: {
              type: "boolean",
              description: "Whether to accept (true) or dismiss (false) the dialog",
            },
            promptText: {
              type: "string",
              description: "Text to enter for prompt dialogs",
            },
          },
          required: ["accept"],
        },
      },
      {
        name: "browser_network_requests",
        description: "Get list of network requests",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "browser_resize",
        description: "Resize the browser viewport",
        inputSchema: {
          type: "object",
          properties: {
            width: {
              type: "number",
              description: "Viewport width in pixels",
            },
            height: {
              type: "number",
              description: "Viewport height in pixels",
            },
          },
          required: ["width", "height"],
        },
      },
      {
        name: "browser_snapshot",
        description: "Get accessibility snapshot of the page (alias for browser_get_accessibility_tree)",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
    ];
  }

  private async handleTool(name: string, args: any) {
    try {
      switch (name) {
        case "adb_check":
          const isAvailable = await this.adb.checkADBAvailable();
          if (!isAvailable) {
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(
                    {
                      success: false,
                      message: "ADB is not available in system path",
                    },
                    null,
                    2
                  ),
                },
              ],
              isError: true,
            };
          }
          const version = await this.adb.getVersion();
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    available: true,
                    version: version.split("\n")[0],
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "adb_list_devices":
          const allDevices = await this.adb.listDevices();
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    devices: allDevices,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "adb_get_connected_devices":
          const connectedDevices = await this.adb.getConnectedDevices();
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    devices: connectedDevices,
                    count: connectedDevices.length,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "adb_forward_port":
          await this.adb.forwardPort(
            args.localPort || 9222,
            args.remoteAbstract || "chrome_devtools_remote"
          );
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Port forwarding set up: tcp:${
                      args.localPort || 9222
                    } -> localabstract:${
                      args.remoteAbstract || "chrome_devtools_remote"
                    }`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "adb_list_forwardings":
          const forwardings = await this.adb.listPortForwardings();
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    forwardings,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "adb_remove_forwarding":
          await this.adb.removePortForwarding(args.localPort || 9222);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Port forwarding removed for tcp:${
                      args.localPort || 9222
                    }`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "adb_ensure_forwarding":
          const ensured = await this.adb.ensurePortForwarding(
            args.localPort || 9222,
            args.remoteAbstract || "chrome_devtools_remote"
          );
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: ensured
                      ? "Port forwarding is set up"
                      : "Port forwarding was set up",
                    localPort: args.localPort || 9222,
                    remoteAbstract:
                      args.remoteAbstract || "chrome_devtools_remote",
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_initialize":
          await this.browser.initialize();
          const pages = this.browser.getPages();
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    pagesCount: pages.length,
                    pages: pages.map((p) => ({
                      id: p.id,
                      title: p.title,
                      url: p.url,
                    })),
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_connect":
          await this.browser.connectToPage(args.pageIndex || 0);
          const pageInfo = this.browser.getCurrentPageInfo();
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    page: {
                      id: pageInfo?.id,
                      title: pageInfo?.title,
                      url: pageInfo?.url,
                    },
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_navigate":
          await this.browser.navigate(args.url);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Navigated to ${args.url}`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_wait_for_load":
          await this.browser.waitForLoad(args.timeout || 30000);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: "Page loaded successfully",
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_evaluate":
          const result = await this.browser.evaluate(args.expression);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    result,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_get_title":
          const title = await this.browser.getTitle();
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    title,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_get_url":
          const url = await this.browser.getURL();
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    url,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_screenshot":
          const screenshot = await this.browser.screenshot({
            format: args.format || "png",
            quality: args.quality,
          });
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: "Screenshot taken",
                    dataLength: screenshot.length,
                    format: args.format || "png",
                  },
                  null,
                  2
                ),
              },
              {
                type: "image",
                data: screenshot.toString("base64"),
                mimeType: args.format === "jpeg" ? "image/jpeg" : "image/png",
              },
            ],
          };

        case "browser_get_content":
          const content = await this.browser.getContent();
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    content,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_click":
          await this.browser.click(args.selector);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Clicked element: ${args.selector}`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_type":
          await this.browser.type(args.selector, args.text);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Typed "${args.text}" into ${args.selector}`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_wait_for_selector":
          await this.browser.waitForSelector(
            args.selector,
            args.timeout || 30000
          );
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Element found: ${args.selector}`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_list_pages":
          const allPages = this.browser.getPages();
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    pages: allPages.map((p) => ({
                      id: p.id,
                      title: p.title,
                      url: p.url,
                    })),
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_get_current_page":
          const currentPage = this.browser.getCurrentPageInfo();
          if (!currentPage) {
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(
                    {
                      success: false,
                      message: "No page connected",
                    },
                    null,
                    2
                  ),
                },
              ],
            };
          }
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    page: {
                      id: currentPage.id,
                      title: currentPage.title,
                      url: currentPage.url,
                    },
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_go_back":
          await this.browser.goBack();
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: "Navigated back",
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_go_forward":
          await this.browser.goForward();
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: "Navigated forward",
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_reload":
          await this.browser.reload();
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: "Page reloaded",
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_wait_for_navigation":
          await this.browser.waitForNavigation(args.timeout || 30000);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: "Navigation completed",
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_wait_for_url":
          await this.browser.waitForURL(args.urlPattern, args.timeout || 30000);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: "URL pattern matched",
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_fill":
          await this.browser.fill(args.selector, args.value);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Filled ${args.selector} with ${args.value}`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_select_option":
          await this.browser.selectOption(args.selector, args.value);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Selected option(s) in ${args.selector}`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_check":
          await this.browser.check(args.selector);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Checked ${args.selector}`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_uncheck":
          await this.browser.uncheck(args.selector);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Unchecked ${args.selector}`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_hover":
          await this.browser.hover(args.selector);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Hovered over ${args.selector}`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_double_click":
          await this.browser.doubleClick(args.selector);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Double clicked ${args.selector}`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_right_click":
          await this.browser.rightClick(args.selector);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Right clicked ${args.selector}`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_press_key":
          await this.browser.pressKey(args.key);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Pressed key: ${args.key}`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_drag_and_drop":
          await this.browser.dragAndDrop(
            args.sourceSelector,
            args.targetSelector
          );
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Dragged ${args.sourceSelector} to ${args.targetSelector}`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_query_selector":
          const element = await this.browser.querySelector(args.selector);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    element,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_query_selector_all":
          const elements = await this.browser.querySelectorAll(args.selector);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    elements,
                    count: elements.length,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_get_text":
          const text = await this.browser.getText(args.selector);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    text,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_get_attribute":
          const attribute = await this.browser.getAttribute(
            args.selector,
            args.attribute
          );
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    attribute,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_get_inner_html":
          const innerHTML = await this.browser.getInnerHTML(args.selector);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    innerHTML,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_get_outer_html":
          const outerHTML = await this.browser.getOuterHTML(args.selector);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    outerHTML,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_wait_for_timeout":
          await this.browser.waitForTimeout(args.ms);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Waited ${args.ms}ms`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_wait_for_response":
          const response = await this.browser.waitForResponse(
            args.urlPattern,
            args.timeout || 30000
          );
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    response: {
                      url: response.url,
                      status: response.status,
                      statusText: response.statusText,
                    },
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_get_network_logs":
          const logs = await this.browser.getNetworkLogs();
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    logs,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_set_viewport_size":
          await this.browser.setViewportSize(args.width, args.height);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Viewport set to ${args.width}x${args.height}`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_set_geolocation":
          await this.browser.setGeolocation(args.latitude, args.longitude);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Geolocation set to ${args.latitude}, ${args.longitude}`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_set_permissions":
          await this.browser.setPermissions(args.origin, args.permissions);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: `Permissions set for ${args.origin}`,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_add_init_script":
          await this.browser.addInitScript(args.script);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    message: "Init script added",
                  },
                  null,
                  2
                ),
              },
            ],
          };

        case "browser_get_accessibility_tree":
          const tree = await this.browser.getAccessibilityTree();
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    tree,
                  },
                  null,
                  2
                ),
              },
            ],
          };

        default:
          throw new Error(`Unknown tool: ${name}`);
      }
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                success: false,
                error: error.message || String(error),
              },
              null,
              2
            ),
          },
        ],
        isError: true,
      };
    }
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error("Quest Browser MCP server running on stdio");
  }
}

const server = new BrowserMCPServer();
server.run().catch(console.error);
