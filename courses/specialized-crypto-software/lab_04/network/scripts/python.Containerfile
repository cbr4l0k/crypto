FROM docker.io/library/python:3.12-slim
RUN pip install --no-cache-dir nfstream==6.6.0 scapy==2.8.0 scikit-learn==1.9.1 python-dotenv==1.2.4
ENV OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
ENTRYPOINT ["python", "-I"]
