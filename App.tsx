
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Slider } from './components/Slider';
import { processImage } from './services/imageProcessor';
import { ProcessingSettings, ImageState } from './types';

const INITIAL_SETTINGS: ProcessingSettings = {
  brightness: 30,
  contrast: 1.3,
  sharpening: 0.5,
  histogramEqualization: true,
  normalize: true
};

const App: React.FC = () => {
  const [settings, setSettings] = useState<ProcessingSettings>(INITIAL_SETTINGS);
  const [imageState, setImageState] = useState<ImageState>({
    originalUrl: null,
    processedUrl: null,
    processing: false
  });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setImageState(prev => ({ ...prev, originalUrl: url, processedUrl: url }));
    }
  };

  const updateSettings = (key: keyof ProcessingSettings, value: number | boolean) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  const performProcessing = useCallback(async () => {
    if (!imageState.originalUrl) return;
    
    setImageState(prev => ({ ...prev, processing: true }));
    try {
      const result = await processImage(imageState.originalUrl, settings);
      setImageState(prev => ({ ...prev, processedUrl: result, processing: false }));
    } catch (err) {
      console.error("Processing failed", err);
      setImageState(prev => ({ ...prev, processing: false }));
    }
  }, [imageState.originalUrl, settings]);

  useEffect(() => {
    const timer = setTimeout(() => {
      performProcessing();
    }, 150);
    return () => clearTimeout(timer);
  }, [settings, performProcessing]);

  const pythonCode = `import cv2
import numpy as np
from google.colab import files
from google.colab.patches import cv2_imshow

def enhance_image(img_data):
    # Decode image from upload
    nparr = np.frombuffer(img_data, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    
    if img is None: return None

    # 1. Histogram Equalization
    ${settings.histogramEqualization ? `ycrcb = cv2.cvtColor(img, cv2.COLOR_BGR2YCrCb)
    ycrcb[:,:,0] = cv2.equalizeHist(ycrcb[:,:,0])
    img = cv2.cvtColor(ycrcb, cv2.COLOR_YCrCb2BGR)` : "# Histogram equalization skipped"}

    # 2. Brightness & Contrast Adjustment
    # Manual Config: Alpha=${settings.contrast.toFixed(2)}, Beta=${settings.brightness}
    img = cv2.convertScaleAbs(img, alpha=${settings.contrast.toFixed(2)}, beta=${settings.brightness})

    # 3. Sharpening
    ${settings.sharpening > 0 ? `kernel = np.array([[0,-1,0],
                       [-1,5,-1],
                       [0,-1,0]])
    sharpened = cv2.filter2D(img, -1, kernel)
    # Blend intensity: ${settings.sharpening.toFixed(2)}
    img = cv2.addWeighted(img, ${(1 - settings.sharpening).toFixed(2)}, sharpened, ${settings.sharpening.toFixed(2)}, 0)` : "# Sharpening skipped"}

    # 4. Resize & Normalize
    ${settings.normalize ? `img = cv2.resize(img, (640, 640))
    # Note: normalized_img = img / 255.0 (for ML models)` : "# Resize skipped"}

    return img

# --- Execution ---
print("Please upload the image you want to enhance:")
uploaded = files.upload()

for filename in uploaded.keys():
    print(f'Processing: {filename}')
    result = enhance_image(uploaded[filename])
    if result is not None:
        print("Enhanced Result:")
        cv2_imshow(result)
    else:
        print("Failed to decode image.")`;

  const copyToClipboard = () => {
    navigator.clipboard.writeText(pythonCode);
  };

  return (
    <div className="min-h-screen flex flex-col items-center p-4 md:p-8">
      <header className="w-full max-w-6xl mb-8">
        <h1 className="text-4xl md:text-5xl font-black gradient-text mb-2">LUMINA</h1>
        <p className="text-slate-400 max-w-2xl">
          Real-time Computer Vision playground. Tune your parameters here, then copy the script to process your local files in Google Colab.
        </p>
      </header>

      <main className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 flex flex-col gap-6">
          <div className="glass rounded-3xl overflow-hidden min-h-[400px] flex items-center justify-center relative shadow-2xl">
            {!imageState.originalUrl ? (
              <div 
                className="flex flex-col items-center cursor-pointer p-12 hover:scale-105 transition-transform"
                onClick={() => fileInputRef.current?.click()}
              >
                <div className="w-20 h-20 bg-sky-500/20 rounded-full flex items-center justify-center mb-4 text-sky-400 font-bold text-3xl">+</div>
                <p className="text-xl font-bold">Upload Preview Image</p>
                <p className="text-slate-500 text-sm mt-2">Tune settings using this preview</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 w-full h-full divide-x divide-slate-700/50">
                <div className="relative group bg-black/20"><img src={imageState.originalUrl} className="w-full h-full object-contain" alt="Original" /></div>
                <div className="relative bg-black/20"><img src={imageState.processedUrl || ''} className="w-full h-full object-contain" alt="Processed" /></div>
              </div>
            )}
          </div>

          <div className="glass rounded-3xl p-6 border border-sky-500/30">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-sky-400 font-bold uppercase tracking-widest text-sm flex items-center gap-2">
                <span className="w-2 h-2 bg-sky-500 rounded-full animate-pulse"></span>
                Colab Script (Syncs with sliders)
              </h3>
              <button 
                onClick={copyToClipboard}
                className="text-xs bg-sky-500/20 hover:bg-sky-500/40 text-sky-300 px-3 py-1 rounded-full border border-sky-500/50 transition-all active:scale-95"
              >
                Copy to Clipboard
              </button>
            </div>
            <pre className="bg-black/40 p-4 rounded-xl text-[11px] font-mono text-slate-300 overflow-x-auto border border-white/5 leading-relaxed h-[300px]">
              {pythonCode}
            </pre>
          </div>
        </div>

        <aside className="lg:col-span-4 glass rounded-3xl p-6 h-fit sticky top-8 border border-white/5">
          <h2 className="text-xl font-bold mb-6 flex items-center gap-2">Enhancement Tools</h2>
          <div className="space-y-6">
            <section>
              <Slider label="Contrast (Alpha)" min={0.5} max={3.0} step={0.1} value={settings.contrast} onChange={(v) => updateSettings('contrast', v)} />
              <Slider label="Brightness (Beta)" min={-100} max={100} step={1} value={settings.brightness} onChange={(v) => updateSettings('brightness', v)} />
            </section>
            <section>
              <Slider label="Sharpening Intensity" min={0} max={1} step={0.05} value={settings.sharpening} onChange={(v) => updateSettings('sharpening', v)} />
            </section>
            <section className="space-y-4">
              <div className="flex items-center justify-between p-3 bg-slate-900/50 rounded-xl border border-slate-800">
                <span className="font-bold text-sm">Histogram Equalization</span>
                <button onClick={() => updateSettings('histogramEqualization', !settings.histogramEqualization)} className={`w-12 h-6 rounded-full transition-colors relative ${settings.histogramEqualization ? 'bg-sky-500' : 'bg-slate-700'}`}>
                  <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${settings.histogramEqualization ? 'right-1' : 'left-1'}`} />
                </button>
              </div>
              <div className="flex items-center justify-between p-3 bg-slate-900/50 rounded-xl border border-slate-800">
                <span className="font-bold text-sm">Resize 640x640</span>
                <button onClick={() => updateSettings('normalize', !settings.normalize)} className={`w-12 h-6 rounded-full transition-colors relative ${settings.normalize ? 'bg-sky-500' : 'bg-slate-700'}`}>
                  <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${settings.normalize ? 'right-1' : 'left-1'}`} />
                </button>
              </div>
            </section>
          </div>
          
          <div className="mt-6 text-center">
             <button 
                onClick={() => fileInputRef.current?.click()}
                className="text-sky-400 text-sm font-medium hover:underline"
              >
                Change Preview Image
              </button>
          </div>
        </aside>
      </main>

      <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" accept="image/*" />
    </div>
  );
};

export default App;
