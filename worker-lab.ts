import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

function sumRange(limit: number): number {
  let sum = 0;
  for (let i = 1; i <= limit; i++) {
    sum += i;
  }
  return sum;
}

function runWorker(limit: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), {
      workerData: { limit },
    });

    worker.on('message', (value: number) => resolve(value));
    worker.on('error', reject);
    worker.on('exit', (code) => {
      if (code !== 0) {
        reject(new Error(`Worker dừng với mã thoát ${code}`));
      }
    });
  });
}

if (isMainThread) {
  const start = performance.now();

  // Chạy song song một tác vụ nhẹ trên main thread và một tác vụ nặng trên worker
  const [workerResult] = await Promise.all([
    runWorker(50_000_000),
    Promise.resolve().then(() => {
      console.log('Main thread vẫn phản hồi ngay trong khi worker đang tính...');
    }),
  ]);

  const elapsedMs = (performance.now() - start).toFixed(1);
  console.log(`Kết quả từ worker: ${workerResult} (mất ${elapsedMs} ms)`);
} else {
  const { limit } = workerData as { limit: number };
  const result = sumRange(limit);
  parentPort?.postMessage(result);
}
