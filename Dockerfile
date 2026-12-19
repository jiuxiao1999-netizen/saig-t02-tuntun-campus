FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8745 TUNTUN_DATA_DIR=/app/data
COPY package.json ./
COPY backend ./backend
COPY frontend ./frontend
COPY docs/schema/a2a-message.schema.json ./docs/schema/a2a-message.schema.json
RUN mkdir -p /app/data && chown node:node /app/data
USER node
VOLUME ["/app/data"]
EXPOSE 8745
CMD ["npm", "start"]
