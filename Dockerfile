FROM node:22-slim
WORKDIR /app
COPY server.mjs index.html ./
ENV PORT=8080
EXPOSE 8080
CMD ["node","server.mjs"]
