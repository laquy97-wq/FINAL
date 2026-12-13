FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app/backend
COPY backend/package.json ./
RUN npm install --omit=dev
COPY backend/src ./src
COPY frontend ../frontend
RUN mkdir -p uploads node_modules/@huggingface/transformers/.cache && chown -R node:node uploads node_modules/@huggingface/transformers/.cache
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
