export interface GlCapabilities {
  supported: boolean;
  isSoftwareGl: boolean;
  rendererString: string;
}

let cachedCaps: GlCapabilities | null = null;

/**
 * Probes WebGL availability and software-renderer status once,
 * immediately releasing the probe context so renderer slots are preserved.
 */
export function probeGlCapabilities(): GlCapabilities {
  if (cachedCaps) return cachedCaps;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      cachedCaps = { supported: false, isSoftwareGl: true, rendererString: '' };
      return cachedCaps;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    cachedCaps = { supported: true, isSoftwareGl, rendererString: gpu };
    return cachedCaps;
  } catch {
    cachedCaps = { supported: false, isSoftwareGl: true, rendererString: '' };
    return cachedCaps;
  }
}

/**
 * Waits for WebGL2 GPU commands to complete via fenceSync before scheduling `cb`
 * with a breathing pause. Prevents SwiftShader software WebGL from starving the main thread.
 */
export function scheduleAfterDraw(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null,
  cb: () => void,
  pauseMs = 80,
): () => void {
  let timer = 0;
  let cancelled = false;
  let sync: WebGLSync | null = null;

  const isWebGL2 =
    gl !== null &&
    typeof WebGL2RenderingContext !== 'undefined' &&
    gl instanceof WebGL2RenderingContext &&
    typeof gl.fenceSync === 'function';

  if (isWebGL2) {
    try {
      sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    } catch {
      sync = null;
    }
  }

  const cleanupSync = () => {
    if (sync && isWebGL2) {
      try {
        gl.deleteSync(sync);
      } catch {
        // ignore context-lost deletion errors
      }
      sync = null;
    }
  };

  if (sync && isWebGL2) {
    const started = performance.now();
    const poll = () => {
      if (cancelled) {
        cleanupSync();
        return;
      }
      let status: number = gl.SIGNALED;
      try {
        status = gl.getSyncParameter(sync!, gl.SYNC_STATUS) as number;
      } catch {
        status = gl.SIGNALED;
      }
      if (status === gl.UNSIGNALED && performance.now() - started < 1500) {
        timer = window.setTimeout(poll, 5);
      } else {
        cleanupSync();
        timer = window.setTimeout(() => {
          if (!cancelled) cb();
        }, pauseMs);
      }
    };
    timer = window.setTimeout(poll, 5);
  } else {
    timer = window.setTimeout(() => {
      if (!cancelled) cb();
    }, pauseMs);
  }

  return () => {
    cancelled = true;
    window.clearTimeout(timer);
    cleanupSync();
  };
}
