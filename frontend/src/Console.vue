<!-- 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 -->
<script setup>
import { ref, computed, onMounted } from "vue";
import RecordList from "./RecordList.vue";
const me = ref(),
  site = ref(),
  dir = ref({}),
  rows = ref([]),
  page = ref(""),
  msg = ref(""),
  err = ref(""),
  pending = ref(false),
  draft = ref({}),
  dialog = ref(null),
  records = ref(),
  menuOpen = ref(false),
  appliedDates = ref(""),
  loadError = ref(false);
const today = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai",
}).format(new Date());
const from = ref(today),
  to = ref(today);
const labels = {
  desk: "体验区叫号",
  rules: "项目启停与检修",
  stats: "运营概览",
  audit: "审计日志",
  export: "导出报表",
  site: "项目与参数",
  accounts: "员工账号",
  menus: "菜单管理",
  roles: "角色权限",
  orgs: "部门管理",
};
const operations = {
  login: "员工登录",
  logout: "退出登录",
  take: "游客取号",
  assist: "现场取号",
  next: "叫下一组",
  serve: "开始体验",
  finish: "结束体验",
  clean: "清洁完成",
  maintenance: "机位检修",
  restore: "恢复机位",
  recall: "重呼",
  missed: "过号",
  move: "改签",
  cancel: "取消排队",
  rate: "体验评价",
  rules: "项目启停与检修",
  export: "导出报表",
  denied: "权限校验",
  automatic: "自动调度",
  pause: "暂停项目",
  resume: "恢复项目",
  like: "查看公告",
};
const phases = {
  waiting: "等候中",
  calling: "待到场",
  playing: "体验中",
  done: "已完成",
  cancelled: "已取消",
  missed: "已过号",
};
const cols = {
  accounts: {
    login: "账号",
    title: "姓名",
    department: "部门",
    job: "角色",
    desk: "所属体验区",
    enabled: "状态",
  },
  orgs: { id: "编号", title: "部门名称" },
  roles: { id: "编号", title: "角色名称", grants_csv: "可用权限" },
  menus: {
    code: "标识",
    title: "菜单名称",
    ordinal: "顺序",
    visible: "员工可见",
  },
  audit: {
    event_ms: "操作时间（北京时间）",
    actor: "操作人",
    action_name: "操作",
    subject: "对象",
    result: "结果",
  },
};
const caption = computed(
  () => me.value?.menus.find((m) => m.code === page.value)?.title || "运营管理",
);
const dates = computed(() => "?from=" + from.value + "&to=" + to.value);
const stats = computed(() =>
  Object.entries(site.value?.services || {}).map(([key, name]) => {
    let total = 0,
      minutes = 0,
      samples = 0;
    const v = {
      name,
      people: 0,
      waiting: 0,
      calling: 0,
      done: 0,
      playing: 0,
      play: 0,
      missed: 0,
      cancelled: 0,
    };
    for (const r of rows.value.filter((x) => x.service_key === key)) {
      v.play += Number(r.play_minutes);
      v[r.phase] += Number(r.qty);
      if (r.phase === "done") v.people += Number(r.people);
      total += Number(r.qty);
      minutes += Number(r.wait_total);
      samples += Number(r.samples);
    }
    return {
      ...v,
      total,
      minutes,
      samples,
      avg: samples ? (minutes / samples).toFixed(1) : "—",
    };
  }),
);
const sum = (k) => stats.value.reduce((a, v) => a + v[k], 0);
const metrics = computed(() => ({
  取号组数: sum("total"),
  待叫组数: sum("waiting"),
  已体验人次: sum("people"),
  "平均等待（分钟）": sum("samples")
    ? (sum("minutes") / sum("samples")).toFixed(1)
    : "—",
}));
const yes = (v) => v === true || Number(v) === 1;
function display(row, key) {
  const v = row[key];
  if (key === "event_ms")
    return new Date(v).toLocaleString("zh-CN", {
      hour12: false,
      timeZone: "Asia/Shanghai",
    });
  if (key === "enabled") return yes(v) ? "启用" : "停用";
  if (key === "visible") return yes(v) ? "显示" : "隐藏";
  if (key === "grants_csv")
    return v
      .split(",")
      .map((k) => labels[k] || k)
      .join("、");
  if (key === "action_name") {
    const [op, k] = v.split(".");
    return (
      operations[v] ||
      (labels[k] ? (op === "save" ? "保存" : "删除") + labels[k] : v)
    );
  }
  return v;
}
async function api(path, data) {
  const res = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "X-Queue": "1", "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const value = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403) {
    me.value = null;
    dir.value = {};
    rows.value = [];
    dialog.value?.close();
    page.value = "";
    if (res.status === 401) location.replace("/#desk");
    else throw Error("无权查看此页面，请返回工作台");
  }
  if (!res.ok) throw Error(value.error || "服务暂时不可用");
  return value;
}
async function run(fn) {
  if (pending.value) return;
  pending.value = true;
  err.value = "";
  msg.value = "";
  try {
    await fn();
  } catch (e) {
    err.value = e.message;
  } finally {
    pending.value = false;
  }
}
async function load(target) {
  menuOpen.value = false;
  loadError.value = false;
  const user = await api("me");
  if (user.login === "guest") {
    location.replace("/#desk");
    return;
  }
  if (
    user.login === me.value?.login &&
    records.value &&
    target === page.value &&
    user.menus.some((m) => m.code === target)
  ) {
    me.value = user;
    await records.value.refresh();
    return;
  }
  me.value = user;
  page.value = user.menus.some((x) => x.code === target)
    ? target
    : user.menus[0]?.code || "";
  site.value = null;
  rows.value = [];
  dir.value = {};
  if (["stats", "site"].includes(page.value))
    site.value = (await api("state")).site;
  if (page.value === "stats") {
    const range = dates.value;
    rows.value = await api("stats" + range);
    appliedDates.value = range;
  }
}
const go = (k) =>
  run(async () => {
    try {
      await load(k);
    } catch (e) {
      loadError.value = true;
      throw e;
    }
  });
onMounted(() => go("stats"));
function edit(r = {}, remove = false) {
  err.value = "";
  msg.value = "";
  const key = String(r.login || r.code || r.id || "");
  draft.value = {
    existing: !!key,
    kind: page.value,
    key,
    title: r.title || "",
    password: "",
    role: r.role || 2,
    org: r.org || 1,
    desk: r.desk || "A",
    enabled: r.enabled == null || yes(r.enabled),
    visible: yes(r.visible),
    ordinal: r.ordinal || 0,
    grants: r.grants_csv?.split(",") || ["desk"],
    remove,
  };
  dialog.value.showModal();
}
function save() {
  return run(async () => {
    const d = draft.value;
    if (d.kind === "roles" && !d.remove) {
      if (d.grants.includes("rules") && !d.grants.includes("desk"))
        throw new Error("请同时选择体验区操作权限");
      if (d.grants.includes("export") && !d.grants.includes("stats"))
        throw new Error("请同时选择运营概览权限");
    }
    await api("directory", d);
    dialog.value.close();
    draft.value = {};
    await records.value?.refresh();
    msg.value = d.remove ? "已删除" : "已保存";
  });
}
function saveSite() {
  return run(async () => {
    await api("site", site.value);
    await load("site");
    msg.value = "已保存";
  });
}
function logout() {
  return run(async () => {
    await api("logout", {});
    location.replace("/#desk");
  });
}
</script>
<template>
  <header class="topbar">
    <button
      class="menu-toggle"
      aria-label="导航菜单"
      :aria-expanded="menuOpen"
      aria-controls="sidebar"
      @click="menuOpen = !menuOpen"
      @keydown.esc="menuOpen = false"
    >
      <i class="next-icon next-icon-menu next-medium" aria-hidden="true"></i>
    </button>
    <a href="/#desk" class="brand">知华科技<span>VR 体验排队</span></a
    ><span class="spacer"></span><a href="/#desk">机位工作台</a
    ><small>{{ me?.login }}</small
    ><button class="link" @click="logout">退出</button>
  </header>
  <div class="layout">
    <div v-if="menuOpen" class="shade" @click="menuOpen = false"></div>
    <nav
      id="sidebar"
      class="sidebar"
      :class="{ open: menuOpen }"
      @keydown.esc="menuOpen = false"
    >
      <h2>运营管理</h2>
      <button
        v-for="m in me?.menus"
        :key="m.code"
        :class="{ active: m.code === page }"
        :data-menu="m.code"
        :disabled="pending"
        :aria-current="page === m.code ? 'page' : undefined"
        @click="go(m.code)"
      >
        {{ m.title }}</button
      ><a href="/#screen">叫号大屏</a>
    </nav>
    <main class="workspace">
      <div class="breadcrumb">
        <a href="/#desk">工作台</a><span>/</span><span>{{ caption }}</span>
      </div>
      <div class="heading page-heading">
        <h1>{{ caption }}</h1>
        <button
          v-if="['accounts', 'roles', 'orgs'].includes(page)"
          class="primary"
          :disabled="pending || (page === 'accounts' && !dir.orgs)"
          @click="edit()"
        >
          新增{{ { accounts: "员工", roles: "角色", orgs: "部门" }[page] }}
        </button>
        <button
          v-else
          :disabled="pending"
          @click="records ? records.refresh() : go(page)"
        >
          刷新
        </button>
      </div>
      <p v-if="msg" role="status">{{ msg }}</p>
      <p v-if="err && !draft.kind" role="alert">
        {{ err }}
        <button v-if="loadError" class="link" @click="go(page || 'stats')">
          重试</button
        ><a v-if="!me" href="/#desk">返回工作台</a>
      </p>
      <p v-if="pending && !draft.kind" role="status">正在加载…</p>
      <template v-if="!loadError">
        <template v-if="page === 'stats' && site">
          <form class="bar" @submit.prevent="go('stats')">
            <input
              v-model="from"
              aria-label="起始日期"
              type="date"
              required
            /><span>至</span
            ><input
              v-model="to"
              aria-label="结束日期"
              type="date"
              required
            /><button class="primary">查询</button
            ><a
              v-if="me.admin || me.permissions.includes('export')"
              :href="'/api/export' + appliedDates"
              class="button"
              >导出 CSV</a
            >
          </form>
          <section class="metrics">
            <div v-for="(v, k) in metrics" :key="k">
              <span>{{ k }}</span
              ><strong>{{ v }}</strong>
            </div>
          </section>
          <h2>各项目取号量</h2>
          <section class="chart">
            <div v-for="s in stats" :key="s.name">
              <span>{{ s.name }}</span>
              <div class="track">
                <div
                  :style="{
                    width:
                      (100 * s.total) /
                        Math.max(1, ...stats.map((t) => t.total)) +
                      '%',
                  }"
                ></div>
              </div>
              <b>{{ s.total }}</b>
            </div>
          </section>
          <h2>项目明细</h2>
          <div class="scroll">
            <table class="num">
              <thead>
                <tr>
                  <th>项目</th>
                  <th v-for="v in phases" :key="v">{{ v }}</th>
                  <th>体验人次</th>
                  <th>机位分钟</th>
                  <th>平均等待（分钟）</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="s in stats" :key="s.name">
                  <td>{{ s.name }}</td>
                  <td v-for="(_, k) in phases" :key="k">{{ s[k] }}</td>
                  <td>{{ s.people }}</td>
                  <td>{{ s.play.toFixed(1) }}</td>
                  <td>{{ s.avg }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
        <form
          v-else-if="page === 'site' && site"
          class="settings"
          @submit.prevent="saveSite"
        >
          <h2>场馆</h2>
          <div class="grid">
            <label
              v-for="(title, k) in {
                name: '场馆名称',
                phone: '联系电话',
                hours: '营业时间',
                address: '地址',
              }"
              :key="k"
              >{{ title
              }}<input v-model.trim="site[k]" :required="k === 'name'" /></label
            ><label
              >每日总人数（0 不限）<input
                v-model.number="site.dailyLimit"
                type="number"
                required
                min="0"
                max="99999"
            /></label>
          </div>
          <div class="grid">
            <label
              >预计清洁（分）<input
                v-model.number="site.cleaning"
                type="number"
                min="1"
                max="30"
                required /></label
            ><label
              >游客页样式<select v-model="site.layout">
                <option value="vrTabs">VR 分类切换</option>
                <option value="vrList">VR 项目列表</option>
                <option value="vrGroups">VR 分组展示</option>
                <option value="vrHome">VR 场馆主页</option>
                <option value="direct">直接排队</option>
                <option value="status">叫号状态</option>
                <option value="tabs">分类切换</option>
                <option value="sections">分组列表</option>
                <option value="hub">综合服务</option>
                <option value="cover">须知封面</option>
                <option value="list">多日期</option>
                <option value="fold">折叠</option>
                <option value="home">场馆主页</option>
              </select></label
            ><label
              >游客页主题<select v-model="site.theme">
                <option value="blue">湖蓝</option>
                <option value="green">松绿</option>
                <option value="plum">莓红</option>
                <option value="brown">琥珀</option>
              </select></label
            >
          </div>
          <label
            >排队须知<input v-model.trim="site.notice" maxlength="160" required
          /></label>
          <h2>在线取号范围</h2>
          <div class="grid">
            <label
              >半径（米，0 关闭）<input
                type="number"
                min="0"
                max="20000"
                required
                v-model.number="site.fence.radius"
            /></label>
            <label
              >中心纬度<input
                type="number"
                min="-90"
                max="90"
                step="any"
                required
                v-model.number="site.fence.lat"
            /></label>
            <label
              >中心经度<input
                type="number"
                min="-180"
                max="180"
                step="any"
                required
                v-model.number="site.fence.lng"
            /></label>
          </div>
          <h2>项目设置</h2>
          <div class="grid">
            <label v-for="(_, i) in site.groups" :key="i"
              >{{ i ? "C / D" : "A / B" }} 分类<input
                v-model.trim="site.groups[i]"
                required
                maxlength="12"
            /></label>
          </div>
          <div
            v-for="(_, k) in site.services"
            :key="k"
            class="business gate-config"
          >
            <label
              >机位数<input
                v-model.number="site.parallel[k]"
                type="number"
                min="1"
                max="6"
                required
            /></label>
            <label
              >单场时长（分）<input
                v-model.number="site.minutes[k]"
                type="number"
                min="1"
                max="120"
                required
            /></label>
            <label
              >{{ k }} 项目名称<input
                v-model.trim="site.services[k]"
                required
                maxlength="12" /></label
            ><label
              >入口说明<input
                v-model.trim="site.intro[k]"
                maxlength="240" /></label
            ><label
              >每日上限（人）<input
                v-model.number="site.serviceLimits[k]"
                min="0"
                max="99999"
                required
                type="number"
            /></label>
          </div>
          <h2>场馆公告</h2>
          <div v-for="(notice, i) in site.news" :key="i" class="business">
            <label
              >标题<input
                v-model.trim="notice[0]"
                maxlength="40"
                required /></label
            ><label
              >内容<input
                v-model.trim="notice[1]"
                maxlength="400"
                required /></label
            ><button type="button" @click="site.news.splice(i, 1)">移除</button>
          </div>
          <div class="bar">
            <button
              v-if="site.news.length < 2"
              type="button"
              @click="site.news.push(['', ''])"
            >
              新增公告</button
            ><button class="primary" :disabled="pending">保存设置</button>
          </div>
        </form>
        <RecordList
          v-else-if="cols[page]"
          :key="page"
          ref="records"
          :kind="page"
          :columns="cols[page]"
          :caption="caption"
          :api="api"
          :display="display"
          @edit="edit"
          @loaded="dir = $event"
          @clear="msg = ''"
        />
        <p v-else-if="me && !page">
          该账号没有管理菜单，请返回<a href="/#desk">机位工作台</a>。
        </p>
      </template>
      <footer class="app-footer">
        上海如静知华信息科技有限公司 · 知华科技 · 公开源码学习版 1.1.0　<a
          href="https://www.zhuatech.cn/"
          target="_blank"
          rel="noopener"
          >商业授权与定制</a
        >
      </footer>
    </main>
  </div>
  <dialog
    class="editor"
    aria-labelledby="editor-title"
    ref="dialog"
    @cancel="pending && $event.preventDefault()"
    @close="
      draft = {};
      err = '';
    "
  >
    <form @submit.prevent="save">
      <h2 id="editor-title">
        {{ draft.remove ? "确认删除" : draft.existing ? "编辑" : "新增" }} ·
        {{ caption }}
      </h2>
      <div class="editor-body">
        <p v-if="draft.remove">删除「{{ draft.title }}」？删除后无法恢复。</p>
        <template v-else>
          <label v-if="page === 'accounts'"
            ><span>员工账号</span
            ><input
              v-model.trim="draft.key"
              :readonly="draft.existing"
              required
              placeholder="小写字母开头，3–40 位"
              pattern="[a-z][a-z0-9._\-]{2,39}"
              autocomplete="off"
          /></label>
          <label
            ><span>名称</span
            ><input
              v-model.trim="draft.title"
              autofocus
              required
              maxlength="32"
          /></label>
          <template v-if="page === 'accounts'">
            <label
              ><span>部门</span
              ><select required v-model="draft.org">
                <option v-for="o in dir.orgs" :key="o.id" :value="o.id">
                  {{ o.title }}
                </option>
              </select></label
            >
            <label
              ><span>角色</span
              ><select
                required
                v-model="draft.role"
                :disabled="draft.key === 'admin'"
              >
                <option
                  v-for="o in dir.roles?.filter(
                    (v) => v.id !== 1 || draft.key === 'admin',
                  )"
                  :key="o.id"
                  :value="o.id"
                >
                  {{ o.title }}
                </option>
              </select></label
            >
            <label
              ><span>所属体验区</span
              ><select required v-model="draft.desk">
                <option v-for="d in ['A', 'B', 'C', 'D']" :key="d">
                  {{ d }}
                </option>
              </select></label
            >
            <label
              ><span>密码</span
              ><input
                v-model="draft.password"
                type="password"
                minlength="12"
                autocomplete="new-password"
                :placeholder="draft.existing ? '留空保留原密码' : '至少 12 位'"
                :required="!draft.existing"
            /></label>
            <label
              ><input
                v-model="draft.enabled"
                type="checkbox"
                :disabled="draft.key === 'admin'"
              />启用</label
            ></template
          >
          <fieldset v-if="page === 'roles'">
            <legend>项目权限</legend>
            <label
              v-for="k in ['desk', 'rules', 'stats', 'export', 'audit', 'site']"
              :key="k"
              ><input v-model="draft.grants" type="checkbox" :value="k" />{{
                labels[k]
              }}</label
            >
          </fieldset>
          <template v-if="page === 'menus'"
            ><label
              ><span>菜单顺序</span
              ><input
                v-model.number="draft.ordinal"
                type="number"
                required
                min="0"
                max="999" /></label
            ><label
              ><input v-model="draft.visible" type="checkbox" />员工可见</label
            ></template
          >
        </template>
        <p v-if="err" role="alert">{{ err }}</p>
      </div>
      <div class="bar">
        <button type="button" :disabled="pending" @click="dialog.close()">
          取消</button
        ><button :disabled="pending" class="primary">
          {{ draft.remove ? "确认删除" : "保存" }}
        </button>
      </div>
    </form>
  </dialog>
</template>
