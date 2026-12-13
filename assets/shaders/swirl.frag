void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / res.y;
  float r = length(uv) + 0.001;
  float a = atan(uv.y, uv.x + 0.0001);
  float spin = time * (0.05 + 0.13 * mood);
  float twist = (0.9 + 1.4 * mood + kick * 1.6) / (r + 0.35);
  float ang = a + spin + twist;
  vec2 p = vec2(cos(ang), sin(ang)) * r * 2.6;
  float w = fbm(p * 0.8 + time * 0.03);
  float n = fbm(p + w * 1.6 - time * 0.02);
  float arms = 0.5 + 0.5 * sin(a * 3.0 + log(r) * 5.0 - time * (0.25 + 0.4 * mood) + w * 3.0);
  float v = mix(n, arms, 0.3 + 0.25 * mood);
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
