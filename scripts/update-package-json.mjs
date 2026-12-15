// Run from the project root:  node scripts/update-package-json.mjs
// Adds the scripts the new modules need to the three package.json files, keeping everything else.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

function edit(path, change) {
  if (!existsSync(path)) {
    console.error(`Cannot find ${path}. Run this from the sahakari-ledger project root.`);
    process.exit(1);
  }
  const json = JSON.parse(readFileSync(path, "utf8"));
  change(json);
  writeFileSync(path, JSON.stringify(json, null, 2) + "\n");
  console.log(`Updated ${path}`);
}

edit("package.json", (pkg) => {
  pkg.scripts = {
    ...pkg.scripts,
    "demo:setup": "npm run demo:setup -w apps/api",
    "demo:start": "npm run demo:start -w apps/api",
  };
});

edit("apps/api/package.json", (pkg) => {
  pkg.type = "commonjs";
  pkg.scripts = {
    ...pkg.scripts,
    dev: "tsx watch --env-file=.env src/server.ts",
    build: "tsc -p tsconfig.build.json",
    start: "node --env-file=.env dist/server.js",
    test: "vitest run",
    "test:watch": "vitest",
    typecheck: "tsc --noEmit",
    "db:generate": "prisma generate",
    "db:validate": "prisma validate",
    "db:migrate": "prisma migrate dev",
    "db:studio": "prisma studio",
    "db:setup": "tsx --env-file=.env src/scripts/setup-db.ts",
    "db:seed": "tsx --env-file=.env src/scripts/seed-admin.ts",
    "db:seed:demo": "tsx --env-file=.env src/scripts/seed-demo.ts",
    "demo:setup":
      "node --env-file=.env dist/scripts/setup-db.js --reset && node --env-file=.env dist/scripts/seed-admin.js && node --env-file=.env dist/scripts/seed-demo.js",
    "demo:start": "node --env-file=.env dist/server.js",
  };
});

edit("apps/web/package.json", (pkg) => {
  pkg.type = "module";
  pkg.scripts = {
    ...pkg.scripts,
    dev: "vite",
    build: "tsc --noEmit && vite build",
    preview: "vite preview",
    test: "vitest run",
    "test:watch": "vitest",
    typecheck: "tsc --noEmit",
  };
});

console.log("Done. Now run: npm install");
