FROM node:22-slim
WORKDIR /app
COPY server.mjs index.html ./
COPY models ./models
# Pre-compute a state snapshot at build time so the container boots in
# milliseconds instead of replaying every tick since EPOCH_MS.
# These defaults must match render.yaml; if they differ, the server simply
# ignores the snapshot and replays from tick 0 (slower, still correct).
ARG SEED=20261206
ARG EPOCH_MS=1796546000000
ARG TICKS_PER_SEC=1
RUN SEED=$SEED EPOCH_MS=$EPOCH_MS TICKS_PER_SEC=$TICKS_PER_SEC node server.mjs --snapshot-only \
    || echo "snapshot skipped; server will replay on boot"
ENV PORT=8080
EXPOSE 8080
CMD ["node","server.mjs"]
