import fs from "node:fs";

let inFile = "in.txt";
if (process.argv[2]) {
  inFile = process.argv[2];
}

let outFile = "out.txt";
if (process.argv[3]) {
  outFile = process.argv[3];
}

const CHUNK_SIZE = 2000000;

function ipToNumber(ip) {
  const parts = ip.split(".");
  const a = Number(parts[0]);
  const b = Number(parts[1]);
  const c = Number(parts[2]);
  const d = Number(parts[3]);
  return a * 256 * 256 * 256 + b * 256 * 256 + c * 256 + d;
}

function numberToIp(num) {
  const d = num % 256;
  num = Math.floor(num / 256);
  const c = num % 256;
  num = Math.floor(num / 256);
  const b = num % 256;
  const a = Math.floor(num / 256);
  return a + "." + b + "." + c + "." + d + "\n";
}

function createLineReader(filePath) {
  return {
    fd: fs.openSync(filePath, "r"),
    buffer: Buffer.alloc(65536),
    leftover: "",
    lines: [],
    lineIndex: 0,
    done: false,
  };
}

function readNextLine(reader) {
  while (true) {
    if (reader.lineIndex < reader.lines.length) {
      const line = reader.lines[reader.lineIndex];
      reader.lineIndex = reader.lineIndex + 1;
      return line;
    }
    if (reader.done) {
      return null;
    }
    const bytesRead = fs.readSync(reader.fd, reader.buffer, 0, reader.buffer.length, null);
    if (bytesRead === 0) {
      reader.done = true;
      if (reader.leftover.length > 0) {
        const lastLine = reader.leftover;
        reader.leftover = "";
        return lastLine;
      }
      return null;
    }
    const text = reader.leftover + reader.buffer.toString("utf8", 0, bytesRead);
    const parts = text.split("\n");
    reader.leftover = parts.pop();
    reader.lines = parts;
    reader.lineIndex = 0;
  }
}

function writeSortedChunk(chunk, count, chunkIndex) {
  chunk.subarray(0, count).sort();
  const chunkPath = "chunk_" + chunkIndex + ".bin";
  const rawBytes = new Uint8Array(chunk.buffer, 0, count * 4);
  fs.writeFileSync(chunkPath, rawBytes);
  return chunkPath;
}

function splitIntoChunks(inputPath) {
  const reader = createLineReader(inputPath);
  const chunk = new Uint32Array(CHUNK_SIZE);
  const chunkFiles = [];
  let count = 0;

  while (true) {
    const line = readNextLine(reader);
    if (line === null) {
      break;
    }
    const trimmed = line.trim();
    if (trimmed.length === 0) {
      continue;
    }
    chunk[count] = ipToNumber(trimmed);
    count = count + 1;
    if (count === CHUNK_SIZE) {
      chunkFiles.push(writeSortedChunk(chunk, count, chunkFiles.length));
      count = 0;
    }
  }

  if (count > 0) {
    chunkFiles.push(writeSortedChunk(chunk, count, chunkFiles.length));
  }

  fs.closeSync(reader.fd);
  return chunkFiles;
}

function createChunkReader(filePath) {
  const nums = new Uint32Array(16384);
  return {
    fd: fs.openSync(filePath, "r"),
    nums: nums,
    bytes: new Uint8Array(nums.buffer),
    pos: 0,
    count: 0,
  };
}

function readNextNumber(reader) {
  if (reader.pos >= reader.count) {
    const bytesRead = fs.readSync(reader.fd, reader.bytes, 0, reader.bytes.length, null);
    reader.count = bytesRead / 4;
    reader.pos = 0;
    if (reader.count === 0) {
      return -1;
    }
  }
  const value = reader.nums[reader.pos];
  reader.pos = reader.pos + 1;
  return value;
}

function mergeChunks(chunkFiles, outputPath) {
  const readers = [];
  const currentValues = [];

  for (let i = 0; i < chunkFiles.length; i++) {
    const reader = createChunkReader(chunkFiles[i]);
    readers.push(reader);
    currentValues.push(readNextNumber(reader));
  }

  const outFd = fs.openSync(outputPath, "w");
  let batch = "";

  while (true) {
    let minIndex = -1;
    for (let i = 0; i < currentValues.length; i++) {
      if (currentValues[i] !== -1) {
        if (minIndex === -1 || currentValues[i] < currentValues[minIndex]) {
          minIndex = i;
        }
      }
    }

    if (minIndex === -1) {
      break;
    }

    batch = batch + numberToIp(currentValues[minIndex]);
    if (batch.length >= 65536) {
      fs.writeSync(outFd, batch);
      batch = "";
    }

    currentValues[minIndex] = readNextNumber(readers[minIndex]);
  }

  if (batch.length > 0) {
    fs.writeSync(outFd, batch);
  }

  fs.closeSync(outFd);

  for (let i = 0; i < readers.length; i++) {
    fs.closeSync(readers[i].fd);
    fs.unlinkSync(chunkFiles[i]);
  }
}

const chunkFiles = splitIntoChunks(inFile);
mergeChunks(chunkFiles, outFile);
