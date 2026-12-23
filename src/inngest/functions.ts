import { inngest } from "./client";

export const testWorkflow = inngest.createFunction(
    {
        id: "test-workflow",
        triggers: {
            event: "factory/test"
        }
    },
    async ({ step }) => {

        const result = await step.run(
            "test-computation",
            () => 5 + 10
        );

        return {
            success: true,
            result
        };
    }
);