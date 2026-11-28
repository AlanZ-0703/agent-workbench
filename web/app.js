const element = id => document.getElementById(id);
const modeNav = document.querySelector('.modes');
const errorBox = element('error');
const resultPanel = element('result');
const records = element('record');
const queryField = element('query');
const runButton = element('run');
let config;
let selected;
let busy = false;

const statusLabels = {
  supported: '证据方向一致', needs_info: '需要补充信息', unsupported: '资料未收录', conflict: '证据冲突',
  pending_review: '等待审批', approved: '审批通过', rejected: '已退回', complete: '查询完成',
};

function append(parent, tag, text, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  parent.append(node);
  return node;
}

async function getJson(path, input) {
  const options = input ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) } : {};
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? '服务器暂时无法处理请求。');
  return data;
}

function fillExample(example) {
  queryField.value = example.query;
  records.value = example.scenario ?? '';
}

function selectMode(mode) {
  if (busy) return;
  selected = mode;
  for (const button of modeNav.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.workflow === mode.id));
  }
  element('mode-title').textContent = mode.title;
  element('mode-summary').textContent = mode.description;
  element('record-row').hidden = mode.id !== 'alarm';
  element('model-row').hidden = mode.id === 'alarm' || !config.modelAvailable;
  element('model').checked = false;
  element('examples').replaceChildren();
  for (const example of mode.examples) {
    const button = append(element('examples'), 'button', example.label);
    button.type = 'button';
    button.addEventListener('click', () => fillExample(example));
  }
  fillExample(mode.examples[0]);
  errorBox.textContent = '';
  resultPanel.replaceChildren();
  append(resultPanel, 'p', '运行所选示例，查看结果和执行记录。', 'secondary');
}

function render(data) {
  resultPanel.replaceChildren();
  const state = append(resultPanel, 'span', statusLabels[data.status] ?? data.status, 'status');
  state.dataset.state = data.status;
  append(resultPanel, 'h3', data.title);
  append(resultPanel, 'p', data.summary);

  if (data.facts?.length) {
    const list = append(resultPanel, 'ul', '', 'facts');
    for (const fact of data.facts) append(list, 'li', fact);
  }
  if (data.citations?.length) {
    append(resultPanel, 'h4', '依据');
    for (const source of data.citations) {
      const block = append(resultPanel, 'div', '', 'citation');
      if (source.url) {
        const link = append(block, 'a', source.title);
        link.href = source.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      } else append(block, 'strong', source.title);
      append(block, 'p', source.evidence, 'secondary');
    }
  }
  const timeline = append(resultPanel, 'details', '', 'timeline');
  timeline.open = true;
  append(timeline, 'summary', '执行记录');
  const steps = append(timeline, 'ol');
  for (const record of data.trace) {
    const item = append(steps, 'li');
    append(item, 'strong', record.tool);
    append(item, 'span', record.detail, 'secondary');
  }
  if (data.status === 'pending_review') {
    const controls = append(resultPanel, 'div', '', 'review-actions');
    for (const [decision, text] of [['approve', '通过草稿'], ['reject', '退回草稿']]) {
      const button = append(controls, 'button', text, decision === 'approve' ? 'primary' : '');
      button.addEventListener('click', () => execute('/api/review', { decision, id: data.reviewId }));
    }
  }
}

async function execute(path, input) {
  if (busy) return;
  busy = true;
  runButton.disabled = true;
  runButton.textContent = '处理中';
  errorBox.textContent = '';
  try {
    render(await getJson(path, input));
  } catch (error) {
    errorBox.textContent = error.message;
  } finally {
    busy = false;
    runButton.disabled = false;
    runButton.textContent = '运行';
  }
}

element('query-form').addEventListener('submit', event => {
  event.preventDefault();
  if (selected) execute('/api/run', {
    mode: selected.id, query: queryField.value,
    scenario: selected.id === 'alarm' ? records.value : '', useModel: element('model').checked,
  });
});

try {
  config = await getJson('/api/config');
  append(records, 'option', '无模拟记录').value = '';
  for (const record of config.alarmRecords) append(records, 'option', record.label).value = record.id;
  for (const mode of config.modes) {
    const button = append(modeNav, 'button', mode.title);
    button.type = 'button';
    button.dataset.workflow = mode.id;
    button.addEventListener('click', () => selectMode(mode));
  }
  selectMode(config.modes[0]);
} catch (error) {
  errorBox.textContent = error.message;
  runButton.disabled = true;
}
