// I parser web caricano node-html-parser con `require`, che nella build aggiunge esbuild:
// nei moduli ES usati dai test va fornito a parte.
import { createRequire } from "module";

globalThis.require = createRequire(import.meta.url);
