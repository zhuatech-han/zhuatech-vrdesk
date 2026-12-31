# 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
FROM node:24.19.0-alpine AS build
WORKDIR /ui
COPY frontend/package*.json ./
RUN --mount=type=cache,target=/root/.npm,sharing=locked npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run format:check && npm run lint && npm run build
FROM nginx:1.29-alpine
COPY frontend/nginx.conf /etc/nginx/nginx.conf
COPY public/ /usr/share/nginx/html/
COPY --from=build /ui/dist/ /usr/share/nginx/html/
USER nginx
ENTRYPOINT ["nginx","-g","daemon off;"]
