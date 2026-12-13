FROM node:22-alpine
WORKDIR /app
COPY server.js ./server.js
RUN mkdir -p /data
ENV BACKUP_PORT=4000
ENV BACKUP_BIND_ADDR=0.0.0.0
ENV BACKUP_DATA_DIR=/data
EXPOSE 4000
CMD ["node", "server.js"]
