import { createLabelGateway, labelGrant } from "./label-tool.ts";
import { toolSession } from "../src/session.ts";

export function createSession(gateway = createLabelGateway()) {
  return toolSession(gateway, labelGrant);
}
