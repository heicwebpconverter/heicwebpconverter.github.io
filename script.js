import { readPsd } from "https://cdn.jsdelivr.net/npm/ag-psd/+esm";
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
const status = document.getElementById('status');
const progressContainer = document.getElementById('progress-container');
const progressText = document.getElementById('progress-text');
const progressBar = document.getElementById('progress-bar');
const widthInput = document.getElementById('widthInput');
const heightInput = document.getElementById('heightInput');
const cancelBtn = document.getElementById('cancelBtn');
const jpgQuality = document.getElementById("jpgQuality");
const jpgQualityValue = document.getElementById("jpgQualityValue");
jpgQuality.addEventListener("input", () => {

    jpgQualityValue.textContent =
        `${jpgQuality.value}%`;

});
let processing = false;
let cancelled = false;

function setDropzoneEnabled(enabled) {
  dropzone.classList.toggle('opacity-60', !enabled);
  dropzone.style.pointerEvents = enabled ? 'auto' : 'none';
  fileInput.disabled = !enabled;
}

// Click to upload
dropzone.addEventListener('click', () => {
  if (!processing) fileInput.click();
});

// Drag styling
['dragenter', 'dragover'].forEach(eventName => {
  dropzone.addEventListener(eventName, e => {
    e.preventDefault();
    e.stopPropagation();
    if (!processing) dropzone.classList.add('border-blue-400', 'bg-blue-50');
  });
});

['dragleave', 'drop'].forEach(eventName => {
  dropzone.addEventListener(eventName, e => {
    e.preventDefault();
    e.stopPropagation();
    if (!processing) dropzone.classList.remove('border-blue-400', 'bg-blue-50');
  });
});

// Drop handler
dropzone.addEventListener('drop', e => {
  if (processing) return;
  const files = Array.from(e.dataTransfer.files);
  if (files.length) convertFiles(files);
});

// File input handler
fileInput.addEventListener('change', e => {
  const files = Array.from(e.target.files);
  if (files.length) convertFiles(files);
});

// Cancel button
cancelBtn.addEventListener('click', () => {
  if (processing) {
    cancelled = true;
    status.textContent = 'Conversion cancelled by user.';
  }
});

async function convertFiles(files) {
  const validFiles = files.filter(f =>
    /\.(heic|webp|png|jpe?g|psd)$/i.test(f.name)
  );

  if (!validFiles.length) {
    status.textContent = 'Please upload valid .heic, .webp, .png, or .jpg files.';
    return;
  }

  cancelled = false;
  setDropzoneEnabled(false);
  processing = true;
  progressContainer.classList.remove('hidden');
  status.textContent = 'Converting...';
  progressText.textContent = `Processing 0/${validFiles.length}`;
  progressBar.style.width = '0%';

  if (validFiles.length === 1) {
    // Single file
    try {
      const blob = await convertSingleFile(validFiles[0]);
      if (!cancelled) {
        const fileName = getOutputFilename(validFiles[0]);
        autoDownloadBlob(blob, fileName);
        status.textContent = 'File converted and downloaded!';
      }
    } catch (err) {
      console.error(err);
      if (!cancelled) status.textContent = 'Error converting file.';
    }
    resetAfterDelay();
  } else {
    // Multiple files -> ZIP
    const zip = new JSZip();
    let processed = 0;

    for (const file of validFiles) {
      if (cancelled) break;
      try {
        const blob = await convertSingleFile(file);
        const fileName = getOutputFilename(file);
        zip.file(fileName, blob);
        processed++;
        progressText.textContent = `Processing ${processed}/${validFiles.length}`;
        progressBar.style.width = `${(processed / validFiles.length) * 100}%`;
      } catch (err) {
        console.error(err);
      }
    }

    if (!cancelled) {
      status.textContent = 'Packaging into ZIP...';
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      autoDownloadBlob(zipBlob, `converted_images_${Date.now()}.zip`);
      status.textContent = 'All files converted and downloaded!';
    }
    resetAfterDelay();
  }
}

// Determine the output format and extension based on radio button selection
function determineTargetFormat(file) {

    const ext = file.name
        .split(".")
        .pop()
        .toLowerCase();


    switch (ext) {

        case "png":
            return "image/jpeg";

        case "jpg":
        case "jpeg":
            return "image/png";

        case "heic":
        case "webp":
        case "psd":
            return document.querySelector(
                'input[name="format"]:checked'
            ).value;

        default:
            return "image/png";
    }
}

function getOutputFilename(file) {

    const base = file.name.replace(
        /\.[^/.]+$/,
        ""
    );

    const format = determineTargetFormat(file);

    return `${base}.${format === "image/jpeg" ? "jpg" : "png"}`;
}

async function convertSingleFile(file) {

  const lower = file.name.toLowerCase();

  let img;

  if (lower.endsWith(".heic")) {

    const heicBlob = await heic2any({
      blob: file,
      toType: "image/png",
      quality: 1
    });

    img = await loadImage(
      URL.createObjectURL(heicBlob)
    );

  } 
  else if (lower.endsWith(".psd")) {

    img = await loadPSD(file);

  }
  else {

    img = await loadImage(
      URL.createObjectURL(file)
    );

  }

  const originalWidth = img.width;
  const originalHeight = img.height;

  const maxWidth = widthInput.value
    ? parseInt(widthInput.value)
    : originalWidth;

  const maxHeight = heightInput.value
    ? parseInt(heightInput.value)
    : originalHeight;


  const scale = Math.min(
    maxWidth / originalWidth,
    maxHeight / originalHeight,
    1
  );


  return resizeAndConvert(
    img,
    Math.round(originalWidth * scale),
    Math.round(originalHeight * scale),
    determineTargetFormat(file)
  );
}

function resizeAndConvert(img, width, height, format) {

    return new Promise(resolve => {

        const canvas = document.createElement("canvas");

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");

        ctx.drawImage(
            img,
            0,
            0,
            width,
            height
        );


        const quality =
            format === "image/jpeg"
                ? Number(jpgQuality.value) / 100
                : 1;


        canvas.toBlob(
            resolve,
            format,
            quality
        );

    });

}

function autoDownloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function resetAfterDelay() {
  setTimeout(() => {
    fileInput.value = '';
    widthInput.value = '';
    heightInput.value = '';
    status.textContent = '';
    progressContainer.classList.add('hidden');
    progressBar.style.width = '0%';
    processing = false;
    cancelled = false;
    setDropzoneEnabled(true);
  }, 1500);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function loadPSD(file) {

  const buffer = await file.arrayBuffer();

  const psd = readPsd(buffer, {
    skipLayerImageData: true,
    skipCompositeImageData: false
  });


  if (!psd.canvas) {
    throw new Error(
      "PSD has no composite image data"
    );
  }


  return psd.canvas;

}