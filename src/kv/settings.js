/** 智能体接口开关：存在 KV 的 `_cfg:agent`，`on` 开启、`off` 关闭，未写过按开启处理。 */

const AGENT_SWITCH = "_cfg:agent";

export async function readAgentEnabled(kv) {
  return (await kv.get(AGENT_SWITCH)) !== "off";
}

export async function writeAgentEnabled(kv, enabled) {
  await kv.put(AGENT_SWITCH, enabled ? "on" : "off");
}
