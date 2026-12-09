import fs from 'fs';
import zlib from 'zlib';

// Function to generate a PNG file without external dependencies
function generateGradientPNG(width: number, height: number, outputPath: string) {
  // Color stops for the vertical gradient:
  // 0.00: #FF87AC -> (255, 135, 172)
  // 0.15: #FF9EBE -> (255, 158, 190)
  // 0.30: #FFBDD3 -> (255, 189, 211)
  // 0.45: #FFDDE9 -> (255, 221, 233)
  // 0.52: #FFF0F6 -> (255, 240, 246)
  // 0.60: #F9E3F5 -> (249, 227, 245)
  // 0.72: #E8BFF8 -> (232, 191, 248)
  // 0.85: #CE96FA -> (206, 150, 250)
  // 1.00: #A864F6 -> (168, 100, 246)

  const stops = [
    { pos: 0.00, r: 255, g: 135, b: 172 },
    { pos: 0.15, r: 255, g: 158, b: 190 },
    { pos: 0.30, r: 255, g: 189, b: 211 },
    { pos: 0.45, r: 255, g: 221, b: 233 },
    { pos: 0.52, r: 255, g: 240, b: 246 },
    { pos: 0.60, r: 249, g: 227, b: 245 },
    { pos: 0.72, r: 232, g: 191, b: 248 },
    { pos: 0.85, r: 206, g: 150, b: 250 },
    { pos: 1.00, r: 168, g: 100, b: 246 },
  ];

  function getBaseColor(t: number) {
    if (t <= stops[0].pos) return stops[0];
    if (t >= stops[stops.length - 1].pos) return stops[stops.length - 1];
    for (let i = 0; i < stops.length - 1; i++) {
      const s1 = stops[i];
      const s2 = stops[i + 1];
      if (t >= s1.pos && t <= s2.pos) {
        const factor = (t - s1.pos) / (s2.pos - s1.pos);
        // Smooth Hermite interpolation
        const smoothFactor = factor * factor * (3 - 2 * factor);
        return {
          r: s1.r + (s2.r - s1.r) * smoothFactor,
          g: s1.g + (s2.g - s1.g) * smoothFactor,
          b: s1.b + (s2.b - s1.b) * smoothFactor,
        };
      }
    }
    return stops[0];
  }

  const rawData = Buffer.alloc(height * (1 + width * 4));
  let offset = 0;

  for (let y = 0; y < height; y++) {
    rawData[offset++] = 0; // Filter byte: None
    const t = y / (height - 1);
    
    for (let x = 0; x < width; x++) {
      const nx = x / (width - 1);
      
      // Silk wave distortions matching reference wallpaper
      const wave1 = Math.sin(nx * Math.PI * 2.5 + t * 4.0) * 0.015;
      const wave2 = Math.cos(nx * Math.PI * 1.8 - t * 3.2) * 0.012;
      const wave3 = Math.sin(nx * Math.PI * 3.2 + t * 6.0) * 0.008;
      
      const sampleT = Math.min(1, Math.max(0, t + wave1 + wave2 + wave3));
      const col = getBaseColor(sampleT);

      // Add gentle luminous sheen in the center
      const centerDist = Math.hypot(nx - 0.5, (t - 0.48) * 1.5);
      const glow = Math.max(0, 1 - centerDist * 1.2) * 12;

      // Subtle silky highlight ribbons
      const ribbon1 = Math.exp(-Math.pow((t - 0.65 + Math.sin(nx * 3.0) * 0.08), 2) / 0.008) * 10;
      const ribbon2 = Math.exp(-Math.pow((t - 0.82 + Math.cos(nx * 2.2) * 0.06), 2) / 0.006) * 12;

      const r = Math.min(255, Math.max(0, Math.round(col.r + glow * 0.6 + ribbon1 * 0.5 + ribbon2 * 0.4)));
      const g = Math.min(255, Math.max(0, Math.round(col.g + glow * 0.8 + ribbon1 * 0.6 + ribbon2 * 0.5)));
      const b = Math.min(255, Math.max(0, Math.round(col.b + glow * 1.0 + ribbon1 * 0.9 + ribbon2 * 0.9)));

      rawData[offset++] = r;
      rawData[offset++] = g;
      rawData[offset++] = b;
      rawData[offset++] = 255; // Alpha
    }
  }

  // Compress IDAT
  const compressed = zlib.deflateSync(rawData);

  // Build PNG chunks
  const signature = Buffer.from([137, 80, 78, 79, 13, 10, 26, 10]);

  function makeChunk(type: string, data: Buffer) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);

    const typeBuf = Buffer.from(type, 'ascii');
    const body = Buffer.concat([typeBuf, data]);

    const crcTable: number[] = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      crcTable[n] = c;
    }

    let crc = 0xffffffff;
    for (let i = 0; i < body.length; i++) {
      crc = crcTable[(crc ^ body[i]) & 0xff] ^ (crc >>> 8);
    }
    crc = (crc ^ 0xffffffff) >>> 0;

    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc, 0);

    return Buffer.concat([len, body, crcBuf]);
  }

  // IHDR chunk
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // 8 bit depth
  ihdrData[9] = 6; // RGBA color type
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace
  const ihdrChunk = makeChunk('IHDR', ihdrData);

  // IDAT chunk
  const idatChunk = makeChunk('IDAT', compressed);

  // IEND chunk
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  const pngFile = Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
  const dir = outputPath.substring(0, outputPath.lastIndexOf('/'));
  if (dir && !fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(outputPath, pngFile);
  console.log(`Generated ${outputPath} (${width}x${height}, ${pngFile.length} bytes)`);
}

generateGradientPNG(380, 800, 'public/app_bg.png');
generateGradientPNG(380, 800, 'src/assets/app_bg.png');
generateGradientPNG(380, 800, 'assets/.aistudio/app_bg.png');
