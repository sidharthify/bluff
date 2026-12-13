void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / res.y;
  float r = length(uv) + 0.001;
  float a = atan(uv.y, uv.x + 0.0001);
  float w = fbm(uv * 2.5 + time * 0.04);
  float k = (r + (w - 0.5) * 0.04) * 11.0 - time * (0.3 + heat * 0.5);
  float ring = fract(k);
  float id = floor(k);
  float dir = mod(id, 2.0) * 2.0 - 1.0;
  float n = 8.0 + 8.0 * mod(id, 2.0);
  float a2 = a + id * 0.37 + dir * time * 0.03;
  float petal = abs(cos(a2 * n * 0.5));
  float tone = mod(id, 3.0);
  float v = 0.2 + 0.25 * step(0.5, fract(a2 * n / 6.2831853 + 0.5));
  if (petal > ring * 1.15 + 0.08) {
    v = tone < 0.5 ? 0.8 : 0.62;
  } else if (ring > 0.9 && petal > 0.85) {
    v = 1.0;
  }
  float q = floor(v * 6.0) / 5.0;
  vec3 col = c0;
  col = mix(col, c1, step(0.35, q));
  col = mix(col, c2, step(0.55, q));
  col = mix(col, c3, step(0.75, q));
  col = mix(col, c4, step(0.95, q) * (0.35 + 0.65 * mood));
  col = mix(c0, col, 0.5 + 0.5 * mood);
  col *= 1.0 - (0.3 + 0.3 * (1.0 - mood)) * smoothstep(0.3, 1.25, r);
  col += kick * 0.05;
  gl_FragColor = vec4(col, 1.0);
}
