// Sobe o build de produção para acesso pela internet (túnel): contas de exemplo bloqueadas.
// Rodar: npm run build && npm run start:publico
import { spawn } from "node:child_process"
import path from "node:path"

const next = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next")
const filho = spawn(process.execPath, [next, "start", "-p", process.env.PORT ?? "3000"], {
  stdio: "inherit",
  env: { ...process.env, NODE_ENV: "production", RD_PUBLICO: "1" },
})
filho.on("exit", (codigo) => process.exit(codigo ?? 0))
