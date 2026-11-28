import { createWorkbench, scenarios } from '../agents/workbench.mjs';

const requested = process.argv[2];
const workflows = requested ? scenarios.filter(item => item.id === requested) : scenarios;
if (workflows.length === 0) {
  console.error('可选流程为 alarm、support 或 metrics。');
  process.exitCode = 1;
} else {
  const workbench = createWorkbench();
  for (const workflow of workflows) {
    const [example] = workflow.examples;
    const result = await workbench.run({ mode: workflow.id, ...example });
    const { reviewId, ...display } = result;
    console.log(JSON.stringify({ project: workflow.title, query: example.query, ...display }, null, 2));
    if (reviewId) {
      console.log(`本地模拟审批：${workbench.review({ id: reviewId, decision: 'approve' }).summary}`);
    }
  }
}
