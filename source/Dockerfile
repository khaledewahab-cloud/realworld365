FROM node:22-slim
WORKDIR /app
COPY . .
RUN npm install --no-audit --no-fund && npm run build:web
ENV PORT=8080 DATA_DIR=/data
VOLUME /data
EXPOSE 8080
CMD ["npx","tsx","server/index.ts"]
