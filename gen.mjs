import fs from "node:fs";

let sizeMb = 256;
if (process.argv[2]) {
  sizeMb = Number(process.argv[2]);
}

let outFile = "in.txt";
if (process.argv[3]) {
  outFile = process.argv[3];
}

const targetBytes = sizeMb * 1024 * 1024;

function randomOctet() {
  return Math.floor(Math.random() * 256);
}

function randomIpLine() {
  const a = randomOctet();
  const b = randomOctet();
  const c = randomOctet();
  const d = randomOctet();
  return a + "." + b + "." + c + "." + d + "\n";
}

const fd = fs.openSync(outFile, "w");
let written = 0;
let batch = "";

while (written < targetBytes) {
  batch = batch + randomIpLine();
  if (batch.length >= 1048576 || written + batch.length >= targetBytes) {
    written = written + fs.writeSync(fd, batch);
    batch = "";
  }
}

fs.closeSync(fd);
