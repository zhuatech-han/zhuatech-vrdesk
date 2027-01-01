<!-- 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 -->
<script setup>
import { ref, onMounted, onBeforeUnmount } from "vue";
defineProps({ title: { type: String, required: true }, person: Boolean });
defineEmits(["close"]);
const panel = ref();
onMounted(() => panel.value.showModal());
onBeforeUnmount(() => panel.value?.close());
</script>
<template>
  <dialog
    ref="panel"
    class="record-drawer"
    :class="{ person }"
    aria-labelledby="record-title"
    @close="$emit('close')"
  >
    <div class="drawer-title">
      <h2 id="record-title">{{ title }}</h2>
      <button
        class="link close"
        aria-label="关闭详情"
        autofocus
        @click="panel.close()"
      >
        <i class="next-icon next-icon-close next-medium" aria-hidden="true"></i>
      </button>
    </div>
    <section><slot /></section>
  </dialog>
</template>
