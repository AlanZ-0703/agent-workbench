import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkbench } from '../agents/workbench.mjs';
import { createReviewQueue } from '../agents/support.mjs';
import { createModelRouter } from '../agents/model-router.mjs';

const workbench = createWorkbench();

test('重复扣费工单必须等待人工审批', async () => {
  const result = await workbench.run({ mode: 'support', query: '会员续费重复扣费' });
  assert.equal(result.status, 'pending_review');
  assert.match(result.summary, /优先复核/);
  assert.match(result.citations[0].title, /BILL-01/);
});

test('审批可以重试并产生同一结果', async () => {
  const result = await workbench.run({ mode: 'support', query: '无法登录账号' });
  const approval = { id: result.reviewId, decision: 'approve' };
  const approved = workbench.review(approval);
  assert.equal(approved.status, 'approved');
  assert.deepEqual(workbench.review(approval), approved);
  assert.throws(() => workbench.review({ id: result.reviewId, decision: 'reject' }), { status: 409 });
});

test('拒绝后不会转入发件箱', async () => {
  const result = await workbench.run({ mode: 'support', query: '导出失败' });
  const rejected = workbench.review({ id: result.reviewId, decision: 'reject' });
  assert.equal(rejected.status, 'rejected');
  assert.equal(rejected.trace.at(-1).detail, '退回草稿');
});

test('审批过期后要求重新生成', async () => {
  let now = 0;
  const simulated = createWorkbench({ reviews: createReviewQueue({ now: () => now }) });
  const result = await simulated.run({ mode: 'support', query: '请帮我看下' });
  now = 16 * 60 * 1000;
  assert.throws(() => simulated.review({ id: result.reviewId, decision: 'approve' }), { status: 404 });
});

test('销售环比使用相邻月份且基线可复核', async () => {
  const result = await workbench.run({ mode: 'metrics', query: '2026-10 销售额环比' });
  assert.equal(result.status, 'complete');
  assert.equal(result.value, (177000 - 153000) / 153000);
  assert.deepEqual(result.facts, ['2026-10 ¥177,000', '2026-09 ¥153,000']);
});

test('缺少上月数据时不计算环比', async () => {
  const result = await workbench.run({ mode: 'metrics', query: '2026-08 销售环比' });
  assert.equal(result.status, 'needs_info');
  assert.equal(result.value, undefined);
});

test('退货提问返回真实的模拟行数据', async () => {
  const result = await workbench.run({ mode: 'metrics', query: '2026年10月各渠道退货' });
  assert.equal(result.status, 'complete');
  assert.ok(result.facts.includes('渠道 5 件'));
  assert.ok(result.facts.includes('直销 8 件'));
});

test('不执行用户提交的任意 SQL', async () => {
  const expected = await workbench.run({ mode: 'metrics', query: '2026-10 销售额' });
  const result = await workbench.run({ mode: 'metrics', query: '2026-10 销售额; DROP TABLE sales;' });
  assert.equal(expected.status, 'complete');
  assert.deepEqual(result, expected);
});

test('校验空输入和超长输入', async () => {
  for (const query of ['', ' '.repeat(2), 'x'.repeat(401)]) {
    await assert.rejects(workbench.run({ mode: 'support', query }), { status: 400 });
  }
});

test('只有明确选择模型时才调模型选路', async () => {
  let times = 0;
  const agent = createWorkbench({ modelRouter: async () => { times++; return 'billing'; } });
  const query = '请协助处理';
  assert.equal((await agent.run({ mode: 'support', query })).title, '待补充信息');
  assert.equal(times, 0);
  const routed = await agent.run({ mode: 'support', query, useModel: true });
  assert.equal(times, 1);
  assert.equal(routed.title, '账单与退款');
  assert.equal(routed.status, 'pending_review');
});

test('模型返回越权路径时用本地规则', async () => {
  const agent = createWorkbench({ modelRouter: async () => 'send_email' });
  const result = await agent.run({ mode: 'support', query: '重复扣费', useModel: true });
  assert.match(result.trace[0].detail, /采用本地规则/);
  assert.equal(result.status, 'pending_review');
});

test('模型路由使用结构化函数调用并校验参数', async () => {
  const router = createModelRouter({
    apiKey: 'test-only', model: 'mock-model',
    request: async (url, options) => {
      assert.equal(new URL(url).hostname, 'api.openai.com');
      const payload = JSON.parse(options.body);
      assert.equal(payload.store, false);
      assert.equal(payload.tools[0].function.strict, true);
      return { ok: true, json: async () => ({ choices: [{ message: { tool_calls: [{ function: { name: 'select_route', arguments: '{"route":"target"}' } }] } }] }) };
    },
  });
  assert.equal(await router('2026-09 目标是多少', { target: '目标达成' }), 'target');
  await assert.rejects(router('测试', { revenue: '销售额' }), /受支持/);
});
