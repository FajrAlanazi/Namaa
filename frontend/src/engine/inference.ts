/**
 * Namaa — offline inference for "namaa-model-v1" exports (mirror of export_trees.predict_one).
 * Supports boosted/forest trees, CatBoost oblivious trees and dense MLPs. No external runtime.
 */
export interface TreeNodeArrays { c: number; f: number[]; t: number[]; l: number[]; r: number[]; m: number[]; v: (number | number[])[] }
export interface NamaaModel {
  format: 'namaa-model-v1'; algo: string; task: 'multiclass' | 'regression'; n_classes: number; features: string[];
  kind: 'trees' | 'oblivious' | 'mlp'; post: 'softmax' | 'identity' | 'proba';
  agg?: 'sum' | 'mean'; op?: 'le' | 'lt'; f32?: boolean; base?: number[]; trees?: unknown[];
  dim?: number; scale?: number | number[]; bias?: number[];
  mean?: number[]; W?: number[][][]; b?: number[][]; act?: 'relu' | 'tanh';
}

const f32 = Math.fround;

function leaf(tr: TreeNodeArrays, x: number[], op: 'le' | 'lt', useF32: boolean) {
  let n = 0;
  while (tr.f[n] !== -1) {
    let xv = x[tr.f[n]];
    if (Number.isNaN(xv)) { n = tr.m[n] ? tr.l[n] : tr.r[n]; continue; }
    if (useF32) xv = f32(xv);
    const left = op === 'le' ? xv <= tr.t[n] : xv < tr.t[n];
    n = left ? tr.l[n] : tr.r[n];
  }
  return tr.v[n];
}

function softmax(z: number[]) {
  const m = Math.max(...z);
  const e = z.map((v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

export function predict(model: NamaaModel, x: number[]): number[] {
  const k = model.task === 'multiclass' ? model.n_classes : 1;
  let acc: number[];
  if (model.kind === 'trees') {
    acc = [...(model.base as number[])];
    const trees = model.trees as TreeNodeArrays[];
    for (const tr of trees) {
      const v = leaf(tr, x, model.op as 'le' | 'lt', !!model.f32);
      if (Array.isArray(v)) for (let i = 0; i < v.length; i++) acc[i] += v[i];
      else acc[tr.c] += v;
    }
    if (model.agg === 'mean') acc = acc.map((v) => v / trees.length);
  } else if (model.kind === 'oblivious') {
    const dim = model.dim as number;
    acc = new Array(dim).fill(0);
    for (const tr of model.trees as { s: [number, number][]; v: number[] }[]) {
      let idx = 0;
      tr.s.forEach(([fi, b], j) => { if (f32(x[fi]) > b) idx |= 1 << j; });
      for (let i = 0; i < dim; i++) acc[i] += tr.v[idx * dim + i];
    }
    acc = acc.map((v, i) => v * (model.scale as number) + (model.bias as number[])[i]);
  } else {
    let h = x.map((v, i) => (v - (model.mean as number[])[i]) / (model.scale as number[])[i]);
    const W = model.W as number[][][], B = model.b as number[][];
    for (let l = 0; l < W.length; l++) {
      const out = new Array(B[l].length).fill(0).map((_, j) => B[l][j]);
      for (let i = 0; i < h.length; i++) { const hi = h[i]; const row = W[l][i]; for (let j = 0; j < out.length; j++) out[j] += hi * row[j]; }
      h = l < W.length - 1 ? out.map((v) => (model.act === 'relu' ? Math.max(0, v) : Math.tanh(v))) : out;
    }
    acc = h;
  }
  if (model.post === 'softmax') return softmax(acc);
  return model.post === 'identity' ? acc.slice(0, k) : acc;
}
