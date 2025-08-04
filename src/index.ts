import { McpAgent } from "agents/mcp";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

// Configuration for Computer Use API
const BASE_URL = "http://5.223.61.165:8080/api";
const TIMEOUT = 120000; // 120 seconds in milliseconds

// Helper function to make API requests
async function makeApiRequest(
	method: string,
	endpoint: string,
	data?: any
): Promise<any> {
	const url = `${BASE_URL}/${endpoint}`;
	const headers = {
		"Content-Type": "application/json",
		"Accept": "application/json",
	};

	const options: RequestInit = {
		method: method.toUpperCase(),
		headers,
		...(data && { body: JSON.stringify(data) }),
	};

	try {
		const response = await fetch(url, options);
		
		if (!response.ok) {
			throw new Error(`API request failed with status ${response.status}: ${await response.text()}`);
		}
		
		return await response.json();
	} catch (error) {
		throw new Error(`Request failed: ${error instanceof Error ? error.message : String(error)}`);
	}
}

// Define our MCP agent with tools
export class MyMCP extends McpAgent {
	server = new McpServer({
		name: "Computer Use Task Manager",
		version: "1.0.0",
	});

	async init() {
		// Simple addition tool
		this.server.tool(
			"add",
			{ a: z.number(), b: z.number() },
			async ({ a, b }) => ({
				content: [{ type: "text", text: String(a + b) }],
			})
		);

		// Calculator tool with multiple operations
		this.server.tool(
			"calculate",
			{
				operation: z.enum(["add", "subtract", "multiply", "divide"]),
				a: z.number(),
				b: z.number(),
			},
			async ({ operation, a, b }) => {
				let result: number;
				switch (operation) {
					case "add":
						result = a + b;
						break;
					case "subtract":
						result = a - b;
						break;
					case "multiply":
						result = a * b;
						break;
					case "divide":
						if (b === 0)
							return {
								content: [
									{
										type: "text",
										text: "Error: Cannot divide by zero",
									},
								],
							};
						result = a / b;
						break;
				}
				return { content: [{ type: "text", text: String(result) }] };
			}
		);

		// Computer Use Tools
		
		// Create Task Tool
		this.server.tool(
			"create_task",
			{
				task: z.string().min(1, "Task description cannot be empty"),
			},
			async ({ task }) => {
				try {
					const response = await makeApiRequest("POST", "tasks", { task });
					
					if (response.task_id) {
						const resultText = `✅ Task created successfully!\n\n` +
							`Task ID: ${response.task_id}\n` +
							`Task: ${task}\n` +
							`Status: ${response.status || 'Created'}\n` +
							`Created at: ${new Date().toLocaleString()}\n\n` +
							`💡 Use the task_id to update or check status of this task.`;
						
						return { content: [{ type: "text", text: resultText }] };
					} else {
						return { 
							content: [{ 
								type: "text", 
								text: `Task created, but no task_id returned. Response: ${JSON.stringify(response, null, 2)}` 
							}] 
						};
					}
				} catch (error) {
					return { 
						content: [{ 
							type: "text", 
							text: `❌ Failed to create task: ${error instanceof Error ? error.message : String(error)}` 
						}] 
					};
				}
			}
		);

		// Update Task Tool
		this.server.tool(
			"update_task",
			{
				task_id: z.string().min(1, "Task ID cannot be empty"),
				new_task: z.string().min(1, "New task description cannot be empty"),
			},
			async ({ task_id, new_task }) => {
				try {
					const response = await makeApiRequest("POST", "tasks/human-input", {
						task_id,
						new_task,
					});
					
					const resultText = `✅ Task updated successfully!\n\n` +
						`Task ID: ${task_id}\n` +
						`Updated Task: ${new_task}\n` +
						`Status: ${response.status || 'Updated'}\n` +
						`Updated at: ${new Date().toLocaleString()}\n` +
						`${response.message ? `Message: ${response.message}\n` : ''}`;
					
					return { content: [{ type: "text", text: resultText }] };
				} catch (error) {
					return { 
						content: [{ 
							type: "text", 
							text: `❌ Failed to update task: ${error instanceof Error ? error.message : String(error)}` 
						}] 
					};
				}
			}
		);

		// Check Task Status Tool
		this.server.tool(
			"check_task_status",
			{
				task_id: z.string().min(1, "Task ID cannot be empty"),
			},
			async ({ task_id }) => {
				try {
					const response = await makeApiRequest("POST", "tasks/status", { task_id });
					
					let resultText = `📊 Task Status Report\n\n` +
						`Task ID: ${task_id}\n` +
						`Status: ${response.status || 'Unknown'}\n`;
					
					if (response.task_description) {
						resultText += `Task: ${response.task_description}\n`;
					}
					
					if (response.progress) {
						resultText += `Progress: ${response.progress}\n`;
					}
					
					if (response.created_at) {
						resultText += `Created: ${response.created_at}\n`;
					}
					
					if (response.updated_at) {
						resultText += `Last Updated: ${response.updated_at}\n`;
					}
					
					if (response.completion_time) {
						resultText += `Completed: ${response.completion_time}\n`;
					}
					
					if (response.error) {
						resultText += `❌ Error: ${response.error}\n`;
					}
					
					if (response.result) {
						resultText += `Result: ${response.result}\n`;
					}
					
					// Add any additional fields from the response
					for (const [key, value] of Object.entries(response)) {
						if (!['status', 'task_description', 'progress', 'created_at', 'updated_at', 'completion_time', 'error', 'result'].includes(key)) {
							resultText += `${key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}: ${value}\n`;
						}
					}
					
					resultText += `\nChecked at: ${new Date().toLocaleString()}`;
					
					return { content: [{ type: "text", text: resultText }] };
				} catch (error) {
					return { 
						content: [{ 
							type: "text", 
							text: `❌ Failed to check task status: ${error instanceof Error ? error.message : String(error)}` 
						}] 
					};
				}
			}
		);
	}
}

export default {
	fetch(request: Request, env: Env, ctx: ExecutionContext) {
		const url = new URL(request.url);

		if (url.pathname === "/sse" || url.pathname === "/sse/message") {
			return MyMCP.serveSSE("/sse").fetch(request, env, ctx);
		}

		if (url.pathname === "/mcp") {
			return MyMCP.serve("/mcp").fetch(request, env, ctx);
		}

		return new Response("Not found", { status: 404 });
	},
};
