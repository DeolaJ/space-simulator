import * as THREE from 'three';
import type { Body } from '@/sim/system';

// Planet surfaces painted from 3D noise sampled on the sphere, so there is no seam

const hash = (x: number, y: number, z: number, seed: number) => {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 144269504) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const smooth = (t: number) => t * t * (3 - 2 * t);

const noise = (x: number, y: number, z: number, seed: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = smooth(x - xi), yf = smooth(y - yi), zf = smooth(z - zi);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash(xi + dx, yi + dy, zi + dz, seed);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), xf), l(c(0, 1, 0), c(1, 1, 0), xf), yf),
    l(l(c(0, 0, 1), c(1, 0, 1), xf), l(c(0, 1, 1), c(1, 1, 1), xf), yf),
    zf,
  );
};

const fbm = (x: number, y: number, z: number, seed: number) => {
  let total = 0, amp = 0.5, freq = 1;
  for (let i = 0; i < 5; i++) {
    total += noise(x * freq, y * freq, z * freq, seed + i) * amp;
    amp *= 0.5;
    freq *= 2.1;
  }
  return total / 0.97;
};

const rgb = (hex: string) => new THREE.Color(hex);

const ramp = (colors: THREE.Color[], t: number, out: THREE.Color) => {
  const x = Math.max(0, Math.min(0.9999, t)) * (colors.length - 1);
  const i = Math.floor(x);
  return out.copy(colors[i]).lerp(colors[i + 1], x - i);
};

export const planetTexture = (body: Body) => {
  const w = 512, h = 256;
  const data = new Uint8Array(w * h * 4);
  const colors = body.colors.map(rgb);
  const c = new THREE.Color();
  const white = rgb('#f4f8ff');
  const seed = body.seed % 100000;

  for (let y = 0; y < h; y++) {
    const lat = (y / (h - 1) - 0.5) * Math.PI;
    for (let x = 0; x < w; x++) {
      const lon = (x / w) * Math.PI * 2;
      const px = Math.cos(lat) * Math.cos(lon), py = Math.sin(lat), pz = Math.cos(lat) * Math.sin(lon);
      if (body.type === 'gas') {
        const warp = fbm(px * 3, py * 3, pz * 3, seed) * 1.4;
        const band = Math.sin(py * 14 + warp * 3) * 0.5 + 0.5;
        ramp(colors, band, c);
      } else {
        const n = fbm(px * 2.2 + 10, py * 2.2, pz * 2.2, seed);
        if (body.type === 'ocean') {
          if (n < 0.52) ramp([colors[0], colors[1]], n / 0.52, c);
          else ramp([colors[2], colors[2].clone().multiplyScalar(0.6)], (n - 0.52) / 0.3, c);
        } else if (body.type === 'lava') {
          const cracks = Math.pow(1 - Math.abs(n - 0.5) * 2, 8);
          c.copy(colors[0]).lerp(colors[1], cracks).lerp(colors[2], Math.pow(cracks, 3));
        } else {
          ramp(colors, n, c);
        }
        const polar = Math.abs(py) + (fbm(px * 6, py * 6, pz * 6, seed + 9) - 0.5) * 0.15;
        if (body.type !== 'lava' && polar > (body.type === 'ice' ? 0.5 : 0.85)) c.lerp(white, 0.85);
      }
      const i = (y * w + x) * 4;
      data[i] = c.r * 255;
      data[i + 1] = c.g * 255;
      data[i + 2] = c.b * 255;
      data[i + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(data, w, h);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
};

export const glowTexture = (() => {
  let cached: THREE.Texture | undefined;
  return () => {
    if (cached) return cached;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.65)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    cached = new THREE.CanvasTexture(canvas);
    return cached;
  };
})();

// A soft rim of light around a planet. Includes the log depth chunks because
// the renderer uses a logarithmic depth buffer.
export const atmosphereMaterial = (color: string) => new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color(color) } },
  vertexShader: /* glsl */ `
    #include <common>
    #include <logdepthbuf_pars_vertex>
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vNormal = normalize(normalMatrix * normal);
      vView = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    #include <logdepthbuf_pars_fragment>
    uniform vec3 color;
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      #include <logdepthbuf_fragment>
      float rim = pow(1.0 - max(dot(vNormal, vView), 0.0), 2.5);
      gl_FragColor = vec4(color, rim * 0.85);
    }
  `,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
