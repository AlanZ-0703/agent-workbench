import { diagnoseAlarm, alarmScenarios } from './alarms.mjs';
import { classifyMetric, analyzeMetrics, metricRoutes } from './metrics.mjs';
import { classifyTicket, createReviewQueue, draftTicket, supportRoutes } from './support.mjs';

const supportLabels = Object.fromEntries(Object.entries(supportRoutes).map(([key, route]) => [key, route.title]));

export const scenarios = [
  { id: 'alarm', title: '设备告警', description: '查阅公开资料，核对模拟设备状态。', examples: [
    { label: '过热告警', query: 'ATV320 OHF 是什么问题？', scenario: 'drive-hot' },
    { label: '缺少遥测', query: 'ATV320 OHF 需要哪些记录？', scenario: 'drive-missing' },
    { label: '证据冲突', query: 'ATV320 OHF 和设备记录一致吗？', scenario: 'drive-conflict' },
  ] },
  { id: 'support', title: '客服工单', description: '匹配支持政策，生成草稿并等待审批。', examples: [
    { label: '重复扣费', query: '我的会员续费显示重复扣费，请问怎么处理？' },
    { label: '导出失败', query: '导出报表时程序报错，请帮我处理。' },
    { label: '账号登录', query: '忘记密码了，账号登录不了怎么办？' },
  ] },
  { id: 'metrics', title: '经营指标', description: '用参数化 SQL 查询模拟经营数据。', examples: [
    { label: '销售环比', query: '2026-10 销售额环比是多少？' },
    { label: '退货统计', query: '2026-10 各渠道退货有多少件？' },
    { label: '目标达成', query: '2026-09 各渠道目标达成率是多少？' },
  ] },
];

export function createWorkbench({ modelRouter, reviews = createReviewQueue() } = {}) {
  async function route(query, choices, localRoute, requestedModel) {
    if (!requestedModel || !modelRouter) return { key: localRoute, method: '本地规则' };
    try {
      const key = await modelRouter(query, choices);
      if (Object.hasOwn(choices, key)) return { key, method: '模型工具调用' };
    } catch {
      // Deterministic routing remains available when the optional provider fails.
    }
    return { key: localRoute, method: '模型不可用，采用本地规则' };
  }

  return {
    config: {
      modes: scenarios,
      alarmRecords: Object.entries(alarmScenarios).map(([id, record]) => ({ id, label: record.label })),
      modelAvailable: Boolean(modelRouter),
    },
    async run(input) {
      const { mode, query, scenario, useModel } = input ?? {};
      if (typeof query !== 'string' || !query.trim() || query.length > 400) {
        throw Object.assign(new Error('请输入 1 到 400 字的查询。'), { status: 400 });
      }
      if (mode === 'alarm') return diagnoseAlarm(query, typeof scenario === 'string' ? scenario : '');
      if (mode === 'support') {
        const chosen = await route(query, supportLabels, classifyTicket(query), useModel === true);
        return draftTicket(query, chosen.key, chosen.method, reviews);
      }
      if (mode === 'metrics') {
        const chosen = await route(query, metricRoutes, classifyMetric(query), useModel === true);
        return analyzeMetrics(query, chosen.key, chosen.method);
      }
      throw Object.assign(new Error('请选择一个工作流程。'), { status: 400 });
    },
    review(input) {
      return reviews.decide(input?.id, input?.decision);
    },
  };
}
