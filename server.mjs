import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createWorkbench } from './agents/workbench.mjs';
import { createModelRouter } from './agents/model-router.mjs';

const publicFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
]);

function json(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify(body));
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size <= 5120) chunks.push(chunk);
  }
  if (size > 5120) throw Object.assign(new Error('请求数据过长。'), { status: 413 });
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('请求格式无效。'), { status: 400 });
  }
}

export function buildServer(workbench = createWorkbench()) {
  return createServer(async (request, response) => {
    response.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    response.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const path = new URL(request.url, 'http://localhost').pathname;
      if (request.method === 'GET') {
        if (path === '/api/config') return json(response, 200, workbench.config);
        if (publicFiles.has(path)) {
          const [file, contentType] = publicFiles.get(path);
          const contents = await readFile(new URL(`./web/${file}`, import.meta.url));
          response.writeHead(200, { 'content-type': contentType });
          return response.end(contents);
        }
      }
      if (request.method === 'POST' && ['/api/run', '/api/review'].includes(path)) {
        const expectedOrigin = `http://${request.headers.host}`;
        if (request.headers.origin && request.headers.origin !== expectedOrigin) {
          return json(response, 403, { error: '请从本地工作台提交请求。' });
        }
        if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] ?? '')) {
          return json(response, 415, { error: '请提交 JSON 请求。' });
        }
        const input = await readJson(request);
        const result = path === '/api/run' ? await workbench.run(input) : workbench.review(input);
        return json(response, 200, result);
      }
      return json(response, 404, { error: '页面或操作不存在。' });
    } catch (error) {
      return json(response, error.status ?? 500, { error: error.status ? error.message : '工作台暂时无法处理请求。' });
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.AGENT_PORT ?? 4170);
  const modelRouter = createModelRouter({ apiKey: process.env.OPENAI_API_KEY, model: process.env.AGENT_MODEL });
  buildServer(createWorkbench({ modelRouter })).listen(port, '127.0.0.1', () => {
    console.log(`Agent 工作台 http://127.0.0.1:${port}`);
  });
}
