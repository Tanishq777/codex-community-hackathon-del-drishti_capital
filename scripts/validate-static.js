const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const requiredFiles = [
  "index.html",
  "data.js",
  "ai-schemas.js",
  "server.js",
  "src/main.tsx",
  "src/App.tsx",
  "src/api.ts",
  "src/data.ts",
  "src/types.ts",
  "src/index.css",
  "vite.config.ts",
  "tailwind.config.js",
  "dist/index.html",
];

for (const file of requiredFiles) {
  assert(fs.existsSync(path.join(root, file)), `Missing required file: ${file}`);
}

const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
assert(packageJson.dependencies.react, "package.json must include React");
assert(packageJson.dependencies["react-router-dom"], "package.json must include React Router");
assert(packageJson.devDependencies.vite, "package.json must include Vite");
assert(packageJson.devDependencies.tailwindcss, "package.json must include Tailwind");
assert(packageJson.devDependencies.typescript, "package.json must include TypeScript");

const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert(html.includes('id="root"'), "index.html must expose #root");
assert(html.includes('/src/main.tsx'), "index.html must load the React entry");

const app = fs.readFileSync(path.join(root, "src", "App.tsx"), "utf8");
for (const route of ["/explore", "/fund", "/ngo", "/admin", "/market", "/trust"]) {
  assert(app.includes(`path="${route}"`), `React app is missing route ${route}`);
}
assert(app.includes("/campaigns/:campaignId"), "React app must include campaign detail routing");
assert(!app.includes('path="/journal"'), "React app must not include the removed activity route");
assert(app.includes("NavigationChatbot"), "React app must include the global AI navigation chatbot");

const server = fs.readFileSync(path.join(root, "server.js"), "utf8");
for (const route of [
  "/api/ai/status",
  "/api/ai/verify-ngo",
  "/api/ai/match-campaigns",
  "/api/ai/survey-analysis",
  "/api/ai/campaign-assistant",
  "/api/ai/navigation-chat",
]) {
  assert(server.includes(route), `server.js must expose ${route}`);
}
assert(server.includes("resolveSpaFallbackPath"), "server.js must support React route fallback");
assert(server.includes("OPENAI_API_KEY"), "server.js must keep OpenAI API keys server-side");
assert(server.includes("DatabaseSync"), "server.js must initialize SQLite persistence");

const schemas = fs.readFileSync(path.join(root, "ai-schemas.js"), "utf8");
assert(schemas.includes("BADGE_TYPES"), "ai-schemas.js must define public badge types");
assert(schemas.includes("campaignAssistant"), "ai-schemas.js must define the campaign assistant schema");
assert(schemas.includes("navigationChat"), "ai-schemas.js must define the navigation chatbot schema");

const srcText = readDirectoryText(path.join(root, "src"));
assert(!srcText.includes("OPENAI_API_KEY"), "Frontend source must not reference OPENAI_API_KEY");
assert(!srcText.includes("sk-proj-"), "Frontend source must not contain an OpenAI key");

console.log("React/Vite validation passed.");

function readDirectoryText(directory) {
  let output = "";
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      output += readDirectoryText(fullPath);
    } else {
      output += fs.readFileSync(fullPath, "utf8");
    }
  }
  return output;
}

function assert(condition, message) {
  if (!condition) {
    console.error(message);
    process.exit(1);
  }
}
