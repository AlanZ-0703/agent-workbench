import { DatabaseSync } from 'node:sqlite';

const demoRows = [
  ['2026-08', '直销', 84000, 5, 97000], ['2026-08', '渠道', 52000, 8, 51000],
  ['2026-09', '直销', 92000, 7, 98500], ['2026-09', '渠道', 61000, 9, 57500],
  ['2026-10', '直销', 106000, 8, 105000], ['2026-10', '渠道', 71000, 5, 70000],
];

export const metricRoutes = {
  revenue: '按渠道统计销售额',
  growth: '计算销售额环比',
  returns: '按渠道统计退货件数',
  target: '计算销售目标达成率',
};

const groupedQuery = `SELECT channel, revenue, returns, target FROM sales WHERE month = ? ORDER BY channel`;
const totalQuery = `SELECT SUM(revenue) AS revenue, SUM(target) AS target FROM sales WHERE month = ?`;
const money = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 1 });

export function classifyMetric(text) {
  if (/环比|上月|增长|growth/i.test(text)) return 'growth';
  if (/退款|退货|return/i.test(text)) return 'returns';
  if (/达成|目标|target/i.test(text)) return 'target';
  if (/销售|营收|revenue|sales/i.test(text)) return 'revenue';
  return undefined;
}

function previousMonth(month) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString().slice(0, 7);
}

export function analyzeMetrics(query, route, routing) {
  const month = query.match(/\b(20\d{2})[-/年](0?[1-9]|1[0-2])(?=月|\b)/);
  const source = { title: '内置模拟销售表', evidence: '2026 年 8 月至 10 月，含销售额、退货计数及销售目标。' };
  const trace = [{ tool: '指标路由', detail: route ? `${routing} · ${metricRoutes[route]}` : '未匹配指标工具' }];
  if (!route || !month) {
    return { status: 'needs_info', title: '需要月份和指标', summary: '请输入月份与指标，例如「2026-10 销售额环比」。', citations: [source], trace };
  }

  const period = `${month[1]}-${month[2].padStart(2, '0')}`;
  const db = new DatabaseSync(':memory:');
  let result;
  try {
    db.exec('CREATE TABLE sales (month TEXT, channel TEXT, revenue INTEGER, returns INTEGER, target INTEGER)');
    const insert = db.prepare('INSERT INTO sales VALUES (?, ?, ?, ?, ?)');
    for (const row of demoRows) insert.run(...row);
    db.exec('PRAGMA query_only = ON');
    if (route === 'growth') {
      const preceding = previousMonth(period);
      const statement = db.prepare(totalQuery);
      const current = statement.get(period).revenue;
      const previous = statement.get(preceding).revenue;
      if (current !== null && previous > 0) {
        const rate = (current - previous) / previous;
        result = { summary: `销售额环比 ${percent.format(rate)}。`, facts: [`${period} ${money.format(current)}`, `${preceding} ${money.format(previous)}`], value: rate };
      }
    } else {
      const rows = db.prepare(groupedQuery).all(period);
      if (rows.length) {
        const values = rows.map(row => {
          const value = route === 'returns' ? `${row.returns} 件` : route === 'target' ? percent.format(row.revenue / row.target) : money.format(row.revenue);
          return `${row.channel} ${value}`;
        });
        result = { summary: `已查询 ${period} 的两条渠道记录。`, facts: values };
      }
    }
  } finally {
    db.close();
  }
  return {
    status: result ? 'complete' : 'needs_info',
    title: metricRoutes[route],
    ...(result ?? { summary: '模拟数据缺少指定月份或上月记录，暂时无法计算。' }),
    citations: [source],
    trace: [...trace, { tool: '参数化 SQL 查询', detail: `${period} · 只读模拟数据库` }],
  };
}
