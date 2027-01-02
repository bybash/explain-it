import { z } from "zod";

// Without this zod tries `new Function` once, to see whether it may: a page with a strict
// content policy reports that as something blocked, and VS Code warns its reader.
// Imported before anything that makes a schema, which is when zod tries.
z.config({ jitless: true });
