// Makes deploy/kedar-site.zip: the built site with every package bundled in. Run: npm run package
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url)),
  out = root + "deploy/kedar-site",
  zip = root + "deploy/kedar-site.zip";
execFileSync(process.execPath, ["node_modules/astro/bin/astro.mjs", "build"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, BUNDLE: "1", VERCEL: "" },
});
rmSync(out, { recursive: true, force: true });
rmSync(zip, { force: true });
mkdirSync(out + "/site", { recursive: true });
cpSync(root + "dist/server", out + "/site/server", { recursive: true });
cpSync(root + "dist/client", out + "/site/client", { recursive: true });
cpSync(root + "server.js", out + "/server.js");
// nothing to install and nothing to build on the host
const pkg = {
  name: "kedar-site",
  version: "1.0.0",
  private: true,
  type: "module",
  main: "server.js",
  engines: { node: ">=22" },
  scripts: { build: "node --version", start: "node server.js" },
};
writeFileSync(out + "/package.json", JSON.stringify(pkg, null, 2) + "\n");
writeFileSync(
  out + "/package-lock.json",
  JSON.stringify(
    {
      name: pkg.name,
      version: pkg.version,
      lockfileVersion: 3,
      requires: true,
      packages: {
        "": { name: pkg.name, version: pkg.version, engines: pkg.engines },
      },
    },
    null,
    2,
  ) + "\n",
);
// tar.exe (Windows 10+) writes real zips with forward slashes
execFileSync(
  process.platform === "win32" ? "C:/Windows/System32/tar.exe" : "bsdtar",
  [
    "-a",
    "-cf",
    zip,
    "-C",
    out,
    "server.js",
    "package.json",
    "package-lock.json",
    "site",
  ],
);
rmSync(out, { recursive: true, force: true });
console.log("Made", zip);
