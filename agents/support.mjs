import { randomUUID } from 'node:crypto';

export const supportRoutes = {
  billing: {
    title: '账单与退款',
    source: '模拟客服政策 BILL-01',
    draft: '已收到你的账单问题。我会将工单交给账务同事核对交易记录。请提供订单编号，避免在工单中填写银行卡或密码。',
  },
  technical: {
    title: '产品故障',
    source: '模拟客服政策 TECH-01',
    draft: '已记录这个异常。请补充发生时间、操作步骤和已脱敏的错误截图，以便复现并转交技术同事。',
  },
  account: {
    title: '账号访问',
    source: '模拟客服政策 ACCT-01',
    draft: '请从产品登录页使用官方找回入口。若仍无法访问，我会将工单转给账号支持人员。请勿发送验证码。',
  },
  general: {
    title: '待补充信息',
    source: '模拟客服政策 GEN-01',
    draft: '已收到你的消息。请补充遇到的问题和希望解决的事项，我们会据此分派工单。',
  },
};

export function classifyTicket(text) {
  if (/扣费|退款|付款|账单|收费|billing|refund|charged/i.test(text)) return 'billing';
  if (/登录|密码|验证码|账号|login|password/i.test(text)) return 'account';
  if (/报错|卡死|崩溃|导出失败|故障|error|crash|failed/i.test(text)) return 'technical';
  return 'general';
}

const reviewLifetimeMs = 15 * 60_000;

export function createReviewQueue({ now = Date.now } = {}) {
  const reviews = new Map();

  function prune() {
    for (const [id, item] of reviews) {
      if (item.expires <= now()) reviews.delete(id);
    }
  }

  return {
    stage(result) {
      prune();
      if (reviews.size >= 100) reviews.delete(reviews.keys().next().value);
      const reviewId = randomUUID();
      const pending = { ...result, reviewId, status: 'pending_review' };
      reviews.set(reviewId, { result: pending, expires: now() + reviewLifetimeMs });
      return pending;
    },
    decide(id, decision) {
      if (!['approve', 'reject'].includes(decision)) throw Object.assign(new Error('请选择通过或退回。'), { status: 400 });
      prune();
      const item = reviews.get(id);
      if (!item) throw Object.assign(new Error('审批已过期或不存在，请重新生成草稿。'), { status: 404 });
      const status = decision === 'approve' ? 'approved' : 'rejected';
      if (item.result.status === status) return item.result;
      if (item.result.status !== 'pending_review') {
        throw Object.assign(new Error('这份草稿已有审批结论。'), { status: 409 });
      }
      item.result = {
        ...item.result,
        status,
        summary: status === 'approved' ? '审批已记录。此工作台使用模拟发件箱。' : '草稿已退回，可以修改输入后重新生成。',
        trace: [...item.result.trace, { tool: '人工审批', detail: status === 'approved' ? '通过，记入模拟发件箱' : '退回草稿' }],
      };
      return item.result;
    },
  };
}

export function draftTicket(query, route, routing, reviews) {
  const policy = supportRoutes[route];
  const priority = /重复扣费|全部用户|数据泄露|未授权|stolen|charged twice/i.test(query) ? '优先复核' : '常规';
  return reviews.stage({
    title: policy.title,
    summary: `优先级为${priority}。草稿等待人工复核。`,
    facts: [policy.draft],
    citations: [{ title: policy.source, evidence: '工作台内置的示例政策。' }],
    trace: [
      { tool: '意图分类', detail: `${routing} · ${policy.title}` },
      { tool: '政策匹配', detail: policy.source },
      { tool: '生成草稿', detail: '需要人工审批' },
    ],
  });
}
