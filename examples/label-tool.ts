import { AuthorizationGateway, defineTool } from "../src/core.ts";
import { hasExactKeys } from "../src/contracts.ts";

const labels = new Map([["label-1", "Ready"], ["label-2", "Draft"]]);
export function createLabelGateway(read = (id: string) => labels.get(id)!) {
  return new AuthorizationGateway([defineTool({
    name: "labels.read",
    validate(args) {
      if (!hasExactKeys(args, "label") || typeof args.label !== "string") return undefined;
      return { selector: args.label, payload: null };
    },
    resolve(selector) {
      const id = selector === "ready" ? "label-1" : selector;
      return labels.has(id) ? id : undefined;
    },
    execute: (_run, id) => read(id),
  })]);
}

export const labelGrant = { "labels.read": ["label-1"] } as const;
