<!-- 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 -->
<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted } from "vue";
import SceneArt from "./SceneArt.vue";
const q = ref(null),
  route = ref(""),
  selected = ref("A"),
  day = ref(""),
  tab = ref(0),
  mode = ref("take"),
  scrollBox = ref(null),
  read = ref(false),
  consent = ref(false),
  accepted = ref(0),
  originId = ref(""),
  dialog = ref(null),
  pick = ref(""),
  size = ref(1),
  agreed = ref(false),
  pending = ref(false),
  err = ref(""),
  offline = ref(false),
  msg = ref(""),
  login = ref(""),
  password = ref(""),
  confirm = ref(""),
  voice = ref(false),
  query = ref(""),
  allDates = ref(false);
const keys = ["A", "B", "C", "D"],
  colors = {
    blue: "#006bc3",
    green: "#067363",
    plum: "#9f355e",
    brown: "#965011",
  };
const site = computed(() => q.value?.site),
  gates = computed(() => q.value.gates);
const k = computed(() => (q.value?.admin ? selected.value : q.value?.role));
const gate = computed(() => gates.value[k.value]);
const tickets = computed(() => q.value.tickets);
const mine = computed(() => tickets.value.filter((t) => t.mine).reverse());
const active = computed(() =>
  mine.value.find((t) => ["waiting", "calling", "playing"].includes(t.status)),
);
const current = computed(() =>
  tickets.value.filter((t) => t.service === k.value && t.status === "calling"),
);
const waiting = computed(() =>
  tickets.value.filter(
    (t) =>
      t.service === k.value &&
      t.status === "waiting" &&
      (allDates.value || t.day === q.value.dates[0]) &&
      t.code.includes(query.value.trim().toUpperCase()),
  ),
);
const sum = (list) => list.reduce((n, t) => n + t.size, 0);
const dayInfo = (key) =>
  gates.value[key].schedule.find((d) => d.day === day.value) ||
  gates.value[key].schedule[0];
const maxCount = computed(() =>
  pick.value ? dayInfo(pick.value).remaining : 0,
);
const today = computed(() => q.value.dates[0]);
const groups = computed(() =>
  site.value.groups.map((name, i) => ({
    name,
    keys: keys.slice(2 * i, 2 * i + 2),
  })),
);
const views = {
  park: "体验排队",
  progress: "叫号进度",
  cover: "排队须知",
  hub: "游客服务",
  ticket: "我的排队",
  history: "体验记录",
  desk: "机位工作台",
  screen: "叫号大屏",
  info: "场馆信息",
  home: "场馆主页",
};
const label = (t) =>
  ({
    waiting: "排队中",
    calling: "请到体验区",
    playing: "体验中",
    done: "已完成",
    missed: "已过号",
    cancelled: "已取消",
  })[t.status];
const time = (at) =>
  new Date(at).toLocaleTimeString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
const waitText = (key, d = dayInfo(key)) => {
  const x = gates.value[key];
  if (!x.open) return "已暂停";
  if (!d.remaining)
    return "今日名额已满".replace(
      "今日",
      d.day === today.value ? "今日" : "当日",
    );
  if (d.day !== today.value) return "可预约";
  return d.eta === null ? "检修中" : d.eta ? "约 " + d.eta + " 分钟" : "可取号";
};
const layout = computed(
  () =>
    ({ vrList: "list", vrTabs: "tabs", vrGroups: "sections", vrHome: "home" })[
      site.value?.layout
    ] || site.value?.layout,
);
const homePage = computed(() =>
  ["home", "hub", "cover"].includes(layout.value) ? layout.value : "park",
);
const vr = computed(() => site.value?.layout.startsWith("vr"));
const running = (key) =>
  gates.value[key].open
    ? gates.value[key].stations
        .filter((s) => s.code)
        .map((s) => s.code)
        .join("、") ||
      (gates.value[key].schedule[0].eta === null ? "检修中" : "未叫号")
    : "已暂停";
const stationLabels = {
  calling: "待到场",
  idle: "空闲",
  playing: "体验中",
  maintenance: "检修中",
  cleaning: "待清洁",
};
const clock = ref(0);
let clockTick,
  offset = 0;
function left(until) {
  const seconds = Math.ceil((until - clock.value) / 1000);
  if (seconds <= 0) return "已到时";
  return [Math.floor(seconds / 60), seconds % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
}
function scrollCheck() {
  const el = scrollBox.value;
  if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 3)
    read.value = true;
}
function acceptNotice() {
  if (!read.value || !consent.value) return;
  accepted.value = site.value.version;
  if (location.hash === "#park") changePage();
  else location.hash = "park";
}
async function position() {
  if (!navigator.geolocation || !window.isSecureContext)
    throw Error("定位需要安全连接，请到现场取号");
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          lat: coords.latitude,
          lng: coords.longitude,
          accuracy: coords.accuracy,
        }),
      () => reject(Error("定位失败，请允许定位或到现场取号")),
      { timeout: 8500, maximumAge: 0, enableHighAccuracy: true },
    ),
  );
}
let interval,
  toast,
  serial = 0,
  previewVersion = 0,
  assistVersion = 0;
function changePage() {
  const name = location.hash.slice(1);
  route.value = Object.hasOwn(views, name) ? name : homePage.value;
  if (
    route.value === "park" &&
    site.value.layout === "cover" &&
    accepted.value !== site.value.version
  )
    route.value = "cover";
  if (route.value === "cover") {
    read.value = false;
    consent.value = false;
    nextTick(() => {
      if (scrollBox.value) scrollBox.value.scrollTop = 0;
      scrollCheck();
    });
  }
  if (["direct", "status"].includes(site.value.layout)) day.value = today.value;
  err.value = "";
  confirm.value = "";
  msg.value = "";
  dialog.value?.close();
  document.title = views[route.value] + " · 知华 VR 体验排队";
  window.scrollTo(0, 0);
}
function notify(text) {
  clearTimeout(toast);
  msg.value = text;
  toast = setTimeout(() => (msg.value = ""), 3500);
}
async function api(path, data) {
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "X-Queue": "1", "Content-Type": "application/json" },
          body: JSON.stringify(data),
          signal: AbortSignal.timeout(10000),
        }
      : { signal: AbortSignal.timeout(10000) },
  );
  const value = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Error(
      value.error ||
        (r.status === 429 ? "操作频繁，请稍后重试" : "服务暂不可用"),
    );
  return value;
}
function speak(text) {
  if (!window.speechSynthesis) {
    err.value = "当前浏览器不支持语音";
    return;
  }
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "zh-CN";
  speechSynthesis.speak(u);
}
function receive(data) {
  const before = q.value;
  if (before && voice.value && route.value === "screen")
    for (const code of keys) {
      const changed = data.gates[code].current.filter(
        (x) =>
          !before.gates[code].current.some(
            (y) => y.code === x.code && y.calls === x.calls,
          ),
      );
      if (changed.length)
        speak(
          data.site.services[code] +
            "，请" +
            changed
              .map(
                (x) =>
                  x.code.split("").join(" ") +
                  " 前往 " +
                  code +
                  " " +
                  x.station +
                  " 号机位",
              )
              .join("，"),
        );
    }
  if (before?.site.layout !== data.site.layout) tab.value = 0;
  if (
    before &&
    (before.site.version !== data.site.version ||
      before.dates[0] !== data.dates[0]) &&
    dialog.value?.open
  ) {
    dialog.value.close();
    notify("项目已更新，请重新选择");
  }
  offset = data.serverNow - Date.now();
  clock.value = data.serverNow;
  q.value = data;
  offline.value = false;
  if (!data.dates.includes(day.value)) day.value = data.dates[0];
  if (!before || before.site.version !== data.site.version) changePage();
  if (
    dialog.value?.open &&
    mode.value === "move" &&
    (active.value?.id !== originId.value || active.value?.status !== "waiting")
  ) {
    dialog.value.close();
    notify("号码状态已更新");
  }
  if (
    before &&
    route.value === "ticket" &&
    !active.value &&
    before.tickets.some(
      (t) => t.mine && ["waiting", "calling", "playing"].includes(t.status),
    )
  )
    location.hash = "history";
  if (route.value === "desk" && !data.signedIn) dialog.value?.close();
  if (
    confirm.value &&
    confirm.value !== "cancel" &&
    !current.value.some((t) => t.id === confirm.value)
  )
    confirm.value = "";
}
async function refresh() {
  if (pending.value) return;
  const n = ++serial;
  try {
    const data = await api("state");
    if (n === serial) receive(data);
  } catch {
    if (n === serial) offline.value = true;
  }
}
async function execute(work) {
  if (pending.value) return;
  pending.value = true;
  serial++;
  err.value = "";
  msg.value = "";
  try {
    await work();
  } catch (e) {
    err.value =
      e.name === "TimeoutError" || e.name === "TypeError"
        ? "连接中断，请核对号码后重试"
        : e.message;
  } finally {
    pending.value = false;
    await refresh();
  }
}
function auth(out = false) {
  return execute(async () => {
    await api(
      out ? "logout" : "login",
      out ? {} : { login: login.value.trim(), password: password.value },
    );
    password.value = "";
    receive(await api("state"));
    confirm.value = "";
    dialog.value?.close();
  });
}
function open(key, kind = "take") {
  mode.value = route.value === "desk" ? "assist" : kind;
  originId.value = kind === "move" ? active.value.id : "";
  if (pending.value) return;
  pick.value = key;
  size.value = kind === "move" ? active.value.size : 1;
  if (kind === "move") day.value = active.value.day;
  agreed.value = accepted.value === site.value.version;
  previewVersion = site.value.version;
  assistVersion = gates.value[key].version;
  if (route.value === "desk") day.value = today.value;
  err.value = "";
  dialog.value.showModal();
}
function submit(op, extra = {}) {
  const entry = ["take", "move", "assist"].includes(op),
    key = entry ? pick.value : k.value;
  const data = {
    op,
    epoch: q.value.epoch,
    siteVersion: entry ? previewVersion : site.value.version,
    ...extra,
  };
  if (entry)
    Object.assign(data, {
      size: size.value,
      agreed: agreed.value,
      day: day.value,
      service: key,
    });
  if (route.value === "desk")
    Object.assign(data, {
      desk: key,
      version: entry
        ? assistVersion
        : confirm.value && op === "missed"
          ? assistVersion
          : gate.value.version,
    });
  return execute(async () => {
    if (op === "move") data.id = originId.value;
    if (entry && op !== "assist" && site.value.fence.radius) {
      data.point = await position();
      if (
        !dialog.value?.open ||
        originId.value !== (data.id || "") ||
        pick.value !== key ||
        size.value !== data.size ||
        !agreed.value ||
        day.value !== data.day
      )
        throw Error("取号内容有变化，请重新确认");
    }
    const state = await api("change", data);
    if (entry) dialog.value.close();
    receive(state);
    confirm.value = "";
    if (entry) {
      if (op === "take" || op === "move") location.hash = "ticket";
      else
        notify(
          "已取号 " +
            state.tickets.filter((t) => t.service === key).at(-1).code,
        );
    }
    if (op === "cancel") location.hash = "history";
    if (op === "serve") notify("已开始体验");
    if (op === "recall") notify("已重新叫号");
  });
}
function checkMiss(t) {
  assistVersion = gate.value.version;
  confirm.value = t.id;
}
function full() {
  if (document.fullscreenElement) document.exitFullscreen();
  else
    document.documentElement
      .requestFullscreen()
      .catch(() => (err.value = "浏览器无法开启全屏"));
}
function say() {
  voice.value = !voice.value;
  if (voice.value) speak("已开启叫号播报");
  else window.speechSynthesis?.cancel();
}
onMounted(() => {
  addEventListener("hashchange", changePage);
  refresh();
  clockTick = setInterval(() => (clock.value = Date.now() + offset), 500);
  interval = setInterval(refresh, 2500);
});
onUnmounted(() => {
  clearInterval(interval);
  clearInterval(clockTick);
  clearTimeout(toast);
  removeEventListener("hashchange", changePage);
});
</script>
<template>
  <div v-if="!q" class="loading">
    {{ offline ? "连接中断，正在重试" : "正在读取场馆信息…" }}
  </div>
  <div
    v-else
    class="rd"
    :class="{ visitor: !['desk', 'screen'].includes(route) }"
    :style="{
      '--accent': ['desk', 'screen'].includes(route)
        ? colors.blue
        : colors[site.theme],
    }"
    @keydown.esc="confirm = ''"
  >
    <header>
      <a class="rd-brand" href="#park"
        ><img :src="'/brand/logo.jpg'" alt="" />知华科技</a
      >
      <span>VR 体验排队</span>
      <nav v-if="route === 'screen'">
        <button @click="say">{{ voice ? "关闭播报" : "开启播报" }}</button
        ><button @click="full">全屏</button><a href="#desk">机位工作台</a>
      </nav>
      <nav v-else-if="route === 'desk'">
        <a href="#park">游客端</a><a href="#screen">叫号大屏</a
        ><a v-if="q.signedIn" href="/admin.html">运营管理</a
        ><button v-if="q.signedIn" @click="auth(true)">退出</button>
      </nav>
      <nav v-else><a href="#info">场馆信息</a><a href="#desk">员工入口</a></nav>
    </header>
    <div v-if="offline" class="alert" role="alert">网络中断，正在重新连接</div>
    <div v-if="err && !dialog?.open" class="alert" role="alert">
      {{ err }} <button @click="err = ''">关闭</button>
    </div>
    <div v-if="msg" class="toast" role="status">{{ msg }}</div>
    <main v-if="route === 'screen'" class="board">
      <h1>{{ site.name }} <span>体验叫号</span></h1>
      <section v-for="key in keys" :key="key">
        <div>
          <h2>{{ site.services[key] }}</h2>
          <p>{{ site.intro[key] }}</p>
        </div>
        <strong>{{
          !gates[key].open
            ? "已暂停"
            : gates[key].current
                .map((x) => x.code + " → " + key + x.station)
                .join("　") || "等候叫号"
        }}</strong>
        <div>等候 {{ gates[key].schedule[0].people }} 人</div>
      </section>
    </main>
    <main v-else-if="route === 'desk'" class="staff">
      <form v-if="!q.signedIn" class="sign" @submit.prevent="auth()">
        <h1>员工登录</h1>
        <p>{{ site.name }} · 机位工作台</p>
        <label
          >账号<input v-model="login" required autocomplete="username"
        /></label>
        <label
          >密码<input
            v-model="password"
            type="password"
            autocomplete="current-password"
            required
        /></label>
        <button class="primary" :disabled="pending">登录</button>
      </form>
      <div v-else-if="!gate" class="empty">
        当前账号未分配体验区　<a href="/admin.html">进入运营管理</a>
      </div>
      <template v-else>
        <div class="row choices">
          <h1>机位工作台</h1>
          <select
            v-if="q.admin"
            v-model="selected"
            aria-label="体验区"
            @change="
              confirm = '';
              query = '';
              err = '';
            "
          >
            <option v-for="key in keys" :key="key" :value="key">
              {{ key }} · {{ site.services[key] }}
            </option>
          </select>
          <h2 v-else>{{ site.services[k] }}</h2>
          <span :class="gate.open ? 'open' : 'paused'">{{
            gate.open ? "开放中" : "已暂停"
          }}</span
          ><i />
          <button
            v-if="q.manageRules"
            :disabled="pending"
            @click="submit(gate.open ? 'pause' : 'resume')"
          >
            {{ gate.open ? "暂停项目" : "恢复项目" }}
          </button>
          <button
            :disabled="!gate.open || gate.schedule[0].eta === null || pending"
            @click="open(k)"
          >
            现场取号
          </button>
        </div>
        <section class="stations" aria-label="机位状态">
          <article
            v-for="slot in gate.stations"
            :key="slot.number"
            :class="slot.status"
          >
            <div class="row">
              <b>{{ k }}{{ slot.number }} 机位</b><i /><span>{{
                stationLabels[slot.status]
              }}</span>
            </div>
            <div class="row slot-detail">
              <strong v-if="slot.code">{{ slot.code }}</strong>
              <span
                v-if="slot.until"
                :class="{ paused: slot.until <= clock }"
                >{{ left(slot.until) }}</span
              ><i />
              <button
                v-if="slot.status === 'playing'"
                :disabled="pending"
                @click="
                  submit('finish', {
                    id: tickets.find((t) => t.code === slot.code)?.id,
                  })
                "
              >
                结束体验
              </button>
              <button
                v-else-if="slot.status === 'cleaning'"
                :disabled="pending"
                @click="submit('clean', { station: slot.number })"
              >
                清洁完成
              </button>
              <button
                v-else-if="slot.status === 'idle' && q.manageRules"
                :disabled="pending"
                @click="submit('maintenance', { station: slot.number })"
              >
                设为检修
              </button>
              <button
                v-else-if="slot.status === 'maintenance' && q.manageRules"
                :disabled="pending"
                @click="submit('restore', { station: slot.number })"
              >
                恢复使用
              </button>
            </div>
          </article>
        </section>
        <section class="calls">
          <div class="row">
            <h2>待到场</h2>
            <span>{{ current.length }} 组　{{ sum(current) }} 人</span><i />
            <button
              class="primary"
              :disabled="pending || !gate.next.length || !gate.open"
              @click="submit('next', { id: gate.next[0] })"
            >
              叫下一组
            </button>
          </div>
          <div v-if="!current.length" class="inqueue">
            {{
              gate.next.length
                ? "下一组　" + tickets.find((t) => t.id === gate.next[0]).code
                : gate.schedule[0].groups
                  ? gate.open
                    ? "等待机位空闲"
                    : "项目已暂停"
                  : "暂无等候号码"
            }}
          </div>
          <div v-for="t in current" :key="t.id" class="row group">
            <strong>{{ t.code }}</strong
            ><span>{{ k }}{{ t.station }} · {{ t.size }} 人</span
            ><span>{{ "已呼叫 " + t.calls + " 次" }}</span
            ><i />

            <template v-if="confirm === t.id"
              ><button @click="confirm = ''">返回</button
              ><button
                class="danger"
                :disabled="pending"
                @click="submit('missed', { id: t.id })"
              >
                确认过号
              </button></template
            >
            <template v-else
              ><button :disabled="pending || !gate.open" @click="checkMiss(t)">
                过号</button
              ><button
                :disabled="pending || !gate.open"
                @click="submit('recall', { id: t.id })"
              >
                重呼</button
              ><button
                class="primary"
                :disabled="pending || !gate.open"
                @click="submit('serve', { id: t.id })"
              >
                开始体验
              </button></template
            >
          </div>
        </section>
        <div class="row filters">
          <h2>
            今日等候（{{ gate.schedule[0].groups }} 组 ·
            {{ gate.schedule[0].people }} 人）
          </h2>
          <i />
          <input
            v-model="query"
            type="search"
            placeholder="查找号码"
            aria-label="查找号码"
          /><label><input v-model="allDates" type="checkbox" />含预约</label>
        </div>
        <div class="scroll">
          <table>
            <thead>
              <tr>
                <th>号码</th>
                <th>同行人数</th>
                <th>体验日期</th>
                <th>取号时间</th>
                <th>顺序</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="t in waiting" :key="t.id">
                <td data-label="号码">
                  <b>{{ t.code }}</b>
                </td>
                <td data-label="同行人数">{{ t.size }} 人</td>
                <td data-label="体验日期">{{ t.day.slice(5) }}</td>
                <td data-label="取号时间">{{ time(t.at) }}</td>
                <td data-label="顺序">
                  {{
                    t.day !== today
                      ? "预约"
                      : gate.next.includes(t.id)
                        ? "下一组"
                        : "等候"
                  }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="!waiting.length" class="empty">
          {{ query ? "无匹配号码" : "暂时无人等候" }}
        </div>
      </template>
    </main>
    <main v-else class="mobile">
      <div class="row park-title">
        <h1>
          {{ ["home", "park"].includes(route) ? site.name : views[route] }}
        </h1>
        <i /><a
          v-if="['home', 'hub'].includes(homePage) && route !== homePage"
          :href="'#' + homePage"
          >场馆主页</a
        ><small v-else>{{ site.hours }}</small>
      </div>
      <template v-if="route === 'home' || route === 'hub'">
        <p class="hub-sub">{{ site.address }}</p>
        <div v-if="route === 'hub'" class="hub">
          <a href="#park">开始排队</a><a href="#progress">查看叫号</a>
        </div>
        <div class="home-art" :class="{ venue: vr }">
          <SceneArt v-for="key in keys" :key="key" :gate="key" />
        </div>
        <a v-if="vr && site.phone" class="home-link" :href="'tel:' + site.phone"
          >咨询客服<span>{{ site.phone }}</span></a
        >
        <a
          v-for="item in route === 'home'
            ? ['park', 'progress', 'ticket', 'history', 'info']
            : ['ticket', 'history', 'info']"
          :key="item"
          class="home-link"
          :href="'#' + item"
          >{{ views[item] }} <span>›</span></a
        >
      </template>
      <section v-else-if="route === 'cover'" class="cover">
        <h2>{{ site.name }}</h2>
        <div ref="scrollBox" class="terms" tabindex="0" @scroll="scrollCheck">
          <p>{{ site.notice }}</p>
          <div v-for="news in site.news" :key="news[0]">
            <h2>{{ news[0] }}</h2>
            <p>{{ news[1] }}</p>
          </div>
          <div v-for="key in keys" :key="key">
            <b>{{ site.services[key] }}</b>
            <p>{{ site.intro[key] }}</p>
          </div>
        </div>
        <label
          ><input v-model="consent" :disabled="!read" type="checkbox" />{{
            read ? "已阅读并同意排队须知" : "请阅读至底部"
          }}</label
        >
        <button
          class="primary"
          :disabled="!consent || !read"
          @click="acceptNotice"
        >
          开始排队
        </button>
      </section>
      <template v-else-if="route === 'progress'">
        <section v-for="key in keys" :key="key" class="progress-line">
          <div class="row">
            <h2>{{ site.services[key] }}</h2>
            <i />等候 {{ gates[key].schedule[0].people }} 人
          </div>
          <strong>{{ running(key) }}</strong>
          <p>{{ site.intro[key] }}</p>
        </section>
      </template>
      <template v-else-if="route === 'park'">
        <a v-if="site.news[0]" class="news" href="#info"
          >{{ site.news[0][0] }} <span>查看 ›</span></a
        >
        <div v-if="!['direct', 'status'].includes(layout)" class="days">
          <button
            v-for="(d, i) in q.dates"
            :key="d"
            :aria-pressed="day === d"
            @click="day = d"
          >
            <small>{{
              i === 0
                ? "今天"
                : i === 1
                  ? "明天"
                  : "周" +
                    "日一二三四五六"[
                      new Date(d + "T12:00:00+08:00").getUTCDay()
                    ]
            }}</small
            >{{ d.slice(5).replace("-", "/") }}
          </button>
        </div>
        <a v-if="active" href="#ticket" class="home-link ticketlink"
          >{{ active.code }} · {{ site.services[active.service] }}
          <span>{{ label(active) }} ›</span></a
        >
        <div v-if="layout === 'tabs'" class="types">
          <button
            v-for="(s, i) in ['全部', ...site.groups]"
            :key="i"
            :aria-pressed="i === tab"
            @click="tab = i"
          >
            {{ s }}
          </button>
        </div>
        <template v-for="(g, i) in groups" :key="i">
          <section v-if="layout !== 'tabs' || !tab || tab === i + 1">
            <h2 v-if="layout === 'sections'" class="section-title">
              {{ g.name }}
            </h2>
            <button
              v-if="layout === 'fold'"
              class="fold"
              @click="tab = tab === i + 1 ? -1 : i + 1"
            >
              {{ g.name }} <span>{{ !tab || tab === i + 1 ? "−" : "+" }}</span>
            </button>
            <template v-if="layout !== 'fold' || !tab || tab === i + 1">
              <div v-for="key in g.keys" :key="key" class="attraction">
                <div class="tile" :class="'pic' + key">
                  <SceneArt :gate="key" />
                </div>
                <div class="rdesc">
                  <h2>
                    {{ site.services[key] }}
                    <small v-if="vr" class="duration"
                      >{{ site.minutes[key] }} 分钟</small
                    >
                  </h2>
                  <p>
                    {{ dayInfo(key).groups }} 组 ·
                    {{ dayInfo(key).people }} 人等候
                  </p>
                  <small v-if="vr && day === today" class="running"
                    >当前 {{ running(key) }}</small
                  >
                  <small v-if="layout === 'status'">{{ running(key) }}</small>
                  <button
                    type="button"
                    class="detail-link"
                    @click="open(key, 'detail')"
                  >
                    {{
                      gates[key].score ? gates[key].score + " 分 · " : ""
                    }}介绍与点评
                  </button>
                </div>
                <div class="choose">
                  <strong>{{ waitText(key) }}</strong
                  ><button
                    class="primary"
                    :disabled="
                      !gates[key].open ||
                      (day === today && dayInfo(key).eta === null) ||
                      !!active ||
                      !dayInfo(key).remaining
                    "
                    @click="open(key)"
                  >
                    {{ day === today ? "排队" : "预约" }}
                  </button>
                </div>
              </div>
            </template>
          </section></template
        >
      </template>
      <template v-else-if="route === 'ticket'">
        <section v-if="active" class="stub">
          <div class="row">
            <h2>{{ site.services[active.service] }}</h2>
            <i /><span>{{ active.size }} 人</span>
          </div>
          <div class="code">
            <strong>{{ active.code }}</strong>
            <h2 aria-live="polite">
              {{
                active.status !== "playing" && !gates[active.service].open
                  ? "号码保留"
                  : label(active)
              }}
            </h2>
            <h2 v-if="active.station" class="assigned">
              {{ active.service }}{{ active.station }} 机位
            </h2>
            <p v-else>{{ site.intro[active.service] }}</p>
            <div class="countdown" v-if="active.status === 'playing'">
              {{ left(active.until) }}
            </div>
          </div>
          <p
            v-if="active.status !== 'playing' && !gates[active.service].open"
            class="alert"
          >
            项目暂停，号码保留
          </p>
          <div class="row"><span>体验日期</span><i />{{ active.day }}</div>
          <div
            v-if="
              active.status === 'waiting' &&
              active.day === today &&
              gates[active.service].open
            "
            class="row"
          >
            <span>预计等待</span><i />{{
              active.eta === null
                ? "机位检修中"
                : active.eta
                  ? active.eta + " 分钟"
                  : "等待叫号"
            }}
          </div>
          <div v-if="active.status === 'waiting'" class="row">
            <span>前方 {{ active.groupsAhead }} 组 · {{ active.ahead }} 人</span
            ><i /><a href="#progress">查看叫号</a>
          </div>
          <div v-else class="row">
            <span>{{ active.started ? "开始体验" : "最近叫号" }}</span
            ><i />{{ time(active.started || active.called) }}
          </div>
          <template v-if="active.status === 'waiting'"
            ><div v-if="confirm === 'cancel'" class="row">
              <button @click="confirm = ''">保留号码</button
              ><button
                class="danger"
                @click="submit('cancel', { id: active.id })"
              >
                确认取消
              </button>
            </div>
            <div v-else class="row">
              <button @click="confirm = 'cancel'">取消排队</button
              ><button @click="open(active.service, 'move')">改签</button>
            </div></template
          >
        </section>
        <div v-else class="empty">
          暂无排队号码
          <p><a href="#park">选择项目</a>　<a href="#history">体验记录</a></p>
        </div>
      </template>
      <template v-else-if="route === 'history'">
        <section v-for="t in mine" :key="t.id" class="history">
          <div class="row">
            <h2>{{ site.services[t.service] }} · {{ t.code }}</h2>
            <i />{{ t.replacedBy ? "已改签至 " + t.replacedBy : label(t) }}
          </div>
          <p>{{ t.day }}　{{ t.size }} 人</p>
          <div v-if="t.status === 'done'" class="rating">
            <span>{{ t.rating ? "我的评分" : "评价本次体验" }}</span
            ><button
              v-for="n in 5"
              :key="n"
              :disabled="!!t.rating || pending"
              :aria-label="n + '分'"
              :class="{ scored: n <= t.rating }"
              @click="submit('rate', { id: t.id, rating: n })"
            >
              {{ n }} 分
            </button>
          </div>
        </section>
        <div v-if="!mine.length" class="empty">暂无记录</div>
      </template>
      <template v-else-if="route === 'info'">
        <h2>{{ site.name }}</h2>
        <p>{{ site.hours }}　{{ site.address }}</p>
        <a v-if="site.phone" :href="'tel:' + site.phone">{{ site.phone }}</a>
        <div v-for="n in site.news" :key="n[0]" class="history">
          <h2>{{ n[0] }}</h2>
          <p>{{ n[1] }}</p>
        </div>
        <p class="about">
          <a href="https://www.zhuatech.cn/">知华科技 · VRDesk 1.0.0</a
          ><br />上海如静知华信息科技有限公司<br />商业授权微信 zhuatech /
          zhuatech2
        </p>
      </template>
      <footer v-if="!['home', 'hub'].includes(route)">
        <a
          v-for="page in ['park', 'progress', 'ticket', 'history']"
          :key="page"
          :class="{ now: route === page }"
          :href="'#' + page"
          >{{ views[page] }}</a
        >
      </footer>
    </main>
    <dialog ref="dialog" @close="err = ''">
      <form
        v-if="pick"
        @submit.prevent="mode === 'detail' ? null : submit(mode)"
      >
        <div class="row">
          <h2>{{ site.services[pick] }}</h2>
          <i /><button type="button" aria-label="关闭" @click="dialog.close()">
            ×
          </button>
        </div>
        <p>{{ site.intro[pick] }}</p>
        <template v-if="mode === 'detail'">
          <p>单场 {{ site.minutes[pick] }} 分钟　当前 {{ running(pick) }}</p>
          <p>
            游客点评　{{
              gates[pick].reviews
                ? gates[pick].score + " 分 · " + gates[pick].reviews + " 次评分"
                : "暂无评分"
            }}
          </p>
          <p>
            {{ day }}　{{
              dayInfo(pick).quota === null
                ? "不限额"
                : "剩余 " + dayInfo(pick).quota + " 人"
            }}
          </p>
          <a href="#progress">查看全部项目</a>
        </template>
        <template v-else>
          <div v-if="mode === 'move'" class="move">
            <label
              >改签项目<select v-model="pick" required>
                <option v-for="key in keys" :key="key" :value="key">
                  {{ site.services[key] }}
                </option>
              </select></label
            >
            <label
              >改签日期<select v-model="day" required>
                <option v-for="date in q.dates" :key="date">{{ date }}</option>
              </select></label
            >
            <p>{{ size }} 人 · 改签后从新队列末尾开始等候。</p>
          </div>
          <p v-else>
            {{ day }}　{{
              dayInfo(pick).quota === null
                ? "不限额"
                : "剩余 " + dayInfo(pick).quota + " 人"
            }}
          </p>
          <fieldset v-if="mode !== 'move'">
            <legend>同行人数</legend>
            <button
              v-for="n in maxCount"
              :key="n"
              type="button"
              :aria-pressed="n === size"
              @click="size = n"
            >
              {{ n }}
            </button>
          </fieldset>
          <template v-if="route !== 'desk'"
            ><p>{{ site.notice }}</p>
            <p v-if="site.fence.radius">
              须在场馆中心
              {{ site.fence.radius }} 米内。提交时将请求定位，仅用于本次核对。
            </p>
            <label
              ><input
                v-model="agreed"
                type="checkbox"
                required
              />已阅读排队须知</label
            ></template
          >
          <p v-if="err" role="alert">{{ err }}</p>
          <button
            class="primary"
            :disabled="
              pending ||
              (mode !== 'move' && size > maxCount) ||
              (mode === 'move' &&
                active?.service === pick &&
                day === active?.day) ||
              !gates[pick].open ||
              (day === today && dayInfo(pick).eta === null) ||
              (route !== 'desk' && !agreed)
            "
          >
            {{
              !gates[pick].open
                ? "项目已暂停"
                : day === today && dayInfo(pick).eta === null
                  ? "机位检修中"
                  : mode === "move"
                    ? "确认改签"
                    : size > maxCount
                      ? "剩余名额不足"
                      : "确认取号"
            }}
          </button>
        </template>
      </form>
    </dialog>
  </div>
</template>
