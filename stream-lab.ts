import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { readFile, unlink } from 'node:fs/promises';

const outFile = new URL('./stream-output.txt', import.meta.url);

const source = Readable.from(['hello node\n', 'streams and backpressure\n', 'done!\n']);

const toUpper = new Transform({
  transform(chunk: Buffer, _encoding, callback) {
    callback(null, chunk.toString('utf8').toUpperCase());
  },
});

await pipeline(source, toUpper, createWriteStream(outFile, { encoding: 'utf8' }));

const content = await readFile(outFile, 'utf8');
console.log('Nội dung tệp sinh từ stream:\n' + content);

await unlink(outFile);
