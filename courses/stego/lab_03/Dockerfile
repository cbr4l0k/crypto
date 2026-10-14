FROM python:3.12-slim AS base
WORKDIR /app
RUN pip install --no-cache-dir python-dotenv
COPY tools.py .

FROM base AS server
COPY server.py .
CMD ["python", "-u", "server.py"]

FROM base AS client
COPY client.py really_important_message.txt ./
CMD ["python", "-u", "client.py"]
