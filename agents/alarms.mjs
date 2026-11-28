const model = 'ATV320';

const guides = {
  OHF: {
    title: '变频器过热',
    source: 'Schneider Electric FAQ FA377302',
    url: 'https://www.se.com/ca/en/faqs/FA377302/',
    manual: '厂家将此代码关联到变频器热状态，并描述了负荷与散热条件的影响。',
    signal: 'thermalTrend',
    compare: '上升',
    next: '整理告警前后的热状态趋势、近期负荷及环境记录，交由现场维护人员确认。',
  },
  OCF: {
    title: '过电流',
    source: 'Schneider Electric FAQ FA354561',
    url: 'https://www.se.com/us/en/faqs/FA354561/',
    manual: '厂家建议区分启动、减速和运行阶段，并将电机资料与机械负载情况纳入判断。',
    signal: 'currentTrend',
    compare: '尖峰',
    next: '整理告警发生时的运行阶段、电流趋势和负载事件，交由现场维护人员确认。',
  },
  USF: {
    title: '欠电压',
    source: 'Schneider Electric FAQ FAQ000224208',
    url: 'https://www.se.com/us/en/faqs/FAQ000224208/',
    manual: '厂家资料把较低的输入电压和短时电压下陷列为出现该告警的可能情况。',
    signal: 'inputTrend',
    compare: '下陷',
    next: '对齐告警时间与已留存的电源质量记录，并确认是否有同时间的其他设备告警。',
  },
  PHF: {
    title: '输入缺相',
    source: 'Schneider Electric FAQ FA367472',
    url: 'https://www.se.com/nl/en/faqs/FA367472/',
    manual: '该代码与输入侧相电压丢失有关。厂家建议核对三相供电信息。',
    signal: 'phaseState',
    compare: '缺相',
    next: '保留三相监测记录和进线事件时间，交由有资质的现场人员核实。',
  },
};

export const alarmScenarios = {
  'drive-hot': { label: '热状态持续上升', code: 'OHF', model, thermalTrend: '上升' },
  'drive-current': { label: '启动阶段出现电流尖峰', code: 'OCF', model, currentTrend: '尖峰' },
  'drive-voltage': { label: '输入电源出现短时下陷', code: 'USF', model, inputTrend: '下陷' },
  'drive-phase': { label: '监测系统记录缺相', code: 'PHF', model, phaseState: '缺相' },
  'drive-conflict': { label: '告警记录和提问不一致', code: 'USF', model, inputTrend: '下陷' },
  'drive-normal': { label: '告警存在但记录未见异常', code: 'OHF', model, thermalTrend: '平稳' },
  'drive-missing': { label: '遥测尚未采集', code: 'OHF', model },
  'drive-other': { label: '未配置资料的设备型号', code: 'OHF', model: 'ATV630' },
};

export function diagnoseAlarm(query, scenarioId = '') {
  const telemetry = Object.hasOwn(alarmScenarios, scenarioId) ? alarmScenarios[scenarioId] : undefined;
  const normalized = query.trim().toUpperCase();
  const candidates = [...new Set(normalized.match(/\b(?:OHF|OCF|USF|PHF)\b/g) ?? [])];
  const requestedModel = normalized.match(/\bATV\d+\b/)?.[0];
  const trace = [
    { tool: '设备记录查询', detail: telemetry?.label ?? '未选择模拟设备记录' },
    { tool: '厂家资料检索', detail: candidates.join('、') || '未定位已收录的告警代码' },
  ];

  if (!scenarioId && !requestedModel) {
    return { status: 'needs_info', title: '需要设备型号', summary: '请输入设备系列和告警代码，例如 ATV320 OHF。', trace };
  }
  if (scenarioId && !telemetry) {
    return { status: 'needs_info', title: '未找到设备记录', summary: '请选择一个已收录的模拟记录。', trace };
  }
  if ((requestedModel && requestedModel !== model) || (telemetry && telemetry.model !== model)) {
    return { status: 'unsupported', title: '型号资料未收录', summary: '当前资料库覆盖 ATV320，请确认设备型号并查阅对应型号的厂家资料。', trace };
  }
  if (candidates.length !== 1) {
    return { status: 'needs_info', title: '需要一个受支持的告警代码', summary: '请指定 OHF、OCF、USF 或 PHF 中的一个代码。', trace };
  }

  const [code] = candidates;
  const guide = guides[code];
  const citations = [{ title: guide.source, url: guide.url, evidence: guide.manual }];
  if (telemetry && telemetry.code !== code) {
    return { status: 'conflict', title: '输入代码与设备记录冲突', summary: `输入为 ${code}，模拟记录为 ${telemetry.code}。请核对告警截图和时间戳。`, citations, trace };
  }

  const signal = telemetry?.[guide.signal];
  const supported = signal === guide.compare;
  const assessment = supported
    ? `模拟记录中的相关信号为「${signal}」，与此告警方向一致，仍需确认根因。`
    : signal ? `模拟信号为「${signal}」，尚不足以支持该告警的可能原因。` : '缺少对应的模拟遥测，只能说明厂家对代码的定义。';
  return {
    status: supported ? 'supported' : 'needs_info',
    title: `${code} · ${guide.title}`,
    summary: `${guide.manual}${assessment}`,
    facts: [guide.next],
    citations,
    trace: [...trace, { tool: '证据交叉核对', detail: signal ?? '缺少遥测' }],
  };
}
