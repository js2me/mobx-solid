// Use Vite's production browser resolution for both MobX and Solid.
import { build } from "vite";

const result = await build({
  configFile: false,
  logLevel: "error",
  build: {
    write: false,
    rollupOptions: {
      input: "tests/performance/mount.mjs",
      output: { format: "es" },
    },
  },
});
const code = result.output[0].code;
await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
