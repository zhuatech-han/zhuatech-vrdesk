# 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
FROM node:24.19.0-alpine
WORKDIR /app
COPY engine.js queue.js config.js site.json package.json ./
USER node
HEALTHCHECK --interval=5s --timeout=3s CMD node -e "fetch('http://127.0.0.1:8081/health').then(r=>process.exit(r.ok?0:1))"
CMD ["node","engine.js"]
