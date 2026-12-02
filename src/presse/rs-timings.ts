// Même ordre que GpuPass dans presse-rs. NaN marque une passe absente de l’image.
export const gpuPasses = ["ink", "absorption", "decorations", "text", "composition"] as const;
export type GpuPassTimes = Partial<Record<typeof gpuPasses[number], number>>;
export type GpuTiming = { total: number; passes: GpuPassTimes };

export function decodeGpuTiming(values: Float64Array): GpuTiming | null {
  if (values.length !== gpuPasses.length) return null;
  const passes: GpuPassTimes = {};
  let total = 0;
  gpuPasses.forEach((key, index) => {
    const time = values[index]!;
    if (!Number.isFinite(time)) return;
    passes[key] = time;
    total += time;
  });
  return { total, passes };
}

export function summarizeGpuPasses(samples: GpuPassTimes[], statistic: (values: number[]) => number): GpuPassTimes {
  const result: GpuPassTimes = {};
  for (const key of gpuPasses) {
    if (samples.some(sample => sample[key] !== undefined)) {
      result[key] = statistic(samples.map(sample => sample[key] ?? 0));
    }
  }
  return result;
}
