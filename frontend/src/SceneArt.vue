<!-- 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 -->
<script setup>
defineProps({ gate: { type: String, required: true } });
</script>
<template>
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <g v-if="gate === 'A'">
      <path fill="#102854" d="M0 0H100V100H0Z" />
      <circle cx="79" cy="22" r="29" fill="#ff9862" />
      <path d="M51 27Q76 36 103 12V30Q84 48 60 43" fill="#f36948" />
      <ellipse
        transform="rotate(-21 79 22)"
        cx="79"
        cy="22"
        rx="45"
        ry="9"
        fill="none"
        stroke="#ffda96"
        stroke-width="2"
      />
      <path fill="#569bef" d="M-8 79Q50 58 107 90V100H0" />
      <path fill="#294b9f" d="M0 86L31 77L49 84L70 79L105 99H0" />
      <path
        stroke="white"
        stroke-width="2"
        d="M14 16h8m-4 -4v8M77 59h6m-3 -3v6M34 27h2M8 37h2M94 49h2"
      />
      <g transform="rotate(47 42 52)">
        <path fill="#ffd07f" d="M36 66L42 95L48 66" />
        <path fill="#ef613a" d="M35 46L22 70L42 64L62 70L48 46Z" />
        <path fill="#eefcff" d="M42 20Q28 37 36 68H48Q56 37 42 20" />
        <circle cx="42" cy="42" r="5" fill="#226cb0" />
        <path d="M42 20L36 31H48Z" fill="#fa6949" />
      </g>
    </g>
    <g v-else-if="gate === 'B'">
      <path fill="#09788f" d="M0 0H100V100H0Z" />
      <path fill="#37bebc" d="M0 0H100V13Q55 4 0 20Z" />
      <path fill="#66e6cd" opacity=".28" d="M7 0H31L68 80ZM39 0H49L80 66Z" />
      <path fill="#063b65" d="M0 53L16 67L24 83L59 87L78 76L100 54V100H0Z" />
      <path fill="#112f50" d="M0 83L18 78L38 98L74 92L100 70V100H0" />
      <path
        fill="#082e54"
        d="M5 47Q18 41 18 26Q26 33 23 40Q35 36 40 43Q28 42 23 47Q62 23 87 43Q97 51 76 59Q42 68 21 49Q12 53 5 47"
      />
      <path fill="#b5efee" d="M45 54Q69 61 90 50Q73 68 45 54" />
      <path fill="#0b3659" d="M50 50Q45 67 27 69L63 51" />
      <circle cx="76" cy="46" r="1.8" fill="white" />
      <path
        fill="none"
        stroke="#b3ebf3"
        stroke-width="1.4"
        d="M79 25a3 3 0 1 0 .1 0M86 17a2 2 0 1 0 .1 0M73 18h2"
      />
      <path fill="#ffb448" d="M14 61l14 5-14 5 4-5ZM63 76l11 4-11 4 3-4Z" />
    </g>
    <g v-else-if="gate === 'C'">
      <path fill="#67385d" d="M0 0H100V100H0Z" />
      <circle cx="68" cy="35" r="24" fill="#ffd995" />
      <path fill="#b8545f" d="M0 47L27 40L62 58L100 36V100H0" />
      <path fill="#271e42" d="M0 65L16 57L26 64H80L100 56V100H0" />
      <path fill="#ef8857" d="M35 35H57V71H35Z" />
      <path
        v-for="y in [29, 44, 59]"
        :key="y"
        :transform="'translate(46 ' + y + ')'"
        fill="#241c38"
        d="M0-17L3-6Q15 4 25 0L16 7H-16L-25 0Q-14 4-3-6Z"
      />
      <path
        stroke="#ffd99a"
        stroke-width="3"
        d="M40 37v6m6-6v6m6-6v6M40 52v6m6-6v6m6-6v6M8 71h9m9 0h40m11 0h17M18 83h62M28 89h24M57 94h13"
      />
    </g>
    <g v-else>
      <path fill="#5ab5df" d="M0 0H100V100H0Z" />
      <circle cx="76" cy="17" r="12" fill="#ffe3a1" />
      <path fill="#eaffff" d="M0 60L33 35L48 56L71 31L100 63V100H0Z" />
      <path
        fill="#6396bd"
        d="M0 72L37 44L31 62L44 54L50 63L76 40L71 51L100 69V100H0Z"
      />
      <path fill="#235581" d="M0 68L15 55L53 84L90 62L100 69V100H0Z" />
      <path
        fill="#ebfbff"
        d="M0 80Q10 71 24 84Q34 79 51 91Q64 78 78 84Q90 69 100 77V100H0Z"
      />
      <path
        d="M15 29L46 47L63 18"
        fill="none"
        stroke="#253e60"
        stroke-width="2"
      />
      <path fill="#ff643d" d="M5 35L43 9L79 19L44 25Z" />
      <path fill="#ffe7a3" d="M43 9L44 25L26 30Z" />
      <path
        d="M46 45L37 53"
        stroke="#112d46"
        stroke-width="5"
        stroke-linecap="round"
      />
    </g>
  </svg>
</template>
