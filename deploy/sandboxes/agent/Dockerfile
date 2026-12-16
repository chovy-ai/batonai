# syntax=docker/dockerfile:1.7

# BatonAI agent sandbox image for Agent37 Cloud (docs/architecture.md §9.11).
#
# Built via deploy/sandboxes/build.sh --template agent, which cross-compiles
# linux/amd64 static binaries (agent-sandbox + stateless executor) with matching Version/Commit
# and stages them alongside this Dockerfile before invoking:
#   - `docker build` (local smoke test)
#   - `npx agent37 templates build` (Agent37 cloud template)
#
# Agent37 runtime constraints reflected here:
#   1. `/home/node` is bind-mounted over with an empty persistent volume at runtime,
#      so all binaries, tools, and global npm packages MUST live under /usr/local.
#   2. Container runs as PID 1 without systemd; ENTRYPOINT launches agent-sandbox
#      directly on 0.0.0.0:8080 and must be safe to re-run on cold starts.
#   3. agent-sandbox runs as root and keeps the sandbox token, control key and disk_id
#      root-only; the executor and every agent process (Claude Code, Codex and the commands
#      they run) run as non-root `node` (uid 1000, BATONAI_SANDBOX_RUN_AS), which has no
#      sudo. The executor reaches agent-sandbox only over an inherited socket pair (§9.11.10).

ARG NODE_IMAGE=node:24-bookworm-slim
FROM ${NODE_IMAGE}

ARG CLAUDE_CODE_VERSION=2.1.346
ARG CODEX_VERSION=0.177.4

USER root

ENV DEBIAN_FRONTEND=noninteractive \
    NPM_CONFIG_PREFIX=/usr/local \
    PATH=/usr/local/bin:/usr/bin:/bin

# System tools required by daemon, git workflows, and coding agents.
RUN apt-get update && apt-get install -y --no-install-recommends \
    bash \
    ca-certificates \
    curl \
    gh \
    git \
    jq \
    openssh-client \
    python3 \
    ripgrep \
    tzdata \
    && rm -rf /var/lib/apt/lists/*

# Pin provider CLIs in /usr/local so they are never masked by /home/node mounts (§9.11.9).
RUN npm install -g --no-audit --no-fund \
    "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" \
    "@openai/codex@${CODEX_VERSION}" \
    && npm cache clean --force \
    && rm -rf /root/.npm /tmp/npm-*

# Install Antigravity CLI (agy) into /usr/local/bin so it survives /home/node volume mounts.
RUN curl -fsSL https://antigravity.google/cli/install.sh | bash -s -- --dir /usr/local/bin \
    && rm -rf /root/.cache/antigravity \
    && agy --version

# Prebuilt static linux/amd64 Go binaries from build-agent37.sh staging context.
COPY --chmod=0755 agent-sandbox /usr/local/bin/agent-sandbox
COPY --chmod=0755 executor /usr/local/bin/executor

WORKDIR /home/node

# Default sandbox runtime settings; per-instance BATONAI_SERVER_URL,
# BATONAI_SANDBOX_TOKEN and BATONAI_SANDBOX_CONTROL_KEY are injected at instance creation. The first start saves the token and control key to
# /home/node/batonai/sandbox/credentials (root, 0400); later starts read that file.
ENV BATONAI_SANDBOX_LISTEN=0.0.0.0:8080 \
    BATONAI_SANDBOX_HOME=/home/node/batonai \
    BATONAI_SANDBOX_RUN_AS=node \
    BATONAI_EXECUTOR_BIN=/usr/local/bin/executor

EXPOSE 8080

ENTRYPOINT ["/usr/local/bin/agent-sandbox"]
