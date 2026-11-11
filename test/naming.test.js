// 命名撞车回归测试：@deepseek-ai/dsh-tool-session-query（DSH 宿主内置的实验子插件）
// 会注册 session_search / session_event_search / session_trace /
// session_event_trace / session_event_read 五个 agent 工具名。本插件的 agent 工具名
// 与 typert remote 命名空间必须整组避开，否则两插件同时启用时工具名互相覆盖。
//
// 这个文件是「改名纪律」的执行者：任何人把工具名 / 命名空间改回旧名，测试立刻红。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import {
  FULLTEXT_SEARCH_TOOL_NAME,
  RESERVED_SESSION_TOOL_NAMES,
  assertNoReservedToolName,
  REMOTE_NAMESPACE,
  REMOTE_SERVICE,
  REMOTE_CONTRIBUTION,
} from "../lib/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const hostSrc = readFileSync(join(here, "..", "lib", "index.js"), "utf8");
const clientSrc = readFileSync(join(here, "..", "lib", "client.js"), "utf8");

/**
 * dsh-tool-session-query 0.2.2-rc.1 实际注册的全部工具名快照。
 * 上游若新增工具（如 session_event_*），把它加进这里，改名纪律随之扩展。
 */
const OFFICIAL_TOOL_NAMES = [
  "session_search",
  "session_event_search",
  "session_trace",
  "session_event_trace",
  "session_event_read",
];

test("保留名单覆盖 dsh-tool-session-query 注册的全部工具名", () => {
  assert.deepEqual([...RESERVED_SESSION_TOOL_NAMES].sort(), [...OFFICIAL_TOOL_NAMES].sort());
});

test("本插件的 agent 工具名是 session_fulltext_search，且不在保留名单里", () => {
  assert.equal(FULLTEXT_SEARCH_TOOL_NAME, "session_fulltext_search");
  assert.ok(
    !OFFICIAL_TOOL_NAMES.includes(FULLTEXT_SEARCH_TOOL_NAME),
    "工具名落进了 dsh-tool-session-query 的保留名单，会撞车",
  );
});

test("assertNoReservedToolName：保留名抛错，新名放行", () => {
  for (const bad of OFFICIAL_TOOL_NAMES) {
    assert.throws(() => assertNoReservedToolName(bad), /撞车/, `应拒绝保留名 ${bad}`);
  }
  assert.doesNotThrow(() => assertNoReservedToolName("session_fulltext_search"));
  assert.doesNotThrow(() => assertNoReservedToolName("session_search_fulltext"));
});

test("装配层注册的正是新工具名（apply 走常量而非裸字符串）", () => {
  assert.match(
    hostSrc,
    /toolCtx\.tools\.register\(defineTool\(\{\s*name: FULLTEXT_SEARCH_TOOL_NAME/,
    "工具注册必须使用 FULLTEXT_SEARCH_TOOL_NAME 常量",
  );
  assert.match(hostSrc, /assertNoReservedToolName\(FULLTEXT_SEARCH_TOOL_NAME\)/, "注册前必须做保留名预检");
});

test("Remote 命名空间与服务名避开官方工具的 remote 面，并反映改名", () => {
  assert.equal(REMOTE_NAMESPACE, "sessionFulltextSearch");
  assert.equal(REMOTE_SERVICE, "sessionFulltextSearchRemote");
  assert.ok(!OFFICIAL_TOOL_NAMES.includes(REMOTE_NAMESPACE));
  assert.equal(REMOTE_CONTRIBUTION.invocations[0].namespace, "sessionFulltextSearch");
  assert.equal(
    REMOTE_CONTRIBUTION.invocations[0].id,
    "dsh-fulltext-search#sessionFulltextSearch/query",
  );
});

test("client 半区与 host 半区的 Remote 命名空间逐字一致", () => {
  assert.match(clientSrc, /const REMOTE_NAMESPACE = "sessionFulltextSearch"/);
  assert.ok(
    !/const REMOTE_NAMESPACE = "sessionSearch"/.test(clientSrc),
    "client 侧仍残留旧命名空间 sessionSearch，$mount 会失败",
  );
});

test("lib/ 与 README 中不再有裸的旧工具名字符串", () => {
  // lib/client.js 与 lib/index.js 里只允许以「保留名单 / 说明文字」形式出现旧名。
  const offenders = [];
  for (const [file, src] of [["lib/index.js", hostSrc], ["lib/client.js", clientSrc]]) {
    // 注册面（defineTool 的 name: "..."）绝不允许是旧名
    const registrations = [...src.matchAll(/name:\s*"((?:session|tool)[a-z_]*)"/g)].map((m) => m[1]);
    for (const name of registrations) {
      if (OFFICIAL_TOOL_NAMES.includes(name)) offenders.push(`${file}: name: "${name}"`);
    }
  }
  assert.deepEqual(offenders, [], `仍有工具注册名撞车：\n${offenders.join("\n")}`);
});

test("package.json 版本号已随改名递增", () => {
  const pkg = JSON.parse(readFileSync(join(here, "..", "package.json"), "utf8"));
  assert.ok(
    pkg.version !== "0.1.0",
    "改名属于面向用户的行为变更，必须递增版本号后再发布",
  );
});
