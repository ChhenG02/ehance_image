
export interface ProcessingSettings {
  brightness: number; // Beta (-100 to 100)
  contrast: number;   // Alpha (0.5 to 3.0)
  sharpening: number; // Amount (0 to 1)
  histogramEqualization: boolean;
  normalize: boolean;
}

export interface ImageState {
  originalUrl: string | null;
  processedUrl: string | null;
  processing: boolean;
}
