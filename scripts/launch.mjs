// Copyright © 2026 Krish Ruparel. All rights reserved.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { access, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const directory = fileURLToPath(new URL("../", import.meta.url));
const port = Number(process.env.PORT ?? 3210);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw new Error("PORT must be between 1024 and 65535.");
const url = `http://127.0.0.1:${port}`;
const ollamaCheck = "http://127.0.0.1:11434/api/version";
const services = [];
const help =
  "Install Ollama from https://ollama.com/download, then start LocalDesk again.";

async function check(address, field, value) {
  try {
    const response = await fetch(address, {
      signal: AbortSignal.timeout(1000),
      redirect: "error",
    });
    if (!response.ok) return false;
    const data = await response.json();
    return value === undefined
      ? typeof data[field] === "string"
      : data[field] === value;
  } catch {
    return false;
  }
}

async function waitFor(checkReady, child, description) {
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    if (await checkReady()) return;
    if (child.exitCode !== null || child.signalCode !== null) break;
    await pause(350);
  }
  throw new Error(`${description} did not start. Check the messages above.`);
}

async function run(command, args, options = {}) {
  const child = spawn(command, args, {
    cwd: directory,
    windowsHide: true,
    ...options,
  });
  await once(child, "spawn");
  return child;
}

async function installDependencies() {
  const lock = await readFile(join(directory, "package-lock.json"));
  const expected = createHash("sha256")
    .update(lock)
    .update(process.version)
    .digest("hex");
  const stamp = join(directory, "node_modules", ".localdesk-install");
  const cached = await readFile(stamp, "utf8").catch(() => "");
  if (cached === expected) return;
  console.log(
    "Preparing LocalDesk. The first run needs an internet connection.",
  );
  const npmArgs = [
    "ci",
    "--omit=dev",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
  ];
  let processHandle;
  if (process.platform === "win32") {
    const npmScript = join(
      dirname(process.execPath),
      "node_modules",
      "npm",
      "bin",
      "npm-cli.js",
    );
    const bundled = await access(npmScript).then(
      () => true,
      () => false,
    );
    processHandle = bundled
      ? await run(process.execPath, [npmScript, ...npmArgs], {
          stdio: "inherit",
        })
      : await run(
          process.env.ComSpec || "cmd.exe",
          ["/d", "/c", "npm.cmd", ...npmArgs],
          { stdio: "inherit" },
        );
  } else {
    processHandle = await run("npm", npmArgs, { stdio: "inherit" });
  }
  const [code] = await once(processHandle, "exit");
  if (code !== 0)
    throw new Error(
      "Setup could not install the app dependencies. Check the connection and run the launcher again.",
    );
  await writeFile(stamp, expected);
}

async function openBrowser() {
  if (process.env.LOCALDESK_NO_BROWSER === "1") return;
  const [command, args] =
    process.platform === "win32"
      ? ["rundll32.exe", ["url.dll,FileProtocolHandler", url]]
      : process.platform === "darwin"
        ? ["open", [url]]
        : ["xdg-open", [url]];
  try {
    const browser = await run(command, args, { stdio: "ignore" });
    browser.unref();
  } catch {
    console.log(`Open ${url} in your browser.`);
  }
}

function stop() {
  for (const service of services) if (service.exitCode === null) service.kill();
}

process.on("exit", stop);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => process.exit(0));

try {
  const appReady = () => check(`${url}/api/health`, "app", "localdesk");
  if (await appReady()) {
    console.log(`LocalDesk is already running at ${url}`);
    await openBrowser();
  } else {
    await installDependencies();
    if (!(await check(ollamaCheck, "version"))) {
      console.log("Starting Ollama…");
      const service = await run("ollama", ["serve"], {
        env: {
          ...process.env,
          OLLAMA_HOST: "127.0.0.1:11434",
          OLLAMA_NO_CLOUD: "1",
        },
        stdio: ["ignore", "ignore", "inherit"],
      }).catch(() => {
        throw new Error(help);
      });
      services.push(service);
      await waitFor(() => check(ollamaCheck, "version"), service, "Ollama");
    }
    const app = await run(process.execPath, [join(directory, "server.js")], {
      stdio: "inherit",
    });
    const appExit = once(app, "exit");
    services.push(app);
    await waitFor(appReady, app, "LocalDesk");
    console.log(
      "Keep this window open while using LocalDesk. Press Ctrl+C to stop LocalDesk.",
    );
    await openBrowser();
    const [code] = await appExit;
    process.exitCode = code ?? 1;
  }
} catch (error) {
  console.error(`LocalDesk could not start. ${error.message}`);
  stop();
  process.exitCode = 1;
}
