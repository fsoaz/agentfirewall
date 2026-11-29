import { createLabelGateway, labelGrant } from "./label-tool.ts";

const gateway = createLabelGateway();
const run = gateway.createRun(labelGrant);
try {
  for (const label of ["ready", "label-2"]) {
    console.log(await gateway.invoke(run, { tool: "labels.read", args: { label } }));
  }
} finally {
  gateway.release(run);
}
