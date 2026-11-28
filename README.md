# Agent 工作台

三个可独立演示的业务 Agent，共用本地服务和网页。适合作为 FDE 求职作品，展示知识检索、人工审批与数据工具调用。

## 运行

需要 Node.js 24 或更高版本。项目使用 Node.js 自带的 HTTP 和 SQLite 模块，默认离线运行。

```sh
npm start
```

浏览器打开 `http://127.0.0.1:4170`，选择工作流程并运行示例。也可在终端运行单个流程。

```sh
npm run demo -- alarm
npm run demo -- support
npm run demo -- metrics
npm test
```

## 演示路线

| 流程 | 操作 | 可以观察的结果 |
| --- | --- | --- |
| [设备告警](agents/alarms.mjs) | 先运行「过热告警」，再切到「证据冲突」 | 按型号和代码从厂家资料卡检索，再和模拟设备记录核对。结果附出处，也标明缺失或冲突的证据。 |
| [客服工单](agents/support.mjs) | 运行「重复扣费」，再点通过或退回 | 生成可审阅的回复草稿。审批有有效期，重复提交同一决定返回原结果。通过后记录到模拟发件箱。 |
| [经营指标](agents/metrics.mjs) | 运行「销售环比」，再尝试查询 2026 年 8 月的环比 | 选择指标后执行固定的参数化 SQL，显示计算依据。缺少上月数据时会说明原因。 |

设备告警使用结构化资料卡和模拟遥测记录。它可以演示信息核对和工单交接，现场处置由有资质的人员负责。工单政策和经营数据均为项目内的合成示例。

## 可选模型选路

客服和经营指标默认使用本地规则。配置 `OPENAI_API_KEY` 和 `AGENT_MODEL`，再在工作台明确勾选模型选路，可使用 OpenAI 的结构化函数调用。模型只返回可用工具的枚举值。程序执行政策检索、审批或 SQL 查询，模型故障时会在执行记录里标明降级。默认演示和测试使用本地代码与模拟接口。

## 依据

- 设备资料来自 Schneider Electric 的 ATV320 技术解答。[过热](https://www.se.com/ca/en/faqs/FA377302/) · [过电流](https://www.se.com/us/en/faqs/FA354561/) · [欠电压](https://www.se.com/us/en/faqs/FAQ000224208/) · [输入缺相](https://www.se.com/nl/en/faqs/FA367472/)
- 模型工具定义参考 [OpenAI Function Calling](https://platform.openai.com/docs/guides/function-calling)。客服流程的分派、审批和交接参考 [LangGraph 客服示例](https://docs.langchain.com/oss/javascript/langgraph/thinking-in-langgraph)。本项目使用 Node.js 自带模块和自定义流程。
