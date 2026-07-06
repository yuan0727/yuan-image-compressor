<script lang="ts">
  import {
    buildOutputFileName,
    compressionRatio,
    describeResult,
    formatBytes,
    isSupportedImageType,
    parseTargetKb,
    resolveOutputMime,
    targetKbToBytes,
    type CompressionSummary,
    type OutputFormatChoice,
    type OutputMime
  } from './lib/core/tool';

  type Status = 'empty' | 'ready' | 'working' | 'done' | 'error';

  interface CompressionResult {
    blob: Blob;
    url: string;
    name: string;
    summary: CompressionSummary;
  }

  let file: File | null = null;
  let previewUrl = '';
  let result: CompressionResult | null = null;
  let targetInput = '100';
  let formatChoice: OutputFormatChoice = 'auto';
  let status: Status = 'empty';
  let progress = 0;
  let message = '';
  let isDragging = false;
  let fileInput: HTMLInputElement;

  $: targetKb = parseTargetKb(targetInput);
  $: canCompress = !!file && !!targetKb && status !== 'working';

  function pickFile() {
    fileInput?.click();
  }

  function handleFileInput(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const nextFile = input.files?.[0];
    if (nextFile) setFile(nextFile);
    input.value = '';
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    isDragging = false;
    const nextFile = event.dataTransfer?.files?.[0];
    if (nextFile) setFile(nextFile);
  }

  function setPreset(kb: number) {
    targetInput = String(kb);
  }

  function setFile(nextFile: File) {
    clearResult();
    file = nextFile;

    if (!isSupportedImageType(nextFile.type)) {
      status = 'error';
      message = '请选择 JPG、PNG 或 WebP 图片。';
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(nextFile);
    status = 'ready';
    message = `${nextFile.name}，原图 ${formatBytes(nextFile.size)}`;
  }

  function clearResult() {
    if (result?.url) URL.revokeObjectURL(result.url);
    result = null;
    progress = 0;
  }

  function resetAll() {
    clearResult();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    file = null;
    previewUrl = '';
    status = 'empty';
    message = '';
  }

  async function compress() {
    if (!file) return;
    const parsedTarget = parseTargetKb(targetInput);
    if (!parsedTarget) {
      status = 'error';
      message = '目标大小请输入 1 到 20000 之间的 KB 数字。';
      return;
    }

    status = 'working';
    message = '正在压缩图片...';
    progress = 8;
    clearResult();

    try {
      const targetBytes = targetKbToBytes(parsedTarget);
      const mime = resolveOutputMime(formatChoice, file.type);
      const compressed = await compressImage(file, targetBytes, mime, (value) => {
        progress = value;
      });

      result = {
        blob: compressed.blob,
        url: URL.createObjectURL(compressed.blob),
        name: buildOutputFileName(file.name, compressed.summary.mime, parsedTarget),
        summary: compressed.summary
      };
      status = compressed.summary.reachedTarget ? 'done' : 'error';
      message = describeResult(compressed.summary);
      progress = 100;
    } catch (error) {
      status = 'error';
      message = error instanceof Error ? error.message : '压缩失败，请换一张图片重试。';
      progress = 0;
    }
  }

  function downloadResult() {
    if (!result) return;
    const anchor = document.createElement('a');
    anchor.href = result.url;
    anchor.download = result.name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  async function compressImage(
    source: File,
    targetBytes: number,
    mime: OutputMime,
    onProgress: (value: number) => void
  ): Promise<{ blob: Blob; summary: CompressionSummary }> {
    const bitmap = await createImageBitmap(source);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: mime === 'image/png' });

    if (!context) {
      throw new Error('当前浏览器不支持图片画布处理。');
    }

    const originalWidth = bitmap.width;
    const originalHeight = bitmap.height;
    const minEdge = 180;
    const scaleSteps = [1, 0.92, 0.84, 0.76, 0.68, 0.6, 0.52, 0.45, 0.38, 0.32, 0.27, 0.22, 0.18];
    let smallest: { blob: Blob; width: number; height: number; quality: number | null } | null = null;

    for (let index = 0; index < scaleSteps.length; index += 1) {
      const scale = scaleSteps[index];
      const width = Math.max(minEdge, Math.round(originalWidth * scale));
      const height = Math.max(minEdge, Math.round(originalHeight * scale));
      canvas.width = width;
      canvas.height = height;

      if (mime !== 'image/png') {
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, width, height);
      } else {
        context.clearRect(0, 0, width, height);
      }

      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, 0, width, height);

      const progressBase = 10 + Math.round((index / scaleSteps.length) * 76);
      onProgress(progressBase);

      if (mime === 'image/png') {
        const blob = await canvasToBlob(canvas, mime);
        smallest = chooseSmaller(smallest, { blob, width, height, quality: null });
        if (blob.size <= targetBytes) {
          bitmap.close();
          return buildCompression(source, blob, targetBytes, originalWidth, originalHeight, width, height, null, mime);
        }
        await tick();
        continue;
      }

      const bestAtScale = await findBestQuality(canvas, mime, targetBytes);
      smallest = chooseSmaller(smallest, bestAtScale);
      if (bestAtScale.blob.size <= targetBytes) {
        bitmap.close();
        return buildCompression(
          source,
          bestAtScale.blob,
          targetBytes,
          originalWidth,
          originalHeight,
          width,
          height,
          bestAtScale.quality,
          mime
        );
      }

      await tick();
    }

    bitmap.close();
    if (!smallest) throw new Error('没有生成可用的压缩结果。');
    return buildCompression(
      source,
      smallest.blob,
      targetBytes,
      originalWidth,
      originalHeight,
      smallest.width,
      smallest.height,
      smallest.quality,
      mime
    );
  }

  async function findBestQuality(
    canvas: HTMLCanvasElement,
    mime: Exclude<OutputMime, 'image/png'>,
    targetBytes: number
  ): Promise<{ blob: Blob; width: number; height: number; quality: number }> {
    let low = 0.24;
    let high = 0.94;
    let bestUnder: { blob: Blob; quality: number } | null = null;
    let smallest: { blob: Blob; quality: number } | null = null;

    for (let attempt = 0; attempt < 8; attempt += 1) {
      const quality = (low + high) / 2;
      const blob = await canvasToBlob(canvas, mime, quality);
      if (!smallest || blob.size < smallest.blob.size) smallest = { blob, quality };

      if (blob.size <= targetBytes) {
        bestUnder = { blob, quality };
        low = quality;
      } else {
        high = quality;
      }
    }

    const selected = bestUnder ?? smallest;
    if (!selected) {
      throw new Error('压缩质量搜索失败。');
    }

    return {
      blob: selected.blob,
      width: canvas.width,
      height: canvas.height,
      quality: selected.quality
    };
  }

  function chooseSmaller<T extends { blob: Blob }>(current: T | null, candidate: T): T {
    if (!current) return candidate;
    return candidate.blob.size < current.blob.size ? candidate : current;
  }

  function buildCompression(
    source: File,
    blob: Blob,
    targetBytes: number,
    originalWidth: number,
    originalHeight: number,
    outputWidth: number,
    outputHeight: number,
    quality: number | null,
    mime: OutputMime
  ): { blob: Blob; summary: CompressionSummary } {
    return {
      blob,
      summary: {
        originalBytes: source.size,
        compressedBytes: blob.size,
        targetBytes,
        originalWidth,
        originalHeight,
        outputWidth,
        outputHeight,
        quality,
        mime,
        reachedTarget: blob.size <= targetBytes
      }
    };
  }

  function canvasToBlob(canvas: HTMLCanvasElement, mime: OutputMime, quality?: number): Promise<Blob> {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('图片导出失败，请换一种输出格式。'));
        },
        mime,
        quality
      );
    });
  }

  function tick() {
    return new Promise((resolve) => window.setTimeout(resolve, 0));
  }
</script>

<main class="app-shell">
  <section class="workspace" aria-label="图片压缩到指定大小工具">
    <header class="topbar">
      <div>
        <p class="eyebrow">Yuan Tools</p>
        <h1>图片压缩到指定大小工具</h1>
      </div>
      <div class="top-actions">
        <button class="ghost" type="button" on:click={resetAll} disabled={status === 'working'}>清空</button>
        <button class="primary" type="button" on:click={compress} disabled={!canCompress}>压缩</button>
      </div>
    </header>

    <div class="tool-layout">
      <section class="panel input-panel" aria-label="图片输入区域">
        <input
          class="file-input"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          bind:this={fileInput}
          on:change={handleFileInput}
        />

        <button
          class:dragging={isDragging}
          class="drop-zone"
          type="button"
          on:click={pickFile}
          on:dragover|preventDefault={() => (isDragging = true)}
          on:dragleave={() => (isDragging = false)}
          on:drop={handleDrop}
        >
          {#if previewUrl}
            <img src={previewUrl} alt="原图预览" />
          {:else}
            <span class="upload-icon">+</span>
            <strong>选择图片</strong>
            <small>JPG / PNG / WebP</small>
          {/if}
        </button>

        <div class="controls">
          <label class="field">
            <span>目标大小</span>
            <div class="target-input">
              <input bind:value={targetInput} inputmode="numeric" aria-label="目标大小 KB" />
              <span>KB</span>
            </div>
          </label>

          <div class="presets" aria-label="快捷目标大小">
            <button type="button" class:active={targetInput === '20'} on:click={() => setPreset(20)}>20KB</button>
            <button type="button" class:active={targetInput === '100'} on:click={() => setPreset(100)}>100KB</button>
            <button type="button" class:active={targetInput === '500'} on:click={() => setPreset(500)}>500KB</button>
          </div>

          <label class="field">
            <span>输出格式</span>
            <select bind:value={formatChoice} aria-label="输出格式">
              <option value="auto">自动推荐</option>
              <option value="image/jpeg">JPG</option>
              <option value="image/png">PNG</option>
              <option value="image/webp">WebP</option>
            </select>
          </label>
        </div>
      </section>

      <section class="panel result-panel" aria-label="压缩结果区域">
        <div class="result-head">
          <div>
            <p class="eyebrow">Result</p>
            <h2>压缩结果</h2>
          </div>
          {#if result}
            <button class="primary" type="button" on:click={downloadResult}>下载</button>
          {/if}
        </div>

        {#if status === 'working'}
          <div class="progress-state" aria-live="polite">
            <div class="progress-ring">{progress}%</div>
            <p>{message}</p>
            <div class="bar"><span style={`width: ${progress}%`}></span></div>
          </div>
        {:else if result}
          <div class="preview-grid">
            <div class="image-preview">
              <img src={result.url} alt="压缩后的图片预览" />
            </div>
            <dl class="stats">
              <div>
                <dt>原图</dt>
                <dd>{formatBytes(result.summary.originalBytes)}</dd>
              </div>
              <div>
                <dt>输出</dt>
                <dd>{formatBytes(result.summary.compressedBytes)}</dd>
              </div>
              <div>
                <dt>节省</dt>
                <dd>{Math.round(compressionRatio(result.summary.originalBytes, result.summary.compressedBytes))}%</dd>
              </div>
              <div>
                <dt>尺寸</dt>
                <dd>{result.summary.outputWidth} x {result.summary.outputHeight}</dd>
              </div>
            </dl>
          </div>
          <p class:warning={!result.summary.reachedTarget} class="result-message">{message}</p>
        {:else if status === 'error'}
          <div class="empty-state error-state" role="alert">
            <strong>处理失败</strong>
            <span>{message}</span>
          </div>
        {:else}
          <div class="empty-state">
            <strong>等待图片</strong>
            <span>{message || '选择图片后输入目标 KB。'}</span>
          </div>
        {/if}
      </section>
    </div>
  </section>
</main>
