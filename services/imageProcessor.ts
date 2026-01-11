
import { ProcessingSettings } from '../types';

/**
 * Simulates cv2.convertScaleAbs(img, alpha, beta)
 * Alpha is contrast, Beta is brightness
 */
const applyBrightnessContrast = (data: Uint8ClampedArray, alpha: number, beta: number) => {
  for (let i = 0; i < data.length; i += 4) {
    for (let j = 0; j < 3; j++) { // R, G, B
      let val = data[i + j] * alpha + beta;
      data[i + j] = Math.min(255, Math.max(0, val));
    }
  }
};

/**
 * Simulates cv2.filter2D with sharpening kernel
 * [[0,-1,0], [-1,5,-1], [0,-1,0]]
 */
const applySharpening = (ctx: CanvasRenderingContext2D, width: number, height: number, amount: number) => {
  if (amount <= 0) return;
  
  const original = ctx.getImageData(0, 0, width, height);
  const output = ctx.createImageData(width, height);
  const inputData = original.data;
  const outputData = output.data;

  // Simple sharpening kernel: 
  // [ 0, -1,  0 ]
  // [-1,  5, -1 ]
  // [ 0, -1,  0 ]
  // We blend this with the original based on 'amount'
  
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      for (let c = 0; c < 3; c++) {
        const i = (y * width + x) * 4 + c;
        const up = ((y - 1) * width + x) * 4 + c;
        const down = ((y + 1) * width + x) * 4 + c;
        const left = (y * width + (x - 1)) * 4 + c;
        const right = (y * width + (x + 1)) * 4 + c;

        const pixelVal = 5 * inputData[i] - inputData[up] - inputData[down] - inputData[left] - inputData[right];
        const sharpened = Math.min(255, Math.max(0, pixelVal));
        
        // Blend based on amount
        outputData[i] = inputData[i] * (1 - amount) + sharpened * amount;
      }
      outputData[(y * width + x) * 4 + 3] = 255; // Alpha
    }
  }
  ctx.putImageData(output, 0, 0);
};

/**
 * Simplified Histogram Equalization for Contrast Enhancement
 * Converts to Luminance (Y) and equalizes distribution
 */
const applyHistogramEqualization = (data: Uint8ClampedArray) => {
  const histogram = new Array(256).fill(0);
  const totalPixels = data.length / 4;

  // Calculate histogram for Luminance (simplified Gray)
  for (let i = 0; i < data.length; i += 4) {
    const gray = Math.round(0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2]);
    histogram[gray]++;
  }

  // Cumulative Distribution Function
  const cdf = new Array(256).fill(0);
  cdf[0] = histogram[0];
  for (let i = 1; i < 256; i++) {
    cdf[i] = cdf[i - 1] + histogram[i];
  }

  const cdfMin = cdf.find(v => v > 0) || 0;
  
  // Apply equalization mapping
  const lut = new Array(256).fill(0);
  for (let i = 0; i < 256; i++) {
    lut[i] = Math.round(((cdf[i] - cdfMin) / (totalPixels - cdfMin)) * 255);
  }

  for (let i = 0; i < data.length; i += 4) {
    data[i] = lut[data[i]];
    data[i+1] = lut[data[i+1]];
    data[i+2] = lut[data[i+2]];
  }
};

export const processImage = async (imageUrl: string, settings: ProcessingSettings): Promise<string> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(imageUrl);

      // Resize logic (Normalization requirement mentioned 640x640)
      const targetSize = 640;
      canvas.width = targetSize;
      canvas.height = targetSize;
      
      // Draw centered with object-fit: contain simulation
      const scale = Math.min(targetSize / img.width, targetSize / img.height);
      const x = (targetSize - img.width * scale) / 2;
      const y = (targetSize - img.height * scale) / 2;
      ctx.fillStyle = '#000';
      ctx.fillRect(0,0, targetSize, targetSize);
      ctx.drawImage(img, x, y, img.width * scale, img.height * scale);

      let imageData = ctx.getImageData(0, 0, targetSize, targetSize);

      // 1. Histogram Equalization (Fix Dark/Overexposed)
      if (settings.histogramEqualization) {
        applyHistogramEqualization(imageData.data);
      }

      // 2. Brightness & Contrast Adjustment
      applyBrightnessContrast(imageData.data, settings.contrast, settings.brightness);

      // Put data back for convolution filters
      ctx.putImageData(imageData, 0, 0);

      // 3. Sharpening
      if (settings.sharpening > 0) {
        applySharpening(ctx, targetSize, targetSize, settings.sharpening);
      }

      // Note: Normalization (img / 255.0) is typically a step for ML model input.
      // In a visual preview tool, we keep values 0-255.

      resolve(canvas.toDataURL('image/jpeg', 0.95));
    };
    img.src = imageUrl;
  });
};
