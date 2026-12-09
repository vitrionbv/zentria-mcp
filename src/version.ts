import { createRequire } from "node:module";

export const PACKAGE_NAME = "@vitrion/zentria-mcp";

// Read from package.json (one level up from both src/ and dist/), so the
// version the server reports never falls behind the published one.
const require = createRequire(import.meta.url);
export const PACKAGE_VERSION: string = (require("../package.json") as { version: string }).version;
