<!-- 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 -->
<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from "vue";
import RecordDrawer from "./RecordDrawer.vue";
import StatusText from "./StatusText.vue";
const props = defineProps({
  kind: { type: String, required: true },
  caption: { type: String, required: true },
  columns: { type: Object, required: true },
  display: { type: Function, required: true },
  api: { type: Function, required: true },
});
const emit = defineEmits(["edit", "loaded", "clear"]);
const key = { accounts: "login", menus: "code" }[props.kind] || "id";
const main = props.kind === "audit" ? "action_name" : "title";
const statusKey = { accounts: "enabled", menus: "visible", audit: "result" }[
  props.kind
];
const other = Object.keys(props.columns).filter(
  (k) => ![key, main, statusKey].includes(k),
);
const fields = [main, ...(statusKey ? [statusKey] : []), ...other];
const keyword = ref(""),
  status = ref(""),
  list = ref([]),
  total = ref(0),
  detail = ref(null),
  busy = ref(true),
  error = ref(""),
  table = ref();
const applied = ref({
  keyword: "",
  status: "",
  sort: "",
  desc: false,
  page: 1,
});
const filtered = computed(() => applied.value.keyword || applied.value.status);
const options =
  props.kind === "accounts"
    ? ["启用", "停用"]
    : props.kind === "menus"
      ? ["显示", "隐藏"]
      : null;
const editable = (r) => props.kind !== "audit" && r.id !== 1;
let generation = 0;
async function load(params = applied.value, resetScroll = false) {
  const request = ++generation;
  busy.value = true;
  error.value = "";
  applied.value = params;
  try {
    const data = await props.api(
      "directory/page?" + new URLSearchParams({ kind: props.kind, ...params }),
    );
    if (request !== generation) return;
    list.value = data.rows;
    total.value = data.total;
    applied.value.page = data.page;
    emit("loaded", { orgs: data.orgs, roles: data.roles });
    if (resetScroll && table.value) table.value.scrollTop = 0;
  } catch (e) {
    if (request === generation) error.value = e.message;
  } finally {
    if (request === generation) busy.value = false;
  }
}
function search(reset = false) {
  if (reset) {
    keyword.value = "";
    status.value = "";
  }
  emit("clear");
  load(
    {
      keyword: keyword.value.trim(),
      status: status.value,
      sort: reset ? "" : applied.value.sort,
      desc: reset ? false : applied.value.desc,
      page: 1,
    },
    true,
  );
}
function sort(k) {
  const q = applied.value;
  load({ ...q, sort: k, desc: q.sort === k && !q.desc, page: 1 }, true);
}
function turn(delta) {
  load({ ...applied.value, page: applied.value.page + delta }, true);
  if (window.matchMedia("(max-width:720px)").matches) window.scrollTo(0, 0);
}
onMounted(() => load());
onBeforeUnmount(() => generation++);
defineExpose({
  refresh() {
    detail.value = null;
    return load();
  },
});
</script>
<template>
  <form class="filters" @submit.prevent="search()">
    <input
      v-model="keyword"
      type="search"
      maxlength="100"
      aria-label="关键词"
      :placeholder="
        {
          accounts: '姓名、账号、部门或角色',
          menus: '菜单名称或标识',
          roles: '角色名称或编号',
          orgs: '部门名称或编号',
          audit: '操作人、对象或操作代码',
        }[kind]
      "
    />
    <select v-if="options" v-model="status" aria-label="状态">
      <option value="">全部状态</option>
      <option value="1">{{ options[0] }}</option>
      <option value="0">{{ options[1] }}</option>
    </select>
    <button class="primary" :disabled="busy">查询</button
    ><button type="button" @click="search(true)">重置</button>
  </form>
  <div class="results" :aria-busy="busy">
    <p v-if="error" role="alert">
      未能读取{{ caption }}。{{ error }}
      <button class="link" @click="load()">重试</button>
    </p>
    <template v-else>
      <div ref="table" class="desktop-record-table">
        <table>
          <thead>
            <tr>
              <th
                v-for="k in fields"
                :key="k"
                :aria-sort="
                  applied.sort !== k
                    ? 'none'
                    : applied.desc
                      ? 'descending'
                      : 'ascending'
                "
              >
                <button class="link" @click="sort(k)">
                  {{ columns[k] }}
                  {{ applied.sort === k ? (applied.desc ? "↓" : "↑") : "" }}
                </button>
              </th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in list" :key="r[key]">
              <td>
                <button class="link name" @click="detail = r">
                  {{ display(r, main) }}</button
                ><small class="code-line">{{ r[key] }}</small>
              </td>
              <td v-if="statusKey">
                <StatusText :text="display(r, statusKey)" />
              </td>
              <td v-for="k in other" :key="k">{{ display(r, k) }}</td>
              <td>
                <div class="row-actions">
                  <button class="link" @click="detail = r">查看</button
                  ><template v-if="editable(r)"
                    ><button class="link" @click="$emit('edit', r)">编辑</button
                    ><button
                      v-if="!r.code && r.login !== 'admin'"
                      class="link"
                      @click="$emit('edit', r, true)"
                    >
                      删除
                    </button></template
                  >
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="mobile-record-list">
        <article v-for="r in list" :key="r[key]">
          <div class="mobile-record-heading">
            <button class="link name" @click="detail = r">
              {{ display(r, main) }}</button
            ><StatusText v-if="statusKey" :text="display(r, statusKey)" />
          </div>
          <small class="code-line">{{ r[key] }}</small>
          <p v-if="other.length">
            {{ other.map((k) => columns[k] + " " + display(r, k)).join("　") }}
          </p>
          <div class="row-actions">
            <button class="link" @click="detail = r">查看</button
            ><template v-if="editable(r)"
              ><button class="link" @click="$emit('edit', r)">编辑</button
              ><button
                v-if="!r.code && r.login !== 'admin'"
                class="link"
                @click="$emit('edit', r, true)"
              >
                删除
              </button></template
            >
          </div>
        </article>
      </div>
      <p v-if="!busy && !total" class="empty">
        {{ filtered ? "无匹配记录" : "暂无记录" }}
        <button v-if="filtered" class="link" @click="search(true)">
          重置条件
        </button>
      </p>
      <div v-if="total" class="pagination pager">
        共 {{ total }} 条<button
          :disabled="busy || applied.page === 1"
          @click="turn(-1)"
        >
          上一页</button
        ><span aria-current="page"
          >{{ applied.page }} / {{ Math.ceil(total / 10) }}</span
        ><button
          :disabled="busy || applied.page * 10 >= total"
          @click="turn(1)"
        >
          下一页
        </button>
      </div>
      <p v-if="busy" class="loading" role="status">正在加载…</p>
    </template>
  </div>
  <RecordDrawer
    v-if="detail"
    :title="display(detail, main)"
    :person="kind === 'accounts'"
    @close="detail = null"
  >
    <div class="detail-context">
      {{ caption
      }}<StatusText v-if="statusKey" :text="display(detail, statusKey)" />
    </div>
    <div class="detail-meta">
      {{ columns[key] || "编号" }}　{{ detail[key] }}
    </div>
    <div v-if="editable(detail)" class="action-bar">
      <button class="primary" @click="$emit('edit', detail)">编辑</button>
    </div>
    <div class="details-grid">
      <template v-for="(label, k) in columns" :key="k"
        ><div class="muted">{{ label }}</div>
        <div>{{ display(detail, k) }}</div></template
      >
    </div>
  </RecordDrawer>
</template>
